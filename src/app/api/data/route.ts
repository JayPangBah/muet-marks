import { eq, asc } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requireWorkspace, aiUsedThisMonth, jsonError } from "@/lib/workspace";
import { normaliseSettings } from "@/lib/settings";
import { PLANS, type PlanId } from "@/lib/plans";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The workspace, its classes and student names. Marks and Writing load one class at a time (/api/data/class). */
export async function GET() {
  try {
    const { db, ws, user, role } = await requireWorkspace();
    const w = ws.id;
    const [cls, stu, used] = await Promise.all([
      db.select().from(schema.classes).where(eq(schema.classes.workspaceId, w)).orderBy(asc(schema.classes.sort), asc(schema.classes.name)),
      db.select({ id: schema.students.id, name: schema.students.name, classId: schema.students.classId }).from(schema.students).where(eq(schema.students.workspaceId, w)),
      aiUsedThisMonth(db, w),
    ]);
    const plan = (ws.plan in PLANS ? ws.plan : "free") as PlanId;
    return Response.json({
      user: { name: user.name, email: user.email, role },
      workspace: { id: w, name: ws.name, plan, planName: PLANS[plan].name, aiMonthlyLimit: ws.aiMonthlyLimit, aiUsed: used, maxClasses: PLANS[plan].maxClasses },
      settings: normaliseSettings(ws.settings, user.name),
      classes: cls.map((c) => ({ id: c.id, name: c.name, sort: c.sort })),
      students: stu,
    });
  } catch (e) { return jsonError(e); }
}
