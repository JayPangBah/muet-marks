import Anthropic from "@anthropic-ai/sdk";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requireWorkspace, aiUsedThisMonth, jsonError, readJson, HttpError } from "@/lib/workspace";
import { normaliseSettings } from "@/lib/settings";
import { parseJsonReply } from "@/lib/rules";
import { markParams, mockMark, readScript } from "@/lib/marking";

export const runtime = "nodejs";
export const maxDuration = 60;

const MOCK_SECONDS = 20;

/** Send one script for half-price marking. The result is usually ready within an hour, always within 24 hours. */
export async function POST(req: Request) {
  try {
    const { db, ws, user } = await requireWorkspace();
    const body = await readJson(req, 12_000_000);
    const used = await aiUsedThisMonth(db, ws.id);
    if (used >= ws.aiMonthlyLimit) throw new HttpError(402, `You have used all ${ws.aiMonthlyLimit} AI-marked scripts for this month on your plan.`);
    const studentId = String(body.studentId || "");
    const [st] = await db.select().from(schema.students).where(and(eq(schema.students.workspaceId, ws.id), eq(schema.students.id, studentId))).limit(1);
    if (!st) throw new HttpError(400, "Choose the student first.");
    const settings = normaliseSettings(ws.settings, user.name);
    const x = readScript(body, settings);
    const params = markParams(settings, x);
    const jobId = crypto.randomUUID();
    let batchId: string;
    if (process.env.AI_MOCK === "1") batchId = `mock_${Date.now()}`;
    else {
      if (!process.env.ANTHROPIC_API_KEY) throw new HttpError(503, "AI marking is not set up yet (no API key).");
      const b = await new Anthropic().messages.batches.create({ requests: [{ custom_id: jobId, params: params as any }] });
      batchId = b.id;
    }
    await db.insert(schema.batchJobs).values({ id: jobId, workspaceId: ws.id, userId: user.id, studentId, itemId: x.itemId, batchId, scanned: x.images.length ? 1 : 0 });
    await db.insert(schema.aiUsage).values({ workspaceId: ws.id, userId: user.id, kind: "batch" });
    return Response.json({ ok: true, id: jobId, used: used + 1 });
  } catch (e) {
    if (e instanceof Anthropic.APIError) { console.error("Anthropic batch error", e.status, e.message); return Response.json({ error: "The marking service could not take this script. Try again." }, { status: 502 }); }
    return jsonError(e);
  }
}

/** List queued scripts from the last 30 days, collecting any results that are ready. */
export async function GET() {
  try {
    const { db, ws } = await requireWorkspace();
    const since = new Date(Date.now() - 30 * 864e5);
    const jobs = await db.select().from(schema.batchJobs)
      .where(and(eq(schema.batchJobs.workspaceId, ws.id), gte(schema.batchJobs.createdAt, since), inArray(schema.batchJobs.status, ["pending", "done", "failed"])))
      .orderBy(desc(schema.batchJobs.createdAt)).limit(200);
    const pending = jobs.filter((j) => j.status === "pending").slice(0, 25);
    if (pending.length) {
      const client = process.env.AI_MOCK === "1" ? null : new Anthropic();
      await Promise.all(pending.map(async (j) => {
        try {
          let result: any = null, error: string | null = null;
          if (!client) {
            if (Date.now() - j.createdAt.getTime() < MOCK_SECONDS * 1000) return;
            result = mockMark(!!j.scanned);
          } else {
            const b = await client.messages.batches.retrieve(j.batchId);
            if (b.processing_status !== "ended") return;
            for await (const r of await client.messages.batches.results(j.batchId)) {
              if (r.custom_id !== j.id) continue;
              if (r.result.type === "succeeded") {
                const text = r.result.message.content.map((c: any) => (c.type === "text" ? c.text : "")).join("");
                try { result = parseJsonReply(text); } catch { error = "The reply could not be read. Mark this script again."; }
              } else error = r.result.type === "expired" ? "Not marked within 24 hours. Send it again." : "The marking service could not mark this script. Send it again.";
            }
            if (!result && !error) error = "No result came back. Send it again.";
          }
          const status = result ? "done" : "failed";
          await db.update(schema.batchJobs).set({ status, result, error, doneAt: new Date() }).where(eq(schema.batchJobs.id, j.id));
          Object.assign(j, { status, result, error, doneAt: new Date() });
        } catch (e) { console.error("batch refresh", j.id, e); }
      }));
    }
    return Response.json({ jobs: jobs.map((j) => ({ id: j.id, studentId: j.studentId, itemId: j.itemId, status: j.status, result: j.result, error: j.error, createdAt: j.createdAt, doneAt: j.doneAt, scanned: !!j.scanned })) });
  } catch (e) { return jsonError(e); }
}
