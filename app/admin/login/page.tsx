
import { authenticate } from "./actions";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin Login" };

type LoginPageProps = {
  searchParams: Promise<{
    error?: string;
  }>;
};

export default async function AdminLoginPage({
  searchParams,
}: LoginPageProps) {
  const { error } = await searchParams;

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#f4f7f2] px-5 py-10">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">

        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-green-800">
            Verdant Commerce
          </h1>

          <p className="mt-2 text-sm text-gray-500">
            Administrator Portal
          </p>
        </div>

        <div className="mb-7">
          <h2 className="text-xl font-semibold text-gray-800">
            Welcome back
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Sign in to manage your store.
          </p>
        </div>

        {error === "InvalidCredentials" && (
          <div
            role="alert"
            className="mb-5 rounded-lg bg-red-50 p-3 text-sm text-red-700"
          >
            Invalid email or password. Please try again.
          </div>
        )}

        <form action={authenticate} className="space-y-5">

          <div>
            <label
              htmlFor="email"
              className="mb-2 block text-sm font-medium text-gray-700"
            >
              Email address
            </label>

            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="username"
              placeholder="admin@example.com"
              className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-2 block text-sm font-medium text-gray-700"
            >
              Password
            </label>

            <input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="Enter your password"
              className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-green-700 focus:ring-2 focus:ring-green-100"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-green-800 px-4 py-3 font-semibold text-white transition hover:bg-green-900"
          >
            Sign In
          </button>

        </form>

        <p className="mt-8 text-center text-xs text-gray-400">
          Authorized administrators only.
        </p>

      </div>
    </main>
  );
}
