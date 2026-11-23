import Link from "next/link";

export default function CategoryNotFound() {
  return (
    <main className="min-h-screen bg-[#f4f7f2] px-6 py-10">
      <div className="mx-auto max-w-3xl rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-gray-800">Category not found</h1>
        <Link
          href="/admin/dashboard/categories"
          className="mt-4 inline-block text-sm font-medium text-green-800 hover:underline"
        >
          ← Back to Categories
        </Link>
      </div>
    </main>
  );
}
