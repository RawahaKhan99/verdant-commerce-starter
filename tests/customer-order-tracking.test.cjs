// Run after npm.cmd run build. Checkout and admin mutations use a disposable database.
const test = require("node:test");
const assert = require("node:assert/strict");
const { login, startIsolatedApp } = require("./support/built-app.cjs");

test("guest order tracking, private responses and route metadata", { timeout: 120000 }, async t => {
  const email = "tracking-admin@example.test";
  const { db, origin, password } = await startIsolatedApp(t, email);
  const admin = await login(origin, email, password);
  await db.exec(`
    INSERT INTO "Category" (id, name, slug, "updatedAt") VALUES ('c', 'Fixture', 'fixture', now());
    INSERT INTO "Product" (id, slug, name, "categoryId", price, image, description, details, "stockQuantity", "updatedAt")
    VALUES ('p', 'fixture-product', 'Cedar Lamp', 'c', 19.95, '/fixture.png', 'Test', '{}', 10, now());
  `);

  const root = "/order-confirmation";
  const customer = {
    name: "Private Buyer", phone: "03123456789", addressLine1: "Private Address",
    city: "Karachi", province: "Sindh", area: "Fixture", quotedFeePaisa: 0, email: "private-buyer@example.test",
  };
  const checkout = (extraHeaders = {}) => fetch(origin + "/api/orders", {
    method: "POST", headers: { "Content-Type": "application/json", ...extraHeaders },
    body: JSON.stringify({ customer, items: [{ productId: "p", quantity: 1 }] }),
  });
  async function place() {
    const response = await checkout();
    assert.equal(response.status, 201);
    const { orderNumber, ...body } = await response.json();
    assert.deepEqual(body, { message: "Order placed successfully." });
    const path = root + "/" + orderNumber;
    const cookies = response.headers.getSetCookie();
    const access = cookies.find(header => header.startsWith("verdant-order-access="));
    const latest = cookies.find(header => header.startsWith("verdant-latest-order="));
    assert.ok(access.includes("Path=" + path + ";"));
    assert.match(access, /HttpOnly/i);
    assert.match(access, /SameSite=lax/i);
    assert.match(access, /Max-Age=7776000/i);
    assert.ok(latest.includes("Path=" + root + ";"));
    const { id, createdAt } = (await db.query(
      'SELECT id, "createdAt" AT TIME ZONE \'UTC\' AS "createdAt" FROM "Order" WHERE "orderNumber"=$1',
      [orderNumber]
    )).rows[0];
    return { path, id, createdAt: createdAt.toISOString(), access: access.split(";")[0], latest: latest.split(";")[0] };
  }

  const get = (path, cookie = "", extraHeaders = {}) => fetch(origin + path, {
    redirect: "manual", headers: { cookie, ...extraHeaders },
  });
  async function page(path, title, { cookie = "", privatePage = false } = {}) {
    const response = await get(path, cookie);
    assert.equal(response.status, 200, path);
    const html = (await response.text()).replaceAll("<!-- -->", "");
    assert.equal(html.match(/<title>([^<]+)<\/title>/)?.[1], title, path);
    if (privatePage) assert.match(html, /<meta name="robots" content="noindex, nofollow"/);
    return html;
  }
  async function status(order, expected, expectedTimestamps) {
    const response = await get(order.path + "/status", order.access);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control"), /private, no-store/);
    assert.match(response.headers.get("x-robots-tag"), /noindex/);
    const body = await response.json();
    const keys = ["paymentStatus", "status", "timestamps"];
    if (expectedTimestamps.includes("SHIPPED")) {
      keys.unshift("delivery");
      assert.deepEqual(body.delivery, { courierName: "Fixture rider", trackingNumber: null });
    }
    assert.deepEqual(Object.keys(body).sort(), keys);
    assert.equal(body.status, expected);
    assert.equal(body.paymentStatus, "PENDING");
    assert.deepEqual(Object.keys(body.timestamps), expectedTimestamps);
    if (expectedTimestamps.includes("PENDING")) assert.equal(body.timestamps.PENDING, order.createdAt);
    return body.timestamps;
  }
  async function change(order, route, payload) {
    const response = await fetch(origin + "/api/admin/orders/" + order.id + "/" + route, {
      method: "PATCH", headers: { cookie: admin, origin, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    assert.equal(response.status, 200);
  }

  assert.equal((await checkout({ "Sec-Fetch-Site": "cross-site" })).status, 403);
  const first = await place();
  const second = await place();
  const confirmation = await page(first.path + "?placed=1", "Order Confirmed | Verdant Commerce", { cookie: first.access, privatePage: true });
  assert.match(confirmation, /Order placed/);
  assert.match(confirmation, /Copy order number/);
  assert.match(confirmation, /Continue Shopping/);
  assert.match(confirmation, /We’ve received your order/);
  assert.match(confirmation, /Cash on Delivery/);
  for (const value of [customer.name, customer.email, customer.phone, customer.addressLine1, first.access.split("=")[1]]) {
    assert.ok(!confirmation.includes(value));
  }
  const privateDocument = await get(first.path, first.access);
  assert.match(privateDocument.headers.get("cache-control"), /private/);
  assert.match(privateDocument.headers.get("cache-control"), /no-store/);
  assert.equal(privateDocument.headers.get("referrer-policy"), "no-referrer");
  const latestPage = await get(root, second.latest);
  assert.equal(latestPage.status, 307);
  assert.equal(latestPage.headers.get("location"), second.path);
  for (const cookie of ["", second.access, first.latest, admin, first.access + "x", first.access.replace(/=\d+\./, "=1.")]) {
    const denied = await page(first.path, "Track Your Order | Verdant Commerce", { cookie, privatePage: true });
    assert.match(denied, /Order tracking is unavailable/);
    assert.doesNotMatch(denied, /Fulfillment status|Private Buyer|Copy order number/);
    const response = await get(first.path + "/status", cookie);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "Order tracking is unavailable." });
  }
  assert.equal((await get(root + "/invalid/status", first.access)).status, 404);
  assert.equal((await get(first.path + "/status", first.access, { "Sec-Fetch-Site": "cross-site" })).status, 404);
  assert.equal((await fetch(origin + first.path + "/status", { method: "PATCH", headers: { cookie: first.access } })).status, 405);

  const stages = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"];
  await status(first, "PENDING", ["PENDING"]);
  for (const [index, nextStatus] of stages.entries()) {
    if (index === 0) continue;
    await change(first, "status", { expectedStatus: stages[index - 1], nextStatus,
      ...(nextStatus === "SHIPPED" ? { delivery: { courierName: "Fixture rider" } } : {}),
    });
    const timestamps = await status(first, nextStatus, stages.slice(0, index + 1));
    const audit = (await db.query(`
      SELECT "createdAt" AT TIME ZONE 'UTC' AS "createdAt" FROM "OrderStatusHistory"
      WHERE "orderId"=$1 AND "toStatus"=$2
    `, [first.id, nextStatus])).rows[0];
    const timestamp = nextStatus === "SHIPPED" ? (await db.query(
      `SELECT "handedOverAt" AT TIME ZONE 'UTC' AS at FROM "Order" WHERE id=$1`, [first.id])).rows[0].at : audit.createdAt;
    assert.equal(timestamps[nextStatus], timestamp.toISOString());
    const html = await page(first.path, "Track Your Order | Verdant Commerce", { cookie: first.access, privatePage: true });
    const currentStage = html.match(/<li\b[^>]*aria-current="step"[^>]*>[\s\S]*?<\/li>/)?.[0] ?? "";
    assert.match(currentStage, new RegExp(">" + orderTitle(nextStatus) + "<span"));
    assert.doesNotMatch(html, /Test Admin|adminId|cancellationNote/);
    if (nextStatus === "DELIVERED") assert.match(html, /Final order status/);
  }
  await change(second, "status", { expectedStatus: "PENDING", nextStatus: "CONFIRMED" });
  await change(second, "cancel", { expectedStatus: "CONFIRMED", reason: "OTHER", note: "Internal note only" });
  await status(second, "CANCELLED", ["CANCELLED"]);
  const cancelled = await page(second.path, "Track Your Order | Verdant Commerce", { cookie: second.access, privatePage: true });
  assert.match(cancelled, /won’t be delivered/);
  assert.doesNotMatch(cancelled, /Internal note only|Test Admin|aria-label="Fulfillment progress"/);
  const legacy = await place();
  await db.query('UPDATE "Order" SET status=\'PROCESSING\' WHERE id=$1', [legacy.id]);
  await status(legacy, "PROCESSING", ["PENDING"]);
  assert.match(await page(legacy.path, "Track Your Order | Verdant Commerce", { cookie: legacy.access }), /Some stage times are unavailable/);
  for (let i = 0; i < 5; i++) await status(first, "DELIVERED", stages);
  const limited = await get(first.path + "/status", first.access);
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get("retry-after")) > 0);

  const home = await page("/", "Verdant Commerce | Shop Online");
  assert.match(home, /<a[^>]+href="\/products"[^>]*>All Products/);
  await page("/products", "All Products | Verdant Commerce");
  const product = await page("/products/fixture-product", "Cedar Lamp | Verdant Commerce");
  assert.match(product, /\/products\?category=fixture&amp;categoryId=c/);
  await page("/checkout", "Checkout | Verdant Commerce");
  await page("/admin/login", "Admin Login | Verdant Commerce", { privatePage: true });
  for (const [path, title] of [
    ["", "Dashboard"], ["/products", "Manage Products"], ["/products/new", "Add Product"], ["/products/p/edit", "Edit Product"],
    ["/categories", "Manage Categories"], ["/categories/new", "Add Category"], ["/categories/c/edit", "Edit Category"],
    ["/orders", "Manage Orders"], ["/orders/" + first.id, "Order Details"],
  ]) {
    await page("/admin/dashboard" + path, title + " | Verdant Commerce", { cookie: admin, privatePage: true });
  }
});

function orderTitle(status) {
  return status[0] + status.slice(1).toLowerCase();
}
