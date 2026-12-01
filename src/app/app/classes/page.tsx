"use client";
import { useEffect, useState } from "react";
import { useStore } from "@/components/Store";
import { ClassTabs, Hero, useClassStudents } from "@/components/ui";
import { useToast } from "@/components/Modal";

type Row = { id: string; name: string; remove: boolean; moveTo: string };

export default function ClassesPage() {
  const { data, api, reload, classId } = useStore();
  const toast = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const [newClass, setNewClass] = useState("");
  const [names, setNames] = useState("");
  const [busy, setBusy] = useState(false);

  const sig = data?.classes.map((c) => c.id + c.name + c.sort).join("|");
  useEffect(() => { if (data) setRows([...data.classes].sort((a, b) => a.sort - b.sort).map((c) => ({ id: c.id, name: c.name, remove: false, moveTo: "" }))); }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data) return null;

  const count = (id: string) => data.students.filter((s) => s.classId === id).length;
  const kept = rows.filter((r) => !r.remove);
  const dirty = rows.some((r, i) => r.remove || r.name.trim() !== data.classes.find((c) => c.id === r.id)?.name || data.classes.find((c) => c.id === r.id)?.sort !== i);
  const set = (i: number, p: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const swap = (i: number, j: number) => setRows((rs) => { const a = [...rs]; [a[i], a[j]] = [a[j], a[i]]; return a; });

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    try { const msg = await fn(); await reload(); if (msg) toast(msg); } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };

  const addClass = () => run(async () => {
    const name = newClass.trim(); if (!name) return "Type a class name first.";
    await api("POST", "/api/classes", { name }); setNewClass(""); return `${name} added.`;
  });
  const saveClasses = () => run(async () => {
    if (!kept.length) return "Keep at least one class.";
    await api("PATCH", "/api/classes", { items: kept.map((r, i) => ({ id: r.id, name: r.name.trim(), sort: i })), remove: rows.filter((r) => r.remove).map((r) => ({ id: r.id, moveTo: r.moveTo || kept[0].id })) });
    return "Classes saved.";
  });
  const addStudents = () => run(async () => {
    const list = names.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (!list.length) return "Paste at least one name.";
    const r = await api("POST", "/api/students", { classId, names: list }); setNames("");
    return [r.added && `${r.added} added`, r.moved && `${r.moved} moved here from another class`, r.already && `${r.already} already in this class`].filter(Boolean).join(", ") + ".";
  });

  const cls = data.classes.find((c) => c.id === classId);

  return (<>
    <Hero title="Classes and students" sub="Add classes, rename or reorder them, and keep every student in the right class." />
    <div className="grid" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1.4fr)", gap: 16, alignItems: "start" }}>
      <section className="panel">
        <div className="panel-h"><div><h2>Classes</h2><p>Your plan allows {data.workspace.maxClasses} class{data.workspace.maxClasses > 1 ? "es" : ""}.</p></div></div>
        <div className="pad stack">
          {rows.map((r, i) => (
            <div key={r.id} className={`clrow${r.remove ? " gone" : ""}`}>
              <input className="inp" value={r.name} disabled={r.remove} onChange={(e) => set(i, { name: e.target.value })} aria-label={`Name of class ${i + 1}`} maxLength={40} />
              <span className="clcount">{count(r.id)} students</span>
              <div className="clbtns">
                <button className="btn" disabled={i === 0} onClick={() => swap(i, i - 1)} aria-label="Move up">↑</button>
                <button className="btn" disabled={i === rows.length - 1} onClick={() => swap(i, i + 1)} aria-label="Move down">↓</button>
                <button className="btn" onClick={() => set(i, { remove: !r.remove })}>{r.remove ? "Keep" : "Remove"}</button>
              </div>
              {r.remove && count(r.id) > 0 ? (
                <label className="clmove">Move its {count(r.id)} students to
                  <select className="sel" value={r.moveTo || kept[0]?.id || ""} onChange={(e) => set(i, { moveTo: e.target.value })}>
                    {kept.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
                  </select></label>
              ) : r.remove ? <span className="clnote">This class is empty and will be removed.</span> : null}
            </div>
          ))}
          <div className="row"><button className="btn primary" disabled={!dirty || busy} onClick={saveClasses}>Save changes</button>{dirty ? <span className="status">Not saved yet</span> : null}</div>
          <div className="row" style={{ marginTop: 8 }}>
            <input className="inp" placeholder="New class, e.g. 6R2" value={newClass} onChange={(e) => setNewClass(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addClass()} maxLength={40} aria-label="New class name" />
            <button className="btn" disabled={busy} onClick={addClass}>Add class</button>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-h"><div><h2>Students {cls ? <span className="pill">{cls.name}</span> : null}</h2><p>Choose a class, then add, rename, move or remove its students.</p></div></div>
        <div className="pad stack">
          <ClassTabs />
          {cls ? <>
            <label className="fld">Add students: paste names, one per line
              <textarea className="inp" rows={4} value={names} onChange={(e) => setNames(e.target.value)} placeholder={"NUR AINA BINTI AHMAD\nMUHAMMAD HAKIM BIN ALI"} />
            </label>
            <div className="row"><button className="btn primary" disabled={busy} onClick={addStudents}>Add to {cls.name}</button><span className="status">A name that is already in another class is moved here instead of added twice.</span></div>
            <StudentList key={classId} busy={busy} run={run} />
          </> : <p className="muted">Add a class first.</p>}
        </div>
      </section>
    </div>
  </>);
}

function StudentList({ busy, run }: { busy: boolean; run: (fn: () => Promise<string | void>) => Promise<void> }) {
  const { data, api, classId } = useStore();
  const students = useClassStudents();
  const [edits, setEdits] = useState<Record<string, { name?: string; classId?: string; remove?: boolean }>>({});
  const n = Object.keys(edits).length;
  const ed = (id: string, p: { name?: string; classId?: string; remove?: boolean }) => setEdits((e) => ({ ...e, [id]: { ...e[id], ...p } }));
  const save = () => run(async () => {
    const updates = Object.entries(edits).filter(([, v]) => !v.remove).map(([id, v]) => ({ id, ...v }));
    const remove = Object.entries(edits).filter(([, v]) => v.remove).map(([id]) => id);
    if (remove.length && !window.confirm(`Remove ${remove.length} student${remove.length > 1 ? "s" : ""} and all their marks? This cannot be undone.`)) return;
    await api("PATCH", "/api/students", { updates, remove });
    setEdits({});
    return "Students saved.";
  });
  if (!students.length) return <p className="muted">No students in this class yet.</p>;
  return (<>
    <div className="mvlist" style={{ maxHeight: 460 }}>
      {students.map((s, i) => { const e = edits[s.id] || {}; return (
        <div key={s.id} className="mvrow" style={{ gridTemplateColumns: "28px minmax(0,1fr) 120px 84px", opacity: e.remove ? 0.5 : 1 }}>
          <span className="status">{i + 1}</span>
          <input className="inp" value={e.name ?? s.name} disabled={e.remove} onChange={(x) => ed(s.id, { name: x.target.value })} aria-label={`Name of ${s.name}`} maxLength={80} />
          <select className="sel" value={e.classId ?? s.classId ?? ""} disabled={e.remove} onChange={(x) => ed(s.id, { classId: x.target.value })} aria-label={`Class of ${s.name}`}>
            {data!.classes.map((c) => <option key={c.id} value={c.id}>{c.id === classId ? c.name : `Move to ${c.name}`}</option>)}
          </select>
          <button className="btn" onClick={() => ed(s.id, { remove: !e.remove })}>{e.remove ? "Keep" : "Remove"}</button>
        </div>
      ); })}
    </div>
    <div className="row"><button className="btn primary" disabled={!n || busy} onClick={save}>Save student changes</button>{n ? <button className="btn ghost" onClick={() => setEdits({})}>Undo</button> : null}{n ? <span className="status">{n} change{n > 1 ? "s" : ""} not saved yet</span> : null}</div>
  </>);
}
