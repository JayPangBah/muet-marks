import { and, eq, sql } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requireWorkspace, jsonError, readJson, HttpError } from "@/lib/workspace";

export const runtime = "nodejs";

const str = (v: unknown, n: number) => String(v ?? "").slice(0, n);
const list = (v: unknown, n = 6) => (Array.isArray(v) ? v.slice(0, n).map((x) => str(x, 400)).filter(Boolean) : []);
const int = (v: unknown, hi: number) => (v == null || v === "" ? null : Math.max(0, Math.min(hi, Math.round(Number(v)) || 0)));

/** Save Writing detail and feedback for one student in one test or assignment (merged with what is there). */
export async function PUT(req: Request) {
  try {
    const { db, ws } = await requireWorkspace();
    const body = await readJson(req, 300_000);
    const studentId = String(body.studentId || ""), itemId = str(body.itemId, 80);
    if (!itemId) throw new HttpError(400, "Unknown test or assignment.");
    const st = await db.select().from(schema.students).where(and(eq(schema.students.workspaceId, ws.id), eq(schema.students.id, studentId))).limit(1);
    if (!st[0]) throw new HttpError(404, "Student not found.");
    const cur = await db.select().from(schema.writing).where(and(eq(schema.writing.studentId, studentId), eq(schema.writing.itemId, itemId))).limit(1);
    const d = body.data || {};
    const next: Record<string, unknown> = { ...((cur[0]?.data as object) || {}) };
    for (const k of ["t1tf", "t1lo", "t1ticks"]) if (k in d) next[k] = int(d[k], k.endsWith("ticks") ? 99 : 30);
    for (const k of ["t2tf", "t2lo", "t2ticks"]) if (k in d) next[k] = int(d[k], k.endsWith("ticks") ? 99 : 60);
    if ("strengths" in d) next.strengths = list(d.strengths);
    if ("targets" in d) next.targets = list(d.targets);
    if ("overall" in d) next.overall = str(d.overall, 2000);
    if ("comment" in d) next.comment = str(d.comment, 1000);
    if ("errors" in d && Array.isArray(d.errors)) next.errors = d.errors.slice(0, 8).map((e: any) => ({ cat: str(e?.cat, 10), ex: (Array.isArray(e?.ex) ? e.ex : []).slice(0, 3).map((x: any) => ({ wrong: str(x?.wrong, 200), right: str(x?.right, 200) })), notes: list(e?.notes, 4) }));
    if ("transcript" in d) next.transcript = { t1: str(d.transcript?.t1, 8000), t2: str(d.transcript?.t2, 12000) };
    await db.insert(schema.writing).values({ workspaceId: ws.id, studentId, itemId, data: next, updatedAt: new Date() })
      .onConflictDoUpdate({ target: [schema.writing.studentId, schema.writing.itemId], set: { data: next, updatedAt: sql`now()` } });
    return Response.json({ ok: true, data: next });
  } catch (e) { return jsonError(e); }
}
