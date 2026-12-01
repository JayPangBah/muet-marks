import { redirect } from "next/navigation";
import { auth, signIn, demoEnabled } from "@/auth";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await auth();
  if ((session?.user as any)?.id) redirect("/app");
  const { error } = await searchParams;
  const dbSet = !!process.env.DATABASE_URL || process.env.NODE_ENV !== "production";
  const google = dbSet && !!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
  return (
    <div className="login-box">
      <div className="card" style={{ padding: 28, gap: 14 }}>
        <div className="brand"><div className="logo">MM</div><div><b>MUET Marks</b><small>Teacher sign-in</small></div></div>
        <p className="muted" style={{ margin: 0 }}>Sign in with your school or personal Google account. Your classes and marks are private to your workspace.</p>
        {error ? <p className="err">Sign-in did not work. Please try again.</p> : null}
        {google ? (
          <form action={async () => { "use server"; await signIn("google", { redirectTo: "/app" }); }}>
            <button className="btn primary" style={{ width: "100%", justifyContent: "center" }}>Sign in with Google</button>
          </form>
        ) : <p className="banner" style={{ margin: 0 }}>Sign-in opens soon. The site is still being set up{dbSet ? " (Google sign-in keys)" : " (database and Google sign-in keys)"}.</p>}
        {demoEnabled() ? (
          <form action={async (fd: FormData) => { "use server"; await signIn("demo", { name: String(fd.get("name") || "Demo Teacher"), redirectTo: "/app" }); }} className="stack" style={{ gap: 8 }}>
            <label className="fld">Or try the demo (local testing only)<input className="inp" name="name" id="demo-name" defaultValue="Demo Teacher" /></label>
            <button className="btn" id="demo-login">Try the demo</button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
