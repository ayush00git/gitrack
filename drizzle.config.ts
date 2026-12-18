import { defineConfig } from "drizzle-kit";

// Only used by `npm run db:generate`, which reads the schema and needs no database.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
});
