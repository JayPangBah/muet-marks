// Import classes, students, marks and Writing feedback exported from the claude.ai MUET Marks Register.
//
//   node scripts/import-tracker.mjs <export.json> --email you@example.com [--dry-run]
//
// The teacher must have signed in to the web app once (so their workspace exists).
// Uses DATABASE_URL if set, otherwise the local test database in ./.data/pglite.
// Running it twice does not duplicate anything: classes and students are matched by name.
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const email = args[args.indexOf("--email") + 1];
const dry = args.includes("--dry-run");
if (!file || !args.includes("--email") || !email) {
  console.error("Usage: node scripts/import-tracker.mjs <export.json> --email you@example.com [--dry-run]");
  process.exit(1);
}
const data = JSON.parse(fs.readFileSync(file, "utf8"));

async function connect() {
  if (process.env.DATABASE_URL) {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "0" ? undefined : { rejectUnauthorized: false } });
    return { q: (sql, p) => pool.query(sql, p).then((r) => r.rows), end: () => pool.end() };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite(process.env.PGLITE_DIR || path.join(process.cwd(), ".data", "pglite"));
  return { q: (sql, p) => db.query(sql, p).then((r) => r.rows), end: () => db.close() };
}

const db = await connect();
try {
  const [user] = await db.q(`select id, name from "user" where lower(email) = lower($1)`, [email]);
  if (!user) throw new Error(`No user with email ${email}. Sign in to the web app once first.`);
  const [ws] = await db.q(`select w.id, w.settings from workspace w join member m on m.workspace_id = w.id where m.user_id = $1 and m.role = 'owner' order by w.created_at limit 1`, [user.id]);
  if (!ws) throw new Error("This user owns no workspace yet. Open the web app once after signing in.");

  await db.q("begin");
  // Settings: keep what is already set in the web app, fill gaps from the export.
  const old = data.settings || {};
  const cur = ws.settings || {};
  const tests = (old.tests || []).map((t) => ({ task1Type: "letter", ...t }));
  const settings = { ...old, ...cur, tests: (cur.tests && cur.tests.some((t) => t.task1 || t.task2)) ? cur.tests : tests };
  delete settings.max; // the export stores Speaking/Writing as whole papers; the web app uses parts
  if (cur.max) settings.max = cur.max;
  await db.q(`update workspace set settings = $1 where id = $2`, [JSON.stringify(settings), ws.id]);

  // Classes
  const classIds = {};
  const existingC = await db.q(`select id, name from class where workspace_id = $1`, [ws.id]);
  let sort = existingC.length;
  for (const [key, c] of Object.entries(data.classes || {}).sort((a, b) => (a[1].order ?? 0) - (b[1].order ?? 0))) {
    const used = Object.values(data.students || {}).some((s) => s.classId === key);
    if (!used) continue;
    const ex = existingC.find((x) => x.name.toLowerCase() === String(c.name).toLowerCase());
    classIds[key] = ex ? ex.id : (await db.q(`insert into class (workspace_id, name, sort) values ($1, $2, $3) returning id`, [ws.id, c.name, sort++]))[0].id;
  }

  // Students
  const stuIds = {};
  const existingS = await db.q(`select id, name from student where workspace_id = $1`, [ws.id]);
  for (const [key, s] of Object.entries(data.students || {})) {
    const ex = existingS.find((x) => x.name.toLowerCase() === String(s.name).toLowerCase());
    if (ex) { stuIds[key] = ex.id; await db.q(`update student set class_id = $1 where id = $2`, [classIds[s.classId] || null, ex.id]); }
    else stuIds[key] = (await db.q(`insert into student (workspace_id, class_id, name) values ($1, $2, $3) returning id`, [ws.id, classIds[s.classId] || null, s.name]))[0].id;
  }

  // Marks: {L, S1, S2, R, W1, W2}
  let nm = 0;
  for (const m of Object.values(data.marks || {})) {
    const sid = stuIds[m.studentId]; if (!sid) continue;
    const d = {}; for (const k of ["L", "S1", "S2", "R", "W1", "W2"]) d[k] = m[k] ?? null;
    if (d.S1 == null && d.S2 == null && m.S != null) console.warn(`  ${m.studentId}: Speaking has no Part 1/Part 2 split; key it in again.`);
    await db.q(`insert into marks (workspace_id, student_id, test_id, data) values ($1, $2, $3, $4)
      on conflict (student_id, test_id) do update set data = excluded.data, updated_at = now()`, [ws.id, sid, m.testId, JSON.stringify(d)]);
    nm++;
  }

  // Writing detail and feedback
  let nw = 0;
  for (const [key, w] of Object.entries(data.writing || {})) {
    const [itemId, skey] = key.split("__");
    const sid = stuIds[w.studentId || skey]; if (!sid) continue;
    const d = {};
    for (const k of ["t1tf", "t1lo", "t1ticks", "t2tf", "t2lo", "t2ticks", "strengths", "targets", "errors", "comment", "overall"]) if (w[k] !== undefined) d[k] = w[k];
    await db.q(`insert into writing (workspace_id, student_id, item_id, data) values ($1, $2, $3, $4)
      on conflict (student_id, item_id) do update set data = excluded.data, updated_at = now()`, [ws.id, sid, w.testId || itemId, JSON.stringify(d)]);
    nw++;
  }

  if (dry) { await db.q("rollback"); console.log("Dry run: nothing saved."); }
  else await db.q("commit");
  console.log(`Imported ${Object.keys(classIds).length} classes, ${Object.keys(stuIds).length} students, ${nm} mark records and ${nw} Writing records for ${email}.`);
  console.log("Note: your plan's class limit is not applied to imported classes.");
} catch (e) {
  await db.q("rollback").catch(() => {});
  console.error("Import failed:", e.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
