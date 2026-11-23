import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function getAdminAccess(): Promise<
  "unauthenticated" | "forbidden" | "authorized"
> {
  const session = await auth();
  const email = session?.user?.email;

  if (!email) return "unauthenticated";

  const admin = await prisma.admin.findUnique({
    where: { email },
    select: { isActive: true },
  });

  return admin?.isActive ? "authorized" : "forbidden";
}

export async function isActiveAdmin(): Promise<boolean> {
  return (await getAdminAccess()) === "authorized";
}
