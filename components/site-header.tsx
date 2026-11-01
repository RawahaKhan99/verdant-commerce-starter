"use client";

import { useState } from "react";
import Link from "next/link";
import { Search, ShoppingBag, X, Plus, Minus, Trash2, Menu, Leaf } from "lucide-react";
import { useCart } from "@/lib/cart-context";
import type { Product } from "@/types/product";
import { formatPrice } from "@/lib/format-price";
import { useEffect } from "react";

export function SiteHeader() {
  const [cartOpen, setCartOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const { items, itemCount, subtotal, updateQuantity, removeItem } = useCart();

  const [products, setProducts] = useState<Product[]>([]);

    useEffect(() => {
      async function fetchProducts() {
        try {
          const response = await fetch("/api/products");

          if (!response.ok) {
            throw new Error("Failed to fetch products.");
          }

          const data: { products: Product[] } = await response.json();

          setProducts(data.products);
        } catch (error) {
          console.error("Header product search error:", error);
        }
      }

      fetchProducts();
    }, []);
    
    const searchResults = query.trim() ? products.filter((product) => `${product.name} ${product.category}`.toLowerCase().includes(query.toLowerCase())).slice(0, 4) : [];


  return (
    <>
      <div className="announcement">A little more thoughtful. A little more everyday. <span aria-hidden="true">✳</span> Free delivery on orders over Rs. 5,000</div>
      <header className="site-header">
        <div className="container header-inner">
          <Link className="brand" href="/" aria-label="Verdant home">
            <span className="logo-slot" aria-label="Logo placeholder — replace with your brand logo"><Leaf size={20} strokeWidth={1.6} /></span>
            <span>
              <span className="brand-name" style={{ display: "block" }}>verdant.</span>
              <span className="brand-caption">everyday, considered</span>
            </span>
          </Link>

          <nav className="nav-links" aria-label="Main navigation">
            <Link href="/#shop">Shop all</Link>
            <Link href="/#collections">Collections</Link>
            <Link href="/#our-story">Our story</Link>
            <Link href="/#newsletter">Journal</Link>
          </nav>

          <div className="header-actions">
            <button className="icon-button" aria-label="Open product search" onClick={() => { setSearchOpen((open) => !open); setMobileOpen(false); }}>
              {searchOpen ? <X size={18} /> : <Search size={18} />}
            </button>
            <button className="icon-button" aria-label={`Open shopping cart, ${itemCount} items`} onClick={() => setCartOpen(true)}>
              <ShoppingBag size={18} />
              {itemCount > 0 && <span className="cart-count">{itemCount}</span>}
            </button>
            <button className="icon-button mobile-menu" aria-label={mobileOpen ? "Close menu" : "Open menu"} onClick={() => setMobileOpen((open) => !open)}>
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
        {mobileOpen && <nav className="container mobile-nav" aria-label="Mobile navigation">
          <Link href="/#shop" onClick={() => setMobileOpen(false)}>Shop all</Link>
          <Link href="/#collections" onClick={() => setMobileOpen(false)}>Collections</Link>
          <Link href="/#our-story" onClick={() => setMobileOpen(false)}>Our story</Link>
        </nav>}
        {searchOpen && <div className="container search-panel">
          <div className="search-input-wrap">
            <Search size={17} aria-hidden="true" />
            <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search products, categories..." aria-label="Search products" />
            {query && <button aria-label="Clear search" onClick={() => setQuery("")}><X size={15} /></button>}
          </div>
          {query.trim() && <div>
            <p className="search-results-label">{searchResults.length ? "Quick results" : "No matching products"}</p>
            {searchResults.map((product) => <Link key={product.id} href={`/products/${product.slug}`} onClick={() => setSearchOpen(false)} style={{ display: "block", padding: "8px 3px", fontSize: 12, color: "#234531" }}>{product.name} <span style={{ color: "#879188" }}>· {formatPrice(product.price)}</span></Link>)}
            <Link href={`/#shop`} className="text-link" onClick={() => setSearchOpen(false)} style={{ marginTop: 10 }}>Browse all products →</Link>
          </div>}
        </div>}
      </header>

      {cartOpen && <div className="overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCartOpen(false); }}>
        <aside className="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-title">
          <div className="drawer-header">
            <h2 id="cart-title">Your bag <span style={{ color: "#819084", fontFamily: "Arial", fontSize: 13 }}>({itemCount})</span></h2>
            <button className="icon-button" aria-label="Close cart" onClick={() => setCartOpen(false)}><X size={17} /></button>
          </div>
          <div className="drawer-body">
            {items.length === 0 ? <div className="empty-cart"><ShoppingBag size={30} /><h3>Your bag is taking a breather.</h3><p>Find something lovely for your everyday.</p><button className="button-primary" onClick={() => setCartOpen(false)}>Explore the shop <span aria-hidden="true">→</span></button></div> :
              items.map(({ product, quantity }) => <article className="cart-line" key={product.id}>
                <img src={product.image} alt="" />
                <div>
                  <h3>{product.name}</h3>
                  <p>{formatPrice(product.price)}</p>
                  <div className="quantity-controls" aria-label={`Quantity for ${product.name}`}>
                    <button aria-label="Decrease quantity" onClick={() => updateQuantity(product.id, quantity - 1)}><Minus size={12} /></button>
                    <span>{quantity}</span>
                    <button aria-label="Increase quantity" onClick={() => updateQuantity(product.id, quantity + 1)}><Plus size={12} /></button>
                  </div>
                </div>
                <div>
                  <div className="cart-line-price">{formatPrice(product.price * quantity)}</div>
                  <button aria-label={`Remove ${product.name}`} onClick={() => removeItem(product.id)} style={{ marginTop: 12, border: 0, background: "transparent", color: "#9aa49b" }}><Trash2 size={14} /></button>
                </div>
              </article>)
            }
          </div>
          {items.length > 0 && <div className="drawer-footer">
            <div className="subtotal-row"><span>Subtotal</span><span>{formatPrice(subtotal)}</span></div>
            <p className="drawer-note">Shipping and payment options are calculated at checkout. This demo cart does not place real orders.</p>
            <button className="button-primary" onClick={() => { setCartOpen(false); alert("Checkout is a demo placeholder. Backend and secure payment integration will be added in a later phase."); }}>Continue to checkout <span aria-hidden="true">→</span></button>
          </div>}
        </aside>
      </div>}
    </>
  );
}
