"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AGG, PAPERS, PB, SUB, bandOf, compute, fmt1, rawOf, targetMin, type Marks, type FieldKey, type PaperKey, type Max } from "@/lib/scoring";
import { key, useStore, type StudentRow } from "@/components/Store";
import { ClassTabs, Empty, FinalChip, Hero, TestSeg, useClassStudents } from "@/components/ui";

export default function RegisterPage() {
  const { data, classId, testId, max, classReady } = useStore();
  const all = useClassStudents();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"name" | "agg">("name");
  if (!data) return null;

  if (!data.classes.length)
    return (<>
      <Hero title="Every mark, one clear picture." sub="Enter the marks. Your register takes care of the rest." />
      <Empty title="No classes yet"><span>Add your first class and its students under <Link href="/app/classes">Classes and students</Link>.</span></Empty>
    </>);

  if (!classReady) return (<>
    <Hero title="Every mark, one clear picture." sub="Enter the raw marks. Converted scores, the aggregate and the band work themselves out." />
    <ClassTabs />
    <Empty title="Loading this class…">Marks appear in a moment.</Empty>
  </>);

  const get = (sid: string): Marks => data.marks.get(key(testId, sid)) || {};
  const rows = all.map((s) => ({ s, m: get(s.id), r: compute(get(s.id), max) }));
  const done = rows.filter((x) => x.r.complete);
  const avg = done.length ? Math.round(done.reduce((a, x) => a + (x.r.total || 0), 0) / done.length) : null;
  const tmin = targetMin(data.settings.target);
  const atTarget = done.filter((x) => (x.r.total || 0) >= tmin).length;
  const paperAvg = {} as Record<PaperKey, number | null>;
  for (const p of PAPERS) { const v = rows.map((x) => x.r.parts[p.k]).filter((x): x is number => x != null); paperAvg[p.k] = v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }
  const cls = data.classes.find((c) => c.id === classId);
  const test = data.settings.tests.find((t) => t.id === testId);
  const pct = all.length ? Math.round((done.length / all.length) * 100) : 0;

  let shown = rows;
  const qq = q.trim().toLowerCase();
  if (qq) shown = shown.filter((x) => x.s.name.toLowerCase().includes(qq));
  if (sort === "agg") shown = [...shown].sort((a, b) => (b.r.total ?? -1) - (a.r.total ?? -1));

  return (<>
    <Hero title="Every mark, one clear picture." sub="Enter the raw marks. Converted scores, the aggregate and the band work themselves out."
      actions={<><Link className="btn" href="/app/classes">Classes and students</Link><button className="btn primary" onClick={() => exportCSV(data, testId, max)}>Export marks (CSV)</button></>} />
    <ClassTabs />
    <div className="cards">
      <div className="card"><span className="lab">Students</span><span className="big">{all.length}<small>in {cls?.name}</small></span><span className="sub">{all.length ? "Names added" : "Add students to start"}</span></div>
      <div className="card"><span className="lab">Completed results</span><span className="big">{done.length}<small>/ {all.length}</small></span><div className="bar"><i style={{ width: `${pct}%` }} /></div><span className="sub">{test?.name}: all four papers in</span></div>
      <div className="card"><span className="lab">Class average</span><span className="big">{avg ?? "—"}<small>/ 360</small></span><span className="sub">{avg == null ? "Shown once a student has all four papers" : `Band ${bandOf(avg, AGG)?.b} · completed results only`}</span></div>
      <div className="card target"><span className="lab">At target band</span><span className="big">{atTarget}<small>/ {done.length} completed</small></span><span className="sub">Target: Band {data.settings.target} and above ({tmin}+ / 360)</span></div>
    </div>
    <div className="ptiles">
      {PAPERS.map((p) => { const v = paperAvg[p.k]; const b = v == null ? null : bandOf(Math.round(v), PB); return (
        <div key={p.k} className={`ptile p-${p.k}`}><span className="pl"><i>{p.k}</i>{p.name}</span><span className="pv">{fmt1(v)}<small>/ 90 class average</small></span><span className="ps">{b ? `Band ${b.b} · ${b.c}` : "No marks yet"} · raw /{max[p.k]}</span></div>
      ); })}
    </div>
    <section className="panel">
      <div className="panel-h"><div><h2>Marks register <span className="pill">{cls?.name}</span></h2><p>Type raw marks; each paper is converted to a score out of 90.</p></div></div>
      <div className="toolbar"><TestSeg />
        <div className="row">
          <label className="search"><input placeholder="Find a student…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a student" /></label>
          <select className="sel" value={sort} onChange={(e) => setSort(e.target.value as any)} aria-label="Sort"><option value="name">Sort: name</option><option value="agg">Sort: aggregate</option></select>
        </div>
      </div>
      <div className="note"><span>Raw marks: Listening /{max.L} · Speaking Part 1 /{max.S1} + Part 2 /{max.S2} · Reading /{max.R} · Writing Task 1 /{max.W1} + Task 2 /{max.W2}. Each paper total ÷ maximum × 90; the aggregate is rounded once. Press Enter to go down a column.</span></div>
      <div className="tablewrap"><table className="reg">
        <thead><tr><th>#</th><th>Student</th>{PAPERS.map((p) => <th key={p.k} className={`pth p-${p.k}`}>{p.name} <span className="mx">{p.k === "S" || p.k === "W" ? SUB[p.k].map((x) => `${x.sh} /${max[x.k]}`).join(" + ") : `/${max[p.k]}`}</span></th>)}<th>Aggregate <span className="mx">/360</span></th><th>Band</th></tr></thead>
        <tbody>
          {shown.length ? shown.map((x, i) => <Row key={x.s.id} i={i} s={x.s} />) :
            <tr><td colSpan={8} className="empty"><b>{qq ? "No student matches that name" : "No students in this class yet"}</b>{qq ? "Check the spelling or clear the search." : <span>Add or move students under <Link href="/app/classes">Classes and students</Link>.</span>}</td></tr>}
        </tbody>
        <tfoot><tr><td></td><td>Class average /90</td>{PAPERS.map((p) => <td key={p.k}>{fmt1(paperAvg[p.k])}</td>)}<td>{avg ?? "–"}</td><td></td></tr></tfoot>
      </table></div>
    </section>
  </>);
}

