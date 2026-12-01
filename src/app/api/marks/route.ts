import { and, eq, sql } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requireWorkspace, jsonError, readJson, HttpError } from "@/lib/workspace";
import { FIELDS } from "@/lib/scoring";
import { normaliseSettings } from "@/lib/settings";

export const runtime = "nodejs";

/** Save one student's raw marks for one test. Values outside 0..maximum are refused. */
export async function PUT(req: Request) {
  try {
    const { db, ws, user } = await requireWorkspace();
    const body = await readJson(req);
    const studentId = String(body.studentId || ""), testId = String(body.testId || "");
    const settings = normaliseSettings(ws.settings, user.name);
    if (!settings.tests.some((t) => t.id === testId)) throw new HttpError(400, "Unknown test.");
    const st = await db.select().from(schema.students).where(and(eq(schema.students.workspaceId, ws.id), eq(schema.students.id, studentId))).limit(1);
    if (!st[0]) throw new HttpError(404, "Student not found.");
    // patch: true changes only the fields sent (e.g. the Writing checker sets W1 and W2), keeping the rest.
    const patch = body.patch === true;
    let data: Record<string, number | null> = {};
    if (patch) {
      const [cur] = await db.select({ data: schema.marks.data }).from(schema.marks).where(and(eq(schema.marks.studentId, studentId), eq(schema.marks.testId, testId))).limit(1);
      data = { ...((cur?.data as Record<string, number | null>) || {}) };
    }
    for (const f of FIELDS) {
      if (patch && !(f.k in (body.data || {}))) continue;
      const v = body.data?.[f.k];
      if (v == null || v === "") { data[f.k] = null; continue; }
      const n = Number(v);
      if (Number.isNaN(n) || n < 0 || n > settings.max[f.k]) throw new HttpError(400, `${f.name} must be between 0 and ${settings.max[f.k]}.`);
      data[f.k] = n;
    }
    await db.insert(schema.marks).values({ workspaceId: ws.id, studentId, testId, data, updatedAt: new Date() })
      .onConflictDoUpdate({ target: [schema.marks.studentId, schema.marks.testId], set: { data, updatedAt: sql`now()` } });
    return Response.json({ ok: true });
  } catch (e) { return jsonError(e); }
}
