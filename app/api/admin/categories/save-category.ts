import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { Prisma } from "@/app/generated/prisma/client";
import { getAdminAccess } from "@/lib/admin-auth";
import {
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_SLUG_MAX_LENGTH,
  CATEGORY_SLUG_PATTERN,
  isValidCategoryId,
} from "@/lib/category-fields";
import { prisma } from "@/lib/prisma";

const validSlug = new RegExp(`^${CATEGORY_SLUG_PATTERN}$`);
const categoryFields = { id: true, name: true, slug: true } as const;

export async function saveCategory(request: Request, id?: string) {
  const action = id === undefined ? "create" : "update";

  try {
    const access = await getAdminAccess();

    if (access === "unauthenticated") {
      return NextResponse.json(
        { error: id === undefined ? "Sign in to create a category." : "Sign in to edit a category." },
        { status: 401 },
      );
    }

    if (access === "forbidden") {
      return NextResponse.json(
        { error: "An active administrator account is required." },
        { status: 403 },
      );
    }

    if (id !== undefined && !isValidCategoryId(id)) {
      return NextResponse.json({ error: "Invalid category ID." }, { status: 400 });
    }

    const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (contentType !== "application/json") {
      return NextResponse.json({ error: "Send category details as JSON." }, { status: 415 });
    }

    const body: unknown = await request.json().catch(() => null);
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return NextResponse.json({ error: "Enter a category name and slug." }, { status: 400 });
    }

    const name = "name" in body && typeof body.name === "string" ? body.name.trim() : "";
    const slug = "slug" in body && typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";

    if (!name || name.length > CATEGORY_NAME_MAX_LENGTH || /[\u0000-\u001f\u007f]/.test(name)) {
      return NextResponse.json(
        { error: `Enter a single-line category name of 1 to ${CATEGORY_NAME_MAX_LENGTH} characters.` },
        { status: 400 },
      );
    }

    if (slug.length > CATEGORY_SLUG_MAX_LENGTH || !validSlug.test(slug)) {
      return NextResponse.json(
        { error: `Enter a slug up to ${CATEGORY_SLUG_MAX_LENGTH} characters using letters, numbers, and single hyphens between words.` },
        { status: 400 },
      );
    }

    // Prisma uses ILIKE for insensitive equality. Treat wildcard characters literally.
    const nameForLookup = name.replace(/[\\%_]/g, "\\$&");
    // Serialize the name check and write so case variants cannot race.
    const category = await prisma.$transaction(async (tx) => {
      const current = id === undefined ? null : await tx.category.findUniqueOrThrow({
        where: { id },
        select: categoryFields,
      });

      if (current?.name !== name) {
        const existing = await tx.category.findFirst({
          where: {
            ...(current && { id: { not: current.id } }),
            name: { equals: nameForLookup, mode: "insensitive" },
          },
          select: { id: true },
        });

        if (existing) return null;
      }

      if (current) {
        if (current.name === name && current.slug === slug) return current;

        return tx.category.update({
          where: { id: current.id },
          data: { name, slug },
          select: categoryFields,
        });
      }

      return tx.category.create({
        data: { name, slug },
        select: categoryFields,
      });
    }, { isolationLevel: "Serializable" });

    if (!category) {
      return NextResponse.json(
        { error: "A category with this name already exists." },
        { status: 409 },
      );
    }

    revalidatePath("/products");

    return NextResponse.json({ category }, { status: id === undefined ? 201 : 200 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025" && id !== undefined) {
        return NextResponse.json({ error: "This category no longer exists." }, { status: 404 });
      }

      if (error.code === "P2002") {
        return NextResponse.json(
          { error: "A category with this name or slug already exists." },
          { status: 409 },
        );
      }

      if (error.code === "P2034") {
        return NextResponse.json(
          { error: "Another category change is in progress. Please try again." },
          { status: 409 },
        );
      }
    }

    console.error(`Failed to ${action} category.`);
    return NextResponse.json({ error: `Unable to ${action} the category. Please try again.` }, { status: 500 });
  }
}
