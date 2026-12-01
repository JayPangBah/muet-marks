"use client";
import { useState } from "react";
import { key, useStore } from "./Store";
import { BandChip } from "./ui";
import { useToast } from "./Modal";
import { PB, T1B, T2B, taskFinal } from "@/lib/scoring";
import { normaliseResult, T1TYPES } from "@/lib/rules";

const num = (s: string, hi: number) => { const t = s.trim(); if (!t) return null; const n = Math.round(Number(t)); return Number.isNaN(n) ? null : Math.max(0, Math.min(hi, n)); };
const str = (v: number | null) => (v == null ? "" : String(v));

/**
 * The suggested marks for one script, editable, with Save.
 * Saving writes the Writing detail and W1/W2, and records AI-vs-teacher marks for the accuracy page.
 */
export function Review({ result, testId, studentId, transcript, source, onSaved, extra }: {
  result: any; testId: string; studentId: string; transcript?: { t1: string; t2: string };
  source: "live" | "batch"; onSaved?: () => void; extra?: React.ReactNode;
}) {
  const { data, saveWriting, setMarksLocal, saveMarks, api, setData } = useStore();
  const toast = useToast();
  const n = normaliseResult(result, "both");
  const [e, setE] = useState({ t1tf: str(n.t1tf), t1lo: str(n.t1lo), t2tf: str(n.t2tf), t2lo: str(n.t2lo), strengths: n.strengths.join("\n"), targets: n.targets.join("\n") });
  const [saved, setSaved] = useState<null | { t1: string; t2: string; t1tf: number | null; t1lo: number | null; t2tf: number | null; t2lo: number | null }>(null);
  const [busy, setBusy] = useState(false);
  const [exTask, setExTask] = useState<"T1" | "T2" | null>(null);
  const [exNote, setExNote] = useState("");
  if (!data) return null;
  const test = data.settings.tests.find((t) => t.id === testId) || data.settings.tests[0];
  const stu = data.students.find((x) => x.id === studentId);
  const t1Label = `Task 1 · ${T1TYPES[test.task1Type]}`;
  const f1 = taskFinal(num(e.t1tf, 30), num(e.t1lo, 30)), f2 = taskFinal(num(e.t2tf, 60), num(e.t2lo, 60));
  const total = (f1 || 0) + (f2 || 0);
  const owner = data.user.role === "owner";

  const save = async () => {
    if (!studentId) return;
    setBusy(true);
    const lines = (v: string) => v.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 3);
    const teacher = { t1tf: num(e.t1tf, 30), t1lo: num(e.t1lo, 30), t2tf: num(e.t2tf, 60), t2lo: num(e.t2lo, 60) };
    try {
      await saveWriting(test.id, studentId, {
        ...teacher, t1ticks: n.t1ticks, t2ticks: n.t2ticks,
        strengths: lines(e.strengths), targets: lines(e.targets), errors: n.errors,
        ...(transcript ? { transcript } : {}),
      });
      const m = { ...(data.marks.get(key(test.id, studentId)) || {}), W1: f1 ?? 0, W2: f2 ?? 0 };
      setMarksLocal(test.id, studentId, m);
      saveMarks(test.id, studentId, { W1: f1 ?? 0, W2: f2 ?? 0 }, 0, true);
      api("POST", "/api/accuracy", { studentId, itemId: test.id, source, ai: { t1tf: n.t1tf, t1lo: n.t1lo, t2tf: n.t2tf, t2lo: n.t2lo }, teacher }).catch(() => {});
      const t1 = transcript?.t1 || String(result?.task1Text || ""), t2 = transcript?.t2 || String(result?.task2Text || "");
      setSaved({ t1, t2, ...teacher });
      toast(`Saved Writing ${total}/90 for ${stu?.name} in ${test.name}.`);
      onSaved?.();
    } catch (err: any) { toast(err.message); } finally { setBusy(false); }
  };

  const addExample = async (task: "T1" | "T2") => {
    if (!saved) return;
    const text = task === "T1" ? saved.t1 : saved.t2;
    const tf = task === "T1" ? saved.t1tf : saved.t2tf, lo = task === "T1" ? saved.t1lo : saved.t2lo;
    if (!text.trim() || tf == null || lo == null) { toast("There is no typed text or mark for that task."); return; }
    const note = exNote.trim();
    const examples = [...(data.settings.examples || [])];
    if (examples.length >= 4) { toast("You already have 4 examples. Remove one under AI marking quality first."); return; }
    examples.push({ id: `ex${Date.now()}`, task, text, tf, lo, note });
    try {
      const r = await api("PUT", "/api/settings", { settings: { ...data.settings, examples } });
      setData((d) => (d ? { ...d, settings: r.settings } : d));
      toast("Added as a marking example. New scripts will be marked to match it.");
      setExTask(null); setExNote("");
    } catch (err: any) { toast(err.message); }
  };

  return (
    <section className="panel">
      <div className="panel-h"><div><h2>Suggested marks: {total} / 90 <BandChip total={total} table={PB} /></h2><p>Change any mark or feedback line before saving. Your judgement overrides the suggestion.</p></div>
        <div className="actions">{extra}<button className="btn primary" disabled={!studentId || busy} onClick={save}>{!studentId ? "Choose a student to save" : saved ? "Save again" : `Save for ${stu?.name.split(" ")[0]}`}</button></div></div>
      <div className="pad result">
        <TaskBox label={t1Label} out={30} band={T1B} t={result?.task1 || {}} tf={e.t1tf} lo={e.t1lo} ai={[n.t1tf, n.t1lo]} final={f1} onTf={(v) => setE({ ...e, t1tf: v })} onLo={(v) => setE({ ...e, t1lo: v })} />
        <TaskBox label="Task 2 · Essay" out={60} band={T2B} t={result?.task2 || {}} tf={e.t2tf} lo={e.t2lo} ai={[n.t2tf, n.t2lo]} final={f2} onTf={(v) => setE({ ...e, t2tf: v })} onLo={(v) => setE({ ...e, t2lo: v })} />
      </div>
      <div className="pad grid2" style={{ paddingTop: 0 }}>
        <label className="fld"><span style={{ color: "var(--good)" }}>What you did well: language and vocabulary (one per line)</span><textarea className="inp" rows={4} value={e.strengths} onChange={(x) => setE({ ...e, strengths: x.target.value })} /></label>
        <label className="fld"><span style={{ color: "var(--bad)" }}>Language targets for next time (one per line)</span><textarea className="inp" rows={4} value={e.targets} onChange={(x) => setE({ ...e, targets: x.target.value })} /></label>
      </div>
      {saved && owner ? (
        <div className="pad" style={{ paddingTop: 0 }}><div className="note"><span>Marked this one exactly as you want? Make it a marking example so new scripts are marked to your standard.</span>
          <span className="row" style={{ gap: 6 }}><button className="btn" aria-pressed={exTask === "T1"} onClick={() => setExTask("T1")}>Use Task 1 as an example</button><button className="btn" aria-pressed={exTask === "T2"} onClick={() => setExTask("T2")}>Use Task 2 as an example</button></span></div>
          {exTask ? <div className="row" style={{ marginTop: 8 }}>
            <input className="inp" style={{ flex: 1, minWidth: 220 }} maxLength={400} value={exNote} onChange={(x) => setExNote(x.target.value)} placeholder={`In one line, why does ${exTask === "T1" ? "Task 1" : "Task 2"} get these marks? (optional)`} aria-label="Why these marks" />
            <button className="btn primary" onClick={() => addExample(exTask)}>Add example</button><button className="btn ghost" onClick={() => setExTask(null)}>Cancel</button></div> : null}</div>
      ) : null}
    </section>
  );
}

