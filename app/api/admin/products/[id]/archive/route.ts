
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // 1. Verify administrator session.
  const session = await auth();

  if (!session?.user?.email) {
    return NextResponse.json(
      { error: "Unauthorized." },
      { status: 401 }
    );
  }

  // 2. Verify active administrator.
  const admin = await prisma.admin.findUnique({
    where: {
      email: session.user.email,
    },
    select: {
      isActive: true,
    },
  });

  if (!admin?.isActive) {
    return NextResponse.json(
      { error: "Administrator access denied." },
      { status: 403 }
    );
  }

  try {
    const { id } = await params;
    const body: unknown = await request.json();

    // 3. Validate the request body.
    if (
      typeof body !== "object" ||
      body === null ||
      !("isArchived" in body) ||
      typeof body.isArchived !== "boolean"
    ) {
      return NextResponse.json(
        { error: "isArchived must be a boolean." },
        { status: 400 }
      );
    }

    const isArchived = body.isArchived;

    // 4. Update the product.
    const product = await prisma.product.update({
      where: { id },
      data: { isArchived },
      select: {
        id: true,
        name: true,
        slug: true,
        isArchived: true,
      },
    });

    // 5. Invalidate relevant cached pages.
    revalidatePath("/products");
    revalidatePath(`/products/${product.slug}`);
    revalidatePath("/");
    revalidatePath("/admin/dashboard/products");

    return NextResponse.json({
      message: isArchived
        ? "Product archived successfully."
        : "Product restored successfully.",
      product,
    });

  } catch (error) {
    console.error("Archive/restore failed:", error);

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { error: "Product not found." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { error: "Unable to update product status." },
      { status: 500 }
    );
  }
}
