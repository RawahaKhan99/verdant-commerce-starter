
# Verdant Commerce — Project Context

Last updated: December 8, 2026

## 1. Project objective

Build a dependable, scalable ecommerce website for
the Pakistani market.

The storefront must be fully functional before adding
optional AI assistant functionality.

## 2. Technology

- Next.js 15.5.29 with App Router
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
- Order listing with search, filters, date sorting and pagination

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
Run `npm.cmd run lint` with the repository's ESLint 9 configuration.

### Order Management — Stage 1

Active administrators can open Orders from the dashboard at
`/admin/dashboard/orders`. Each server request checks the administrator's
current database record before reading orders. The listing selects the order
number, customer name, creation time, stored total, and order and payment
statuses and method. Dates use Pakistan Standard Time. Item counts sum the
stored quantities across each order's line items.

The summary covers all orders regardless of search and filters. Orders
requiring attention are orders awaiting shipment with a status of Pending,
Confirmed, or Processing. The listing uses a consistent PostgreSQL snapshot
for summary counts, matched counts, rows, and item quantities.

Search matches order numbers, customer names, and stored phone numbers by
case-insensitive substring, with a 120-character limit. The URL carries
search, order status, payment status, payment method, date sort, and page.
Submitting new criteria returns to the first page. Prisma fetches 20 rows
per page and uses the order ID to break ties on the creation timestamp.
Both the order number and View action open the order details.

After `npm.cmd run build`, run
`node --test tests/category-management.test.cjs tests/order-listing.test.cjs`.
Both suites use disposable local databases. The order suite covers active
admin access, private-field redaction, checkout totals and unit counts,
search, filters, pagination, and malformed URLs.
The Edge browser audit checked keyboard focus, filter resets, pagination,
and table scrolling at desktop, tablet, and mobile widths.

### Order Management — Stage 2

The read-only page at `/admin/dashboard/orders/[id]` rechecks active admin
access before looking up the database ID. It renders saved customer and
delivery information, order and payment statuses, and timestamps in PKT.
Back to Orders rebuilds a local listing URL from validated search, filter,
sort, and page parameters.

Names, slugs, quantities, unit prices, and line totals come from OrderItem
snapshots. Only reference images come from the current product. Renaming,
repricing, or archiving a product preserves the historical display.
The financial summary uses stored amounts and flags discrepancies in line
arithmetic, subtotal, or total. Copy controls support the order number,
phone, optional email, and formatted address. Browser printing produces an
internal order summary with the administrative controls hidden.

The order integration suite covers direct access, invalid and missing IDs,
private responses, optional fields, archived and renamed products, and stored
financial discrepancies. The Edge audit exercised the return link, copy
feedback, print rendering, and layouts from 320 to 1440 pixels wide.

Stage 2's browser check used a test clipboard. Stage 5 verifies clipboard
behavior through the browser's Clipboard API.

### Order Management — Stage 3

The order details page can advance fulfillment through Pending, Confirmed,
Processing, Shipped, and Delivered, one step at a time. Delivered and
Cancelled are final states. The confirmation dialog shows the proposed
transition and warns before delivery is recorded.

`PATCH /api/admin/orders/[id]/status` validates the JSON request and checks
the signed-in administrator's active database record. It rejects cross-site
requests. A PostgreSQL transaction updates the order only if its stored status
matches the expected status and appends the audit row before committing. A
request that loses a race receives 409 and can refresh the order. The
fulfillment operation writes only the status, its update timestamp, and the
history row.

The activity timeline shows the creation timestamp and recorded transitions
in PKT. Actor names come from the associated admin record. The audit row
preserves the administrator ID even if the account is deactivated. Older
orders can have gaps in their transition history.

#### Migration and release

`20261124120000_add_order_status_history` adds an empty table with order
and admin foreign keys. Both use restricted deletion so referenced orders
and admins remain available for audit. A unique index allows one recorded
exit from each status per order. The migration preserves all existing rows
and starts recording history with the first Stage 3 transition.

The approved migration was applied to the Neon production branch on
November 26, 2026 with `npx.cmd prisma migrate deploy --config prisma7.config.ts`.
The rollout used the direct database connection in `DATABASE_URL` after
confirmation of the six-hour Instant Restore window and a non-expiring
manual snapshot. Post-deployment checks confirmed the new table, its
constraints and indexes, and no difference between the live schema and
the Prisma schema.
The Stage 5 audit notes include the Stage 3 rollout's unverified
before-and-after production row-count comparison.

