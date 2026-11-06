import Link from "next/link";

type OrderConfirmationPageProps = {
  params: Promise<{
    orderNumber: string;
  }>;
};

export default async function OrderConfirmationPage({
  params,
}: OrderConfirmationPageProps) {
  const { orderNumber } = await params;

  return (
    <main
      className="container"
      style={{
        padding: "100px 20px",
        textAlign: "center",
      }}
    >
      <div style={{ fontSize: 55, marginBottom: 20 }}>
        ✓
      </div>

      <h1 style={{ color: "#174d38", fontSize: 36 }}>
        Order Confirmed!
      </h1>

      <p style={{ marginTop: 20 }}>
        Thank you for shopping with Verdant Commerce.
      </p>

      <p style={{ marginTop: 25, color: "#718276" }}>
        Your order number:
      </p>

      <strong style={{ fontSize: 24 }}>
        {orderNumber}
      </strong>

      <div
        style={{
          background: "#f4f8f4",
          border: "1px solid #dce8dd",
          borderRadius: 12,
          padding: 20,
          maxWidth: 400,
          margin: "30px auto",
        }}
      >
        <p>
          <strong>Order status:</strong> Received
        </p>

        <p style={{ marginTop: 10 }}>
          <strong>Payment method:</strong> Cash on Delivery
        </p>

        <p style={{ marginTop: 10 }}>
          <strong>Payment status:</strong> Pending
        </p>
      </div>

      <Link
        href="/#shop"
        className="button-primary"
        style={{
          display: "inline-block",
          marginTop: 15,
        }}
      >
        Continue shopping →
      </Link>
    </main>
  );
}