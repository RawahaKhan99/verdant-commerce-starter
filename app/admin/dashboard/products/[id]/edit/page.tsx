
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { redirect, notFound } from "next/navigation";
import EditProductForm from "./edit-product-form";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Edit Product" };

export const runtime = "nodejs";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // 1. Verify authentication.
  const session = await auth();

  if (!session?.user?.email) {
    redirect("/admin/login");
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
    redirect("/admin/login");
  }

  // 3. Retrieve product ID from URL.
  const { id } = await params;

  // 4. Fetch product and categories.
  const [product, categories] = await Promise.all([
    prisma.product.findUnique({
      where: { id },
    }),

    prisma.category.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
      },
    }),
  ]);

  // 5. Handle invalid product ID.
  if (!product) {
    notFound();
  }

  // 6. Convert Prisma Decimal values into numbers.
  const initialProduct = {
    id: product.id,
    name: product.name,
    slug: product.slug,
    categoryId: product.categoryId,
    price: Number(product.price),
    oldPrice:
      product.oldPrice !== null
        ? Number(product.oldPrice)
        : null,
    badge: product.badge ?? "",
    image: product.image,
    description: product.description,
    details: product.details,
    stockQuantity: product.stockQuantity,
  };

  return (
    <main className="min-h-screen bg-[#f4f7f2]">

      <header className="border-b bg-white px-6 py-5">
        <h1 className="text-xl font-bold text-green-800">
          Verdant Commerce
        </h1>

        <p className="text-sm text-gray-500">
          Edit Product
        </p>
      </header>

      <div className="mx-auto max-w-3xl px-6 py-10">

        <div className="mb-8">
          <a
            href="/admin/dashboard/products"
            className="text-sm font-medium text-green-800 hover:underline"
          >
            ← Back to Products
          </a>

          <h2 className="mt-5 text-2xl font-bold text-gray-800">
            Edit Product
          </h2>

          <p className="mt-2 text-sm text-gray-500">
            Update the information for {product.name}.
          </p>
        </div>

        <EditProductForm
          product={initialProduct}
          categories={categories}
        />

      </div>
    </main>
  );
}
