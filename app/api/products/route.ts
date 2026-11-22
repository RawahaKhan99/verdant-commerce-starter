
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  try {
    const products = await prisma.product.findMany({
      where: {
        isArchived: false,
      },
      orderBy: { name: "asc" },
      include: {
        category: {
          select: {
            name: true,
            slug: true,
          },
        },
      },
    });

    // Convert database records into frontend-friendly objects.
    const normalizedProducts = products.map((product) => ({
      id: product.id,
      slug: product.slug,
      name: product.name,

      // Flatten the category relationship.
      category: product.category.name,
      categorySlug: product.category.slug,

      // Convert Prisma Decimal values into JavaScript numbers.
      price: Number(product.price),
      oldPrice:
        product.oldPrice !== null
          ? Number(product.oldPrice)
          : undefined,

      rating: product.rating,
      reviews: product.reviews,
      badge: product.badge ?? undefined,
      image: product.image,
      description: product.description,
      details: product.details,
      stockQuantity: product.stockQuantity,
    }));

    return NextResponse.json({
      products: normalizedProducts,
    });
  } catch (error) {
    console.error("Failed to fetch products:", error);

    return NextResponse.json(
      { error: "Unable to fetch products." },
      { status: 500 }
    );
  }
}
