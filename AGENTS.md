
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

1. Inspect all relevant files, dependencies, and existing
   implementations before modifying code.

2. Preserve existing functionality, UI consistency,
   database records, and established architecture.

3. Implement every feature with appropriate server-side
   validation and error handling.

4. Run `npm run build` and relevant automated tests
   after implementing changes.

5. Review authentication, authorization, input validation,
   and potential security vulnerabilities.

6. Use strict TypeScript and avoid unnecessary `any`.

7. Follow existing naming conventions and project structure.

8. Use Prisma ORM for database operations.

9. Never trust client-submitted prices, stock quantities,
   permissions, or other sensitive information.

10. Implement one functional module at a time.

11. Explain important code modifications, architectural
    decisions, and their purpose.

12. Provide a concise manual testing checklist after
    completing each implementation.

13. Prefer minimal, maintainable changes over unnecessary
    refactoring or introducing new dependencies.

14. Do not claim tests passed unless they were actually run.

15. Ask for approval before making destructive database
    changes or significant architectural modifications.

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
