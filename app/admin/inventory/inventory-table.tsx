"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { maxStockQuantity, stockStatus, type InventoryCount, type InventoryProduct } from "@/lib/inventory";

const filters = ["All", "Low stock", "Out of stock"] as const;
const statusStyles = {
  "Out of stock": "bg-red-50 text-red-800",
  "Low stock": "bg-amber-50 text-amber-900",
  "In stock": "bg-green-50 text-green-800",
};
const button = "rounded-lg border px-3 py-2 text-sm font-semibold focus-visible:outline-green-800 disabled:opacity-50";
const number = (quantity: number) => quantity.toLocaleString("en-PK");
type StockAction = "restock" | "correct";

export default function InventoryTable({ products }: { products: InventoryProduct[] }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const [selected, setSelected] = useState<{ product: InventoryProduct; action: StockAction }>();
  const [saving, setSaving] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const visible = products.filter(product => filter === "All" || stockStatus(product.stockQuantity) === filter);

  useEffect(() => {
    if (selected && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [selected]);

  function open(product: InventoryProduct, action: StockAction) {
    setSelected({ product, action });
    setError("");
    setNotice("");
    setNeedsReload(false);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || submitting.current || refreshing || needsReload) return;
    const { product, action } = selected;
    const input = new FormData(event.currentTarget).get("quantity");
    const quantity = typeof input === "string" && input.trim() ? Number(input) : NaN;
    if (!Number.isInteger(quantity) || quantity < (action === "restock" ? 1 : 0) || quantity > maxStockQuantity) {
      setError("Enter a valid whole number.");
      return;
    }

    submitting.current = true;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/inventory/${encodeURIComponent(product.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, quantity, version: action === "correct" ? product.version : undefined }),
      });
      const result: { error?: string; current?: InventoryCount; stockQuantity?: number } = await response.json();
      if (!response.ok || result.stockQuantity === undefined) {
        if (result.current) setSelected({ action, product: { ...product, ...result.current } });
        if (response.status === 404 || response.status === 409) startRefresh(() => router.refresh());
        setError(result.error ?? "Unable to update stock.");
        return;
      }
      setNotice(`${product.name} now has ${number(result.stockQuantity)} units in stock.`);
      dialog.current?.close();
      startRefresh(() => router.refresh());
    } catch {
      setNeedsReload(true);
      setError("Unable to confirm the stock change. Review inventory before trying again.");
      startRefresh(() => router.refresh());
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <section className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6" aria-label="Active product inventory">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Stock filter">
        {filters.map(option => (
          <button key={option} type="button" aria-pressed={filter === option} onClick={() => setFilter(option)}
            className={`${button} ${filter === option ? "border-green-800 bg-green-800 text-white" : "bg-white text-gray-800 hover:bg-gray-50"}`}>
            {option}
          </button>
        ))}
      </div>
      <p role="status" className={notice ? "mt-4 text-sm font-medium text-green-800" : "sr-only"}>{notice}</p>
      {visible.length === 0 ? (
        <p className="mt-5 rounded-lg bg-gray-50 p-4 text-sm text-gray-600">
          {filter === "All" ? "There are no active products." : "No active products match this stock filter."}
        </p>
      ) : (
        <div className="mt-5 overflow-x-auto focus-visible:outline-green-800" role="region" aria-label="Inventory table" tabIndex={0}>
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-gray-700">
              <tr>{["Product", "Category", "Quantity", "Status", "Actions"].map(title => (
                <th className="px-3 py-3 font-semibold" key={title} scope="col">{title}</th>
              ))}</tr>
            </thead>
            <tbody className="divide-y">
              {visible.map(product => {
                const status = stockStatus(product.stockQuantity);
                return (
                  <tr key={product.id}>
                    <th className="px-3 py-3 font-medium" scope="row">{product.name}</th>
                    <td className="px-3 py-3">{product.category}</td>
                    <td className="px-3 py-3 tabular-nums">{number(product.stockQuantity)}</td>
                    <td className="px-3 py-3"><span className={`whitespace-nowrap rounded-full px-2.5 py-1 font-medium ${statusStyles[status]}`}>{status}</span></td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-2">
                        <button type="button" aria-label={`Restock ${product.name}`} className={button}
                          disabled={refreshing} onClick={() => open(product, "restock")}>Restock</button>
                        <button type="button" aria-label={`Correct count for ${product.name}`} className={button}
                          disabled={refreshing} onClick={() => open(product, "correct")}>Correct count</button>
                        <Link href={`/admin/inventory/${encodeURIComponent(product.id)}/history`}
                          prefetch={false} aria-label={`Stock history for ${product.name}`} className={button}>History</Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <dialog ref={dialog} aria-labelledby="stock-action-title"
        onCancel={event => { if (submitting.current) event.preventDefault(); }}
        onClose={() => setSelected(undefined)}
        className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl bg-white p-6 text-gray-800 shadow-xl backdrop:bg-slate-950/60">
        {selected && (
          <form onSubmit={save}>
            <h2 id="stock-action-title" className="text-lg font-bold">
              {selected.action === "restock" ? "Restock" : "Correct count for"} {selected.product.name}
            </h2>
            <p className="mt-2 text-sm text-gray-600">Current count · {number(selected.product.stockQuantity)}</p>
            <label className="mt-4 block text-sm font-medium" htmlFor="stock-quantity">
              {selected.action === "restock" ? "Units to add" : "New total count"}
            </label>
            <input id="stock-quantity" name="quantity" type="number" required step={1}
              min={selected.action === "restock" ? 1 : 0} max={maxStockQuantity} disabled={saving}
              className="mt-1 w-full rounded-lg border px-3 py-2 focus-visible:outline-green-800" />
            {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" disabled={saving} onClick={() => dialog.current?.close()} className={button}>Cancel</button>
              <button type="submit" disabled={saving || refreshing || needsReload} className={`${button} bg-green-800 text-white hover:bg-green-900`}>
                {saving ? "Saving…" : "Save stock"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </section>
  );
}
