"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, PackageCheck, ShieldCheck, Truck } from "lucide-react";
import type { Product } from "@/types/product";
import { ProductCard } from "@/components/product-card";

export function Storefront() {
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterMessage, setNewsletterMessage] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchProducts() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch("/api/products");

        if (!response.ok) {
          throw new Error("Failed to fetch products.");
        }

        const data: { products: Product[] } = await response.json();

        setProducts(data.products);
      } catch (err) {
        console.error("Product fetching error:", err);
        setError("Unable to load products. Please try again.");
      } finally {
        setLoading(false);
      }
    }

    fetchProducts();
  }, []);

    const categories = [
      null,
      ...Array.from(new Set(products.map((product) => product.category))),
    ];

    const visibleProducts = useMemo(() => products.filter((product) => {
      const categoryMatch =
        activeCategory === null ||
        product.category === activeCategory;

      const searchMatch = `${product.name} ${product.category} ${product.description}`
        .toLowerCase()
        .includes(search.toLowerCase());

      return categoryMatch && searchMatch;
    }), [products, activeCategory, search]);

  return (
    <main id="main-content">
      <section className="hero" aria-labelledby="hero-title">
        <div className="container">
          <div className="hero-panel">
            <div className="hero-copy">
              <span className="eyebrow"><span className="eyebrow-dot" /> The everyday edit</span>
              <h1 id="hero-title">Good things.<br />Better everyday.</h1>
              <p>Thoughtfully picked essentials for your home, your rituals, and the little moments that make a day.</p>
              <div className="hero-buttons">
                <a className="button-primary" href="#shop">Explore the collection <ArrowRight size={15} /></a>
                <a className="button-secondary" href="#our-story">A little about us</a>
              </div>
            </div>
            <div className="hero-art" aria-label="Curated home and lifestyle essentials">
              <div className="hero-image">
                <Image src="https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1200&q=90" alt="Calm, sunlit home interior with natural textures" fill sizes="(max-width: 640px) 100vw, 50vw" unoptimized priority />
              </div>
              <div className="hero-note"><strong>Made for real life.</strong><span>Everyday favourites, selected with care.</span></div>
            </div>
          </div>
          <div className="trust-strip" aria-label="Store highlights">
            <div className="trust-item"><PackageCheck size={19} /><span>Thoughtfully selected</span></div>
            <div className="trust-item"><Truck size={19} /><span>Delivery across Pakistan</span></div>
            <div className="trust-item"><ShieldCheck size={19} /><span>Clear, helpful support</span></div>
          </div>
        </div>
      </section>

      <section className="section" id="shop" aria-labelledby="shop-title">
        <div className="container">
          <div className="section-heading">
            <div><span className="section-kicker">A few good finds</span><h2 className="section-title" id="shop-title">Shop the collection</h2><p className="section-subtitle">Useful little upgrades for the spaces and routines you love.</p></div>
            <Link href="/products" className="text-link">All Products <ArrowUpRight size={14} aria-hidden="true" /></Link>
          </div>
          <div className="search-input-wrap" style={{ maxWidth: 410, marginBottom: 20 }}>
            <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
            <input aria-label="Search the collection" placeholder="Search the collection..." value={search} onChange={(event) => setSearch(event.target.value)} />
            {search && <button aria-label="Clear collection search" onClick={() => setSearch("")}>×</button>}
          </div>
          <nav className="category-row" id="collections" aria-label="Filter products by category">
            {categories.map((category) => (
              <button
                key={category === null ? "all" : `category-${category}`}
                className={`category-pill ${activeCategory === category ? "active" : ""}`}
                aria-pressed={activeCategory === category}
                onClick={() => setActiveCategory(category)}
              >
                {category ?? "All products"}
              </button>
            ))}
          </nav>

          {loading ? (
            <p>Loading products...</p>
          ) : error ? (
            <p role="alert">{error}</p>
          ) : visibleProducts.length > 0 ? (
            <div className="product-grid">
              {visibleProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <p>No products found.</p>
          )}
          
        </div>
      </section>

      <section className="section" id="our-story" aria-labelledby="story-title">
        <div className="container">
          <div className="story-band">
            <div className="story-visual"><Image src="https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1000&q=85" alt="Warm, natural home details and considered interior styling" width={900} height={700} unoptimized /></div>
            <div className="story-copy">
              <span className="section-kicker">A slower kind of shopping</span>
              <h2 id="story-title">Less noise.<br />More good stuff.</h2>
              <p>We believe the things you use every day should be useful, lovely, and worth keeping around. Our little edit is about choosing with care, not adding more for the sake of it.</p>
              <a href="#shop" className="text-link">Find your everyday favourite <ArrowRight size={14} /></a>
            </div>
          </div>
        </div>
      </section>

      <section className="container" id="newsletter" aria-labelledby="newsletter-title">
        <div className="newsletter">
          <div><span className="eyebrow" style={{ color: "#c5dfca" }}><span className="eyebrow-dot" style={{ background: "#a7d0af" }} /> A note from us</span><h2 id="newsletter-title" style={{ marginTop: 13 }}>Good things, in your inbox.</h2><p>New finds, small ideas, and the occasional something special.</p></div>
          <form className="newsletter-form" onSubmit={(event) => { event.preventDefault(); if (!newsletterEmail.includes("@")) { setNewsletterMessage("Please enter a valid email address."); return; } setNewsletterMessage("Thanks! Newsletter sign-up is a demo and is not saved yet."); setNewsletterEmail(""); }}>
            <label htmlFor="newsletter-email" className="sr-only">Email address</label>
            <input id="newsletter-email" type="email" required value={newsletterEmail} onChange={(event) => setNewsletterEmail(event.target.value)} placeholder="Your email address" />
            <button type="submit">Count me in <ArrowRight size={13} style={{ display: "inline", verticalAlign: "middle" }} /></button>
          </form>
          {newsletterMessage && <p role="status" style={{ flexBasis: "100%", marginTop: -10 }}>{newsletterMessage}</p>}
        </div>
      </section>
    </main>
  );
}
