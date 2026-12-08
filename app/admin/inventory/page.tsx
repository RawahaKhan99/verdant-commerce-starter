import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { isActiveAdmin } from "@/lib/admin-auth";
import type { InventoryProduct } from "@/lib/inventory";
import { prisma } from "@/lib/prisma";
import InventoryTable from "./inventory-table";

export const metadata: Metadata = { title: "Inventory" };
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function InventoryPage() {
  if (!(await isActiveAdmin())) redirect("/admin/login");

  // PostgreSQL changes xmin when any writer replaces the row, even if the count returns to its old value.
  const products = await prisma.$queryRaw<InventoryProduct[]>`
    SELECT p.id, p.name, c.name AS category, p."stockQuantity", p.xmin::text AS version
    FROM "Product" p
    JOIN "Category" c ON c.id = p."categoryId"
    WHERE NOT p."isArchived"
    ORDER BY p.name, p.id
  `.catch(() => {
    console.error("Failed to load admin inventory.");
    return null;
  });

  return (
    <main className="min-h-screen bg-[#f4f7f2]">
      <header className="border-b bg-white px-4 py-5 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <p className="text-xl font-bold text-green-800">Verdant Commerce</p>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium hover:bg-gray-50 focus-visible:outline-green-800">
            <ArrowLeft size={16} aria-hidden="true" /> Dashboard
          </Link>
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <h1 className="mb-5 text-2xl font-bold text-gray-800">Inventory</h1>
        {products
          ? <InventoryTable products={products} />
          : <p role="alert" className="rounded-xl border bg-white p-5 text-red-800">Unable to load inventory. Reload the page to try again.</p>}
      </div>
    </main>
  );
}
