"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import {
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_SLUG_MAX_LENGTH,
  CATEGORY_SLUG_PATTERN,
  suggestCategorySlug,
} from "@/lib/category-fields";

const inputClass =
  "mt-2 w-full rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm outline-none focus:border-green-700";

export default function CategoryForm({
  category,
}: {
  category?: { id: string; name: string; slug: string };
}) {
  const router = useRouter();
  const [name, setName] = useState(category?.name ?? "");
  const [slug, setSlug] = useState(category?.slug ?? "");
  const [slugEdited, setSlugEdited] = useState(Boolean(category));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    submitting.current = true;
    setSaving(true);
    setError("");

    try {
      const endpoint = category
        ? `/api/admin/categories/${encodeURIComponent(category.id)}`
        : "/api/admin/categories";
      const response = await fetch(endpoint, {
        method: category ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, slug }),
      });

      if (response.ok) {
        router.replace("/admin/dashboard/categories");
        router.refresh();
        return;
      }

      const result: { error?: unknown } | null = await response.json().catch(() => null);
      setError(typeof result?.error === "string" ? result.error : "Unable to save the category. Please try again.");
    } catch {
      setError("Unable to connect to the server. Please try again.");
    }

    submitting.current = false;
    setSaving(false);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 rounded-xl border border-gray-100 bg-white p-6 shadow-sm"
    >
      <fieldset disabled={saving} className="space-y-6">
        <div>
          <label htmlFor="category-name" className="text-sm font-medium text-gray-700">
            Category Name
          </label>
          <input
            id="category-name"
            name="name"
            required
            maxLength={CATEGORY_NAME_MAX_LENGTH}
            value={name}
            onChange={(event) => {
              const nextName = event.target.value;
              setName(nextName);
              if (!slugEdited) setSlug(suggestCategorySlug(nextName));
            }}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="category-slug" className="text-sm font-medium text-gray-700">
            Category Slug
          </label>
          <input
            id="category-slug"
            name="slug"
            required
            maxLength={CATEGORY_SLUG_MAX_LENGTH}
            pattern={CATEGORY_SLUG_PATTERN}
            aria-describedby="category-slug-help"
            value={slug}
            onChange={(event) => {
              setSlug(event.target.value.toLowerCase());
              setSlugEdited(true);
            }}
            className={inputClass}
          />
          <p id="category-slug-help" className="mt-1 text-xs text-gray-500">
            Use lowercase letters, numbers, and single hyphens between words.
          </p>
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-green-800 px-5 py-3 text-sm font-semibold text-white transition hover:bg-green-900 disabled:opacity-60"
        >
          {saving ? "Saving…" : category ? "Save Changes" : "Create Category"}
        </button>
        <Link
          href="/admin/dashboard/categories"
          className="rounded-lg border border-gray-200 px-5 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
