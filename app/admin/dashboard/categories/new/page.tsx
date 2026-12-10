import Link from "next/link";
import { redirect } from "next/navigation";
import { isActiveAdmin } from "@/lib/admin-auth";
import CategoryForm from "../category-form";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Add Category" };

export const runtime = "nodejs";

export default async function NewCategoryPage() {
  if (!(await isActiveAdmin())) {
    redirect("/admin/login");
  }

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
          <h1 className="mt-5 text-2xl font-bold text-gray-800">Create Category</h1>
        </div>

        <CategoryForm />
      </div>
    </main>
  );
}
