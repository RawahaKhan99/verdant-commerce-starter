
import { auth, signOut } from "@/auth";
import Link from "next/link";
import { redirect } from "next/navigation";

export default async function AdminDashboardPage() {
  const session = await auth();

  // Protect the dashboard from unauthenticated visitors.
  if (!session?.user) {
    redirect("/admin/login");
  }

  return (
    <main className="min-h-screen bg-[#f4f7f2]">

      {/* Header */}
      <header className="flex items-center justify-between border-b bg-white px-6 py-5">
        <div>
          <h1 className="text-xl font-bold text-green-800">
            Verdant Commerce
          </h1>
          <p className="text-sm text-gray-500">
            Administration Panel
          </p>
        </div>

        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/admin/login" });
          }}
        >
          <button
            type="submit"
            className="rounded-lg bg-green-800 px-4 py-2 text-sm font-medium text-white hover:bg-green-900"
          >
            Sign Out
          </button>
        </form>
      </header>

      {/* Dashboard content */}
      <div className="mx-auto max-w-7xl px-6 py-10">

        <div className="mb-8">
          <h2 className="text-2xl font-bold text-gray-800">
            Welcome, {session.user.name || "Administrator"}
          </h2>

          <p className="mt-2 text-gray-500">
            Manage your store operations from here.
          </p>
        </div>

        {/* Overview cards */}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">

          {[
            { title: "Total Products", value: "Coming soon" },
            { title: "Total Orders", value: "Coming soon" },
            { title: "Pending Orders", value: "Coming soon" },
            { title: "Inventory", value: "Coming soon" },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm"
            >
              <p className="text-sm font-medium text-gray-500">
                {item.title}
              </p>

              <p className="mt-4 text-xl font-semibold text-gray-800">
                {item.value}
              </p>
            </div>
          ))}

        </div>

        {/* Welcome section */}
        <section className="mt-8 rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-800">
            Admin Panel Overview
          </h3>

          <p className="mt-2 text-sm leading-6 text-gray-500">
            Your administrative workspace is ready.
            Product management, order management,
            inventory and analytics will be introduced
            in upcoming development stages.
          </p>

          <Link
            href="/admin/dashboard/categories"
            className="mt-4 inline-flex rounded-lg bg-green-800 px-4 py-2 text-sm font-medium text-white transition hover:bg-green-900"
          >
            Manage Categories
          </Link>
        </section>

      </div>
    </main>
  );
}
