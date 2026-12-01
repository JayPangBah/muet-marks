"use client";
import { useEffect, useState } from "react";
import { key, useStore } from "@/components/Store";
import { BandChip, ClassTabs, Empty, FinalChip, Hero, TestSeg, useClassStudents } from "@/components/ui";
import { useToast } from "@/components/Modal";
import { PAPERS, PB, fmt1 } from "@/lib/scoring";
import { buildReport, rawText, reportsPDF, slug, today, writingRows, type ReportData } from "@/lib/report";

export default function ReportsPage() {
  const { data, classId, testId, max, classReady } = useStore();
  const students = useClassStudents();
  const toast = useToast();
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!students.some((s) => s.id === sel)) setSel(students[0]?.id ?? null); }, [students, sel]);
  if (!data) return null;
  const cls = data.classes.find((c) => c.id === classId);
  const make = (sid: string): ReportData | null => {
    const st = data.students.find((x) => x.id === sid); if (!st) return null;
    return buildReport({ student: st, className: data.classes.find((c) => c.id === st.classId)?.name || "", testId, settings: data.settings, max,
      marksOf: (t) => data.marks.get(key(t, sid)) || {}, writing: data.writing.get(key(testId, sid)) || null });
  };
  const d = sel ? make(sel) : null;
  const pdf = async (list: ReportData[], name: string) => {
    setBusy(true);
    try { await reportsPDF(list, data.settings, max, name); } catch { toast("The PDF couldn't be made. Reload the page and try again."); } finally { setBusy(false); }
  };

  return (<>
    <Hero title="Individual reports" sub="One-page report slips for each student. Edit the feedback, then download a PDF."
      actions={<>
        <button className="btn" disabled={!d || busy} onClick={() => d && pdf([d], `${slug(d.name)}-${testId}-report.pdf`)}>Download this report</button>
        <button className="btn primary" disabled={!students.length || busy} onClick={() => pdf(students.map((s) => make(s.id)!).filter(Boolean), `${slug(cls?.name || "class")}-${testId}-reports.pdf`)}>Download class reports</button>
      </>} />
    <ClassTabs />
    <div><TestSeg /></div>
    <div className="split">
      <section className="panel"><div className="list">
        {students.length ? students.map((x) => { const r = make(x.id)!.r; return (
          <button key={x.id} aria-pressed={x.id === sel} onClick={() => setSel(x.id)}><span>{x.name}</span><span>{r.total ?? "–"}</span></button>
        ); }) : <div className="empty">No students in this class.</div>}
      </div></section>
      <div className="stack">
        {!classReady ? <Empty title="Loading this class…">Reports appear in a moment.</Empty> : d && sel ? <><Preview d={d} /><Editor key={sel + testId} d={d} sid={sel} /></> : <Empty title="No student selected">Pick a student on the left.</Empty>}
      </div>
    </div>
  </>);
}

