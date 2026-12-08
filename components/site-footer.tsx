import Link from "next/link";
import { Leaf, ArrowUpRight } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-top">
          <div className="footer-brand">
            <Link className="brand" href="/">
              <span className="logo-slot"><Leaf size={20} strokeWidth={1.6} /></span>
              <span><span className="brand-name" style={{ display: "block" }}>verdant.</span><span className="brand-caption">everyday, considered</span></span>
            </Link>
            <p>Useful things, thoughtfully chosen. A little inspiration for making the everyday feel better.</p>
          </div>
          <div className="footer-links">
            <div className="footer-column"><h3>Explore</h3><Link href="/#shop">Shop all</Link><Link href="/#collections">Collections</Link><Link href="/#our-story">Our story</Link></div>
            <div className="footer-column"><h3>Help</h3><Link href="/order-confirmation" prefetch={false}>Track latest order</Link><Link href="/#newsletter">Contact us</Link><Link href="/#newsletter">Delivery information</Link><Link href="/#newsletter">Returns & refunds</Link></div>
            <div className="footer-column"><h3>Follow along</h3><a href="https://www.instagram.com/" target="_blank" rel="noreferrer">Instagram <ArrowUpRight size={11} style={{ display: "inline" }} /></a><Link href="/#newsletter">Our journal</Link></div>
          </div>
        </div>
        <div className="footer-bottom"><span>© {new Date().getFullYear()} Verdant Demo Store. Built with care.</span><span>Prices shown in PKR · Demo storefront</span></div>
      </div>
    </footer>
  );
}
