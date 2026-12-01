"use client";
import { AGG, bandOf } from "@/lib/scoring";
import { useStore } from "./Store";

export function chipClass(b: string) {
  const n = parseFloat(b);
  if (b === "5+" || n >= 4) return "b-hi";
  if (n >= 3) return "b-mid";
  if (n >= 2) return "b-lo";
  return "b-vlo";
}

export function BandChip({ total, table, prov }: { total: number; table: [number, string, string][]; prov?: boolean }) {
  const r = bandOf(total, table);
  if (!r) return <span className="chip prov">No band</span>;
  return <span className={`chip ${prov ? "prov" : chipClass(r.b)}`}>Band {r.b} · {r.c}{prov ? " (so far)" : ""}</span>;
}

export function FinalChip({ total, complete }: { total: number | null; complete: boolean }) {
  if (total == null) return <span className="status">No marks</span>;
  if (!complete) return <BandChip total={total} table={AGG} prov />;
  const b = bandOf(total, AGG)!;
  return <><span className={`chip ${chipClass(b.b)}`}>Band {b.b} · {b.c}</span><small className="status" style={{ display: "block", fontWeight: 700 }}>Final band</small></>;
}

export function Hero({ title, sub, actions }: { title: string; sub: string; actions?: React.ReactNode }) {
  const { data } = useStore();
  return (
    <div>
      <div className="eyebrow">MUET assessment · {data?.settings.year}</div>
      <div className="hero"><div><h1>{title}</h1><p>{sub}</p></div><div className="actions">{actions}</div></div>
    </div>
  );
}

export function ClassTabs() {
  const { data, classId, setClassId } = useStore();
  if (!data) return null;
  return (
    <div className="tabs" role="tablist">
      {data.classes.map((c) => {
        const n = data.students.filter((s) => s.classId === c.id).length;
        return (
          <button key={c.id} className="tab" role="tab" aria-selected={c.id === classId} onClick={() => setClassId(c.id)}>
            {c.name}<span className="pill">{n} {n === 1 ? "student" : "students"}</span>
          </button>
        );
      })}
    </div>
  );
}

export function TestSeg() {
  const { data, testId, setTestId } = useStore();
  if (!data) return null;
  return (
    <div className="seg">
      {data.settings.tests.map((t) => (
        <button key={t.id} aria-pressed={t.id === testId} onClick={() => setTestId(t.id)}>{t.name}</button>
      ))}
    </div>
  );
}

export function useClassStudents() {
  const { data, classId } = useStore();
  return (data?.students || []).filter((s) => s.classId === classId).sort((a, b) => a.name.localeCompare(b.name));
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return <section className="panel empty"><b>{title}</b>{children}</section>;
}
