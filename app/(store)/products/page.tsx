
import { prisma } from "@/lib/prisma";
import ProductCatalogue from "./product-catalogue";
import type { Product } from "@/types/product";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "All Products" };

export const runtime = "nodejs";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string | string[]; categoryId?: string | string[] }>;
}) {
  const [productRecords, categoryRecords, query] = await Promise.all([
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
            products: { where: { isArchived: false } },
          },
        },
      },
    }),

    searchParams,
  ]);

  const products: (Product & { categoryId: string })[] = productRecords.map((product) => ({
    id: product.id,
    slug: product.slug,
    name: product.name,
    category: product.category.name,
    categoryId: product.categoryId,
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
    id: category.id,
    name: category.name,
    slug: category.slug,
    count: category._count.products,
  }));

  const selectedCategory = query.categoryId
    ? categories.find((item) => item.id === query.categoryId)
    : categories.find((item) => item.slug === query.category);
  const initialCategoryId = selectedCategory?.id ?? "";
  const categoryUnavailable = Boolean(query.categoryId || query.category) && !selectedCategory;

  return (
    <ProductCatalogue
      key={categoryUnavailable ? "unavailable:" : initialCategoryId}
      products={products}
      categories={categories}
      initialCategoryId={initialCategoryId}
      categoryUnavailable={categoryUnavailable}
    />
  );
}
