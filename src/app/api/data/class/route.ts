import { and, eq, inArray } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requireWorkspace, jsonError, HttpError } from "@/lib/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Marks and Writing detail for every student in one class (all tests), so pages stay fast as a workspace grows. */
export async function GET(req: Request) {
  try {
    const { db, ws } = await requireWorkspace();
    const classId = new URL(req.url).searchParams.get("classId") || "";
    const [c] = await db.select({ id: schema.classes.id }).from(schema.classes).where(and(eq(schema.classes.workspaceId, ws.id), eq(schema.classes.id, classId))).limit(1);
    if (!c) throw new HttpError(404, "Class not found.");
    const ids = (await db.select({ id: schema.students.id }).from(schema.students).where(and(eq(schema.students.workspaceId, ws.id), eq(schema.students.classId, classId)))).map((s) => s.id);
    if (!ids.length) return Response.json({ classId, studentIds: [], marks: [], writing: [] });
    const [mk, wr] = await Promise.all([
      db.select({ studentId: schema.marks.studentId, testId: schema.marks.testId, data: schema.marks.data }).from(schema.marks).where(and(eq(schema.marks.workspaceId, ws.id), inArray(schema.marks.studentId, ids))),
      db.select({ studentId: schema.writing.studentId, itemId: schema.writing.itemId, data: schema.writing.data }).from(schema.writing).where(and(eq(schema.writing.workspaceId, ws.id), inArray(schema.writing.studentId, ids))),
    ]);
    return Response.json({ classId, studentIds: ids, marks: mk, writing: wr });
  } catch (e) { return jsonError(e); }
}
