import { and, desc, eq } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requireWorkspace, jsonError, readJson, HttpError } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FIELDS = [["t1tf", 30], ["t1lo", 30], ["t2tf", 60], ["t2lo", 60]] as const;
const clean = (o: any) => Object.fromEntries(FIELDS.map(([k, hi]) => { const v = o?.[k]; return [k, v == null || v === "" || Number.isNaN(Number(v)) ? null : Math.max(0, Math.min(hi, Math.round(Number(v))))]; }));

/** Record what the AI suggested and what the teacher saved for one script. */
export async function POST(req: Request) {
  try {
    const { db, ws } = await requireWorkspace();
    const body = await readJson(req);
    const studentId = String(body.studentId || "");
    const [st] = await db.select({ id: schema.students.id }).from(schema.students).where(and(eq(schema.students.workspaceId, ws.id), eq(schema.students.id, studentId))).limit(1);
    if (!st) throw new HttpError(404, "Student not found.");
    await db.insert(schema.aiReviews).values({ workspaceId: ws.id, studentId, itemId: String(body.itemId || "").slice(0, 80), source: body.source === "batch" ? "batch" : "live", ai: clean(body.ai), teacher: clean(body.teacher) });
    return Response.json({ ok: true });
  } catch (e) { return jsonError(e); }
}

/** The latest 500 comparisons (the page works out the summary). */
export async function GET() {
  try {
    const { db, ws } = await requireWorkspace();
    const rows = await db.select({ studentId: schema.aiReviews.studentId, itemId: schema.aiReviews.itemId, source: schema.aiReviews.source, ai: schema.aiReviews.ai, teacher: schema.aiReviews.teacher, createdAt: schema.aiReviews.createdAt })
      .from(schema.aiReviews).where(eq(schema.aiReviews.workspaceId, ws.id)).orderBy(desc(schema.aiReviews.createdAt)).limit(500);
    return Response.json({ rows });
  } catch (e) { return jsonError(e); }
}
