"use client";

import { useState } from "react";
import { Check, Heart, Minus, Plus, ShoppingBag } from "lucide-react";
import type { Product } from "@/types/product";
import { useCart } from "@/lib/cart-context";

export function ProductDetailActions({ product }: { product: Product }) {
  const { addItem } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  function addToBag() {
    for (let index = 0; index < quantity; index++) addItem(product);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1800);
  }

  return (
    <div>
      <div className="detail-actions">
        <div className="quantity-controls" style={{ marginTop: 0, padding: "0 13px", gap: 14 }}>
          <button aria-label="Decrease quantity" onClick={() => setQuantity((value) => Math.max(1, value - 1))}><Minus size={13} /></button>
          <span>{quantity}</span>
          <button aria-label="Increase quantity" onClick={() => setQuantity((value) => Math.min(10, value + 1))}><Plus size={13} /></button>
        </div>
        <button className="button-primary" onClick={addToBag}>{added ? <><Check size={15} /> Added to bag</> : <><ShoppingBag size={15} /> Add to bag</>}</button>
        <button className="icon-button" aria-label="Save product for later" title="Wishlist feature coming later" onClick={() => alert("Wishlist is planned for a later phase.")}><Heart size={17} /></button>
      </div>
      <p style={{ fontSize: 11, color: "#77857a", lineHeight: 1.7 }}>Supplier availability and delivery estimate will be confirmed before a real order is accepted.</p>
    </div>
  );
}
