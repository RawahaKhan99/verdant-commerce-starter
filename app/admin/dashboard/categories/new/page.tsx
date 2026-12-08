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
    <main className="min-h-screen bg-[#f4f7f2]">
      <header className="border-b bg-white px-6 py-5">
        <h1 className="text-xl font-bold text-green-800">Verdant Commerce</h1>
        <p className="text-sm text-gray-500">Category Management</p>
      </header>

      <div className="mx-auto max-w-3xl px-6 py-10">
        <div className="mb-8">
          <Link
            href="/admin/dashboard/categories"
            className="text-sm font-medium text-green-800 hover:underline"
          >
            ← Back to Categories
          </Link>
          <h2 className="mt-5 text-2xl font-bold text-gray-800">Create Category</h2>
        </div>

        <CategoryForm />
      </div>
    </main>
  );
}
