import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decryptToken, encryptToken, TokenDecryptionError } from "./token-cipher";

const key = (fill: number) => Buffer.alloc(32, fill).toString("base64");

describe("token encryption", () => {
  beforeEach(() => vi.stubEnv("TOKEN_ENCRYPTION_KEY", key(1)));
  afterEach(() => vi.unstubAllEnvs());

  it("round-trips without showing the token", () => {
    const encrypted = encryptToken("gho_secret", "user-a");
    expect(encrypted).not.toContain("gho_secret");
    expect(encrypted).toMatch(/^v1\./);
    expect(decryptToken(encrypted, "user-a")).toBe("gho_secret");
  });

  it("never produces the same ciphertext twice", () => {
    expect(encryptToken("gho_secret", "user-a")).not.toBe(encryptToken("gho_secret", "user-a"));
  });

  it("rejects a value moved to another user", () => {
    expect(() => decryptToken(encryptToken("gho_secret", "user-a"), "user-b")).toThrow(TokenDecryptionError);
  });

  it("rejects another key", () => {
    const encrypted = encryptToken("gho_secret", "user-a");
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", key(2));
    expect(() => decryptToken(encrypted, "user-a")).toThrow(TokenDecryptionError);
  });

  it.each([1, 2, 3])("rejects a change to part %i", (index) => {
    const parts = encryptToken("gho_secret", "user-a").split(".");
    const bytes = Buffer.from(parts[index]!, "base64url");
    bytes[0]! ^= 1;
    parts[index] = bytes.toString("base64url");
    expect(() => decryptToken(parts.join("."), "user-a")).toThrow(TokenDecryptionError);
  });

  it.each(["", "plain", "v2.a.b.c", "v1.a.b"])("rejects the malformed value %j", (value) => {
    expect(() => decryptToken(value, "user-a")).toThrow(TokenDecryptionError);
  });

  it.each(["", "short", Buffer.alloc(16).toString("base64"), `${key(1)}!`])("explains the unusable key %j", (value) => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", value);
    expect(() => encryptToken("gho_secret", "user-a")).toThrow(/TOKEN_ENCRYPTION_KEY must be 32 bytes/);
  });
});
