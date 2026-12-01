import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { PLANS } from "@/lib/plans";

export default async function Home() {
  const session = await auth();
  if ((session?.user as any)?.id) redirect("/app");
  return (
    <div className="landing">
      <header>
        <div className="brand"><div className="logo">MM</div><div><b>MUET Marks</b><small>For MUET teachers</small></div></div>
        <Link className="btn primary" href="/login">Sign in</Link>
      </header>
      <section className="hero-l">
        <div>
          <div className="eyebrow">For Form 6 and matriculation MUET teachers</div>
          <h1>Mark a class of MUET Writing in an evening, not a week.</h1>
          <p className="lead">Upload scanned scripts and get suggested Task Fulfilment and Language &amp; Organisation marks, language feedback from each student&apos;s own errors, and report slips ready to hand out. Track all four papers, the aggregate and the final band in one register.</p>
          <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><Link className="btn primary" href="/login">Start free</Link><a className="btn" href="#pricing">See plans</a></p>
          <p className="muted" style={{ fontSize: 13 }}>You check every mark before it is saved. MUET Marks is an independent tool for MUET preparation and is not affiliated with Majlis Peperiksaan Malaysia.</p>
        </div>
        <div className="ptiles" style={{ gridTemplateColumns: "1fr 1fr" }}>
          {[["L", "Listening", "60.0", "Band 4.0 · B2"], ["S", "Speaking", "57.9", "Band 4.0 · B2"], ["R", "Reading", "54.0", "Band 4.0 · B2"], ["W", "Writing", "26.0", "Band 2.5 · A2"]].map(([k, n, v, b]) => (
            <div key={k} className={`ptile p-${k}`}><span className="pl"><i>{k}</i>{n}</span><span className="pv">{v}<small>/ 90</small></span><span className="ps">{b} · example</span></div>
          ))}
        </div>
      </section>
      <section className="feat">
        <div className="card"><h3>AI Writing marking</h3><p className="muted">Scans or typed text, marked with your panel&apos;s MUET conventions: the 5-paragraph benchmark, no credit for lifted sentences, green merit ticks.</p></div>
        <div className="card"><h3>One register, four papers</h3><p className="muted">Speaking Part 1 and 2, Writing Task 1 and 2, scores out of 90, the aggregate out of 360 and the final band once all papers are in.</p></div>
        <div className="card"><h3>Reports students act on</h3><p className="muted">One-page slips with strengths in language and vocabulary and three targets from the errors in their own script.</p></div>
      </section>
      <section className="pricing" id="pricing">
        {Object.entries(PLANS).map(([id, p]) => (
          <div key={id} className={`card${id === "teacher" ? " target" : ""}`}>
            <span className="lab">{p.name}</span>
            <span className="price">{p.priceMonthly ? `RM ${p.priceMonthly}` : "Free"}<small className="muted" style={{ fontSize: 13 }}>{p.priceMonthly ? " a month" : ""}</small></span>
            <span className="sub">{p.aiMonthlyLimit} AI-marked scripts a month · up to {p.maxClasses} class{p.maxClasses > 1 ? "es" : ""}</span>
          </div>
        ))}
      </section>
    </div>
  );
}