function Preview({ d }: { d: ReportData }) {
  const { data, max } = useStore();
  const { r, m, w } = d;
  const wr = writingRows(d, max);
  return (
    <div className="report">
      <div className="rep-h"><div><div className="eyebrow">{d.testName} · Individual report</div><h3>{d.name}</h3><span style={{ color: "var(--side-muted)" }}>{d.className}</span></div>
        <div className="score">{r.total ?? "–"}<small>/ 360</small></div></div>
      <div className="pad stack">
        <div className="tablewrap" style={{ border: 0 }}><table className="mk"><thead><tr><th>Paper</th><th>Raw mark</th><th>Score /90</th><th>Band</th></tr></thead><tbody>
          {PAPERS.map((p) => <tr key={p.k}><td>{p.name}</td><td>{rawText(p.k, m, max)}</td><td>{fmt1(r.parts[p.k])}</td><td>{r.parts[p.k] == null ? <span className="muted">Not yet</span> : <BandChip total={Math.round(r.parts[p.k]!)} table={PB} />}</td></tr>)}
          <tr className="tot"><td>Aggregate</td><td></td><td>{r.total ?? "–"} / 360</td><td>{r.total == null ? "–" : <FinalChip total={r.total} complete={r.complete} />}</td></tr>
        </tbody></table></div>
        {wr.length ? <div className="tablewrap" style={{ border: 0 }}><table className="mk"><thead><tr><th>Writing</th><th>Task Fulfilment</th><th>Language &amp; Org.</th><th>Mark</th><th>Band</th></tr></thead><tbody>
          {wr.map((x) => <tr key={x.label}><td>{x.label}</td><td>{x.tf == null ? "–" : `${x.tf} / ${x.out}`}</td><td>{x.lo == null ? "–" : `${x.lo} / ${x.out}`}</td><td><b>{x.mark ?? "–"} / {x.out}</b></td><td>{x.mark ? <BandChip total={x.mark} table={x.band} /> : x.mark === 0 ? "No band" : "–"}</td></tr>)}
        </tbody></table></div> : null}
        {r.complete ? <div className="fb o"><h4>Overall feedback</h4><p>{d.overall}</p></div> : <p className="banner" style={{ margin: 0 }}>Overall feedback appears once all four papers are keyed in ({r.n} of 4 so far).</p>}
        {w?.strengths?.length ? <div className="fb"><h4>What you did well: language and vocabulary</h4><ul>{w.strengths.map((x, i) => <li key={i}>{x}</li>)}</ul></div> : null}
        {w?.targets?.length ? <div className="fb t"><h4>Language targets for the next test</h4><ol>{w.targets.map((x, i) => <li key={i}>{x}</li>)}</ol></div> : null}
        {w?.comment ? <p style={{ margin: 0 }}><b>Teacher&apos;s comment:</b> {w.comment}</p> : null}
        <div className="muted" style={{ textAlign: "right", fontSize: 12.5 }}>Prepared by {data?.settings.teacher} · {today()}</div>
      </div>
    </div>
  );
}

function Editor({ d, sid }: { d: ReportData; sid: string }) {
  const { saveWriting } = useStore();
  const toast = useToast();
  const w = d.w || {};
  const [S, setS] = useState((w.strengths || []).join("\n"));
  const [T, setT] = useState((w.targets || []).join("\n"));
  const [O, setO] = useState(d.overall);
  const [C, setC] = useState(w.comment || "");
  const lines = (v: string) => v.split("\n").map((x) => x.trim()).filter(Boolean);
  const save = async (patch: Record<string, unknown>) => { try { await saveWriting(d.testId, sid, patch as any); } catch (e: any) { toast(e.message); } };
  const same = (a: string[] = [], b: string[]) => JSON.stringify(a) === JSON.stringify(b);
  return (
    <section className="panel"><div className="panel-h"><div><h2>Edit feedback</h2><p>One point per line. Saved when you click outside the box.</p></div></div>
      <div className="pad stack">
        <label className="fld">What you did well: language and vocabulary<textarea className="inp" rows={3} value={S} onChange={(e) => setS(e.target.value)} onBlur={() => !same(w.strengths, lines(S)) && save({ strengths: lines(S) })} /></label>
        <label className="fld">Language targets (from error analysis; they should work for any topic)<textarea className="inp" rows={3} value={T} onChange={(e) => setT(e.target.value)} onBlur={() => !same(w.targets, lines(T)) && save({ targets: lines(T) })} /></label>
        <label className="fld">Overall feedback{d.r.complete ? (w.overall ? " (edited by you)" : " (suggested from the marks)") : " (available once all four papers are keyed in)"}
          <textarea className="inp" rows={5} disabled={!d.r.complete} value={O} onChange={(e) => setO(e.target.value)}
            onBlur={() => { const t = O.trim(); const next = t === d.auto ? "" : t; if (next !== (w.overall || "")) save({ overall: next }); }} /></label>
        <label className="fld">Teacher&apos;s comment (optional)<textarea className="inp" rows={2} value={C} onChange={(e) => setC(e.target.value)} onBlur={() => C.trim() !== (w.comment || "") && save({ comment: C.trim() })} /></label>
        <div className="row"><button className="btn" disabled={!d.r.complete || !w.overall} onClick={() => { setO(d.auto); save({ overall: "" }); }}>Use suggested feedback</button></div>
      </div>
    </section>
  );
}
