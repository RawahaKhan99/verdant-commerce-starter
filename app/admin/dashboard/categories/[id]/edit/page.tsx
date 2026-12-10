import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isActiveAdmin } from "@/lib/admin-auth";
import { isValidCategoryId } from "@/lib/category-fields";
import { prisma } from "@/lib/prisma";
import CategoryForm from "../../category-form";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Edit Category" };

export const runtime = "nodejs";

export default async function EditCategoryPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isActiveAdmin())) {
    redirect("/admin/login");
  }

  const { id } = await params;
  if (!isValidCategoryId(id)) notFound();
  const category = await prisma.category.findUnique({
    where: { id },
    select: { id: true, name: true, slug: true },
  });

  if (!category) notFound();

  return (
    <main>

      <div className="mx-auto max-w-3xl px-6 py-10">
        <div className="mb-8">
          <Link
            href="/admin/dashboard/categories"
            className="text-sm font-medium text-green-800 hover:underline"
          >
            ← Back to Categories
          </Link>
          <h1 className="mt-5 text-2xl font-bold text-gray-800">Edit Category</h1>
        </div>

        <CategoryForm key={category.id} category={category} />
      </div>
    </main>
  );
}
