import { and, eq, inArray } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requireWorkspace, jsonError, readJson, HttpError } from "@/lib/workspace";
import { PLANS, type PlanId } from "@/lib/plans";

export const runtime = "nodejs";

const cleanName = (v: unknown) => String(v ?? "").trim().slice(0, 40);

export async function POST(req: Request) {
  try {
    const { db, ws } = await requireWorkspace();
    const body = await readJson(req);
    const name = cleanName(body.name);
    if (!name) throw new HttpError(400, "Give the class a name.");
    const existing = await db.select().from(schema.classes).where(eq(schema.classes.workspaceId, ws.id));
    if (existing.some((c) => c.name.toLowerCase() === name.toLowerCase())) throw new HttpError(409, `${name} already exists.`);
    const limit = PLANS[(ws.plan in PLANS ? ws.plan : "free") as PlanId].maxClasses;
    if (existing.length >= limit) throw new HttpError(402, `Your plan allows ${limit} class${limit > 1 ? "es" : ""}. Upgrade to add more.`);
    const [c] = await db.insert(schema.classes).values({ workspaceId: ws.id, name, sort: existing.length }).returning();
    return Response.json({ id: c.id, name: c.name, sort: c.sort });
  } catch (e) { return jsonError(e); }
}

/** Rename and reorder classes; remove classes, moving their students to another class first. */
export async function PATCH(req: Request) {
  try {
    const { db, ws } = await requireWorkspace();
    const body = await readJson(req);
    const mine = await db.select().from(schema.classes).where(eq(schema.classes.workspaceId, ws.id));
    const ids = new Set(mine.map((c) => c.id));
    const items: { id: string; name: string; sort: number }[] = Array.isArray(body.items) ? body.items : [];
    const remove: { id: string; moveTo?: string }[] = Array.isArray(body.remove) ? body.remove : [];
    const keep = items.filter((i) => ids.has(i.id) && !remove.some((r) => r.id === i.id));
    if (!keep.length) throw new HttpError(400, "Keep at least one class.");
    const names = keep.map((k) => cleanName(k.name).toLowerCase());
    if (names.some((n) => !n)) throw new HttpError(400, "Give every class a name.");
    if (new Set(names).size !== names.length) throw new HttpError(409, "Two classes have the same name.");
    for (const r of remove) {
      if (!ids.has(r.id)) continue;
      const to = r.moveTo && ids.has(r.moveTo) && keep.some((k) => k.id === r.moveTo) ? r.moveTo : keep[0].id;
      await db.update(schema.students).set({ classId: to }).where(and(eq(schema.students.workspaceId, ws.id), eq(schema.students.classId, r.id)));
    }
    const rm = remove.map((r) => r.id).filter((id) => ids.has(id));
    if (rm.length) await db.delete(schema.classes).where(and(eq(schema.classes.workspaceId, ws.id), inArray(schema.classes.id, rm)));
    for (const [i, k] of keep.entries()) {
      await db.update(schema.classes).set({ name: cleanName(k.name), sort: i }).where(and(eq(schema.classes.workspaceId, ws.id), eq(schema.classes.id, k.id)));
    }
    return Response.json({ ok: true });
  } catch (e) { return jsonError(e); }
}
