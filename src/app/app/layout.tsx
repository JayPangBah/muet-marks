import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { StoreProvider } from "@/components/Store";
import { Shell } from "@/components/Shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!(session?.user as any)?.id) redirect("/login");
  return (
    <StoreProvider>
      <Shell signOut={async () => { "use server"; await signOut({ redirectTo: "/" }); }}>{children}</Shell>
    </StoreProvider>
  );
}
