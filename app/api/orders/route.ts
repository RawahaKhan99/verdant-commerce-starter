
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

// Our initial COD delivery fee.
// We can make this configurable later.
const DELIVERY_FEE = 0;

class OrderRequestError extends Error {
  constructor(
    message: string,
    public status: number = 400
  ) {
    super(message);
    this.name = "OrderRequestError";
  }
}

class InsufficientStockError extends Error {
  constructor(public productName: string) {
    super(`Insufficient stock for ${productName}.`);
    this.name = "InsufficientStockError";
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();

    if (!isObject(body)) {
      throw new OrderRequestError("Invalid request body.");
    }

    const customer = body.customer;
    const delivery = body.delivery;
    const submittedItems = body.items;

    if (!isObject(customer) || !isObject(delivery)) {
      throw new OrderRequestError("Customer and delivery details are required.");
    }

    // Validate customer information.
    const customerName = getOptionalString(customer.name);
    const customerPhone = getOptionalString(customer.phone);
    const customerEmail = getOptionalString(customer.email);

    if (!customerName || customerName.length > 100) {
      throw new OrderRequestError("Please provide a valid customer name.");
    }

    if (!customerPhone) {
      throw new OrderRequestError("Customer phone number is required.");
    }

    const normalizedPhone = customerPhone.replace(/[\s()-]/g, "");

    if (!/^\+?\d{10,15}$/.test(normalizedPhone)) {
      throw new OrderRequestError("Please provide a valid phone number.");
    }

    if (
      customerEmail &&
      (customerEmail.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail))
    ) {
      throw new OrderRequestError("Please provide a valid email address.");
    }

    // Validate delivery information.
    const addressLine1 = getOptionalString(delivery.addressLine1);
    const addressLine2 = getOptionalString(delivery.addressLine2);
    const city = getOptionalString(delivery.city);
    const province = getOptionalString(delivery.province);
    const postalCode = getOptionalString(delivery.postalCode);
    const deliveryInstructions = getOptionalString(
      delivery.instructions
    );

    if (!addressLine1 || addressLine1.length > 250) {
      throw new OrderRequestError("A valid delivery address is required.");
    }

    if (!city || city.length > 100) {
      throw new OrderRequestError("Please provide a valid city.");
    }

    if (!province || province.length > 100) {
      throw new OrderRequestError("Please provide a valid province.");
    }

    if (postalCode && postalCode.length > 20) {
      throw new OrderRequestError("Postal code is too long.");
    }

    if (deliveryInstructions && deliveryInstructions.length > 500) {
      throw new OrderRequestError("Delivery instructions are too long.");
    }

    // Validate cart items.
    if (
      !Array.isArray(submittedItems) ||
      submittedItems.length === 0 ||
      submittedItems.length > 20
    ) {
      throw new OrderRequestError("Your cart is empty or invalid.");
    }

    // Combine duplicate product IDs.
    const quantities = new Map<string, number>();

    for (const item of submittedItems) {
      if (!isObject(item)) {
        throw new OrderRequestError("Invalid cart item.");
      }

      const productId = getOptionalString(item.productId);
      const quantity = item.quantity;

      if (
        !productId ||
        productId.length > 100 ||
        typeof quantity !== "number" ||
        !Number.isSafeInteger(quantity) ||
        quantity < 1 ||
        quantity > 99
      ) {
        throw new OrderRequestError("Invalid product or quantity.");
      }

      const newQuantity = (quantities.get(productId) ?? 0) + quantity;

      if (newQuantity > 99) {
        throw new OrderRequestError(
          "Maximum quantity per product is 99."
        );
      }

      quantities.set(productId, newQuantity);
    }

    const orderItems = Array.from(
      quantities,
      ([productId, quantity]) => ({ productId, quantity })
    ).sort((a, b) => a.productId.localeCompare(b.productId));

    // Create the order and update inventory in one transaction.
    const order = await prisma.$transaction(async (tx) => {
      const products = await tx.product.findMany({
        where: {
          id: { in: orderItems.map((item) => item.productId) },
        },
      });

      if (products.length !== orderItems.length) {
        throw new OrderRequestError(
          "One or more products could not be found.",
          404
        );
      }

      const productMap = new Map(
        products.map((product) => [product.id, product])
      );

      let subtotalCents = 0;

      const itemsToCreate = orderItems.map((item) => {
        const product = productMap.get(item.productId);

        if (!product) {
          throw new OrderRequestError("Product not found.", 404);
        }

        // Prices are stored to two decimal places.
        const unitPriceCents = Math.round(
          Number(product.price) * 100
        );

        const lineTotalCents = unitPriceCents * item.quantity;

        subtotalCents += lineTotalCents;

        return {
          productId: product.id,
          productName: product.name,
          productSlug: product.slug,
          unitPrice: product.price,
          quantity: item.quantity,
          lineTotal: (lineTotalCents / 100).toFixed(2),
        };
      });

      const deliveryFeeCents = Math.round(DELIVERY_FEE * 100);
      const totalCents = subtotalCents + deliveryFeeCents;

      // Atomically check and deduct stock.
      // This prevents concurrent orders from overselling inventory.
      for (const item of orderItems) {
        const product = productMap.get(item.productId)!;

        const stockUpdate = await tx.product.updateMany({
          where: {
            id: product.id,
            stockQuantity: { gte: item.quantity },
          },
          data: {
            stockQuantity: { decrement: item.quantity },
          },
        });

        if (stockUpdate.count !== 1) {
          throw new InsufficientStockError(product.name);
        }
      }

      // Generate a customer-friendly unique order number.
      const orderNumber =
        `VC-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`;

      // Save the order and its items.
      return tx.order.create({
        data: {
          orderNumber,

          customerName,
          customerEmail,
          customerPhone: normalizedPhone,

          addressLine1,
          addressLine2,
          city,
          province,
          postalCode,
          deliveryInstructions,

          subtotal: (subtotalCents / 100).toFixed(2),
          deliveryFee: (deliveryFeeCents / 100).toFixed(2),
          total: (totalCents / 100).toFixed(2),

          paymentMethod: "COD",
          paymentStatus: "PENDING",
          status: "PENDING",

          items: {
            create: itemsToCreate,
          },
        },
        include: {
          items: true,
        },
      });
    });

    return NextResponse.json(
      {
        message: "Order placed successfully.",
        order: {
          id: order.id,
          orderNumber: order.orderNumber,
          status: order.status,
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
          subtotal: order.subtotal.toString(),
          deliveryFee: order.deliveryFee.toString(),
          total: order.total.toString(),
          createdAt: order.createdAt,
          items: order.items.map((item) => ({
            productName: item.productName,
            quantity: item.quantity,
            unitPrice: item.unitPrice.toString(),
            lineTotal: item.lineTotal.toString(),
          })),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof OrderRequestError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }

    if (error instanceof InsufficientStockError) {
      return NextResponse.json(
        {
          error: `Sorry, ${error.productName} no longer has enough stock. Please review your cart.`,
        },
        { status: 409 }
      );
    }

    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Invalid JSON request." },
        { status: 400 }
      );
    }

    console.error("Failed to create order:", error);

    return NextResponse.json(
      { error: "Unable to place your order. Please try again." },
      { status: 500 }
    );
  }
}
