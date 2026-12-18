import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const VERSION = "v1";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** The stored value can't be read: tampered with, for another user, or encrypted with another key. */
export class TokenDecryptionError extends Error {
  constructor() {
    super("The stored token can't be decrypted.");
    this.name = "TokenDecryptionError";
  }
}

function loadKey(): Buffer {
  const encoded = process.env.TOKEN_ENCRYPTION_KEY?.trim() ?? "";
  const key = Buffer.from(encoded, "base64");
  // Buffer.from skips invalid characters, so also check that the value survives a round trip.
  if (key.length !== KEY_BYTES || key.toString("base64") !== encoded) {
    throw new Error("TOKEN_ENCRYPTION_KEY must be 32 bytes in base64. Create one with: openssl rand -base64 32");
  }
  return key;
}

/** The user id is authenticated with the token, so a value copied to another user's row won't decrypt. */
function additionalData(userId: string): Buffer {
  return Buffer.from(`gitrack:${VERSION}:${userId}`, "utf8");
}

/** Returns "v1.<iv>.<tag>.<ciphertext>", each part in base64url. */
export function encryptToken(token: string, userId: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, loadKey(), iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(additionalData(userId));
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [VERSION, ...[iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url"))].join(".");
}

export function decryptToken(encrypted: string, userId: string): string {
  const key = loadKey();
  const [version, iv, tag, ciphertext, ...rest] = encrypted.split(".");
  if (version !== VERSION || !iv || !tag || !ciphertext || rest.length > 0) throw new TokenDecryptionError();
  try {
    const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, "base64url"), { authTagLength: TAG_BYTES });
    decipher.setAAD(additionalData(userId));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    throw new TokenDecryptionError();
  }
}
