import Link from "next/link";
import { redirect } from "next/navigation";
import { isActiveAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import CategoryTable from "./category-table";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Manage Categories" };

export const runtime = "nodejs";

export default async function AdminCategoriesPage() {
  if (!(await isActiveAdmin())) {
    redirect("/admin/login");
  }

  const categories = await prisma.category
    .findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        _count: { select: { products: true } },
      },
    })
    .catch(() => {
      console.error("Failed to load admin categories.");
      return null;
    });

  return (
    <main>

      <section className="mx-auto max-w-7xl px-6 py-10" aria-labelledby="categories-heading">
        <div className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 id="categories-heading" className="text-2xl font-bold text-gray-800">
              Categories
            </h1>
            <p className="mt-2 text-sm text-gray-500">
              Only empty categories can be deleted. Product counts include archived products.
            </p>
          </div>

          <Link
            href="/admin/dashboard/categories/new"
            className="rounded-lg bg-green-800 px-5 py-3 text-sm font-semibold text-white transition hover:bg-green-900"
          >
            Create Category
          </Link>
        </div>

        {categories === null ? (
          <p role="alert" className="rounded-xl border border-gray-100 bg-white px-6 py-8 text-center text-sm text-red-700 shadow-sm">
            Unable to load categories. Please reload the page to try again.
          </p>
        ) : (
          <CategoryTable categories={categories} />
        )}
      </section>
    </main>
  );
}
