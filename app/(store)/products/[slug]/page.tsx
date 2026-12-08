
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { formatPrice } from "@/lib/format-price";
import { ProductDetailActions } from "@/components/product-detail-actions";
import { ArrowLeft, Package, Star } from "lucide-react";
import type { Product } from "@/types/product";
import type { Metadata } from "next";
import { cache } from "react";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
};

// Share the active product lookup between metadata and rendering for this request.
const findProduct = cache((slug: string) =>
  prisma.product.findFirst({
    where: {
      slug,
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
  })
);

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const product = await findProduct((await params).slug);
  return { title: product?.name ?? "Product Unavailable" };
}

export default async function ProductDetailPage({ params }: PageProps) {
  const record = await findProduct((await params).slug);

  // Returns Next.js 404 for missing or archived products.
  if (!record) {
    notFound();
  }

  // Convert Prisma data to our frontend Product type.
  const product: Product = {
    id: record.id,
    slug: record.slug,
    name: record.name,
    category: record.category.name,
    categorySlug: record.category.slug,
    price: Number(record.price),
    oldPrice:
      record.oldPrice !== null
        ? Number(record.oldPrice)
        : undefined,
    rating: record.rating,
    reviews: record.reviews,
    badge: record.badge ?? undefined,
    image: record.image,
    description: record.description,
    details: record.details,
    stockQuantity: record.stockQuantity,
  };

  const inStock = product.stockQuantity > 0;
  const categoryQuery = new URLSearchParams({
    category: record.category.slug,
    categoryId: record.categoryId,
  });

  return (
    <main className="min-h-screen bg-[#f8faf7]">
      <div className="mx-auto max-w-7xl px-6 py-10">

        {/* Back navigation */}
        <Link
          href="/products"
          className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-green-800 hover:underline"
        >
          <ArrowLeft size={16} />
          Back to Products
        </Link>

        <section className="grid gap-10 lg:grid-cols-2">

          {/* Product Image */}
          <div className="relative aspect-square overflow-hidden rounded-2xl border border-gray-100 bg-white">
            <Image
              src={product.image}
              alt={product.name}
              fill
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
              unoptimized
              priority
            />

            {product.badge && (
              <span className="absolute left-5 top-5 rounded-full bg-green-800 px-4 py-2 text-xs font-semibold text-white">
                {product.badge}
              </span>
            )}
          </div>

          {/* Product Information */}
          <div className="flex flex-col justify-center">

            <Link
              href={`/products?${categoryQuery.toString()}`}
              className="text-sm font-semibold uppercase tracking-wider text-green-700"
            >
              {product.category}
            </Link>

            <h1 className="mt-3 text-3xl font-bold text-gray-900 sm:text-4xl">
              {product.name}
            </h1>

            {/* Ratings */}
            <div className="mt-5 flex items-center gap-2">
              <Star
                size={18}
                className="fill-amber-400 text-amber-400"
              />

              <span className="text-sm font-semibold text-gray-800">
                {product.rating.toFixed(1)}
              </span>

              <span className="text-sm text-gray-500">
                ({product.reviews} reviews)
              </span>
            </div>

            {/* Pricing */}
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <span className="text-3xl font-bold text-green-800">
                {formatPrice(product.price)}
              </span>

              {product.oldPrice !== undefined &&
                product.oldPrice > product.price && (
                  <span className="text-lg text-gray-400 line-through">
                    {formatPrice(product.oldPrice)}
                  </span>
                )}
            </div>

            {/* Stock availability */}
            <div className="mt-5 flex items-center gap-2">
              <Package
                size={18}
                className={
                  inStock ? "text-green-700" : "text-red-600"
                }
              />

              <span
                className={`text-sm font-semibold ${
                  inStock
                    ? "text-green-700"
                    : "text-red-600"
                }`}
              >
                {inStock
                  ? `${product.stockQuantity} available`
                  : "Out of Stock"}
              </span>
            </div>

            {/* Description */}
            <p className="mt-7 text-sm leading-7 text-gray-600">
              {product.description}
            </p>

            {/* Existing cart component */}
            <div className="mt-8">
              {inStock ? (
                <ProductDetailActions product={product} />
              ) : (
                <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
                  This product is currently unavailable.
                </p>
              )}
            </div>

            {/* Product Details */}
            {product.details.length > 0 && (
              <section className="mt-10 border-t border-gray-200 pt-7">
                <h2 className="text-lg font-semibold text-gray-900">
                  Product Details
                </h2>

                <ul className="mt-4 list-inside list-disc space-y-2 text-sm text-gray-600">
                  {product.details.map((detail, index) => (
                    <li key={index}>{detail}</li>
                  ))}
                </ul>
              </section>
            )}

          </div>
        </section>
      </div>
    </main>
  );
}
