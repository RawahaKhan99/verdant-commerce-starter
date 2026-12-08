import Link from "next/link";

export default function TrackingUnavailable() {
  return (
    <main id="main-content" className="container max-w-xl py-14 sm:py-20">
      <div className="space-y-4 rounded-2xl border border-green-100 bg-white p-5 sm:p-8">
        <h1 className="text-2xl font-bold text-[#174b35]">Order tracking is unavailable</h1>
        <p className="text-sm leading-relaxed text-gray-700">
          Open the confirmation link in the browser you used at checkout. Tracking access for new orders lasts 90 days.
        </p>
        <Link href="/products" className="button-primary">Continue Shopping</Link>
      </div>
    </main>
  );
}
