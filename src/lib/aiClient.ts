// Browser-side: call /api/mark-script and follow its progress stream.

export type AiReply = { mode: "mark" | "transcribe"; result: any; used: number; limit: number };

export async function callMarking(body: Record<string, unknown>, onStage: (text: string) => void, signal?: AbortSignal): Promise<AiReply> {
  const r = await fetch("/api/mark-script", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });
  const ct = r.headers.get("content-type") || "";
  if (!r.ok || !ct.includes("ndjson")) {
    const j = await r.json().catch(() => ({}));
    throw new Error(j.error || (r.status === 413 ? "The pages are too large to send. Upload fewer pages." : "Marking failed. Try again."));
  }
  const reader = r.body!.getReader();
  const dec = new TextDecoder();
  let buf = "", out: AiReply | null = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line) continue;
      let ev: any; try { ev = JSON.parse(line); } catch { continue; }
      if (ev.type === "stage") onStage(String(ev.text));
      else if (ev.type === "error") throw new Error(ev.error || "Marking failed. Try again.");
      else if (ev.type === "result") out = ev;
    }
    if (done) break;
  }
  if (!out) throw new Error("The connection dropped before marking finished. Try again.");
  return out;
}
