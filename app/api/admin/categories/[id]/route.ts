import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { Prisma } from "@/app/generated/prisma/client";
import { getAdminAccess } from "@/lib/admin-auth";
import { isValidCategoryId } from "@/lib/category-fields";
import { prisma } from "@/lib/prisma";
import { saveCategory } from "../save-category";

export const runtime = "nodejs";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return saveCategory(request, id);
}

const categoryInUse = "This category is still assigned to products, including any archived products. Only empty categories can be deleted.";
const categoryMissing = "This category no longer exists.";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await getAdminAccess();
    if (access === "unauthenticated") {
      return NextResponse.json({ error: "Sign in to delete a category." }, { status: 401 });
    }
    if (access === "forbidden") {
      return NextResponse.json({ error: "An active administrator account is required." }, { status: 403 });
    }

    const { id } = await params;
    if (!isValidCategoryId(id)) {
      return NextResponse.json({ error: "Invalid category ID." }, { status: 400 });
    }

    const category = await prisma.category.findUnique({
      where: { id },
      select: { _count: { select: { products: true } } },
    });
    if (!category) {
      return NextResponse.json({ error: categoryMissing }, { status: 404 });
    }
    if (category._count.products > 0) {
      return NextResponse.json({ error: categoryInUse }, { status: 409 });
    }

    // The restrictive foreign key also catches references added after the count.
    await prisma.category.delete({ where: { id }, select: { id: true } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return NextResponse.json({ error: categoryMissing }, { status: 404 });
      }
      if (error.code === "P2003" || error.code === "P2014") {
        return NextResponse.json({ error: categoryInUse }, { status: 409 });
      }
    }

    console.error("Failed to delete category.");
    return NextResponse.json({ error: "Unable to delete the category. Please try again." }, { status: 500 });
  }

  revalidatePath("/products");
  return NextResponse.json({ message: "Category deleted successfully." });
}
