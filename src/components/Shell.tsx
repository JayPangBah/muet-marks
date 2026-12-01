"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStore } from "./Store";

const NAV = [
  { href: "/app", label: "Marks register", c: "var(--accent)", b: "var(--accent-soft)", icon: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></> },
  { href: "/app/classes", label: "Classes and students", c: "var(--cL)", b: "var(--bL)", icon: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a5.5 5.5 0 0 1 3.5 5.5" /></> },
  { href: "/app/checker", label: "Writing checker", c: "var(--cW)", b: "var(--bW)", icon: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13 7l4 4" /></> },
  { href: "/app/queue", label: "Marking queue", c: "var(--cS)", b: "var(--bS)", icon: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h8M8 13h8M8 17h5" /></> },
  { href: "/app/quality", label: "AI marking quality", c: "var(--accent)", b: "var(--accent-soft)", icon: <><path d="M4 19h16" /><path d="M7 16V10M12 16V6M17 16v-4" /></> },
  { href: "/app/reports", label: "Individual reports", c: "var(--cR)", b: "var(--bR)", icon: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></> },
  { href: "/app/settings", label: "Settings and plan", c: "var(--good)", b: "var(--good-soft)", icon: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" /></> },
];

export function Shell({ children, signOut }: { children: React.ReactNode; signOut: () => Promise<void> }) {
  const path = usePathname();
  const { data, status } = useStore();
  const ws = data?.workspace;
  const initials = (data?.settings.teacher || data?.user.name || "T").replace(/^(mr|mrs|ms|dr|cik|puan|encik)\.?\s+/i, "").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <div className="app">
      <aside className="side">
        <div className="brand"><div className="logo">MM</div><div><b>MUET Marks</b><small>Teacher workspace</small></div></div>
        <div>
          <div className="navlabel">Workspace</div>
          <nav className="nav">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="navlink" aria-current={path === n.href ? "page" : undefined} style={{ ["--nc" as any]: n.c, ["--nb" as any]: n.b }}>
                <span className="ni"><svg viewBox="0 0 24 24">{n.icon}</svg></span>{n.label}
              </Link>
            ))}
          </nav>
        </div>
        {ws ? <div className="plan"><b>{ws.planName} plan</b>{ws.aiUsed} of {ws.aiMonthlyLimit} AI-marked scripts used this month</div> : null}
        <div className="who">
          <div className="avatar">{initials}</div>
          <div><span>{data?.settings.teacher || data?.user.name || ""}</span><small>{ws?.name || ""}</small>
            <form action={signOut}><button className="btn ghost" style={{ padding: "2px 0", boxShadow: "none", border: 0, fontSize: 12 }}>Sign out</button></form>
          </div>
        </div>
      </aside>
      <div className="main">
        <div className="topbar"><div className="crumbs">Workspace › <b>{NAV.find((n) => n.href === path)?.label || ""}</b></div>
          <div className={`savestate ${status.kind}`}><span className="dot" /><span>{status.text}</span></div></div>
        <main className="content">{data ? children : <div className="empty panel"><b>Loading your workspace…</b>Your classes and marks appear in a moment.</div>}</main>
      </div>
    </div>
  );
}
