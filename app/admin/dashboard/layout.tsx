import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import AdminShell from "../admin-shell";

export default async function AuthenticatedAdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user?.email) redirect("/admin/login");

  async function signOutAdmin() {
    "use server";
    await signOut({ redirectTo: "/admin/login" });
  }

  return <AdminShell adminName={session.user.name || "Administrator"} signOutAction={signOutAdmin}>{children}</AdminShell>;
}