Regenerate Prisma Client with `npx.cmd prisma generate --config prisma7.config.ts`.
After `npm.cmd run build`, run
`node --test tests/category-management.test.cjs tests/order-listing.test.cjs tests/order-status.test.cjs`.
The suites use disposable databases and cover fulfillment, concurrency,
rollback, and checkout and listing regressions.
The Edge audit verified Escape and focus restoration, disabled controls
during submission, stale-state recovery, and return to a filtered page.
It also exercised shipping and delivery at a 320-pixel viewport.

### Order Management — Stage 4

Order Details offers cancellation for Pending, Confirmed, and Processing
orders with Cash on Delivery and a Pending payment. A Failed payment is
ambiguous because it can represent an attempted collection. The feature
requires Pending and explains why other payment or fulfillment states
are ineligible.

`PATCH /api/admin/orders/[id]/cancel` uses the active-admin and same-origin
checks shared with fulfillment. The expected fulfillment state and the
stored payment fields guard the conditional update. Within the same
transaction, the server groups saved order-item quantities by product, restores
those quantities with atomic increments, and records the cancellation,
reason, note, timestamp, and administrator in order status history.
Checkout and cancellation acquire product locks in product ID order.
Restoration applies to archived products under their existing archive flag.
The dialog previews the purchased units. Order Details refreshes its status
and activity after success and includes the cancellation summary in print.

The `20261126120000_add_order_cancellation_reason` migration adds
an enum and two nullable columns to `OrderStatusHistory`. The reason is
required for Stage 4 cancellations. Other requires an explanation of up to
240 characters. Existing history rows have null values in the new columns
and retain their foreign keys and unique constraint. A legacy cancelled
order with missing audit metadata shows that its inventory restoration
details are unavailable.

The approved migration was applied to Neon production on November 26, 2026
over the direct connection. Before rollout, live Prisma queries reproduced
`P2022` because Order Details selected the missing
`OrderStatusHistory.cancellationReason` column. After rollout, the full
Order Details query loaded existing orders, including history entries with
null cancellation metadata. Prisma reported six applied migrations and
an empty schema diff. Existing record counts and fingerprints, audit
constraints, and indexes matched across rollout verification.

After `npm.cmd run build`, run
`node --test tests/category-management.test.cjs tests/order-listing.test.cjs tests/order-status.test.cjs tests/order-cancellation.test.cjs`.
The Edge browser check exercised the confirmation dialog at desktop,
tablet, and mobile widths, including Escape, focus, loading, stale-order
recovery, return to the filtered listing, and the printed cancellation.

### Order Management — Stage 5

Product editing now sends the stock quantity displayed when the form
opened. Metadata-only edits preserve current stock. A deliberate absolute
stock edit uses that original quantity as an atomic update condition and
responds with 409 when checkout, cancellation, or another edit has changed
it. The existing product form asks the administrator to reload in that case.
Malformed checkout JSON returns 400. Unexpected checkout failures and
Order Details query failures log a safe Prisma code without customer data.

ESLint 9 uses Next.js Core Web Vitals and applies TypeScript rules to
TypeScript files. The Node integration tests retain their CommonJS format.
Three image optimization warnings remain in checkout, the cart, and Order
Details. Review image hosting and optimization during storefront performance
work. The dependency audit led to Next.js 15.5.29 and compatible patched
versions of cross-spawn and Effect.
The refreshed production dependency audit found zero advisories. The
full dependency audit lists six moderate entries in the development
TypeScript linting chain, all through minimatch. Review that dependency
chain during tooling maintenance. It is outside the production graph.

Read-only Neon checks confirmed the intended production branch, six
applied migrations with matching checksums, and an empty schema diff.
The cancellation enum, nullable metadata, foreign keys, history indexes,
and unique transition index were verified. The relationship checks found
zero orphaned order items, history rows, or products. The exact Order
Details projection loaded legacy orders with absent history and with null
cancellation metadata. The original Stage 3 rollout count comparison
remains unverified because its pre-migration values were unavailable.
Stage 4 rollout fingerprints and current audit integrity checks provide
separate evidence. Production lock contention and large-dataset search
performance are unmeasured. Use a disposable Neon branch for a future
concurrency or performance exercise.

#### Migration readiness and release order

