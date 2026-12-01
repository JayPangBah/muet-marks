// Apply database migrations to the Postgres database in DATABASE_URL.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
if (!process.env.DATABASE_URL) { console.error("Set DATABASE_URL first."); process.exit(1); }
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "0" ? undefined : { rejectUnauthorized: false } });
await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
await pool.end();
console.log("Database is up to date.");
