
# Verdant Commerce — Project Context

Last updated: November 23, 2026

## 1. Project objective

Build a dependable, scalable ecommerce website for
the Pakistani market.

The storefront must be fully functional before adding
optional AI assistant functionality.

## 2. Technology

- Next.js 15.5.28 with App Router
- React 19 and TypeScript
- Tailwind CSS 3
- Prisma ORM 7.10.1
- Neon PostgreSQL
- Auth.js / NextAuth credentials authentication
- Node.js 24
- Windows development environment using VS Code

## 3. Completed storefront features

- Responsive green-themed homepage
- Product catalogue
- Product detail pages
- Shopping cart with localStorage persistence
- Checkout form
- Cash on Delivery
- Order creation through API
- Order confirmation page
- Product and stock validation
- Archived-product checkout protection

## 4. Completed backend features

- Neon PostgreSQL database integration
- Prisma database models and migrations
- Category and Product models
- Order and OrderItem models
- Admin model
- Product retrieval API
- Order creation API
- Database-backed product pages

## 5. Completed admin features

- Protected administrator login
- Admin dashboard
- Product listing with inventory indicators
- Add Product
- Edit Product
- Delete Product
- In-page deletion confirmation dialog
- Product archiving and restoring
- Active/Archived status indicators
- Category listing, creation, editing and confirmed deletion of empty categories

### Category Management

Active administrators manage categories at `/admin/dashboard/categories`.
The server checks the current admin record for each mutation. Category
names are trimmed and checked case-insensitively. Slugs are normalized
to lowercase. A name change keeps the current slug unless the admin edits it.
Product forms store the category ID, so renaming preserves product associations.

Admin counts include active and archived products. Storefront filter counts
include only visible products. Catalogue filter links carry the stable ID and
current slug. A link with the ID survives a rename. A legacy slug-only link
whose slug no longer exists opens the full catalogue with an explanation.
Slug history is not stored.

The server checks all product references before deleting a category. The
database foreign key enforces the restriction even if a product is assigned
concurrently. A missing category returns 404. A category in use returns 409.
If a category disappears during product creation or editing, the form receives
a category-selection error. The Add Product page and its API also check active
administrator status.

### Category audit and regression checks

From the repository root, run `npm.cmd run build` followed by
`node --test tests/category-management.test.cjs`. The integration test starts
the production build on loopback, applies the repository migrations to an
in-memory PostgreSQL database provided by Prisma's installed PGlite tooling,
and signs in through Auth.js with a disposable administrator. It covers CRUD,
authorization after account deactivation, counts, filters, product selectors,
archive/restore, checkout, historical order items and conflicting requests.

The Stage 5 browser audit also exercised creation, editing, cancellation with
Escape, confirmed deletion, URL filtering and cart persistence across reloads.
Standalone lint is pending a repository-wide ESLint 9 configuration.

## 6. Important database relationships

Category -> Product:
Deletion restricted when category has products.

Product -> OrderItem:
Deletion restricted when product is referenced by orders.

Order -> OrderItem:
Order deletion cascades to associated order items.

Products have an isArchived Boolean field,
defaulting to false.

## 7. Checkout behavior

Customer delivery information is sent inside the
customer object.

API response on successful order creation:
{
  "message": "Order placed successfully.",
  "orderNumber": "..."
}

The order API recalculates prices from PostgreSQL,
checks availability and stock, and uses a transaction.

Archived products must never be purchasable.

## 8. Important past issues

- Admin /admin returned 404; fixed with redirect.
- Auth.js secret configuration issue resolved.
- Product.stockQuantity TypeScript optionality fixed.
- Neon Prisma P1001 connection issue investigated.
- Prisma migrations use a direct database URL.
- Checkout request format mismatch fixed.
- Order confirmation response format mismatch fixed.

## 9. Upcoming roadmap

Category Management stages 1–5 completed.

Upcoming modules:
- Admin Order Management
- Inventory Management
- Customer Management
- Delivery Management
- Promotions and discounts
- Dashboard analytics
- Security hardening
- Deployment

## 10. Development philosophy

Preserve existing working functionality.

Implement features incrementally.

Prefer clear architecture over unnecessary complexity.

Test each completed stage.

Explain major design decisions and code changes.
