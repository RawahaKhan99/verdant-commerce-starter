
"use client";

import { useMemo, useState } from "react";
import type { Product } from "@/types/product";
import { ProductCard } from "@/components/product-card";

type ProductCatalogueProps = {
  products: Product[];
  categories: {
    name: string;
    slug: string;
    count: number;
  }[];
};

export default function ProductCatalogue({
  products,
  categories,
}: ProductCatalogueProps) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [sort, setSort] = useState("default");

  const filteredProducts = useMemo(() => {
    const result = products.filter((product) => {
      const matchesSearch = product.name
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesCategory =
        category === "All" ||
        product.category === category;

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
  }, [products, search, category, sort]);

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
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border px-4 py-3"
        >
          <option value="All">All Categories</option>

          {categories.map((item) => (
            <option
              key={item.slug}
              value={item.name}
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
