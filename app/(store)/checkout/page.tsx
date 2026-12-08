
"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/lib/cart-context";
import { formatPrice } from "@/lib/format-price";

export default function CheckoutPage() {
  const { items, subtotal, clearCart } = useCart();
  const router = useRouter();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const deliveryFee = 0;
  const total = subtotal + deliveryFee;

  
async function handleSubmit(
  event: React.FormEvent<HTMLFormElement>
) {
  event.preventDefault();

  if (isSubmitting || items.length === 0) return;

  setIsSubmitting(true);
  setErrorMessage("");

  try {
    const formData = new FormData(event.currentTarget);

    // Prepare customer information.
    const customer = {
      name: String(formData.get("name") || "").trim(),
      phone: String(formData.get("phone") || "").trim(),
      email: String(formData.get("email") || "").trim(),

      // Delivery information
      addressLine1: String(
        formData.get("addressLine1") || ""
      ).trim(),

      addressLine2: String(
        formData.get("addressLine2") || ""
      ).trim(),

      city: String(formData.get("city") || "").trim(),

      province: String(
        formData.get("province") || ""
      ).trim(),

      postalCode: String(
        formData.get("postalCode") || ""
      ).trim(),

      deliveryInstructions: String(
        formData.get("instructions") || ""
      ).trim(),
    };

    // Prepare cart items.
    const orderItems = items.map(({ product, quantity }) => ({
      productId: product.id,
      quantity,
    }));

    // Submit order to the backend.
    const response = await fetch("/api/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        customer,
        items: orderItems,
      }),
    });

    // Read and validate the API response.
    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error || "Unable to place your order."
      );
    }

    // Verify that the backend returned an order number.
    if (
      typeof result.orderNumber !== "string" ||
      !result.orderNumber.trim()
    ) {
      throw new Error(
        "The server returned an invalid order confirmation."
      );
    }

    // Clear cart only after successful order creation.
    clearCart();

    // Redirect to order confirmation.
    router.push(
      `/order-confirmation/${encodeURIComponent(
        result.orderNumber
      )}?placed=1`
    );

  } catch (error) {
    setErrorMessage(
      error instanceof Error
        ? error.message
        : "Something went wrong. Please try again."
    );

  } finally {
    setIsSubmitting(false);
  }
}
  
  if (items.length === 0) {
    return (
      <main className="container" style={{ padding: "80px 20px", textAlign: "center" }}>
        <h1>Your bag is empty</h1>
        <p>Add some products before proceeding to checkout.</p>
        <Link href="/#shop" className="button-primary">
          Continue shopping →
        </Link>
      </main>
    );
  }

  return (
    <main className="container" style={{ padding: "50px 20px 80px" }}>
      <div style={{ marginBottom: 35 }}>
        <p style={{ color: "#718276", fontSize: 13 }}>
          Home / Cart / Checkout
        </p>

        <h1 style={{ fontSize: 38, marginTop: 12 }}>
          Checkout
        </h1>

        <p style={{ color: "#718276", marginTop: 8 }}>
          Complete your details to place your order.
        </p>
      </div>

      <div
        className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.9fr)]"
        style={{ alignItems: "start" }}
      >
        {/* Customer and delivery form */}
        <section>
          <form onSubmit={handleSubmit}>
            <h2 style={{ fontSize: 23, marginBottom: 22 }}>
              Customer information
            </h2>

            <div style={{ display: "grid", gap: 18 }}>
              <label>
                Full name *
                <input
                  name="name"
                  type="text"
                  required
                  maxLength={100}
                  autoComplete="name"
                  placeholder="Enter your full name"
                  className="checkout-input"
                />
              </label>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 16,
                }}
              >
                <label>
                  Phone number *
                  <input
                    name="phone"
                    type="tel"
                    required
                    autoComplete="tel"
                    placeholder="03001234567"
                    className="checkout-input"
                  />
                </label>

                <label>
                  Email (optional)
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    className="checkout-input"
                  />
                </label>
              </div>
            </div>

            <hr style={{ margin: "32px 0", borderColor: "#e5ebe5" }} />

            <h2 style={{ fontSize: 23, marginBottom: 22 }}>
              Delivery information
            </h2>

            <div style={{ display: "grid", gap: 18 }}>
              <label>
                Street address *
                <input
                  name="addressLine1"
                  type="text"
                  required
                  maxLength={250}
                  autoComplete="address-line1"
                  placeholder="House number, street, area"
                  className="checkout-input"
                />
              </label>

              <label>
                Apartment, suite, etc. (optional)
                <input
                  name="addressLine2"
                  type="text"
                  autoComplete="address-line2"
                  placeholder="Apartment or floor"
                  className="checkout-input"
                />
              </label>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 16,
                }}
              >
                <label>
                  City *
                  <input
                    name="city"
                    type="text"
                    required
                    maxLength={100}
                    autoComplete="address-level2"
                    placeholder="e.g. Karachi"
                    className="checkout-input"
                  />
                </label>

                <label>
                  Province *
                  <select
                    name="province"
                    required
                    defaultValue=""
                    className="checkout-input"
                  >
                    <option value="" disabled>
                      Select province
                    </option>
                    <option value="Sindh">Sindh</option>
                    <option value="Punjab">Punjab</option>
                    <option value="Khyber Pakhtunkhwa">
                      Khyber Pakhtunkhwa
                    </option>
                    <option value="Balochistan">Balochistan</option>
                    <option value="Islamabad">Islamabad</option>
                    <option value="Gilgit-Baltistan">
                      Gilgit-Baltistan
                    </option>
                    <option value="Azad Jammu and Kashmir">
                      Azad Jammu and Kashmir
                    </option>
                  </select>
                </label>
              </div>

              <label>
                Postal code (optional)
                <input
                  name="postalCode"
                  type="text"
                  maxLength={20}
                  autoComplete="postal-code"
                  placeholder="Postal code"
                  className="checkout-input"
                />
              </label>

              <label>
                Delivery instructions (optional)
                <textarea
                  name="instructions"
                  rows={3}
                  maxLength={500}
                  placeholder="Any special instructions for delivery?"
                  className="checkout-input"
                />
              </label>
            </div>

            <hr style={{ margin: "32px 0", borderColor: "#e5ebe5" }} />

            <h2 style={{ fontSize: 23, marginBottom: 18 }}>
              Payment method
            </h2>

            <div
              style={{
                border: "1px solid #b7cbbd",
                borderRadius: 12,
                padding: 18,
                background: "#f4f8f4",
              }}
            >
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  fontWeight: 600,
                }}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="COD"
                  defaultChecked
                />
                Cash on Delivery (COD)
              </label>

              <p style={{ color: "#718276", fontSize: 13, marginTop: 10 }}>
                Pay when your order arrives at your delivery address.
              </p>
            </div>

            {errorMessage && (
  <p
    role="alert"
    style={{
      color: "#b42318",
      background: "#fef3f2",
      padding: 12,
      borderRadius: 8,
      marginTop: 20,
    }}
  >
    {errorMessage}
  </p>
)}

            <button
            type="submit"
            className="button-primary"
            disabled={isSubmitting}
            style={{
                width: "100%",
                marginTop: 30,
                opacity: isSubmitting ? 0.7 : 1,
                cursor: isSubmitting ? "not-allowed" : "pointer",
            }}
            >
            {isSubmitting
                ? "Placing your order..."
                : `Place order · ${formatPrice(total)}`}
            </button>
          </form>
        </section>

        {/* Order summary */}
        <aside
          style={{
            background: "#f7f9f6",
            border: "1px solid #e5ebe5",
            borderRadius: 14,
            padding: 24,
          }}
        >
          <h2 style={{ fontSize: 23, marginBottom: 22 }}>
            Your order
          </h2>

          <div style={{ display: "grid", gap: 20 }}>
            {items.map(({ product, quantity }) => (
              <div
                key={product.id}
                style={{
                  display: "flex",
                  gap: 14,
                  alignItems: "center",
                }}
              >
                <img
                  src={product.image}
                  alt={product.name}
                  style={{
                    width: 65,
                    height: 65,
                    objectFit: "cover",
                    borderRadius: 9,
                  }}
                />

                <div style={{ flex: 1 }}>
                  <h3 style={{ fontSize: 14 }}>
                    {product.name}
                  </h3>

                  <p style={{ fontSize: 12, color: "#718276" }}>
                    Quantity: {quantity}
                  </p>
                </div>

                <strong style={{ fontSize: 13 }}>
                  {formatPrice(product.price * quantity)}
                </strong>
              </div>
            ))}
          </div>

          <hr style={{ margin: "24px 0", borderColor: "#e0e7e0" }} />

          <div style={{ display: "grid", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Subtotal</span>
              <strong>{formatPrice(subtotal)}</strong>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Delivery</span>
              <strong>
                {deliveryFee === 0 ? "Free" : formatPrice(deliveryFee)}
              </strong>
            </div>

            <hr style={{ borderColor: "#e0e7e0" }} />

            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <strong>Total</strong>
              <strong style={{ fontSize: 19, color: "#174d38" }}>
                {formatPrice(total)}
              </strong>
            </div>
          </div>

          <p style={{ fontSize: 12, color: "#718276", marginTop: 20 }}>
            Your order total is calculated using the products currently
            in your cart. Final prices and stock will be verified by
            the server when you place your order.
          </p>
        </aside>
      </div>
    </main>
  );
}
