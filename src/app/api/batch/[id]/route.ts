import { and, eq } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requireWorkspace, jsonError, readJson, HttpError } from "@/lib/workspace";

export const runtime = "nodejs";

/** Mark a queued script as saved (after the teacher reviewed it) or dismiss it. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { db, ws } = await requireWorkspace();
    const { id } = await params;
    const body = await readJson(req);
    const status = body.status === "saved" ? "saved" : body.status === "dismissed" ? "dismissed" : null;
    if (!status) throw new HttpError(400, "Unknown action.");
    const r = await db.update(schema.batchJobs).set({ status }).where(and(eq(schema.batchJobs.workspaceId, ws.id), eq(schema.batchJobs.id, id))).returning({ id: schema.batchJobs.id });
    if (!r.length) throw new HttpError(404, "Not found.");
    return Response.json({ ok: true });
  } catch (e) { return jsonError(e); }
}
