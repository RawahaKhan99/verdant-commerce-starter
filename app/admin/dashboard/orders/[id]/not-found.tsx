import Link from "next/link";
import { ORDERS_PATH } from "../order-query";

export default function OrderNotFound() {
  return (
    <main className="min-h-screen bg-[#f4f7f2] px-4 py-12">
      <section className="mx-auto max-w-xl rounded-xl border bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-green-800">Order not found</h1>
        <p className="my-3 text-gray-600">Check the order link or find the order in the listing.</p>
        <Link href={ORDERS_PATH} className="rounded font-medium text-green-800 underline focus-visible:outline-green-800">Back to Orders</Link>
      </section>
    </main>
  );
}