function TaskBox({ label, out, band, t, tf, lo, ai, final, onTf, onLo }: { label: string; out: number; band: [number, string, string][]; t: any; tf: string; lo: string; ai: [number | null, number | null]; final: number | null; onTf: (v: string) => void; onLo: (v: string) => void }) {
  const list = (a: unknown) => (Array.isArray(a) ? a.map(String).filter(Boolean) : []);
  const changed = (v: string, a: number | null) => v.trim() !== "" && a != null && Number(v) !== a ? <small className="status"> (AI: {a})</small> : null;
  return (
    <div className="taskres">
      <h3>{label}<span>{final ?? "–"} / {out} {final ? <BandChip total={final} table={band} /> : null}</span></h3>
      <div className="kv">
        <span>Task Fulfilment</span><span><input className="inp" style={{ width: 64 }} inputMode="numeric" value={tf} onChange={(e) => onTf(e.target.value)} aria-label={`${label} Task Fulfilment out of ${out}`} /> / {out}{changed(tf, ai[0])}</span>
        <span>Language &amp; Org.</span><span><input className="inp" style={{ width: 64 }} inputMode="numeric" value={lo} onChange={(e) => onLo(e.target.value)} aria-label={`${label} Language and Organisation out of ${out}`} /> / {out}{t.ticks ? ` (incl. ${t.ticks} green ticks)` : ""}{changed(lo, ai[1])}</span>
        {t.words ? <><span>Words · paragraphs</span><span>{t.words} · {t.paragraphs}</span></> : null}
      </div>
      {t.justification ? <p style={{ margin: 0, fontSize: 13 }}>{String(t.justification)}</p> : null}
      {list(t.strengths).length ? <div><b style={{ color: "var(--good)" }}>Strengths</b><ul>{list(t.strengths).map((x, i) => <li key={i}>{x}</li>)}</ul></div> : null}
      {list(t.improvements).length ? <div><b style={{ color: "var(--bad)" }}>To improve</b><ul>{list(t.improvements).map((x, i) => <li key={i}>{x}</li>)}</ul></div> : null}
      {Array.isArray(t.errors) && t.errors.length ? <div className="err-list"><b className="muted">Errors</b><ul>{t.errors.slice(0, 8).map((x: any, i: number) => <li key={i}><s>{String(x?.wrong || "")}</s> → <b>{String(x?.right || "")}</b></li>)}</ul></div> : null}
      {list(t.tickWords).length ? <div className="muted" style={{ fontSize: 12.5 }}>Green ticks: {list(t.tickWords).join(", ")}</div> : null}
    </div>
  );
}

export function matchStudent(name: unknown, students: { id: string; name: string }[]) {
  const words = String(name || "").toLowerCase().split(/[^a-z']+/).filter((w) => w.length > 2);
  if (!words.length) return null;
  let best: { id: string; name: string } | null = null, score = 0, tie = false;
  for (const x of students) {
    const xs = x.name.toLowerCase().split(/[^a-z']+/);
    const sc = words.filter((w) => xs.includes(w)).length;
    if (sc > score) { best = x; score = sc; tie = false; } else if (sc && sc === score) tie = true;
  }
  return score && !tie ? best : null;
}
