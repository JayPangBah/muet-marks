import { and, eq, inArray } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requireWorkspace, jsonError, readJson, HttpError } from "@/lib/workspace";

export const runtime = "nodejs";

const cleanName = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 80);

async function ownsClass(db: any, wsId: string, classId: string) {
  const r = await db.select().from(schema.classes).where(and(eq(schema.classes.workspaceId, wsId), eq(schema.classes.id, classId))).limit(1);
  return !!r[0];
}

/** Add names to a class. A name already in the workspace is moved instead of added twice. */
export async function POST(req: Request) {
  try {
    const { db, ws } = await requireWorkspace();
    const body = await readJson(req, 100_000);
    const classId = String(body.classId || "");
    if (!(await ownsClass(db, ws.id, classId))) throw new HttpError(400, "Choose a class first.");
    const names: string[] = (Array.isArray(body.names) ? body.names : []).map(cleanName).filter(Boolean).slice(0, 200);
    if (!names.length) throw new HttpError(400, "Type at least one name.");
    const existing = await db.select().from(schema.students).where(eq(schema.students.workspaceId, ws.id));
    let added = 0, moved = 0, already = 0;
    for (const n of names) {
      const ex = existing.find((s) => s.name.toLowerCase() === n.toLowerCase());
      if (ex) {
        if (ex.classId === classId) { already++; continue; }
        await db.update(schema.students).set({ classId }).where(and(eq(schema.students.workspaceId, ws.id), eq(schema.students.id, ex.id)));
        ex.classId = classId; moved++;
      } else {
        const [s] = await db.insert(schema.students).values({ workspaceId: ws.id, classId, name: n }).returning();
        existing.push(s); added++;
      }
    }
    return Response.json({ added, moved, already });
  } catch (e) { return jsonError(e); }
}

/** Rename or move students, or remove them. */
export async function PATCH(req: Request) {
  try {
    const { db, ws } = await requireWorkspace();
    const body = await readJson(req, 100_000);
    const updates: { id: string; name?: string; classId?: string }[] = Array.isArray(body.updates) ? body.updates.slice(0, 500) : [];
    const remove: string[] = Array.isArray(body.remove) ? body.remove.map(String).slice(0, 500) : [];
    const cls = new Set((await db.select().from(schema.classes).where(eq(schema.classes.workspaceId, ws.id))).map((c) => c.id));
    for (const u of updates) {
      const set: Record<string, unknown> = {};
      if (u.name != null && cleanName(u.name)) set.name = cleanName(u.name);
      if (u.classId != null && cls.has(u.classId)) set.classId = u.classId;
      if (Object.keys(set).length) await db.update(schema.students).set(set).where(and(eq(schema.students.workspaceId, ws.id), eq(schema.students.id, String(u.id))));
    }
    if (remove.length) await db.delete(schema.students).where(and(eq(schema.students.workspaceId, ws.id), inArray(schema.students.id, remove)));
    return Response.json({ ok: true });
  } catch (e) { return jsonError(e); }
}
