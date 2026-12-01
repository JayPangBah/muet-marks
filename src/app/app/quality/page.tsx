"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useStore } from "@/components/Store";
import { Empty, Hero } from "@/components/ui";
import { useToast } from "@/components/Modal";
import { advice, taskStats, total90, totalDiff, type ReviewRow, type TaskStats } from "@/lib/accuracy";
import type { MarkExample } from "@/lib/rules";

const pct = (x: number) => `${Math.round(x * 100)}%`;
const signed = (x: number) => `${x > 0 ? "+" : ""}${x.toFixed(1)}`;

export default function QualityPage() {
  const { data } = useStore();
  const [rows, setRows] = useState<ReviewRow[] | null>(null);
  useEffect(() => { fetch("/api/accuracy", { cache: "no-store" }).then((r) => r.json()).then((j) => setRows(j.rows || [])).catch(() => setRows([])); }, []);
  if (!data) return null;
  const t1 = taskStats(rows || [], "t1"), t2 = taskStats(rows || [], "t2");
  const tips = advice(t1, t2);
  const name = (sid: string | null) => data.students.find((s) => s.id === sid)?.name || "Removed student";
  const testName = (id: string) => data.settings.tests.find((t) => t.id === id)?.name || id;
  const biggest = [...(rows || [])].map((r) => ({ r, d: totalDiff(r) })).filter((x) => x.d).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 8);

  return (<>
    <Hero title="AI marking quality" sub="How close the suggested marks are to the marks you save, and the marked examples that teach your standard." />
    {!rows ? <Empty title="Loading…" /> : !rows.length ? (
      <Empty title="No comparisons yet"><span>Each time you save a script from the <Link href="/app/checker">Writing checker</Link> or the <Link href="/app/queue">Marking queue</Link>, the AI&apos;s suggestion and your saved marks are compared here.</span></Empty>
    ) : (<>
      <div className="cards">
        <Stat title="Task 1 · letter or email" s={t1} />
        <Stat title="Task 2 · essay" s={t2} />
      </div>
      {tips.length ? <section className="panel"><div className="pad stack"><b>What to do</b><ul style={{ margin: 0, paddingLeft: 20 }}>{tips.map((t, i) => <li key={i}>{t}</li>)}</ul></div></section> : null}
      {biggest.length ? (
        <section className="panel"><div className="panel-h"><div><h2>Biggest differences</h2><p>Scripts where your total was furthest from the suggestion. Good candidates for marking examples.</p></div></div>
          <div className="tablewrap"><table className="mk"><thead><tr><th>Student</th><th>Test</th><th>AI /90</th><th>You /90</th><th>Difference</th></tr></thead><tbody>
            {biggest.map(({ r, d }, i) => { return (
              <tr key={i}><td>{name(r.studentId)}</td><td>{testName(r.itemId)}</td><td>{total90(r.ai)}</td><td>{total90(r.teacher)}</td><td><b style={{ color: d > 0 ? "var(--warn)" : "var(--accent)" }}>{d > 0 ? `AI ${d} higher` : `AI ${-d} lower`}</b></td></tr>
            ); })}
          </tbody></table></div>
        </section>
      ) : null}
    </>)}
    <Examples />
  </>);
}

function Stat({ title, s }: { title: string; s: TaskStats }) {
  return (
    <div className="card">
      <span className="lab">{title}</span>
      {s.n ? <>
        <span className="big">{pct(s.within)}<small>within {s.tolerance} marks of you</small></span>
        <div className="bar"><i style={{ width: pct(s.within) }} /></div>
        <span className="sub">{s.n} script{s.n > 1 ? "s" : ""} · same mark {pct(s.exact)} · average gap {s.meanAbs.toFixed(1)}</span>
        <span className="sub">AI compared with you: TF {signed(s.tfBias)} · L&amp;O {signed(s.loBias)}{Math.abs(s.bias) >= 0.5 ? ` (AI marks ${s.bias > 0 ? "higher" : "lower"})` : ""}</span>
      </> : <span className="sub">No scripts saved yet.</span>}
    </div>
  );
}

