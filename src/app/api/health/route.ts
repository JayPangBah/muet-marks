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
  } catch {
    return Response.json({ ok: false, db: "down" }, { status: 503 });
  }
}
