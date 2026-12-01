import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

// Production: DATABASE_URL points at Postgres (Supabase, Neon, ...).
// Local development and tests: no DATABASE_URL -> an embedded Postgres (PGlite) in ./.data.
type DB = import("drizzle-orm/node-postgres").NodePgDatabase<typeof schema>;

const g = globalThis as unknown as { __muetDb?: Promise<DB> };

async function create(): Promise<DB> {
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  if (process.env.DATABASE_URL) {
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, ssl: process.env.DATABASE_SSL === "0" ? undefined : { rejectUnauthorized: false } });
    const db = drizzle(pool, { schema });
    // Create or update the tables on first use, so a new database needs no manual step.
    // Already-applied migrations are skipped (tracked in drizzle.__drizzle_migrations).
    if (process.env.DB_AUTO_MIGRATE !== "0") {
      const { migrate } = await import("drizzle-orm/node-postgres/migrator");
      await migrate(db, { migrationsFolder });
    }
    return db;
  }
  if (process.env.NODE_ENV === "production" && !process.env.PGLITE_DIR) throw new Error("The database is not set up yet: add DATABASE_URL in your host's environment variables.");
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = process.env.PGLITE_DIR || path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  return db as unknown as DB;
}

export function getDb(): Promise<DB> {
  if (!g.__muetDb) g.__muetDb = create().catch((e) => { g.__muetDb = undefined; throw e; });
  return g.__muetDb;
}

export { schema };
