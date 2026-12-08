
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../app/generated/prisma/client";
import { products } from "../data/products";
import { stockMovement } from "../lib/stock-movement";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is missing from the environment.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

function makeSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

async function main() {
  // Create or update categories first.
  const categoryNames = [...new Set(products.map((p) => p.category))];
  const categoryIds = new Map<string, string>();

  for (const name of categoryNames) {
    const slug = makeSlug(name);

    const category = await prisma.category.upsert({
      where: { slug },
      update: { name },
      create: { name, slug },
    });
    categoryIds.set(name, category.id);
  }

  // Create or update products by their unique slug.
  for (const product of products) {
    const categoryId = categoryIds.get(product.category);
    if (!categoryId) throw new Error("Seed product category is missing.");
    const metadata = {
      name: product.name,
      categoryId,
      price: product.price,
      oldPrice: product.oldPrice ?? null,
      rating: product.rating,
      reviews: product.reviews,
      badge: product.badge ?? null,
      image: product.image,
      description: product.description,
      details: product.details,
    };

    await prisma.$transaction(async (tx) => {
      const [created] = await tx.product.createManyAndReturn({
        data: { ...metadata, id: product.id, slug: product.slug, stockQuantity: 10 },
        skipDuplicates: true,
        select: { id: true, name: true, stockQuantity: true },
      });
      if (created) {
        await tx.stockMovement.create({ data: stockMovement(created, 0, "OPENING_STOCK") });
      } else {
        await tx.product.update({ where: { slug: product.slug }, data: metadata });
      }
    });
  }

  console.log(
    `Seed complete: ${categoryNames.length} categories and ${products.length} products processed.`
  );
}

main()
  .catch((error) => {
    console.error("Database seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
