
export type Product = {
  id: string;
  slug: string;
  name: string;
  category: string;
  categorySlug?: string;
  price: number;
  oldPrice?: number;
  rating: number;
  reviews: number;
  badge?: string;
  image: string;
  description: string;
  details: string[];
  stockQuantity: number;
  createdAt?: string;
};