function Examples() {
  const { data, api, setData } = useStore();
  const toast = useToast();
  const [draft, setDraft] = useState<MarkExample>({ id: "", task: "T2", text: "", tf: 0, lo: 0, note: "" });
  const [adding, setAdding] = useState(false);
  if (!data) return null;
  const owner = data.user.role === "owner";
  const ex = data.settings.examples || [];
  const save = async (examples: MarkExample[], msg: string) => {
    try { const r = await api("PUT", "/api/settings", { settings: { ...data.settings, examples } }); setData((d) => (d ? { ...d, settings: r.settings } : d)); toast(msg); return true; }
    catch (e: any) { toast(e.message); return false; }
  };
  const out = draft.task === "T1" ? 30 : 60;
  return (
    <section className="panel">
      <div className="panel-h"><div><h2>Marking examples <span className="pill">{ex.length} of 4</span></h2>
        <p>Scripts you marked, sent with every new script so it is marked to your standard. One strong, one middle, one heavy-error and one off-topic script work best.</p></div>
        {owner && ex.length < 4 && !adding ? <button className="btn primary" onClick={() => setAdding(true)}>Add an example</button> : null}</div>
      <div className="pad stack">
        {!ex.length && !adding ? <p className="muted" style={{ margin: 0 }}>No examples yet. After you save a script you are happy with, press <b>Use Task 1 / Task 2 as an example</b>, or add one here.</p> : null}
        {ex.map((e, i) => (
          <div key={e.id} className="taskres">
            <h3>Example {i + 1} · {e.task === "T1" ? "Task 1" : "Task 2 essay"}<span>TF {e.tf} + L&amp;O {e.lo} → {Math.ceil((e.tf + e.lo) / 2)}/{e.task === "T1" ? 30 : 60}</span></h3>
            {e.note ? <p style={{ margin: 0, fontSize: 13 }}><b>Why:</b> {e.note}</p> : null}
            <p className="muted" style={{ margin: 0, fontSize: 12.5, whiteSpace: "pre-wrap", maxHeight: 90, overflow: "hidden" }}>{e.text}</p>
            {owner ? <div><button className="btn ghost" onClick={() => save(ex.filter((x) => x.id !== e.id), "Example removed.")}>Remove</button></div> : null}
          </div>
        ))}
        {adding ? (
          <div className="taskres">
            <div className="row">
              <label className="fld">Task<select className="sel" value={draft.task} onChange={(e) => setDraft({ ...draft, task: e.target.value as "T1" | "T2" })}><option value="T1">Task 1 (letter or email)</option><option value="T2">Task 2 (essay)</option></select></label>
              <label className="fld">Task Fulfilment /{out}<input className="inp" inputMode="numeric" style={{ width: 80 }} value={draft.tf} onChange={(e) => setDraft({ ...draft, tf: Math.max(0, Math.min(out, Number(e.target.value) || 0)) })} /></label>
              <label className="fld">Language &amp; Org. /{out}<input className="inp" inputMode="numeric" style={{ width: 80 }} value={draft.lo} onChange={(e) => setDraft({ ...draft, lo: Math.max(0, Math.min(out, Number(e.target.value) || 0)) })} /></label>
            </div>
            <label className="fld">The student&apos;s text, typed exactly as written<textarea className="inp" rows={8} maxLength={4000} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} /></label>
            <label className="fld">Why these marks (one line)<input className="inp" maxLength={400} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} placeholder="e.g. Errors in almost every sentence, so L&O stays in Band 2 despite good linkers" /></label>
            <div className="row"><button className="btn primary" disabled={!draft.text.trim()} onClick={async () => { if (await save([...ex, { ...draft, id: `ex${Date.now()}` }], "Example added.")) { setAdding(false); setDraft({ id: "", task: "T2", text: "", tf: 0, lo: 0, note: "" }); } }}>Save example</button><button className="btn ghost" onClick={() => setAdding(false)}>Cancel</button></div>
          </div>
        ) : null}
        <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Examples are stored with your workspace and included (cached, so at little extra cost) each time a script is marked. Use typed text only; leave out the student&apos;s name.</p>
      </div>
    </section>
  );
}
