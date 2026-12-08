import { Storefront } from "@/components/storefront";
import type { Metadata } from "next";

export const metadata: Metadata = { title: { absolute: "Verdant Commerce | Shop Online" } };

export default function HomePage() {
  return <Storefront />;
}
