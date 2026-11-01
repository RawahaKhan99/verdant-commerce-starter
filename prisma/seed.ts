
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../app/generated/prisma/client";
import { products } from "../data/products";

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

  for (const name of categoryNames) {
    const slug = makeSlug(name);

    await prisma.category.upsert({
      where: { slug },
      update: { name },
      create: { name, slug },
    });
  }

  // Create or update products by their unique slug.
  for (const product of products) {
    const categorySlug = makeSlug(product.category);

    await prisma.product.upsert({
      where: { slug: product.slug },
      update: {
        name: product.name,
        category: { connect: { slug: categorySlug } },
        price: product.price,
        oldPrice: product.oldPrice ?? null,
        rating: product.rating,
        reviews: product.reviews,
        badge: product.badge ?? null,
        image: product.image,
        description: product.description,
        details: product.details,
      },
      create: {
        id: product.id,
        slug: product.slug,
        name: product.name,
        category: { connect: { slug: categorySlug } },
        price: product.price,
        oldPrice: product.oldPrice ?? null,
        rating: product.rating,
        reviews: product.reviews,
        badge: product.badge ?? null,
        image: product.image,
        description: product.description,
        details: product.details,
        stockQuantity: 10,
      },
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