1. Identify the direct database endpoint and confirm its project, branch,
   database, and schema against the intended Neon Console target. Check
   that recent recovery is available for that branch.
2. Run `npx.cmd prisma migrate status --config prisma7.config.ts` and review
   the local SQL and applied checksums. Use
   `npx.cmd prisma migrate diff --config prisma7.config.ts --from-config-datasource --to-schema prisma/schema.prisma --script --exit-code`
   to confirm the live difference matches the intended migration. Stop for
   unexpected migration history, schema drift, or destructive SQL.
3. Test on a disposable database. Keep the migration backward-compatible
   with the running application where possible. With approval, apply the
   migration over the direct connection using
   `npx.cmd prisma migrate deploy --config prisma7.config.ts` before deploying
   application code that selects the new fields.
4. Recheck migration status and schema, generate Prisma Client, and build
   the application. Run a read-only test of the real schema-dependent
   query on the target, including an existing record. Then release the
   compatible application and smoke-test it. Development server startup
   stays separate from migration deployment.

#### Audit commands

- `npx.cmd prisma validate --config prisma7.config.ts`
- `npx.cmd prisma generate --config prisma7.config.ts`
- `npm.cmd run build`
- `node node_modules/typescript/bin/tsc --noEmit --strict`
- `npm.cmd run lint`
- `node --test tests/category-management.test.cjs tests/order-listing.test.cjs tests/order-status.test.cjs tests/order-cancellation.test.cjs`
- `npm.cmd audit --omit=dev`, `npm.cmd audit`, and `git diff --check`

The production build, strict TypeScript, Prisma checks, ESLint with the
three warnings above, and all six integration tests passed. Integration
tests used disposable PGlite databases for lifecycle, validation, stale
edits, stock, rollback, concurrency, and regressions. Neon verification
was read-only.

The Stage 5 Edge session used disposable orders and read back all four
values from the real Clipboard API. It verified denied permissions and
missing email, details layout at 1440, 768, and 320 pixels, modal focus
and Escape, loading states, stale recovery, filtered navigation, and
print output. The browser also checked sign-in and sign-out, cart
persistence, and checkout through confirmation and stock deduction.
Signed-in production browser acceptance and cross-application clipboard
pasting remain manual checks.

Order Management is ready with minor issues. The open items are tooling
and performance follow-ups and the limits on production evidence above.
Public deployment readiness is a separate assessment.

### Customer Experience and UI Refinements — Phase 6.1

Guest checkout issues a signed tracking cookie for the new order. The
cookie is HttpOnly, is scoped to that order’s confirmation URL, and uses
Secure outside local HTTP loopback. The signature binds the order number
and a 90-day expiration to the application’s signing secret. Checkout
also sets a separate cookie so **Track latest order** in the storefront
footer can point to the latest order placed in that browser. Customers can
bookmark each confirmation URL and reopen it in the checkout browser.
Orders placed before this release have no guest tracking cookie. Clearing
cookies or rotating the signing secret ends existing guest access.
Tracking credentials stay in the checkout browser.

The confirmation URL also serves as the tracking page. It shows the saved
fulfillment and payment statuses separately. Pending uses the saved order
creation time. Later stages show recorded transition times in PKT when
available. A cancelled order has a separate final state. The tracking page
offers a copy control for the order number and uses the storefront button,
color, and spacing conventions. The timeline becomes vertical on narrow
screens and respects reduced-motion settings.

The page and its read-only `/order-confirmation/[orderNumber]/status`
endpoint validate the order cookie before querying PostgreSQL. The status
endpoint returns fulfillment status, payment status, and stage timestamps.
The initial page also reads the payment method. Tracking responses are
private and use `no-store`. Customer details, admin identities and
cancellation notes are outside the customer query. The status endpoint
allows ten requests per order per minute per running app instance.

The page polls every 25 seconds while visible and checks on tab return.
The client permits one active request, backs off after failed requests, and
honors the server’s retry delay. Customers can refresh manually. Automatic
polling ends after delivery or cancellation.

App Router metadata provides route-specific browser titles. Product titles
come from the same active product lookup as the product detail page.
Admin and customer order pages request no indexing and no link following.
The homepage collection link opens the full catalogue, and the category
links still filter the catalogue.