function Row({ s, i }: { s: StudentRow; i: number }) {
  const { data, testId, max, setMarksLocal, saveMarks } = useStore();
  const m: Marks = data!.marks.get(key(testId, s.id)) || {};
  const r = compute(m, max);
  const update = (k: FieldKey, v: number | null) => { const next = { ...m, [k]: v }; setMarksLocal(testId, s.id, next); saveMarks(testId, s.id, next); };
  return (
    <tr>
      <td className="num">{i + 1}</td><td className="name">{s.name}</td>
      {PAPERS.map((p) => (
        <td key={p.k} className={`pcell p-${p.k}`}><div className="cell">
          <div className="subs">
            {p.k === "S" || p.k === "W"
              ? SUB[p.k].map((t) => <MarkInput key={t.k + testId} label={t.sh} aria={`${s.name} ${p.name} ${t.full} out of ${max[t.k]}`} value={m[t.k]} max={max[t.k]} k={t.k} onChange={update} />)
              : <MarkInput key={p.k + testId} aria={`${s.name} ${p.name} out of ${max[p.k]}`} value={m[p.k]} max={max[p.k]} k={p.k as FieldKey} onChange={update} />}
          </div>
          <span className="cv">{cv(p.k, m, r.parts[p.k], max)}</span>
        </div></td>
      ))}
      <td><span className="agg">{r.total ?? "–"}</span>{r.total != null && !r.complete ? <> <small className="status">{r.n}/4 papers</small></> : null}</td>
      <td><FinalChip total={r.total} complete={r.complete} /></td>
    </tr>
  );
}

function cv(k: PaperKey, m: Marks, part: number | null, max: Max) {
  if (k === "S" || k === "W") {
    const [a, b] = SUB[k]; const raw = rawOf(m, k);
    if (raw != null) return <>= <b>{raw}</b>/{max[k]} · <b>{fmt1(part)}</b> /90</>;
    if (m[a.k] != null || m[b.k] != null) return <span style={{ color: "var(--warn)" }}>Add {m[a.k] == null ? a.sh : b.sh}</span>;
    return <>&nbsp;</>;
  }
  return part == null ? <>&nbsp;</> : <><b>{fmt1(part)}</b> /90</>;
}

function MarkInput({ value, max, k, label, aria, onChange }: { value: number | null | undefined; max: number; k: FieldKey; label?: string; aria: string; onChange: (k: FieldKey, v: number | null) => void }) {
  const [text, setText] = useState(value == null ? "" : String(value));
  const [bad, setBad] = useState(false);
  const input = (
    <input inputMode="decimal" aria-label={aria} value={text} className={bad ? "bad" : undefined} title={bad ? `Enter a number from 0 to ${max}` : undefined} data-k={k}
      onChange={(e) => {
        const raw = e.target.value; setText(raw);
        const t = raw.trim();
        if (t === "") { setBad(false); onChange(k, null); return; }
        const n = Number(t.replace(",", "."));
        if (Number.isNaN(n) || n < 0 || n > max) { setBad(true); return; }
        setBad(false); onChange(k, n);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        const col = [...document.querySelectorAll<HTMLInputElement>(`.reg input[data-k="${k}"]`)];
        const next = col[col.indexOf(e.currentTarget) + 1];
        if (next) { next.focus(); next.select(); }
      }} />
  );
  return <label className="sub">{label ? <span>{label}</span> : null}{input}</label>;
}

function exportCSV(data: NonNullable<ReturnType<typeof useStore>["data"]>, testId: string, max: Max) {
  const test = data.settings.tests.find((t) => t.id === testId);
  const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["Class", "Student", `Listening /${max.L}`, `Speaking P1 /${max.S1}`, `Speaking P2 /${max.S2}`, `Reading /${max.R}`, `Writing T1 /${max.W1}`, `Writing T2 /${max.W2}`, "L /90", "S /90", "R /90", "W /90", "Aggregate /360", "Band", "CEFR", "Complete"];
  const lines = [head.map(q).join(",")];
  const cls = [...data.classes].sort((a, b) => a.sort - b.sort);
  for (const c of cls) for (const s of data.students.filter((x) => x.classId === c.id).sort((a, b) => a.name.localeCompare(b.name))) {
    const m = data.marks.get(key(testId, s.id)) || {}, r = compute(m, max), b = r.total != null ? bandOf(r.total, AGG) : null;
    lines.push([c.name, s.name, m.L, m.S1, m.S2, m.R, m.W1, m.W2, ...PAPERS.map((p) => (r.parts[p.k] == null ? "" : fmt1(r.parts[p.k]))), r.total, b?.b, b?.c, r.complete ? "Yes" : "No"].map(q).join(","));
  }
  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${(test?.name || "marks").replace(/[^\w]+/g, "_")}_marks.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
