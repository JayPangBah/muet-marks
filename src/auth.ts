import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

export const demoEnabled = () => process.env.AUTH_DEMO === "1" && process.env.NODE_ENV !== "production";

// On the live site the database is only used once DATABASE_URL is set, so the
// landing page still loads while the site is being set up.
const dbReady = () => !!process.env.DATABASE_URL || process.env.NODE_ENV !== "production";

export const { handlers, auth, signIn, signOut } = NextAuth(async () => {
  const db = dbReady() ? await getDb() : null;
  const providers: any[] = [];
  if (db && process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) providers.push(Google);
  if (demoEnabled() && db) {
    providers.push(
      Credentials({
        id: "demo",
        name: "Demo",
        credentials: { name: { label: "Name" } },
        async authorize(creds) {
          const name = String(creds?.name || "Demo Teacher").slice(0, 80);
          const email = `demo+${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}@muetmarks.local`;
          const found = await db!.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
          if (found[0]) return found[0];
          const [u] = await db!.insert(schema.users).values({ name, email }).returning();
          return u;
        },
      }),
    );
  }
  return {
    adapter: db ? DrizzleAdapter(db, {
      usersTable: schema.users,
      accountsTable: schema.accounts,
      sessionsTable: schema.sessions,
      verificationTokensTable: schema.verificationTokens,
    }) : undefined,
    session: { strategy: "jwt" },
    providers,
    pages: { signIn: "/login" },
    trustHost: true,
    callbacks: {
      jwt({ token, user }) {
        if (user?.id) token.uid = user.id;
        return token;
      },
      session({ session, token }) {
        if (session.user && token.uid) (session.user as any).id = token.uid;
        return session;
      },
    },
  };
});
