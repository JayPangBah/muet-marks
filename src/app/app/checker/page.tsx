"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useStore } from "@/components/Store";
import { Hero } from "@/components/ui";
import { useToast } from "@/components/Modal";
import { Review, matchStudent } from "@/components/Review";
import { T1TYPES } from "@/lib/rules";
import { fileToPages, isAccepted, pagesToImages, type Page } from "@/lib/scan";
import { callMarking } from "@/lib/aiClient";

const wc = (s: string) => (s.trim().match(/\S+/g) || []).length;
const notAttempted = (v: unknown) => (typeof v === "string" && !/^\(?not attempted\)?$/i.test(v.trim()) ? v.trim() : "");

export default function CheckerPage() {
  const { data, testId, setTestId, setData, api } = useStore();
  const toast = useToast();
  const [studentId, setStudentId] = useState("");
  const [pages, setPages] = useState<Page[]>([]);
  const [scanMsg, setScanMsg] = useState("");
  const [t1, setT1] = useState(""), [t2, setT2] = useState("");
  const [read, setRead] = useState(false);          // handwriting has been typed out
  const [unclear, setUnclear] = useState<string[]>([]);
  const [busy, setBusy] = useState<"" | "read" | "mark" | "queue">("");
  const [stages, setStages] = useState<string[]>([]);
  const [secs, setSecs] = useState(0);
  const [msg, setMsg] = useState<{ err?: string; info?: string }>({});
  const [res, setRes] = useState<{ result: any; n: number } | null>(null);
  const [over, setOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => pages.forEach((p) => URL.revokeObjectURL(p.url)), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!busy) return; setSecs(0); const t = setInterval(() => setSecs((x) => x + 1), 1000); return () => clearInterval(t); }, [busy]);
  if (!data) return null;
  const test = data.settings.tests.find((t) => t.id === testId) || data.settings.tests[0];
  const ws = data.workspace;
  const left = Math.max(0, ws.aiMonthlyLimit - ws.aiUsed);
  const t1Label = `Task 1 · ${T1TYPES[test.task1Type]}`;
  const hasText = !!(t1.trim() || t2.trim());

  const addFiles = async (files: FileList | File[]) => {
    const list = [...files]; if (!list.length) return;
    setScanMsg("Preparing pages…");
    const added: Page[] = []; let bad = "";
    try {
      for (const f of list) { if (!isAccepted(f)) { bad = `${f.name} isn't a JPG, PNG or PDF.`; continue; } added.push(...(await fileToPages(f))); }
      setScanMsg(bad);
    } catch { setScanMsg("One file couldn't be read. Try a JPG or PNG of each page."); }
    setPages((p) => [...p, ...added].slice(0, 16));
    setRead(false);
  };
  const move = (i: number, d: number) => setPages((p) => { const a = [...p]; [a[i], a[i + d]] = [a[i + d], a[i]]; return a; });
  const drop = (i: number) => setPages((p) => { URL.revokeObjectURL(p[i].url); return p.filter((_, j) => j !== i); });

  const images = async () => {
    if (pages.length > 8) throw new Error("Upload at most 8 pages for one student.");
    try { return await pagesToImages(pages); } catch { throw new Error("The pages are too large to send. Upload fewer pages, or photos at a lower resolution."); }
  };

  /** Step 1: type out the handwriting so the teacher can check it. */
  const readScans = async () => {
    setBusy("read"); setStages([]); setMsg({}); setRes(null);
    abort.current = new AbortController();
    try {
      const { images: imgs, split } = await images();
      const r = await callMarking({ mode: "transcribe", itemId: test.id, taskSet: "both", images: imgs, split }, (t) => setStages((s) => [...s, t]), abort.current.signal);
      const out = r.result;
      setT1(notAttempted(out.task1Text)); setT2(notAttempted(out.task2Text)); setRead(true);
      setUnclear((Array.isArray(out.unclear) ? out.unclear : []).map(String).filter(Boolean).slice(0, 5));
      const m = !studentId && matchStudent(out.studentName, data.students);
      if (m) setStudentId(m.id);
      const info = [out.studentName ? `Name on the script: ${out.studentName}${m ? ` (selected ${m.name})` : ""}.` : "",
        out.legibility && out.legibility !== "good" ? `Handwriting was ${out.legibility} to read.` : "",
        "Check the typed text against the script and fix any misread words, then mark it."].filter(Boolean).join(" ");
      setMsg({ info });
    } catch (e: any) { if (e.name !== "AbortError") setMsg({ err: e.message }); }
    finally { setBusy(""); }
  };

  /** Step 2 (or the only step for pasted text): mark the typed text. */
  const mark = async () => {
    if (!hasText) { setMsg({ err: "Upload the scanned pages or paste at least one task first." }); return; }
    setBusy("mark"); setStages([]); setMsg({}); setRes(null);
    abort.current = new AbortController();
    try {
      const r = await callMarking({ mode: "mark", itemId: test.id, taskSet: "both", task1Text: t1, task2Text: t2 }, (t) => setStages((s) => [...s, t]), abort.current.signal);
      setData((d) => (d ? { ...d, workspace: { ...d.workspace, aiUsed: r.used } } : d));
      setRes({ result: r.result, n: Date.now() });
    } catch (e: any) { if (e.name !== "AbortError") setMsg({ err: e.message }); }
    finally { setBusy(""); }
  };

  /** Half price: send the script to the overnight queue and move on to the next student. */
  const queue = async () => {
    if (!studentId) { setMsg({ err: "Choose the student first, so the result can be saved to the right name." }); return; }
    if (!pages.length && !hasText) { setMsg({ err: "Upload the scanned pages or paste at least one task first." }); return; }
    setBusy("queue"); setMsg({});
    try {
      // Text the teacher has already checked is sent as text; otherwise the scans go in one step.
      const body: Record<string, unknown> = { studentId, itemId: test.id, taskSet: "both" };
      if (hasText) Object.assign(body, { task1Text: t1, task2Text: t2 });
      else Object.assign(body, await images());
      const r = await api("POST", "/api/batch", body);
      setData((d) => (d ? { ...d, workspace: { ...d.workspace, aiUsed: r.used } } : d));
      toast(`${data.students.find((s) => s.id === studentId)?.name} is in the marking queue. Results are usually ready within an hour.`);
      reset();
    } catch (e: any) { setMsg({ err: e.message }); }
    finally { setBusy(""); }
  };

  const reset = () => { pages.forEach((p) => URL.revokeObjectURL(p.url)); setPages([]); setT1(""); setT2(""); setRead(false); setUnclear([]); setRes(null); setMsg({}); setStudentId(""); setScanMsg(""); setStages([]); };
  const step = pages.length && !read ? 1 : 2;

  return (<>
    <Hero title="Writing checker" sub="Upload one student's scanned script or paste the text. The handwriting is typed out for you to check, then marked with your agreed conventions."
      actions={<><Link className="btn" href="/app/queue">Marking queue</Link><button className="btn" onClick={reset}>Next student</button></>} />
    {left === 0 ? <p className="banner">You have used all {ws.aiMonthlyLimit} AI-marked scripts for this month. <Link href="/app/settings">See plans</Link>.</p> : null}
    <section className="panel"><div className="pad stack">
      <div className="row">
        <label className="fld">Test<select className="sel" value={test.id} onChange={(e) => { setTestId(e.target.value); setRes(null); }}>{data.settings.tests.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <label className="fld">Save result for<select className="sel" value={studentId} onChange={(e) => setStudentId(e.target.value)}>
          <option value="">Choose a student…</option>
          {[...data.classes].sort((a, b) => a.sort - b.sort).map((c) => <optgroup key={c.id} label={c.name}>{data.students.filter((x) => x.classId === c.id).sort((a, b) => a.name.localeCompare(b.name)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}
        </select></label>
      </div>
      {test.task1 || test.task2 ? <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Questions for {test.name} are loaded from Settings. Task 1 is an {T1TYPES[test.task1Type].toLowerCase()}.{data.settings.examples.length ? ` Marked to match your ${data.settings.examples.length} marking example${data.settings.examples.length > 1 ? "s" : ""}.` : ""}</p>
        : <p className="banner" style={{ margin: 0 }}>Add the Task 1 stimulus and Task 2 question for {test.name} in <Link href="/app/settings">Settings</Link> so relevance can be judged.</p>}
      <div className={`scanbox${over ? " over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); }}>
        <div className="stack" style={{ gap: 2 }}><b>Scanned script</b><span className="muted" style={{ fontSize: 12.5 }}>JPG, PNG or PDF: all pages of one student, in order (up to 8 pages). You can also drop files here.</span></div>
        <div className="row"><button className="btn" onClick={() => fileRef.current?.click()}>Upload pages</button>{pages.length ? <button className="btn ghost" onClick={() => { pages.forEach((p) => URL.revokeObjectURL(p.url)); setPages([]); setRead(false); }}>Clear pages</button> : null}</div>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf" multiple hidden onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
      </div>
      <div className="thumbs">{pages.map((p, i) => (
        <figure key={p.url} className="thumb"><img src={p.url} alt={`Page ${i + 1}`} /><figcaption>Page {i + 1}<span>
          <button className="btn ghost" disabled={!i} onClick={() => move(i, -1)} aria-label="Move earlier">←</button>
          <button className="btn ghost" disabled={i === pages.length - 1} onClick={() => move(i, 1)} aria-label="Move later">→</button>
          <button className="btn ghost danger" onClick={() => drop(i)} aria-label="Remove page">✕</button></span></figcaption></figure>
      ))}</div>
      {scanMsg || pages.length ? <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>{scanMsg || `${pages.length} page${pages.length > 1 ? "s" : ""} ready. Check the order: Task 1 first, then Task 2.`}</p> : null}

      {pages.length ? (
        <ol className="steps">
          <li className={step === 1 ? "on" : "done"}><b>1. Read the handwriting</b><span>Typed into the boxes below for you to check. Free: it does not use your monthly scripts.</span></li>
          <li className={step === 2 ? "on" : ""}><b>2. Check the text, then mark it</b><span>Fix any misread words first, so the marks are based on what the student wrote.</span></li>
        </ol>
      ) : null}

      <div className="grid2">
        <label className="fld">{t1Label} <span className="wc">{wc(t1)} words</span><textarea className="inp" rows={12} value={t1} onChange={(e) => setT1(e.target.value)} placeholder={pages.length ? "The typed handwriting appears here" : `Paste the ${test.task1Type === "email" ? "email" : "letter"}, or upload scans above`} /></label>
        <label className="fld">Task 2 · Essay <span className="wc">{wc(t2)} words</span><textarea className="inp" rows={12} value={t2} onChange={(e) => setT2(e.target.value)} placeholder={pages.length ? "The typed handwriting appears here" : "Paste the essay, or upload scans above"} /></label>
      </div>
      {unclear.length ? <p className="banner" style={{ margin: 0 }}>Check these against the script: {unclear.map((u, i) => <b key={i}>{i ? ", " : ""}&ldquo;{u}&rdquo;</b>)}. Words that couldn&apos;t be read are shown as [?].</p> : null}

      <div className="row">
        {step === 1
          ? <button className="btn primary" disabled={!!busy} onClick={readScans}>{busy === "read" ? "Reading…" : "1. Read the handwriting"}</button>
          : <button className="btn primary" disabled={!!busy || left === 0 || !hasText} onClick={mark}>{busy === "mark" ? "Marking…" : pages.length ? "2. Mark the typed text" : "Mark script"}</button>}
        <button className="btn" disabled={!!busy || left === 0 || (!pages.length && !hasText)} onClick={queue} title="Marked within 24 hours (usually within an hour) at half the cost">{busy === "queue" ? "Sending…" : "Mark later (half price)"}</button>
        {busy === "read" || busy === "mark" ? <button className="btn ghost" onClick={() => abort.current?.abort()}>Stop</button> : null}
        <span className={msg.err ? "err" : "muted"} role="status">{msg.err || msg.info || (busy ? "" : `${left} AI-marked script${left === 1 ? "" : "s"} left this month.`)}</span>
      </div>
      {busy === "read" || busy === "mark" ? (
        <div className="progress" role="status" aria-live="polite">
          <div className="pbar-run"><i /></div>
          <ul>{(stages.length ? stages : ["Sending…"]).map((s, i, a) => <li key={i} className={i === a.length - 1 ? "now" : "done"}>{i === a.length - 1 ? "" : "✓ "}{s}</li>)}</ul>
          <small className="muted">{secs}s · this can take up to a minute</small>
        </div>
      ) : null}
    </div></section>

    {res ? <Review key={res.n} result={res.result} testId={test.id} studentId={studentId} transcript={{ t1, t2 }} source="live" /> : null}
  </>);
}
