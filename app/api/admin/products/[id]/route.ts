
import { NextRequest, NextResponse } from "next/server";
import { getAdminAccess, getAdminIdentity } from "@/lib/admin-auth";
import { isAdminMutationOriginAllowed } from "@/lib/admin-mutation-origin";
import { maxStockQuantity } from "@/lib/inventory";
import { prisma } from "@/lib/prisma";
import { stockMovement } from "@/lib/stock-movement";

export const runtime = "nodejs";

// UPDATE EXISTING PRODUCT
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isAdminMutationOriginAllowed(request)) {
    return NextResponse.json({ error: "Send product changes from the admin dashboard." }, { status: 403 });
  }

  const admin = await getAdminIdentity();
  if (admin.access !== "authorized") {
    return NextResponse.json(
      { error: "Unauthorized or inactive administrator." },
      { status: 403 }
    );
  }

  try {
    const { id } = await params;
    const body = await request.json();

    const name =
      typeof body.name === "string" ? body.name.trim() : "";

    const slug =
      typeof body.slug === "string" ? body.slug.trim() : "";

    const categoryId =
      typeof body.categoryId === "string" ? body.categoryId : "";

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

    const stockQuantity: unknown = body.stockQuantity;
    const expectedStockQuantity: unknown = body.expectedStockQuantity;

    const details = body.details;

    // Validate product information.
    if (
      !name ||
      name.length > 150 ||
      !slug ||
      slug.length > 180 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
      !categoryId ||
      !image ||
      !description ||
      description.length > 5000 ||
      !Number.isFinite(price) ||
      price <= 0 ||
      (oldPrice !== null &&
        (!Number.isFinite(oldPrice) || oldPrice < 0)) ||
      typeof stockQuantity !== "number" ||
      !Number.isInteger(stockQuantity) ||
      stockQuantity < 0 ||
      stockQuantity > maxStockQuantity ||
      typeof expectedStockQuantity !== "number" ||
      !Number.isInteger(expectedStockQuantity) ||
      expectedStockQuantity < 0 ||
      expectedStockQuantity > maxStockQuantity ||
      !Array.isArray(details) ||
      !details.every(
        (detail) =>
          typeof detail === "string" &&
          detail.trim().length > 0
      ) ||
      details.length > 50
    ) {
      return NextResponse.json(
        { error: "Invalid product information." },
        { status: 400 }
      );
    }

    // Verify category.
    const category = await prisma.category.findUnique({
      where: { id: categoryId },
    });

    if (!category) {
      return NextResponse.json(
        { error: "Selected category does not exist." },
        { status: 400 }
      );
    }

    const changesStock = stockQuantity !== expectedStockQuantity;
    const product = await prisma.$transaction(async (tx) => {
      const [updated] = await tx.product.updateManyAndReturn({
        // The guard establishes the actual previous count under the update's row lock.
        where: changesStock ? { id, stockQuantity: expectedStockQuantity } : { id },
        data: {
          name,
          slug,
          categoryId,
          price,
          oldPrice,
          badge: badge || null,
          image,
          description,
          details: details.map((detail: string) => detail.trim()),
          ...(changesStock ? { stockQuantity } : {}),
        },
      });
      if (updated && changesStock) {
        await tx.stockMovement.create({
          data: stockMovement(updated, expectedStockQuantity, "COUNT_CORRECTION", {
            adminId: admin.adminId,
            adminName: admin.adminName,
          }),
        });
      }
      return updated;
    }, { isolationLevel: "ReadCommitted" });
    if (!product) {
      const exists = await prisma.product.findUnique({ where: { id }, select: { id: true } });
      return exists
        ? NextResponse.json({ error: "Stock changed while this form was open. Reload before changing the quantity." }, { status: 409 })
        : NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    return NextResponse.json({
      message: "Product updated successfully.",
      product,
    });

  } catch (error) {
    console.error("Failed to update product.");

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error
    ) {
      if (error.code === "P2003") {
        return NextResponse.json(
          { error: "The selected category no longer exists. Select another category." },
          { status: 409 }
        );
      }

      if (error.code === "P2002") {
        return NextResponse.json(
          { error: "This product slug is already in use." },
          { status: 409 }
        );
      }

      if (error.code === "P2025") {
        return NextResponse.json(
          { error: "Product not found." },
          { status: 404 }
        );
      }
    }

    return NextResponse.json(
      { error: "Unable to update product." },
      { status: 500 }
    );
  }
}

// DELETE EXISTING PRODUCT
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if ((await getAdminAccess()) !== "authorized") {
    return NextResponse.json(
      { error: "Unauthorized or inactive administrator." },
      { status: 403 }
    );
  }

  try {
    const { id } = await params;

    // Check whether existing orders reference this product.
    const existingOrderItems = await prisma.orderItem.count({
      where: {
        productId: id,
      },
    });

    if (existingOrderItems > 0) {
      return NextResponse.json(
        {
          error:
            "This product is associated with existing orders and cannot be deleted.",
        },
        { status: 409 }
      );
    }

    await prisma.product.delete({
      where: {
        id,
      },
    });

    return NextResponse.json({
      message: "Product deleted successfully.",
    });

  } catch (error) {
    console.error("Failed to delete product:", error);

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error
    ) {
      if (error.code === "P2025") {
        return NextResponse.json(
          { error: "Product not found." },
          { status: 404 }
        );
      }

      if (error.code === "P2003" || error.code === "P2014") {
        return NextResponse.json(
          {
            error:
              "Product cannot be deleted because it is referenced by existing records.",
          },
          { status: 409 }
        );
      }
    }

    return NextResponse.json(
      { error: "Unable to delete product." },
      { status: 500 }
    );
  }
}
