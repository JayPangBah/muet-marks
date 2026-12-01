import { eq } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requireWorkspace, jsonError, readJson, HttpError } from "@/lib/workspace";
import { normaliseSettings } from "@/lib/settings";

export const runtime = "nodejs";

export async function PUT(req: Request) {
  try {
    const { db, ws, user, role } = await requireWorkspace();
    if (role !== "owner") throw new HttpError(403, "Only the workspace owner can change settings.");
    const body = await readJson(req, 100_000);
    const settings = normaliseSettings(body.settings, user.name);
    const name = String(body.workspaceName || ws.name).trim().slice(0, 80) || ws.name;
    await db.update(schema.workspaces).set({ settings, name }).where(eq(schema.workspaces.id, ws.id));
    return Response.json({ ok: true, settings });
  } catch (e) { return jsonError(e); }
}
