"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useStore } from "@/components/Store";
import { Empty, Hero } from "@/components/ui";
import { Review } from "@/components/Review";
import { useToast } from "@/components/Modal";
import { taskFinal } from "@/lib/scoring";

type Job = { id: string; studentId: string; itemId: string; status: "pending" | "done" | "failed"; result: any; error: string | null; createdAt: string; doneAt: string | null; scanned: boolean };

const when = (d: string) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function QueuePage() {
  const { data, api } = useStore();
  const toast = useToast();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const refresh = useCallback(async () => {
    setChecking(true);
    try { const r = await fetch("/api/batch", { cache: "no-store" }); const j = await r.json(); if (r.ok) setJobs(j.jobs); }
    finally { setChecking(false); }
  }, []);
  useEffect(() => { refresh(); const t = setInterval(refresh, 60_000); return () => clearInterval(t); }, [refresh]);
  if (!data) return null;

  const name = (sid: string) => data.students.find((s) => s.id === sid)?.name || "Removed student";
  const testName = (id: string) => data.settings.tests.find((t) => t.id === id)?.name || id;
  const close = async (id: string, status: "saved" | "dismissed") => {
    try { await api("PATCH", `/api/batch/${id}`, { status }); setJobs((j) => (j || []).filter((x) => x.id !== id)); setOpen(null); }
    catch (e: any) { toast(e.message); }
  };
  const list = jobs || [];
  const waiting = list.filter((j) => j.status === "pending").length, ready = list.filter((j) => j.status === "done").length;

  return (<>
    <Hero title="Marking queue" sub="Scripts sent with Mark later (half price). Most are marked within an hour, all within 24 hours. Review each one, then save it."
      actions={<><button className="btn" disabled={checking} onClick={refresh}>{checking ? "Checking…" : "Check now"}</button><Link className="btn primary" href="/app/checker">Add more scripts</Link></>} />
    <div className="cards">
      <div className="card"><span className="lab">Waiting</span><span className="big">{waiting}</span><span className="sub">Being marked</span></div>
      <div className="card target"><span className="lab">Ready to review</span><span className="big">{ready}</span><span className="sub">Check and save each one</span></div>
    </div>
    {!jobs ? <Empty title="Loading the queue…" /> : !list.length ? (
      <Empty title="Nothing in the queue"><span>In the <Link href="/app/checker">Writing checker</Link>, choose the student, upload the script and press <b>Mark later (half price)</b>. Then do the next student; the results collect here.</span></Empty>
    ) : (
      <section className="panel">
        {list.map((j) => {
          const r = j.result, f = r ? (taskFinal(r.task1?.tf, r.task1?.lo) || 0) + (taskFinal(r.task2?.tf, r.task2?.lo) || 0) : null;
          return (
            <div key={j.id}>
              <div className="queue-row">
                <b>{name(j.studentId)}</b>
                <span className="muted">{testName(j.itemId)} · sent {when(j.createdAt)}</span>
                <span>{j.status === "pending" ? <span className="chip prov">Being marked</span> : j.status === "done" ? <span className="chip b-hi">Ready · {f}/90</span> : <span className="chip b-vlo">Not marked</span>}</span>
                <span className="row" style={{ gap: 6, justifyContent: "flex-end" }}>
                  {j.status === "done" ? <button className="btn primary" onClick={() => setOpen(open === j.id ? null : j.id)}>{open === j.id ? "Hide" : "Review"}</button> : null}
                  {j.status !== "pending" ? <button className="btn ghost" onClick={() => close(j.id, "dismissed")}>Remove</button> : null}
                </span>
              </div>
              {j.status === "failed" && j.error ? <p className="err" style={{ margin: "0 16px 10px" }}>{j.error}</p> : null}
              {open === j.id && r ? (
                <div style={{ padding: "0 16px 16px" }}>
                  {r.task1Text || r.task2Text ? (
                    <details className="note" style={{ display: "block", marginBottom: 10 }}><summary>Typed text of the script</summary>
                      <div className="grid2" style={{ marginTop: 8 }}><pre style={{ whiteSpace: "pre-wrap", margin: 0, font: "inherit" }}>{String(r.task1Text || "")}</pre><pre style={{ whiteSpace: "pre-wrap", margin: 0, font: "inherit" }}>{String(r.task2Text || "")}</pre></div>
                    </details>
                  ) : null}
                  <Review result={r} testId={j.itemId} studentId={j.studentId} source="batch" transcript={r.task1Text || r.task2Text ? { t1: String(r.task1Text || ""), t2: String(r.task2Text || "") } : undefined} onSaved={() => close(j.id, "saved")} />
                </div>
              ) : null}
            </div>
          );
        })}
      </section>
    )}
  </>);
}