No schema changes are required. After `npm.cmd run build`, run
`node --test tests/category-management.test.cjs tests/order-listing.test.cjs tests/order-status.test.cjs tests/order-cancellation.test.cjs tests/customer-order-tracking.test.cjs`.
The tracking suite uses a disposable database and covers all six statuses,
transition timestamps, incomplete history, cross-order denial, no-store
headers, response redaction, the refresh limit, navigation and metadata.
Headless Edge checks used disposable orders and verified checkout,
clipboard copying, the footer return link, layouts at 320, 768 and 1440
pixels, reduced motion, automatic updates, network recovery, and polling
shutdown after delivery and cancellation.
Prisma schema validation passed. The migration status command returned a
schema-engine error. A read-only check of the configured Neon migration
table matched all six applied migration names and checksums to local SQL.

### Inventory Management — Phase 7.1

COD checkout already deducted stock immediately before inserting the Pending
order and its item snapshots in the same PostgreSQL transaction. Phase 7.1
keeps that point and records `Order.stockDeductedAt` in the same commit.
Checkout combines duplicate product lines before looking up availability,
with a limit of 1,000 units per product. Each decrement requires an active
product with enough stock and locks products in product ID order. An item or
order write failure rolls back the transaction. Fulfillment transitions only
update the status and audit history.

Eligible cancellations still require Pending payment on a COD order in
Pending, Confirmed, or Processing. The conditional status update allows one
request to cancel the order. When `stockDeductedAt` is present, cancellation
restores the saved quantities in product ID order, including for archived
products. The status change, restoration, and audit event commit together.
Orders with no recorded deduction can still be cancelled under those rules.
Their cancellation records the reason and returns zero restored units. The
admin dialog previews zero units and the order summary avoids claiming a
historical restoration for an order with an unverified deduction.

The application writes `Product.stockQuantity` during checkout, eligible
cancellation with a recorded deduction, product creation, and deliberate
admin stock edits. The existing admin edit compares the submitted original
quantity in the update itself and returns 409 on a conflict. Metadata-only
and archive edits omit stock. The schema initializes stock to zero when it
is omitted. The Prisma seed sets stock to ten when inserting a product and
omits stock when updating existing products.

The `20261208120000_record_order_stock_deduction` migration adds one nullable
column. Existing orders keep a null deduction marker, with no backfill or
stock adjustments. Apply the migration over the direct Neon connection after
approval, then release the checkout and cancellation changes together. Older
app instances still create unmarked orders and use the previous restoration
rule until they are replaced. The inventory dashboard and stock movement
history are reserved for later phases.

After `npm.cmd run build`, run `node --test tests/*.test.cjs`. The integration
suites use disposable PGlite databases. They cover combined quantities,
insufficient and archived stock, simultaneous checkout requests, a failed
product decrement and a failed order insert, repeated and concurrent
cancellations, legacy orders, and stale or concurrent admin stock changes.
The migration and schema diff were also checked on disposable native
PostgreSQL. A test transaction held the relevant row lock until both
application requests were waiting, then released it to verify a single
last-unit purchase, a single cancellation restoration, and an admin edit
that preserved a concurrent checkout deduction.

### Inventory Management — Phase 7.2

Active administrators can open Inventory from the dashboard. The page lists
active products with their category and current stock. All shows every
active product. Out of stock means zero units, Low stock means one through
five, and In stock starts at six. The product list shares the low-stock
threshold with Inventory.

Restock adds units with a bounded atomic increment. Correct count uses the
PostgreSQL row version (`xmin`) captured with the displayed quantity. Any
concurrent product update can invalidate the correction, including edits
that leave the quantity unchanged. A conflict shows the latest count and
lets the administrator review and submit again. Both writes require an
active product and an active administrator. Successful changes refresh the
quantity, badge, and filtered results. Phase 7.2 needs no migration.

After building, run `node --test tests/admin-inventory.test.cjs` for the
isolated inventory regression suite. Stock movement history is planned for
Phase 7.3.

### Inventory Management — Phase 7.3

The StockMovement table starts empty. Checkout deductions, eligible
cancellation restorations, Inventory restocks and corrections, and stock
corrections in Edit Product each append one movement per affected product.
Admin product creation and the Prisma seed record positive opening stock.
The seed updates existing product metadata without changing its count.
Failed operations, metadata-only edits, and unchanged counts add no rows.

