import { Truck, ClipboardList, Clock3, FolderPlus, LayoutDashboard, Package, PackagePlus, ReceiptText, Shapes, Users, Warehouse } from "lucide-react";

export const adminSections = [
  { name: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard, keywords: "home overview reports analytics earnings revenue sales profits expense" },
  { name: "Products", href: "/admin/dashboard/products", icon: Package, keywords: "manage catalogue catalog items prices edit archive restore" },
  { name: "Categories", href: "/admin/dashboard/categories", icon: Shapes, keywords: "manage category collections groups edit" },
  { name: "Orders", href: "/admin/dashboard/orders", icon: ClipboardList, keywords: "view orders fulfillment payments delivery cancellation COD" },
  { name: "COD reconciliation", href: "/admin/dashboard/cod-reconciliation", icon: ReceiptText, keywords: "report settlement remittance collection payout courier withheld outstanding" },
  { name: "Customers", href: "/admin/customers", icon: Users, keywords: "checkout contacts phone email order history" },
  { name: "Inventory", href: "/admin/inventory", icon: Warehouse, keywords: "stock levels quantities restock correct count history movements" },
  { name: "Delivery rates", href: "/admin/dashboard/delivery-rates", icon: Truck, keywords: "shipping zones fees coverage riders" },
];

export const pendingOrdersHref = "/admin/dashboard/orders?status=PENDING";

export const searchablePages = [
  ...adminSections,
  { name: "Add Product", href: "/admin/dashboard/products/new", icon: PackagePlus, keywords: "new create product catalogue item" },
  { name: "Create Category", href: "/admin/dashboard/categories/new", icon: FolderPlus, keywords: "new add category categories collection group" },
  { name: "Pending Orders", href: pendingOrdersHref, icon: Clock3, keywords: "awaiting confirmation pending orders" },
];
