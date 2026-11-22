
"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Plus, Star } from "lucide-react";
import type { Product } from "@/types/product";
import { formatPrice } from "@/lib/format-price";
import { useCart } from "@/lib/cart-context";

export function ProductCard({ product }: { product: Product }) {
  const { addItem, items } = useCart();
  const [feedback, setFeedback] = useState("");

  const stockQuantity = product.stockQuantity ?? 0;

  const isOutOfStock = stockQuantity <= 0;

  const cartItem = items.find(
    (item) => item.product.id === product.id
  );

  const isAtStockLimit =
    cartItem !== undefined &&
    cartItem.quantity >= stockQuantity;

  useEffect(() => {
    if (!feedback) return;

    const timer = window.setTimeout(() => {
      setFeedback("");
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [feedback]);

  function handleAddToCart() {
    if (isOutOfStock) return;

    if (isAtStockLimit) {
      setFeedback("Maximum available stock reached");
      return;
    }

    addItem(product);
    setFeedback("Added to cart!");
  }

  return (
    <article className="product-card">
      <div className="product-image-wrap">
        <Link
          href={`/products/${product.slug}`}
          aria-label={`View ${product.name}`}
        >
          <Image
            src={product.image}
            alt={product.name}
            width={700}
            height={800}
            unoptimized
          />
        </Link>

        {product.badge && (
          <span className="product-badge">
            {product.badge}
          </span>
        )}

        <button
          className="quick-add"
          onClick={handleAddToCart}
          disabled={isOutOfStock || isAtStockLimit}
          aria-label={`Add ${product.name} to cart`}
          title={
            isOutOfStock
              ? "Out of stock"
              : isAtStockLimit
                ? "Maximum stock reached"
                : "Add to cart"
          }
        >
          {isOutOfStock ? (
            <span className="text-xs">Sold out</span>
          ) : (
            <Plus size={18} />
          )}
        </button>
      </div>

      <div className="product-info">
        <p className="product-category">
          {product.category}
        </p>

        <h3 className="product-title">
          <Link href={`/products/${product.slug}`}>
            {product.name}{" "}
            <ArrowUpRight
              size={12}
              style={{
                display: "inline",
                verticalAlign: "middle",
              }}
            />
          </Link>
        </h3>

        <div className="product-price-row">
          <span className="product-price">
            {formatPrice(product.price)}
          </span>

          {product.oldPrice !== undefined &&
            product.oldPrice > product.price && (
              <span className="old-price">
                {formatPrice(product.oldPrice)}
              </span>
            )}
        </div>

        <div className="flex items-center gap-2 mt-2">
          <span className="rating">
            <Star size={11} />
            {product.rating}
          </span>

          <span className="text-xs text-gray-500">
            ({product.reviews} reviews)
          </span>
        </div>

        <p className="mt-2 text-xs text-gray-500">
          {isOutOfStock
            ? "Currently unavailable"
            : `${product.stockQuantity} available`}
        </p>

        {feedback && (
          <p
            role="status"
            aria-live="polite"
            className="mt-2 text-xs font-medium text-green-700"
          >
            {feedback}
          </p>
        )}
      </div>
    </article>
  );
}
