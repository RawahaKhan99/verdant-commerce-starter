import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function getAdminIdentity(): Promise<
  { access: "unauthenticated" | "forbidden" } | { access: "authorized"; adminId: string; adminName: string }
> {
  const session = await auth();
  const email = session?.user?.email;

  if (!email) return { access: "unauthenticated" };

  const admin = await prisma.admin.findUnique({
    where: { email },
    select: { id: true, name: true, isActive: true },
  });

  return admin?.isActive
    ? { access: "authorized", adminId: admin.id, adminName: admin.name }
    : { access: "forbidden" };
}

export async function getAdminAccess() {
  return (await getAdminIdentity()).access;
}

export async function isActiveAdmin(): Promise<boolean> {
  return (await getAdminAccess()) === "authorized";
}
