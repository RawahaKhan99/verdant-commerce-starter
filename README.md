# Verdant — demo storefront

A responsive, Shopify-inspired green storefront starter built with Next.js App Router, TypeScript, Tailwind CSS, and Lucide icons.

## Included
- Responsive storefront homepage and navigation
- Search and category filtering
- Product detail pages
- Client-side cart drawer with quantity controls
- Demo product data in one file
- Placeholder logo slot ready for your real brand
- Accessible semantic landmarks and button labels

## Run locally
1. Install Node.js (LTS) if it is not installed.
2. Extract this folder and open it in VS Code.
3. In the terminal, run:

   ```bash
   npm install
   npm run dev
   ```

4. Visit `http://localhost:3000`.

## Important before launch
This is a frontend prototype. The cart is held in browser memory and is not yet connected to a database or backend. Do not accept real payments or customer data until authentication, server-side inventory/order validation, payment verification, privacy/security, and backend persistence are implemented.

## Project map
- `app/page.tsx` — homepage
- `app/products/[slug]/page.tsx` — product detail page
- `app/globals.css` — global styles
- `components/site-header.tsx` — header, search, cart drawer
- `components/product-card.tsx` — reusable product card
- `components/storefront.tsx` — interactive homepage search/filter/cart state
- `data/products.ts` — demo catalogue
- `lib/cart-context.tsx` — shared client-side cart state
