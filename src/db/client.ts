import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;

// Kept on globalThis so hot reloads in development don't leak pools.
const globalForDb = globalThis as unknown as { gitrackDb?: Database };

/** Connects on first use, so `next build` needs no database. */
export function getDb(): Database {
  if (!globalForDb.gitrackDb) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set. See .env.example.");
    globalForDb.gitrackDb = drizzle(new Pool({ connectionString, max: 10 }), { schema });
  }
  return globalForDb.gitrackDb;
}