Each movement commits with the stock write and any associated order change.
Atomic increments and decrements return the actual count after the write.
Inventory corrections read the previous count while checking the row version
and taking the product lock. Edit Product's conditional update verifies the
previous count under the write lock. Manual actions snapshot the active
administrator's ID and name from the server. Order movements retain the
order ID and number. The database checks the signed change and rejects
updates and deletions of movement rows.

Inventory and Manage Products both link to stock history. The page checks
active-admin access on every request and shows 20 movements per page, newest
first. The sequence follows the order each product's writes acquire its
row lock. Dates use Pakistan Standard Time. Archived products are reachable
from Manage Products. Product snapshots preserve the history URL after an
allowed permanent deletion. The existing order-item restriction still
blocks deletion of products referenced by orders.

Apply `20261208130000_add_stock_movement_history` over the direct Neon
connection after approval and before releasing the updated stock writers.
Run `npx.cmd prisma migrate deploy --config prisma7.config.ts` and regenerate
Prisma Client before building the release. History begins when requests run
through the updated application. The migration preserves existing balances
and adds no historical movements.

After building, run `node --test 'tests/*.test.cjs'` against the disposable
test databases. The stock movement suite checks attribution, rollbacks,
concurrent balances, archive and deletion, pagination, and authorization.

### Customer Directory — Phase 8.1

Active administrators can open Customers at `/admin/customers`. This read-only
directory groups orders by exact stored, nonblank checkout phone. Checkout trims
phone input but does not normalize national/international formats. Shared phones
share a history; differently formatted numbers remain separate. Names and emails
never determine grouping. These are checkout contacts, not verified identities.
Blank-phone legacy orders remain available through the existing Orders section.

The latest order snapshot supplies the displayed name, phone and optional email,
with creation time and order ID breaking ties. Search matches those latest fields
by case-insensitive literal substring, limited to 120 characters. All statuses
count, including cancelled orders. Directory and history each return 20 rows per
page, newest first, with bounded page input and out-of-range pages clamped.
Parameterized Prisma SQL performs directory grouping, counts and pagination in
PostgreSQL without per-contact queries or application-side full-table loading.
The aggregate still processes historical orders in PostgreSQL; production-scale
query timing has not been benchmarked.

`/admin/customers/[id]` uses an existing order ID as a contact anchor, never a raw
phone or email. Any order with the same phone opens the same history. If the
anchor is removed, its URL stops resolving. History links to existing order
details for saved delivery and order-specific contact information. Each page
rechecks the current active admin record before querying customer data, including
search and pagination requests. Responses are dynamic, private and no-store.
There is no schema migration and no change to checkout or order mutations.

After `npm.cmd run build`, run `node --test tests/admin-customers.test.cjs
tests/order-listing.test.cjs tests/admin-dashboard.test.cjs`. Tests use disposable
PGlite databases. Browser acceptance should check desktop/mobile navigation,
table scrolling, keyboard search and pagination, missing email, and opening an
order from repeat-contact history. No production customer data is needed.

### Delivery rates — Phase 8.3

At `/admin/dashboard/delivery-rates`, an active admin sets a PKR fee for
each province, city and area, then enables the zone. The migration starts
with no zones and nationwide coverage off. Configure at least one enabled
Karachi, Sindh zone before opening checkout. Switching on nationwide
coverage admits other explicitly enabled zones. Zero is a valid fee.
Saving a rate takes effect on the next quote. Concurrent admin edits use
the settings revision and require the losing editor to review current values.

Checkout checks the selected destination and quoted fee in integer paisa
under the same transaction as stock deduction. A changed quote requires
another submission. Order Details records the actual rider expense separately
and shows the difference from the saved customer fee. Guest confirmation
uses the amounts captured at checkout.

Geoapify suggestions are optional. Set `NEXT_PUBLIC_GEOAPIFY_KEY` before
building to enable them. This key is visible to browsers. Configure its
allowed website origins and HTTP referrers in Geoapify. Typing an address
requests suggestions for Pakistan using the selected area and city. When
the text or suggestion does not clearly match, the customer can confirm
the area manually. Manual entry also works without a key or during an outage.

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

Category Management stages 1–5 are complete. The Order Management Stage 3
migration is applied and verified on Neon. The Stage 4 cancellation
migration is also applied and verified on Neon. Phase 6 passed its audit
and manual acceptance. Phase 6.1 awaits acceptance before Phase 7.

Upcoming modules:
- Inventory Management (pending approval)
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
