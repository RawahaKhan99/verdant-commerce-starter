import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, Heart, ShieldCheck, Truck } from "lucide-react";
import { products, formatPrice } from "@/data/products";
import { ProductDetailActions } from "@/components/product-detail-actions";
import { ProductCard } from "@/components/product-card";

export function generateStaticParams() {
  return products.map((product) => ({ slug: product.slug }));
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = products.find((item) => item.slug === slug);
  if (!product) notFound();

  const related = products.filter((item) => item.category === product.category && item.id !== product.id).slice(0, 3);

  return (
    <main id="main-content">
      <section className="container product-detail">
        <nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href="/#shop">Shop</Link><span>/</span><span aria-current="page">{product.name}</span></nav>
        <div className="detail-grid">
          <div className="detail-image"><Image src={product.image} alt={product.name} width={1000} height={1200} unoptimized priority /></div>
          <article className="detail-info">
            <span className="section-kicker">{product.category}</span>
            <h1>{product.name}</h1>
            <div className="product-price-row"><span className="detail-price">{formatPrice(product.price)}</span>{product.oldPrice && <span className="old-price">{formatPrice(product.oldPrice)}</span>}<span className="rating">★ {product.rating} ({product.reviews} reviews)</span></div>
            <p className="detail-description">{product.description}</p>
            <ProductDetailActions product={product} />
            <div className="detail-meta"><span>★★★★★ &nbsp; {product.rating} / 5</span><span>{product.reviews} demo reviews</span></div>
            <ul className="detail-list">
              {product.details.map((detail) => <li key={detail}><Check size={15} />{detail}</li>)}
              <li><Truck size={15} /> Delivery options shown at checkout (demo)</li>
              <li><ShieldCheck size={15} /> Secure checkout integration planned for a later phase</li>
            </ul>
            <p style={{ color: "#9aa49b", fontSize: 10, lineHeight: 1.7, marginTop: 25 }}>Demo product content and pricing. Confirm supplier availability, product specifications, delivery timelines, and return terms before publishing a real listing.</p>
          </article>
        </div>
      </section>
      {related.length > 0 && <section className="section" style={{ background: "#f5f8f4" }} aria-labelledby="related-title"><div className="container"><div className="section-heading"><div><span className="section-kicker">Keep exploring</span><h2 className="section-title" id="related-title">You might also like</h2></div><Link href="/#shop" className="text-link">Shop everything <ArrowLeft size={14} /></Link></div><div className="product-grid">{related.map((item) => <ProductCard key={item.id} product={item} />)}</div></div></section>}
    </main>
  );
}
