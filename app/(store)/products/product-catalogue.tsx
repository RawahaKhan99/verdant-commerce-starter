
"use client";

import { useMemo, useState } from "react";
import type { Product } from "@/types/product";
import { ProductCard } from "@/components/product-card";

type ProductCatalogueProps = {
  products: (Product & { categoryId: string })[];
  categories: {
    id: string;
    name: string;
    slug: string;
    count: number;
  }[];
  initialCategoryId: string;
  categoryUnavailable: boolean;
};

export default function ProductCatalogue({
  products,
  categories,
  initialCategoryId,
  categoryUnavailable,
}: ProductCatalogueProps) {
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [showUnavailable, setShowUnavailable] = useState(categoryUnavailable);
  const [sort, setSort] = useState("default");

  function selectCategory(id: string) {
    setCategoryId(id);
    setShowUnavailable(false);
    const category = categories.find((item) => item.id === id);
    const url = new URL(window.location.href);
    if (category) {
      url.searchParams.set("categoryId", category.id);
      url.searchParams.set("category", category.slug);
    } else {
      url.searchParams.delete("categoryId");
      url.searchParams.delete("category");
    }
    window.history.replaceState(null, "", url);
  }

  const filteredProducts = useMemo(() => {
    const result = products.filter((product) => {
      const matchesSearch = product.name
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesCategory =
        !categoryId || product.categoryId === categoryId;

      return matchesSearch && matchesCategory;
    });

    if (sort === "price-low") {
      result.sort((a, b) => a.price - b.price);
    } else if (sort === "price-high") {
      result.sort((a, b) => b.price - a.price);
    } else if (sort === "name") {
      result.sort((a, b) =>
        a.name.localeCompare(b.name)
      );
    }

    return result;
  }, [products, search, categoryId, sort]);

  return (
    <section className="mx-auto max-w-7xl px-6 py-12">

      {/* Page Heading */}
      <div className="mb-10">
        <h1 className="text-3xl font-bold text-green-950">
          All Products
        </h1>

        <p className="mt-2 text-gray-600">
          Explore our complete collection.
        </p>
      </div>

      {/* Search and Filters */}
      <div className="mb-8 flex flex-col gap-4 md:flex-row">

        <input
          type="search"
          placeholder="Search products..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-lg border px-4 py-3 outline-none focus:border-green-700"
        />

        <select
          value={categoryId}
          onChange={(e) => selectCategory(e.target.value)}
          aria-label="Filter by category"
          className="rounded-lg border px-4 py-3"
        >
          <option value="">All Categories</option>

          {categories.map((item) => (
            <option
              key={item.id}
              value={item.id}
            >
              {item.name} ({item.count})
            </option>
          ))}
        </select>

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="rounded-lg border px-4 py-3"
        >
          <option value="default">Default Sorting</option>
          <option value="price-low">Price: Low to High</option>
          <option value="price-high">Price: High to Low</option>
          <option value="name">Name: A to Z</option>
        </select>

      </div>

      {/* Product Count */}
      {showUnavailable && (
        <p className="mb-2 text-sm text-gray-600">The linked category is unavailable. Showing all categories.</p>
      )}
      <p className="mb-6 text-sm text-gray-500">
        Showing {filteredProducts.length} of{" "}
        {products.length} products
      </p>

      {/* Reusable Product Cards */}
      {filteredProducts.length === 0 ? (
        <p className="py-12 text-center text-gray-500">
          No products found.
        </p>
      ) : (
        <div className="product-grid grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {filteredProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
            />
          ))}
        </div>
      )}

    </section>
  );
}
