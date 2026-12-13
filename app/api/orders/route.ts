import { calculateDelivery } from "@/lib/delivery-rates";

import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { stockMovement, type StockMovementProduct } from "@/lib/stock-movement";
import { createTrackingAccess, latestOrderCookie, trackingCookie, trackingMaxAge, trackingRoot } from "@/lib/customer-order-access";

export const runtime = "nodejs";

const maxQuantityPerProduct = 1000;

type CustomerInfo = {
  name: string;
  phone: string;
  email: string | null;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  province: string;
  postalCode: string | null;
  deliveryInstructions: string | null;
};

class OrderError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public code?: string,
    public prices?: Record<string, number>
  ) {
    super(message);
    this.name = "OrderError";
  }
}

function isObject(
  value: unknown
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function optionalString(
  value: unknown
): string | null {
  const text = readString(value);
  return text || null;
}

// Convert a database price to whole paisa,
// avoiding fractional floating-point totals.
function toPaisa(value: string): number {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) {
    throw new OrderError("Invalid product price.", 500);
  }

  const [rupees, fraction = ""] = value.split(".");
  const result =
    Number(rupees) * 100 +
    Number(fraction.padEnd(2, "0"));

  if (!Number.isSafeInteger(result)) {
    throw new OrderError("Invalid product price.", 500);
  }

  return result;
}

function fromPaisa(value: number): string {
  return (value / 100).toFixed(2);
}

