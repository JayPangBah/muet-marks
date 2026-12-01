import { and, eq, gte, count, inArray } from "drizzle-orm";
import { auth } from "@/auth";
import { getDb, schema } from "@/lib/db";
import { normaliseSettings } from "@/lib/settings";
import { PLANS } from "@/lib/plans";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function currentUser() {
  const session = await auth();
  const id = (session?.user as any)?.id as string | undefined;
  if (!id) throw new HttpError(401, "Please sign in.");
  return { id, name: session?.user?.name || "Teacher", email: session?.user?.email || "" };
}

/** The signed-in teacher's workspace, created on first use. Every data query must be scoped to its id. */
export async function requireWorkspace() {
  const user = await currentUser();
  const db = await getDb();
  const m = await db.select().from(schema.members).where(eq(schema.members.userId, user.id)).limit(1);
  if (m[0]) {
    const [ws] = await db.select().from(schema.workspaces).where(eq(schema.workspaces.id, m[0].workspaceId));
    if (ws) return { db, user, ws, role: m[0].role };
  }
  const [ws] = await db
    .insert(schema.workspaces)
    .values({ name: `${user.name}'s workspace`, plan: "free", aiMonthlyLimit: PLANS.free.aiMonthlyLimit, settings: normaliseSettings({}, user.name) })
    .returning();
  await db.insert(schema.members).values({ workspaceId: ws.id, userId: user.id, role: "owner" });
  return { db, user, ws, role: "owner" };
}

/** AI-marked scripts this month. Reading handwriting ("transcribe") is not counted: the marking that follows is. */
export async function aiUsedThisMonth(db: Awaited<ReturnType<typeof getDb>>, workspaceId: string) {
  const start = new Date();
  start.setUTCDate(1); start.setUTCHours(0, 0, 0, 0);
  const [r] = await db.select({ n: count() }).from(schema.aiUsage).where(and(eq(schema.aiUsage.workspaceId, workspaceId), gte(schema.aiUsage.createdAt, start), inArray(schema.aiUsage.kind, ["mark", "batch"])));
  return Number(r?.n || 0);
}

export function jsonError(e: unknown) {
  if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
  console.error(e);
  return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

export async function readJson(req: Request, maxBytes = 200_000) {
  const len = Number(req.headers.get("content-length") || 0);
  if (len > maxBytes) throw new HttpError(413, "That request is too large.");
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, "That request is too large.");
  try { return JSON.parse(text || "{}"); } catch { throw new HttpError(400, "The request could not be read."); }
}

/** Reading handwriting is free of the plan limit but capped (3 reads per script allowed) to stop misuse. */
export async function transcribesThisMonth(db: Awaited<ReturnType<typeof getDb>>, workspaceId: string) {
  const start = new Date();
  start.setUTCDate(1); start.setUTCHours(0, 0, 0, 0);
  const [r] = await db.select({ n: count() }).from(schema.aiUsage).where(and(eq(schema.aiUsage.workspaceId, workspaceId), gte(schema.aiUsage.createdAt, start), eq(schema.aiUsage.kind, "transcribe")));
  return Number(r?.n || 0);
}
