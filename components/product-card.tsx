"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Plus, Star } from "lucide-react";
import type { Product } from "@/types/product";
import { formatPrice } from "@/lib/format-price";
import { useCart } from "@/lib/cart-context";

export function ProductCard({ product }: { product: Product }) {
  const { addItem } = useCart();

  return (
    <article className="product-card">
      <div className="product-image-wrap">
        <Link href={`/products/${product.slug}`} aria-label={`View ${product.name}`}>
          <Image src={product.image} alt={product.name} width={700} height={800} unoptimized />
        </Link>
        {product.badge && <span className="product-badge">{product.badge}</span>}
        <button className="quick-add" onClick={() => addItem(product)} aria-label={`Add ${product.name} to cart`} title="Add to cart">
          <Plus size={18} />
        </button>
      </div>
      <div className="product-info">
        <p className="product-category">{product.category}</p>
        <h3 className="product-title"><Link href={`/products/${product.slug}`}>{product.name} <ArrowUpRight size={12} style={{ display: "inline", verticalAlign: "middle" }} /></Link></h3>
        <div className="product-price-row">
          <span className="product-price">{formatPrice(product.price)}</span>
          {product.oldPrice && <span className="old-price">{formatPrice(product.oldPrice)}</span>}
          <span className="rating"><Star size={11} /> {product.rating}</span>
        </div>
      </div>
    </article>
  );
}
