import ArchiveProductButton from "./archive-product-button";
import DeleteProductButton from "./delete-product-button";
import Link from "next/link";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { lowStockThreshold } from "@/lib/inventory";
import { redirect } from "next/navigation";
import { ArrowLeft, Plus, Pencil, Package } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Manage Products" };

export const runtime = "nodejs";

export default async function AdminProductsPage() {
  // 1. Verify authentication.
  const session = await auth();

  if (!session?.user?.email) {
    redirect("/admin/login");
  }

  // 2. Verify that the user is an active administrator.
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

  // 3. Fetch products from PostgreSQL.
  const products = await prisma.product.findMany({
    orderBy: {
      name: "asc",
    },
    include: {
      category: {
        select: {
          name: true,
        },
      },
    },
  });

  // 4. Calculate inventory statistics.
  const totalProducts = products.length;

  const outOfStock = products.filter(
    (product) => product.stockQuantity === 0
  ).length;

  const lowStock = products.filter(
    (product) =>
      product.stockQuantity > 0 &&
      product.stockQuantity <= lowStockThreshold
  ).length;

  return (
    <main className="min-h-screen bg-[#f4f7f2]">
      {/* Header */}
      <header className="border-b bg-white px-6 py-5">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-green-800">
              Verdant Commerce
            </h1>

            <p className="text-sm text-gray-500">
              Product Management
            </p>
          </div>

          <Link
            href="/admin/dashboard"
            className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
          >
            <ArrowLeft size={16} />
            Dashboard
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-6 py-10">
        {/* Page heading and Add Product button */}
        <section className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">
              Products
            </h2>

            <p className="mt-2 text-sm text-gray-500">
              View and manage your store products.
            </p>
          </div>

          <Link
            href="/admin/dashboard/products/new"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-green-800 px-5 py-3 text-sm font-semibold text-white transition hover:bg-green-900"
          >
            <Plus size={18} />
            Add New Product
          </Link>
        </section>

        {/* Overview cards */}
        <section className="mb-8 grid gap-5 sm:grid-cols-3">
          <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2 text-gray-500">
              <Package size={18} />
              <p className="text-sm font-medium">
                Total Products
              </p>
            </div>

            <p className="mt-4 text-3xl font-bold text-green-800">
              {totalProducts}
            </p>
          </div>

          <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
            <p className="text-sm font-medium text-gray-500">
              Low Stock Products
            </p>

            <p className="mt-4 text-3xl font-bold text-amber-600">
              {lowStock}
            </p>
          </div>

          <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
            <p className="text-sm font-medium text-gray-500">
              Out of Stock
            </p>

            <p className="mt-4 text-3xl font-bold text-red-600">
              {outOfStock}
            </p>
          </div>
        </section>

        {/* Products table */}
        <section className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="border-b border-gray-100 px-6 py-5">
            <h3 className="text-lg font-semibold text-gray-800">
              All Products
            </h3>

            <p className="mt-1 text-sm text-gray-500">
              Products currently stored in your database.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-6 py-4 font-semibold">
                    Product
                  </th>

                  <th className="px-6 py-4 font-semibold">
                    Category
                  </th>

                  <th className="px-6 py-4 font-semibold">
                    Price
                  </th>

                  <th className="px-6 py-4 font-semibold">
                    Stock
                  </th>

                  <th className="px-6 py-4 font-semibold">
                    Rating
                  </th>

                  <th className="px-6 py-4 font-semibold">
                    Status
                  </th>

                  <th className="px-6 py-4 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {products.map((product) => {
                  const isOutOfStock =
                    product.stockQuantity === 0;

                  const isLowStock =
                    product.stockQuantity > 0 &&
                    product.stockQuantity <= lowStockThreshold;

                  return (
                    <tr
                      key={product.id}
                      className="transition hover:bg-gray-50"
                    >
                      {/* Product information */}
                      <td className="px-6 py-4">
                        <p className="font-semibold text-gray-800">
                          {product.name}
                        </p>

                        <p className="mt-1 text-xs text-gray-400">
                          {product.slug}
                        </p>
                      </td>

                      {/* Category */}
                      <td className="px-6 py-4 text-gray-600">
                        {product.category.name}
                      </td>

                      {/* Price */}
                      <td className="px-6 py-4">
                        <p className="font-medium text-gray-800">
                          Rs.{" "}
                          {Number(product.price).toLocaleString(
                            "en-PK"
                          )}
                        </p>

                        {product.oldPrice !== null && (
                          <p className="mt-1 text-xs text-gray-400 line-through">
                            Rs.{" "}
                            {Number(
                              product.oldPrice
                            ).toLocaleString("en-PK")}
                          </p>
                        )}
                      </td>

                      {/* Stock status */}
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${
                            isOutOfStock
                              ? "bg-red-50 text-red-700"
                              : isLowStock
                              ? "bg-amber-50 text-amber-700"
                              : "bg-green-50 text-green-700"
                          }`}
                        >
                          {isOutOfStock
                            ? "Out of Stock"
                            : isLowStock
                            ? `Low Stock (${product.stockQuantity})`
                            : `${product.stockQuantity} Available`}
                        </span>
                      </td>

                      {/* Rating */}
                      <td className="px-6 py-4 text-gray-600">
                        {product.rating.toFixed(1)}{" "}
                        <span className="text-gray-400">
                          ({product.reviews})
                        </span>
                      </td>

                      {/* Status */}
                      <td className="px-6 py-4">
                        {product.isArchived ? (
                          <span className="inline-flex rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600">
                            Archived
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
                            Active
                          </span>
                        )}
                      </td>
                      
                      
                      {/* Actions */}
                      <td className="px-6 py-4">
                        <div className="flex flex-wrap items-center justify-end gap-2">

                          {/* Edit */}
                          <Link
                            href={`/admin/dashboard/products/${product.id}/edit`}
                            className="inline-flex items-center gap-2 rounded-lg border border-green-200 px-3 py-2 text-xs font-semibold text-green-800 transition hover:bg-green-50"
                          >
                            <Pencil size={14} />
                            Edit
                          </Link>

                          <Link
                            href={`/admin/inventory/${encodeURIComponent(product.id)}/history`}
                            prefetch={false}
                            aria-label={`Stock history for ${product.name}`}
                            className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                          >
                            History
                          </Link>

                          {/* Archive or Restore */}
                          <ArchiveProductButton
                            productId={product.id}
                            productName={product.name}
                            isArchived={product.isArchived}
                          />

                          {/* Permanent Delete */}
                          <DeleteProductButton
                            productId={product.id}
                            productName={product.name}
                          />

                        </div>
                      </td>


                    </tr>
                  );
                })}

                {/* Empty database state */}
                {products.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-6 py-14 text-center"
                    >
                      <Package
                        size={36}
                        className="mx-auto mb-3 text-gray-300"
                      />

                      <p className="font-medium text-gray-700">
                        No products found
                      </p>

                      <p className="mt-2 text-sm text-gray-500">
                        Start by adding your first product.
                      </p>

                      <Link
                        href="/admin/dashboard/products/new"
                        className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-green-800 hover:underline"
                      >
                        <Plus size={16} />
                        Add Product
                      </Link>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
