
# Verdant Commerce — Codex Instructions

## Project overview
Verdant Commerce is a full-stack ecommerce application
primarily targeting the Pakistani market.

The application has a customer-facing storefront and
a protected administration panel.

## Technology stack
- Next.js 15 App Router
- React 19
- TypeScript
- Tailwind CSS
- Prisma ORM 7
- Neon PostgreSQL
- Auth.js / NextAuth
- Node.js
- Cash on Delivery (COD)

## Architecture
- Storefront: app/(store)/
- Admin dashboard: app/admin/dashboard/
- API endpoints: app/api/
- Database schema: prisma/schema.prisma
- Database client: lib/prisma.ts
- Cart management: lib/cart-context.tsx
- Shared product type: types/product.ts
- Prisma configuration: prisma7.config.ts

## Development guidelines
1. Inspect relevant existing files before editing.
2. Preserve the existing design and functionality.
3. Use strict TypeScript and avoid unnecessary `any`.
4. Follow existing naming conventions and architecture.
5. Use Prisma for database operations.
6. Protect administrative API routes with authentication
   and active-administrator authorization.
7. Validate untrusted request data on the server.
8. Do not trust client-submitted product prices or stock.
9. Preserve historical orders and database relationships.
10. Implement one functional module at a time.
11. Explain important architectural decisions.
12. Prefer minimal changes rather than broad rewrites.

## Database safety
- Never reset or drop the production database.
- Never delete existing migrations without approval.
- Do not execute destructive database changes without
  explicitly requesting approval.
- Never expose .env files, database URLs, or credentials.
- Use the configured direct database connection
  for Prisma migrations.
- Keep existing database records intact.

## Product management rules
- Archived products are hidden from the storefront.
- Archived products cannot be purchased.
- Archiving must preserve product and order history.
- Products referenced by orders cannot be hard deleted.
- Product stock must be validated during checkout.
- Existing cart and checkout behavior must remain intact.

## Testing workflow
After implementing changes:
1. Run relevant checks and npm run build.
2. Report any errors.
3. Explain which files were modified.
4. Provide a concise manual testing checklist.
5. Do not claim success for tests that were not run.

## Project context
Read docs/PROJECT_CONTEXT.md before beginning major work.

## Collaboration preference
The developer is learning full-stack development.
Explain significant changes and their purpose.
Do not overengineer solutions or introduce unnecessary
dependencies.
