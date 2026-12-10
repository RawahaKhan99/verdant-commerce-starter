import type { Metadata } from "next";
import { redirect } from "next/navigation";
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
    <main>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <h1 className="mb-5 text-2xl font-bold text-gray-800">Inventory</h1>
        {products
          ? <InventoryTable products={products} />
          : <p role="alert" className="rounded-xl border bg-white p-5 text-red-800">Unable to load inventory. Reload the page to try again.</p>}
      </div>
    </main>
  );
}
