export type Product = {
  id: string;
  slug: string;
  name: string;
  category: string;
  price: number;
  oldPrice?: number;
  rating: number;
  reviews: number;
  badge?: string;
  image: string;
  description: string;
  details: string[];
};

export const products: Product[] = [
  {
    id: "p-001", slug: "everyday-ceramic-mug", name: "Everyday Ceramic Mug", category: "Home & Living",
    price: 1850, oldPrice: 2200, rating: 4.9, reviews: 128, badge: "BESTSELLER",
    image: "https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=1000&q=85",
    description: "A quietly beautiful mug for slow mornings, afternoon tea, and all the little rituals in between. Made for daily use with a timeless, tactile finish.",
    details: ["Thoughtful everyday design", "Easy-care ceramic finish", "Packed carefully for delivery"]
  },
  {
    id: "p-002", slug: "botanical-hand-wash", name: "Botanical Hand Wash", category: "Self Care",
    price: 1250, rating: 4.8, reviews: 86, badge: "CUSTOMER FAVOURITE",
    image: "https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=1000&q=85",
    description: "A fresh, botanical-inspired hand wash that makes an everyday essential feel a little more considered. A clean-looking addition to your sink or vanity.",
    details: ["Fresh botanical-inspired scent", "Minimal bottle design", "A thoughtful daily essential"]
  },
  {
    id: "p-003", slug: "linen-market-tote", name: "Linen Market Tote", category: "Accessories",
    price: 2100, oldPrice: 2500, rating: 4.7, reviews: 54, badge: "SAVE 16%",
    image: "https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=1000&q=85",
    description: "Your grab-and-go carryall for market runs, books, and everyday essentials. A relaxed shape that pairs easily with almost anything.",
    details: ["Roomy everyday carry space", "Lightweight and easy to fold", "Designed for repeat use"]
  },
  {
    id: "p-004", slug: "soft-knit-throw", name: "Soft Knit Throw", category: "Home & Living",
    price: 4600, rating: 4.9, reviews: 42,
    image: "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1000&q=85",
    description: "A cosy layer for your reading chair, sofa, or bed. Soft texture and an understated palette make it easy to style throughout the year.",
    details: ["Soft, cosy texture", "Easy-to-style neutral tone", "Lovely for sofas and beds"]
  },
  {
    id: "p-005", slug: "daily-care-set", name: "Daily Care Set", category: "Self Care",
    price: 2950, oldPrice: 3400, rating: 4.8, reviews: 73, badge: "GIFT PICK",
    image: "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=1000&q=85",
    description: "A simple care bundle for the everyday reset. Designed to look lovely on a shelf and make gifting feel effortless.",
    details: ["Ready-to-gift presentation", "A simple self-care ritual", "Suitable for everyday routines"]
  },
  {
    id: "p-006", slug: "minimal-desk-lamp", name: "Minimal Desk Lamp", category: "Home & Living",
    price: 5750, rating: 4.6, reviews: 31,
    image: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=1000&q=85",
    description: "A clean-lined lamp that brings a warm glow to a desk, bedside table, or reading corner without stealing the whole show.",
    details: ["Minimal silhouette", "Designed for desks and bedside tables", "A warm accent for your space"]
  },
  {
    id: "p-007", slug: "glass-water-bottle", name: "Glass Water Bottle", category: "Accessories",
    price: 1650, rating: 4.7, reviews: 97,
    image: "https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=1000&q=85",
    description: "A simple refillable bottle to keep close at your desk, in your bag, or on the move. Clean design, everyday usefulness.",
    details: ["Reusable everyday essential", "Easy-to-carry shape", "Simple, clean design"]
  },
  {
    id: "p-008", slug: "weekend-journal", name: "Weekend Journal", category: "Stationery",
    price: 980, rating: 4.9, reviews: 63, badge: "NEW",
    image: "https://images.unsplash.com/photo-1531346878377-a5be20888e57?auto=format&fit=crop&w=1000&q=85",
    description: "A little space for plans, notes, lists, and thoughts. Keep it on your desk or take it along for a slower, more intentional weekend.",
    details: ["For notes, lists, and ideas", "A lovely desk companion", "A thoughtful small gift"]
  }
];

export const categories = ["All products", "Home & Living", "Self Care", "Accessories", "Stationery"];

export function formatPrice(amount: number) {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    maximumFractionDigits: 0
  }).format(amount).replace("PKR", "Rs.");
}