export async function POST(request: NextRequest) {
  try {
    const fetchSite = request.headers.get("sec-fetch-site");
    if (fetchSite === "cross-site" || fetchSite === "same-site") {
      throw new OrderError("Please place your order from the storefront.", 403);
    }
    const body: unknown = await request.json().catch(() => null);

    if (!isObject(body)) {
      throw new OrderError(
        "Invalid order information.",
        400
      );
    }

    // 1. Validate customer information.
    if (!isObject(body.customer)) {
      throw new OrderError(
        "Customer information is required.",
        400
      );
    }

    const input = body.customer;

    const customer: CustomerInfo = {
      name: readString(input.name),
      phone: readString(input.phone),
      email: optionalString(input.email),
      addressLine1: readString(input.addressLine1),
      addressLine2: optionalString(input.addressLine2),
      city: readString(input.city),
      province: readString(input.province),
      postalCode: optionalString(input.postalCode),
      deliveryInstructions: optionalString(
        input.deliveryInstructions
      ),
    };

    if (
      !customer.name ||
      !customer.phone ||
      !customer.addressLine1 ||
      !customer.city ||
      !customer.province
    ) {
      throw new OrderError(
        "Please provide all required customer and delivery information.",
        400
      );
    }

    if (
      customer.email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        customer.email
      )
    ) {
      throw new OrderError(
        "Please enter a valid email address.",
        400
      );
    }

    // 2. Validate cart items.
    if (
      !Array.isArray(body.items) ||
      body.items.length === 0 ||
      body.items.length > 100
    ) {
      throw new OrderError(
        "Your cart is empty or invalid.",
        400
      );
    }

    const quantities = new Map<string, number>();

    for (const item of body.items) {
      if (!isObject(item)) {
        throw new OrderError("Invalid cart item.", 400);
      }

      const productId =
        readString(item.productId) ||
        (isObject(item.product)
          ? readString(item.product.id)
          : "");

      const quantity = item.quantity;

      if (
        !productId ||
        typeof quantity !== "number" ||
        !Number.isInteger(quantity) ||
        quantity <= 0 ||
        quantity > maxQuantityPerProduct
      ) {
        throw new OrderError(
          "Invalid product or cart quantity.",
          400
        );
      }

      const totalQuantity = (quantities.get(productId) ?? 0) + quantity;
      if (totalQuantity > maxQuantityPerProduct) {
        throw new OrderError("Invalid product or cart quantity.", 400);
      }
      quantities.set(productId, totalQuantity);
    }

    const cartItems = Array.from(quantities, ([productId, quantity]) => ({ productId, quantity }));

    // Prepare guest access before writing the order, so signing failures leave stock intact.
    const orderNumber =
      "VC-" +
      Date.now().toString(36).toUpperCase() +
      "-" +
      randomUUID().slice(0, 8).toUpperCase();
    const trackingAccess = createTrackingAccess(orderNumber);

    // 3. Database transaction.
    const order = await prisma.$transaction(
      async (tx) => {
        const productIds = cartItems.map(
          (item) => item.productId
        );

        const products = await tx.product.findMany({
          where: {
            id: { in: productIds },
          },
          select: {
            id: true,
            name: true,
            slug: true,
            price: true,
            stockQuantity: true,
            isArchived: true,
          },
        });

        const productMap = new Map(
          products.map((product) => [
            product.id,
            product,
          ])
        );

        let subtotalPaisa = 0;

        const orderItems: {
          productId: string;
          productName: string;
          productSlug: string;
          unitPrice: string;
          quantity: number;
          lineTotal: string;
        }[] = [];

        // 4. Validate product availability and price.
        for (const item of cartItems) {
          const product = productMap.get(
            item.productId
          );

          if (!product || product.isArchived) {
            throw new OrderError(
              "One or more products are no longer available for purchase. Please update your cart.",
              409
            );
          }

          if (product.stockQuantity < item.quantity) {
            throw new OrderError(
              `Insufficient stock for "${product.name}".`,
              409
            );
          }

          const unitPaisa = toPaisa(
            product.price.toString()
          );

          const linePaisa =
            unitPaisa * item.quantity;

          if (!Number.isSafeInteger(linePaisa)) {
            throw new OrderError(
              "Order total exceeds the supported limit.",
              400
            );
          }

          subtotalPaisa += linePaisa;

          if (!Number.isSafeInteger(subtotalPaisa)) {
            throw new OrderError(
              "Order total exceeds the supported limit.",
              400
            );
          }

          orderItems.push({
            productId: product.id,
            productName: product.name,
            productSlug: product.slug,
            unitPrice: product.price.toString(),
            quantity: item.quantity,
            lineTotal: fromPaisa(linePaisa),
          });
        }

        const zone = await calculateDelivery(tx, customer.city, customer.province, readString(input.area));
        if (!zone) throw new OrderError("Delivery is unavailable for this area. Select an enabled delivery area.", 400, "COVERAGE_CHANGED");
        if (input.quotedFeePaisa !== zone.feePaisa) {
          throw new OrderError("Delivery fee changed. Review the updated total before placing your order.", 409, "RATE_CHANGED");
        }
        if ("quotedSubtotalPaisa" in body && body.quotedSubtotalPaisa !== subtotalPaisa) {
          throw new OrderError("Product prices changed. Review the updated subtotal.", 409, "PRICES_CHANGED",
            Object.fromEntries(orderItems.map(item => [item.productId, toPaisa(item.unitPrice)])));
        }
        const totalPaisa = subtotalPaisa + zone.feePaisa;
        if (totalPaisa > 9_999_999_999) throw new OrderError("Order total exceeds the supported limit.", 400);

        // 5. Deduct stock conditionally.
        // If the product is archived or stock becomes
        // insufficient, the transaction is rolled back.
        const deductions: { product: StockMovementProduct; quantityBefore: number }[] = [];
        for (const item of cartItems.toSorted((a, b) => a.productId.localeCompare(b.productId))) {
          const [product] = await tx.product.updateManyAndReturn({
            where: {
              id: item.productId,
              isArchived: false,
              stockQuantity: {
                gte: item.quantity,
              },
            },
            data: {
              stockQuantity: {
                decrement: item.quantity,
              },
            },
            select: { id: true, name: true, stockQuantity: true },
          });

          if (!product) {
            throw new OrderError(
              "A product became unavailable or its stock changed. Please review your cart.",
              409
            );
          }
          deductions.push({ product, quantityBefore: product.stockQuantity + item.quantity });
        }

        // 6. Create order with historical snapshots.
        const createdOrder = await tx.order.create({
          data: {
            orderNumber,

            customerName: customer.name,
            customerPhone: customer.phone,
            customerEmail: customer.email,

            addressLine1: customer.addressLine1,
            addressLine2: customer.addressLine2,
            city: customer.city,
            province: customer.province,
            postalCode: customer.postalCode,
            deliveryInstructions:
              customer.deliveryInstructions,

            subtotal: fromPaisa(subtotalPaisa),
            deliveryArea: zone.area,
            deliveryFee: fromPaisa(zone.feePaisa),
            total: fromPaisa(totalPaisa),
            currency: "PKR",

            paymentMethod: "COD",
            paymentStatus: "PENDING",
            status: "PENDING",
            stockDeductedAt: new Date(),

            items: {
              create: orderItems,
            },
          },
          select: {
            id: true,
            orderNumber: true,
          },
        });

        await tx.stockMovement.createMany({
          data: deductions.map(({ product, quantityBefore }) =>
            stockMovement(product, quantityBefore, "ORDER_DEDUCTION", {
              orderId: createdOrder.id,
              orderNumber: createdOrder.orderNumber,
            })),
        });
        return createdOrder;
      },
      {
        isolationLevel: "ReadCommitted",
        maxWait: 10000,
        timeout: 20000,
      }
    );

    const response = NextResponse.json(
      {
        message: "Order placed successfully.",
        orderNumber: order.orderNumber,
      },
      { status: 201, headers: { "Cache-Control": "private, no-store" } }
    );
    const host = URL.parse(`http://${request.headers.get("host") ?? ""}`)?.hostname;
    const isLoopback = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
    const configuredOrigin = URL.parse(process.env.AUTH_URL || process.env.NEXTAUTH_URL || "");
    const options = {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: request.nextUrl.protocol === "https:" || configuredOrigin?.protocol === "https:" || !isLoopback,
      maxAge: trackingMaxAge,
    };
    response.cookies.set(trackingCookie, trackingAccess, { ...options, path: `${trackingRoot}/${order.orderNumber}` });
    response.cookies.set(latestOrderCookie, order.orderNumber, { ...options, path: trackingRoot });
    return response;

  } catch (error) {
    if (error instanceof OrderError) {
      return NextResponse.json(
        { error: error.message, code: error.code, prices: error.prices },
        { status: error.statusCode }
      );
    }

    const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : "unexpected";
    console.error("Failed to create order", code);

    return NextResponse.json(
      {
        error:
          "Unable to place your order. Please try again.",
      },
      { status: 500 }
    );
  }
}
