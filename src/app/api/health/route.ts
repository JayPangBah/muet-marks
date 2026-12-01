import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** For an uptime monitor: 200 when the app and the database answer, 503 otherwise. */
export async function GET() {
  const t = Date.now();
  try {
    const db = await getDb();
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, db: "up", ms: Date.now() - t });
  } catch (e: any) {
    // Log the reason (never the connection string) so problems show in the host's function logs.
    const reason = String(e?.code || e?.message || e).replace(/postgres(ql)?:\/\/[^\s"']+/gi, "[database url]").slice(0, 300);
    console.error("health: database unreachable:", reason);
    return Response.json({ ok: false, db: "down", reason: e?.code || (process.env.DATABASE_URL ? "connect_failed" : "no_database_url") }, { status: 503 });
  }
}
