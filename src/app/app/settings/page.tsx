"use client";
import { useEffect, useState } from "react";
import { useStore } from "@/components/Store";
import { Hero } from "@/components/ui";
import { useToast } from "@/components/Modal";
import { FIELDS } from "@/lib/scoring";
import { PLANS } from "@/lib/plans";
import type { Settings } from "@/lib/settings";

const TARGETS = ["5+", "5.0", "4.5", "4.0", "3.5", "3.0", "2.5", "2.0"];

export default function SettingsPage() {
  const { data, api, setData } = useStore();
  const toast = useToast();
  const [s, setS] = useState<Settings | null>(null);
  const [wsName, setWsName] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) { setS(structuredClone(data.settings)); setWsName(data.workspace.name); } }, [data?.settings, data?.workspace.name]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data || !s) return null;
  const owner = data.user.role === "owner";
  const up = (p: Partial<Settings>) => setS({ ...s, ...p });
  const upTest = (i: number, p: Partial<Settings["tests"][number]>) => setS({ ...s, tests: s.tests.map((t, j) => (j === i ? { ...t, ...p } : t)) });

  const save = async () => {
    setBusy(true);
    try {
      const r = await api("PUT", "/api/settings", { settings: s, workspaceName: wsName });
      setData((d) => (d ? { ...d, settings: r.settings, workspace: { ...d.workspace, name: wsName.trim() || d.workspace.name } } : d));
      toast("Settings saved.");
    } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };
  const ws = data.workspace;

  return (<>
    <Hero title="Settings and plan" sub="Your details for reports, the target band, the paper maxima and the Writing questions for each test."
      actions={owner ? <button className="btn primary" disabled={busy} onClick={save}>Save settings</button> : undefined} />
    {!owner ? <div className="note"><span>Only the workspace owner can change these settings.</span></div> : null}
    <fieldset disabled={!owner} style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 16 }}>
      <section className="panel"><div className="panel-h"><div><h2>Report details</h2><p>Shown on every report slip.</p></div></div>
        <div className="pad" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12 }}>
          <label className="fld">Teacher name (signs the reports)<input className="inp" value={s.teacher} maxLength={80} onChange={(e) => up({ teacher: e.target.value })} /></label>
          <label className="fld">School<input className="inp" value={s.schoolName || ""} maxLength={120} onChange={(e) => up({ schoolName: e.target.value })} /></label>
          <label className="fld">Workspace name<input className="inp" value={wsName} maxLength={80} onChange={(e) => setWsName(e.target.value)} /></label>
          <label className="fld">Year<input className="inp" inputMode="numeric" value={s.year} onChange={(e) => up({ year: Number(e.target.value) || s.year })} /></label>
          <label className="fld">Target band<select className="sel" value={s.target} onChange={(e) => up({ target: e.target.value })}>{TARGETS.map((t) => <option key={t}>{t}</option>)}</select></label>
        </div>
      </section>

      <section className="panel"><div className="panel-h"><div><h2>Paper maxima</h2><p>The raw total for each paper or part. Each paper is converted to a score out of 90.</p></div></div>
        <div className="pad" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12 }}>
          {FIELDS.map((f) => (
            <label key={f.k} className="fld">{f.name}<input className="inp" inputMode="numeric" value={s.max[f.k] ?? ""} onChange={(e) => up({ max: { ...s.max, [f.k]: Number(e.target.value) || 0 } })} /></label>
          ))}
        </div>
      </section>

      <section className="panel"><div className="panel-h"><div><h2>Tests and Writing questions</h2><p>The Writing checker marks against these questions. Paste the Task 1 stimulus with every point the reply must answer.</p></div></div>
        <div className="pad stack">
          {s.tests.map((t, i) => (
            <div key={t.id} className="stack" style={{ borderTop: i ? "1px solid var(--line)" : 0, paddingTop: i ? 14 : 0 }}>
              <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 200px", gap: 12 }}>
                <label className="fld">Test name<input className="inp" value={t.name} maxLength={60} onChange={(e) => upTest(i, { name: e.target.value })} /></label>
                <label className="fld">Task 1 type<select className="sel" value={t.task1Type} onChange={(e) => upTest(i, { task1Type: e.target.value as any })}><option value="letter">Informal letter</option><option value="email">Email</option></select></label>
              </div>
              <label className="fld">Task 1 question and stimulus<textarea className="inp" rows={4} maxLength={4000} value={t.task1} onChange={(e) => upTest(i, { task1: e.target.value })} /></label>
              <label className="fld">Task 2 question<textarea className="inp" rows={3} maxLength={2000} value={t.task2} onChange={(e) => upTest(i, { task2: e.target.value })} /></label>
            </div>
          ))}
        </div>
      </section>
    </fieldset>

    <section className="panel"><div className="panel-h"><div><h2>Your plan</h2><p>{ws.planName}: {ws.aiUsed} of {ws.aiMonthlyLimit} AI-marked scripts used this month · up to {ws.maxClasses} classes.</p></div></div>
      <div className="pad"><div className="cards" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", margin: 0 }}>
        {Object.entries(PLANS).map(([id, p]) => (
          <div key={id} className={`card${ws.plan === id ? " target" : ""}`}>
            <span className="lab">{p.name}</span><span className="big">RM{p.priceMonthly}<small>/ month</small></span>
            <span className="sub">{p.aiMonthlyLimit} AI-marked scripts a month · up to {p.maxClasses} classes</span>
            {ws.plan === id ? <span className="chip b-hi" style={{ justifySelf: "start" }}>Current plan</span> : <span className="sub">Online payment is coming soon.</span>}
          </div>
        ))}
      </div></div>
    </section>
  </>);
}
