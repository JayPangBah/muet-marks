import Anthropic from "@anthropic-ai/sdk";
import { schema } from "@/lib/db";
import { requireWorkspace, aiUsedThisMonth, transcribesThisMonth, jsonError, readJson, HttpError } from "@/lib/workspace";
import { normaliseSettings } from "@/lib/settings";
import { MARK_STAGES, parseJsonReply } from "@/lib/rules";
import { markParams, mockMark, mockTranscribe, readScript, transcribeParams } from "@/lib/marking";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * Mark one script, or (mode "transcribe") only type out its handwriting.
 * Replies as a stream of JSON lines so the page can show progress:
 *   {"type":"stage","text":"Marking Task 1…"} … then {"type":"result",...} or {"type":"error","error":"…"}.
 * Nothing is saved here: the teacher reviews the result, then saves it.
 */
export async function POST(req: Request) {
  let ctx: Awaited<ReturnType<typeof prepare>>;
  try { ctx = await prepare(req); } catch (e) { return jsonError(e); }
  const { db, ws, user, mode, params, used, scanned } = ctx;

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (o: unknown) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      try {
        send({ type: "stage", text: mode === "transcribe" ? "Reading the handwriting…" : scanned ? "Reading the handwriting…" : "Reading the script…" });
        let result: any, inputTokens = 0, outputTokens = 0;
        if (process.env.AI_MOCK === "1") {
          const steps = mode === "transcribe" ? ["Typing out Task 1…", "Typing out Task 2…"] : ["Marking Task 1…", "Marking Task 2…", "Analysing the errors…", "Writing the feedback…"];
          for (const t of steps) { await new Promise((r) => setTimeout(r, 250)); send({ type: "stage", text: t }); }
          result = mode === "transcribe" ? mockTranscribe() : mockMark(scanned);
        } else {
          const client = new Anthropic();
          const ms = client.messages.stream(params as any);
          let text = "", stage = -1;
          ms.on("text", (d: string) => {
            text += d;
            for (let i = stage + 1; i < MARK_STAGES.length; i++) if (MARK_STAGES[i][0].test(text)) { stage = i; send({ type: "stage", text: MARK_STAGES[i][1] }); }
          });
          const msg = await ms.finalMessage();
          inputTokens = (msg.usage?.input_tokens || 0) + (msg.usage?.cache_read_input_tokens || 0) + (msg.usage?.cache_creation_input_tokens || 0);
          outputTokens = msg.usage?.output_tokens || 0;
          const full = msg.content.map((c: any) => (c.type === "text" ? c.text : "")).join("");
          try { result = parseJsonReply(full); } catch { throw new HttpError(502, "The reply could not be read. Please try again."); }
        }
        await db.insert(schema.aiUsage).values({ workspaceId: ws.id, userId: user.id, kind: mode === "transcribe" ? "transcribe" : "mark", inputTokens, outputTokens });
        send({ type: "result", mode, result, used: mode === "transcribe" ? used : used + 1, limit: ws.aiMonthlyLimit });
      } catch (e) {
        let error = "Marking failed. Try again.";
        if (e instanceof HttpError) error = e.message;
        else if (e instanceof Anthropic.APIError) { console.error("Anthropic API error", e.status, e.message); error = e.status === 429 || e.status === 529 ? "The marking service is busy. Try again in a minute." : "The marking service could not mark this script. Try again."; }
        else console.error(e);
        send({ type: "error", error });
      } finally { controller.close(); }
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}

async function prepare(req: Request) {
  const { db, ws, user } = await requireWorkspace();
  const body = await readJson(req, 12_000_000);
  const mode = body.mode === "transcribe" ? "transcribe" : "mark";
  const used = await aiUsedThisMonth(db, ws.id);
  if (mode === "mark" && used >= ws.aiMonthlyLimit) throw new HttpError(402, `You have used all ${ws.aiMonthlyLimit} AI-marked scripts for this month on your plan.`);
  if (mode === "transcribe" && (await transcribesThisMonth(db, ws.id)) >= ws.aiMonthlyLimit * 3) throw new HttpError(402, "You have reached this month's limit for reading scanned scripts.");
  if (!process.env.ANTHROPIC_API_KEY && process.env.AI_MOCK !== "1") throw new HttpError(503, "AI marking is not set up yet (no API key).");
  const settings = normaliseSettings(ws.settings, user.name);
  const x = readScript(body, settings);
  const params = mode === "transcribe" ? transcribeParams(x) : markParams(settings, x);
  return { db, ws, user, mode, params, used, scanned: x.images.length > 0 };
}
