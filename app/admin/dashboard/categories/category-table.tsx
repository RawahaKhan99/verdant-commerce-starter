"use client";

import Link from "next/link";
import { useState } from "react";
import DeleteCategoryButton from "./delete-category-button";

export default function CategoryTable({
  categories,
}: {
  categories: { id: string; name: string; slug: string; _count: { products: number } }[];
}) {
  const [notice, setNotice] = useState("");

  return (
    <>
      <p
        role="status"
        className={notice ? "mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800" : "sr-only"}
      >
        {notice}
      </p>
      <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
        {categories.length === 0 ? (
          <p className="px-6 py-8 text-center text-sm text-gray-500">No categories found.</p>
        ) : (
          <table className="w-full text-left text-sm" aria-labelledby="categories-heading">
            <thead className="border-b bg-gray-50 text-gray-600">
              <tr>
                <th scope="col" className="px-6 py-4 font-semibold">Name</th>
                <th scope="col" className="px-6 py-4 font-semibold">Slug</th>
                <th scope="col" className="px-6 py-4 text-right font-semibold">Products</th>
                <th scope="col" className="px-6 py-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {categories.map((category) => (
                <tr key={category.id} className="transition hover:bg-gray-50">
                  <th scope="row" className="px-6 py-4 font-semibold text-gray-800">{category.name}</th>
                  <td className="px-6 py-4 text-gray-600">{category.slug}</td>
                  <td className="px-6 py-4 text-right tabular-nums text-gray-700">{category._count.products}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-end gap-3">
                      <Link
                        href={`/admin/dashboard/categories/${encodeURIComponent(category.id)}/edit`}
                        aria-label={`Edit ${category.name}`}
                        className="font-medium text-green-800 hover:underline"
                      >
                        Edit
                      </Link>
                      <DeleteCategoryButton
                        categoryId={category.id}
                        categoryName={category.name}
                        hasProducts={category._count.products > 0}
                        onRemoved={setNotice}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
