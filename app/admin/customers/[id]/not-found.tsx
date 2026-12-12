import Link from "next/link";

export default function ContactNotFound() {
  return <main className="mx-auto max-w-7xl space-y-4 px-4 py-8"><h1 className="text-2xl font-bold">Checkout contact not found</h1><Link href="/admin/customers" className="text-green-800 hover:underline">Back to Customers</Link></main>;
}
