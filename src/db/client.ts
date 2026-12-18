import "server-only";
import { attachDatabasePool } from "@vercel/functions";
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
    const pool = new Pool({ connectionString, max: 10, idleTimeoutMillis: 5_000 });
    // Without a listener, a connection that drops while idle would crash the process.
    pool.on("error", (error) => console.error("Idle database connection failed:", error.name));
    // On Vercel, closes idle connections before an instance is suspended. Elsewhere it does nothing.
    attachDatabasePool(pool);
    globalForDb.gitrackDb = drizzle(pool, { schema });
  }
  return globalForDb.gitrackDb;
}
