
import { isActiveAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import AddProductForm from "./add-product-form";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Add Product" };

export const runtime = "nodejs";

export default async function NewProductPage() {
  if (!(await isActiveAdmin())) {
    redirect("/admin/login");
  }

  const categories = await prisma.category.findMany({
    orderBy: {
      name: "asc",
    },
    select: {
      id: true,
      name: true,
    },
  });

  return (
    <main className="min-h-screen bg-[#f4f7f2]">

      <header className="border-b bg-white px-6 py-5">
        <h1 className="text-xl font-bold text-green-800">
          Verdant Commerce
        </h1>

        <p className="text-sm text-gray-500">
          Add New Product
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
            Add New Product
          </h2>

          <p className="mt-2 text-sm text-gray-500">
            Enter the information below to add a product
            to your store.
          </p>
        </div>

        <AddProductForm categories={categories} />

      </div>
    </main>
  );
}
