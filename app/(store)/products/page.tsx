
import { prisma } from "@/lib/prisma";
import ProductCatalogue from "./product-catalogue";
import type { Product } from "@/types/product";

export const runtime = "nodejs";

export default async function ProductsPage() {
  const [productRecords, categoryRecords] = await Promise.all([
    prisma.product.findMany({
      where: {
        isArchived: false,
      },
      include: {
        category: {
          select: {
            name: true,
            slug: true,
          },
        },
      },
      orderBy: {
        name: "asc",
      },
    }),

    prisma.category.findMany({
      orderBy: {
        name: "asc",
      },
      include: {
        _count: {
          select: {
            products: true,
          },
        },
      },
    }),
  ]);

  const products: Product[] = productRecords.map((product) => ({
    id: product.id,
    slug: product.slug,
    name: product.name,
    category: product.category.name,
    categorySlug: product.category.slug,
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
    createdAt: product.createdAt.toISOString(),
  }));

  const categories = categoryRecords.map((category) => ({
    name: category.name,
    slug: category.slug,
    count: category._count.products,
  }));

  return (
    <ProductCatalogue
      products={products}
      categories={categories}
    />
  );
}
