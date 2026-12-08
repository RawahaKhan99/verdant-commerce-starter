
import { NextRequest, NextResponse } from "next/server";
import { getAdminIdentity } from "@/lib/admin-auth";
import { isAdminMutationOriginAllowed } from "@/lib/admin-mutation-origin";
import { maxStockQuantity } from "@/lib/inventory";
import { prisma } from "@/lib/prisma";
import { stockMovement } from "@/lib/stock-movement";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!isAdminMutationOriginAllowed(request)) {
    return NextResponse.json({ error: "Send product changes from the admin dashboard." }, { status: 403 });
  }

  try {
    const admin = await getAdminIdentity();
    if (admin.access !== "authorized") {
      return NextResponse.json(
        { error: "An active administrator account is required." },
        { status: admin.access === "unauthenticated" ? 401 : 403 }
      );
    }

    // 2. Receive submitted product information.
    const body = await request.json();

    const name =
      typeof body.name === "string" ? body.name.trim() : "";

    const slug =
      typeof body.slug === "string" ? body.slug.trim() : "";

    const categoryId =
      typeof body.categoryId === "string"
        ? body.categoryId
        : "";

    const image =
      typeof body.image === "string" ? body.image.trim() : "";

    const description =
      typeof body.description === "string"
        ? body.description.trim()
        : "";

    const badge =
      typeof body.badge === "string" ? body.badge.trim() : "";

    const price = Number(body.price);

    const oldPrice =
      body.oldPrice === null || body.oldPrice === ""
        ? null
        : Number(body.oldPrice);

    const stockQuantity = Number(body.stockQuantity);

    const details = Array.isArray(body.details)
      ? body.details
      : [];

    // 3. Validate required information.
    if (
      !name ||
      !slug ||
      !categoryId ||
      !image ||
      !description ||
      !Number.isFinite(price) ||
      price <= 0 ||
      (oldPrice !== null &&
        (!Number.isFinite(oldPrice) || oldPrice < 0)) ||
      !Number.isInteger(stockQuantity) ||
      stockQuantity < 0 ||
      stockQuantity > maxStockQuantity ||
      !Array.isArray(details) ||
      !details.every(
        (detail) => typeof detail === "string" && detail.trim()
      ) ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
    ) {
      return NextResponse.json(
        { error: "Please provide valid product information." },
        { status: 400 }
      );
    }

    // 4. Verify that the selected category exists.
    const category = await prisma.category.findUnique({
      where: { id: categoryId },
    });

    if (!category) {
      return NextResponse.json(
        { error: "Selected category does not exist." },
        { status: 400 }
      );
    }

    // 5. Create the product in PostgreSQL.
    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          name,
          slug,
          categoryId,
          price,
          oldPrice,
          rating: 0,
          reviews: 0,
          badge: badge || null,
          image,
          description,
          details: details.map((detail: string) => detail.trim()),
          stockQuantity,
        },
      });
      if (created.stockQuantity > 0) {
        await tx.stockMovement.create({
          data: stockMovement(created, 0, "OPENING_STOCK", { adminId: admin.adminId, adminName: admin.adminName }),
        });
      }
      return created;
    });

    return NextResponse.json(
      {
        message: "Product created successfully.",
        product,
      },
      { status: 201 }
    );

  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2003") {
      return NextResponse.json(
        { error: "The selected category no longer exists. Select another category." },
        { status: 409 }
      );
    }
    console.error("Failed to create product:", error);

    // Handle duplicate unique fields, such as an existing slug.
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "A product with this slug already exists." },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: "Unable to create product." },
      { status: 500 }
    );
  }
}
