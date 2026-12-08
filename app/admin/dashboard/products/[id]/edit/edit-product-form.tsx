
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type ProductData = {
  id: string;
  name: string;
  slug: string;
  categoryId: string;
  price: number;
  oldPrice: number | null;
  badge: string;
  image: string;
  description: string;
  details: string[];
  stockQuantity: number;
};

type CategoryOption = {
  id: string;
  name: string;
};

export default function EditProductForm({
  product,
  categories,
}: {
  product: ProductData;
  categories: CategoryOption[];
}) {
  const router = useRouter();

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");
    setLoading(true);

    const formData = new FormData(event.currentTarget);

    const details = String(formData.get("details") || "")
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean);

    const data = {
      name: String(formData.get("name") || ""),
      slug: String(formData.get("slug") || ""),
      categoryId: String(formData.get("categoryId") || ""),
      price: Number(formData.get("price")),
      oldPrice: formData.get("oldPrice")
        ? Number(formData.get("oldPrice"))
        : null,
      badge: String(formData.get("badge") || ""),
      image: String(formData.get("image") || ""),
      description: String(formData.get("description") || ""),
      details,
      stockQuantity: Number(formData.get("stockQuantity")),
      expectedStockQuantity: product.stockQuantity,
    };

    try {
      const response = await fetch(
        `/api/admin/products/${product.id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(data),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "Unable to update product.");
        return;
      }

      router.push("/admin/dashboard/products");
      router.refresh();

    } catch {
      setError("Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "mt-2 w-full rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm outline-none focus:border-green-700";

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 rounded-xl border border-gray-100 bg-white p-6 shadow-sm"
    >

      {/* Product Name */}
      <div>
        <label className="text-sm font-medium text-gray-700">
          Product Name *
        </label>

        <input
          name="name"
          required
          maxLength={150}
          defaultValue={product.name}
          className={inputClass}
        />
      </div>

      {/* Slug */}
      <div>
        <label className="text-sm font-medium text-gray-700">
          Product Slug *
        </label>

        <input
          name="slug"
          required
          maxLength={180}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          defaultValue={product.slug}
          className={inputClass}
        />

        <p className="mt-1 text-xs text-gray-400">
          Use lowercase letters, numbers and hyphens.
        </p>
      </div>

      {/* Category */}
      <div>
        <label className="text-sm font-medium text-gray-700">
          Category *
        </label>

        <select
          name="categoryId"
          required
          defaultValue={product.categoryId}
          className={inputClass}
        >
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </div>

      {/* Prices */}
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="text-sm font-medium text-gray-700">
            Selling Price (PKR) *
          </label>

          <input
            name="price"
            type="number"
            min="0.01"
            step="0.01"
            required
            defaultValue={product.price}
            className={inputClass}
          />
        </div>

        <div>
          <label className="text-sm font-medium text-gray-700">
            Old Price (PKR)
          </label>

          <input
            name="oldPrice"
            type="number"
            min="0"
            step="0.01"
            defaultValue={product.oldPrice ?? ""}
            className={inputClass}
          />
        </div>
      </div>

      {/* Badge */}
      <div>
        <label className="text-sm font-medium text-gray-700">
          Product Badge
        </label>

        <input
          name="badge"
          maxLength={50}
          defaultValue={product.badge}
          placeholder="Optional"
          className={inputClass}
        />
      </div>

      {/* Image */}
      <div>
        <label className="text-sm font-medium text-gray-700">
          Product Image URL *
        </label>

        <input
          name="image"
          type="url"
          required
          defaultValue={product.image}
          className={inputClass}
        />
      </div>

      {/* Description */}
      <div>
        <label className="text-sm font-medium text-gray-700">
          Description *
        </label>

        <textarea
          name="description"
          required
          maxLength={5000}
          rows={4}
          defaultValue={product.description}
          className={inputClass}
        />
      </div>

      {/* Details */}
      <div>
        <label className="text-sm font-medium text-gray-700">
          Product Details
        </label>

        <textarea
          name="details"
          rows={4}
          defaultValue={product.details.join("\n")}
          className={inputClass}
        />

        <p className="mt-1 text-xs text-gray-400">
          Enter one detail per line.
        </p>
      </div>

      {/* Stock */}
      <div>
        <label className="text-sm font-medium text-gray-700">
          Stock Quantity *
        </label>

        <input
          name="stockQuantity"
          type="number"
          min="0"
          step="1"
          required
          defaultValue={product.stockQuantity}
          className={inputClass}
        />
      </div>

      {/* Error */}
      {error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {/* Buttons */}
      <div className="flex flex-col gap-3 border-t pt-5 sm:flex-row">

        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-green-800 px-6 py-3 text-sm font-semibold text-white hover:bg-green-900 disabled:opacity-50"
        >
          {loading ? "Saving Changes..." : "Save Changes"}
        </button>

        <button
          type="button"
          onClick={() =>
            router.push("/admin/dashboard/products")
          }
          className="rounded-lg border border-gray-200 px-6 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          Cancel
        </button>

      </div>

    </form>
  );
}
