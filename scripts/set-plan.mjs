// Change a teacher's plan by hand (until online payment is added).
//
//   node scripts/set-plan.mjs you@example.com teacher      (free | teacher | school)
import path from "node:path";

const [email, plan] = process.argv.slice(2);
const LIMITS = { free: 10, teacher: 60, school: 300 };
if (!email || !(plan in LIMITS)) { console.error("Usage: node scripts/set-plan.mjs <email> <free|teacher|school>"); process.exit(1); }

let q, end;
if (process.env.DATABASE_URL) {
  const { default: pg } = await import("pg");
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "0" ? undefined : { rejectUnauthorized: false } });
  q = (s, p) => pool.query(s, p).then((r) => r.rows); end = () => pool.end();
} else {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite(process.env.PGLITE_DIR || path.join(process.cwd(), ".data", "pglite"));
  q = (s, p) => db.query(s, p).then((r) => r.rows); end = () => db.close();
}
const rows = await q(`update workspace w set plan = $2, ai_monthly_limit = $3
  from member m join "user" u on u.id = m.user_id
  where m.workspace_id = w.id and m.role = 'owner' and lower(u.email) = lower($1) returning w.name`, [email, plan, LIMITS[plan]]);
console.log(rows.length ? `${rows[0].name}: now on the ${plan} plan (${LIMITS[plan]} AI-marked scripts a month).` : `No workspace found for ${email}.`);
await end();
