// Run after npm.cmd run build. Both administrators and all orders are disposable.
const test = require("node:test");
const assert = require("node:assert/strict");
const { hash } = require("bcryptjs");
const { login, startIsolatedApp } = require("./support/built-app.cjs");

const ordersPath = "/admin/dashboard/orders";

test("order fulfillment advances atomically with administrator audit history", { timeout: 120000 }, async t => {
  const email = "fulfillment@example.test";
  const { db, origin, password } = await startIsolatedApp(t, email, { useRequestOrigin: true });
  const browserHost = "localhost:" + new URL(origin).port;
  const cookie = await login(origin, email, password);
  const secondEmail = "second-fulfillment@example.test";
  await db.query('INSERT INTO "Admin" (id, name, email, "passwordHash", "updatedAt") VALUES ($1,$2,$3,$4,now())',
    ["second", "Second Admin", secondEmail, await hash(password, 4)]);
  const secondCookie = await login(origin, secondEmail, password);

  await db.exec(`
    INSERT INTO "Category" (id, name, slug, "updatedAt") VALUES ('c', 'Fixture', 'fixture', now());
    INSERT INTO "Product" (id, slug, name, "categoryId", price, image, description, details, "stockQuantity", "updatedAt")
    VALUES ('p', 'fixture-product', 'Fixture product', 'c', 19.95, '/fixture.png', 'Test', '{}', 10, now());
    INSERT INTO "Order" (id, "orderNumber", "customerName", "customerPhone", "addressLine1", city, province,
      subtotal, total, status, "updatedAt")
    VALUES ('old-cancelled', 'VC-CANCELLED', 'Legacy', '03110000000', 'Fixture', 'Test', 'Test', 0, 0, 'CANCELLED', now());
  `);
  const checkout = await fetch(origin + "/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customer: { name: "Status Fixture Buyer", phone: "03000000000", addressLine1: "Fixture", city: "Karachi", province: "Sindh", area: "Fixture", quotedFeePaisa: 0 },
      items: [{ productId: "p", quantity: 2 }],
    }),
  });
  assert.equal(checkout.status, 201);
  const { orderNumber } = await checkout.json();
  const { id } = (await db.query('SELECT id FROM "Order" WHERE "orderNumber"=$1', [orderNumber])).rows[0];
  const detailsPath = ordersPath + "/" + id;

  async function patch(body, { orderId = id, session = cookie, headers = {} } = {}) {
    const response = await fetch("http://" + browserHost + "/api/admin/orders/" + orderId + "/status", {
      method: "PATCH",
      headers: { cookie: session, origin: "http://" + browserHost, "Content-Type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }
  const advance = (expectedStatus, nextStatus, options) => patch({ expectedStatus, nextStatus }, options);
  const audit = async () => (await db.query(`
    SELECT "fromStatus", "toStatus", "adminId", "createdAt" AT TIME ZONE 'UTC' AS "createdAt"
    FROM "OrderStatusHistory" WHERE "orderId"=$1 ORDER BY "createdAt", "fromStatus"`, [id])).rows;
  const state = async () => (await db.query('SELECT * FROM "Order" WHERE id=$1', [id])).rows[0];
  const item = async () => (await db.query('SELECT * FROM "OrderItem" WHERE "orderId"=$1', [id])).rows[0];
  const stock = async () => (await db.query('SELECT "stockQuantity" FROM "Product" WHERE id=\'p\'')).rows[0].stockQuantity;
  async function html(path) {
    const response = await fetch(origin + path, { headers: { cookie } });
    assert.equal(response.status, 200);
    return (await response.text()).replaceAll("<!-- -->", "");
  }
  function assertCard(page, label, value) {
    assert.match(page, new RegExp(`${label}</dt><dd[^>]*>${value}</dd>`));
  }

  const initial = await state();
  const originalItem = await item();
  assert.equal(await stock(), 8);
  const pending = await html(ordersPath + "?q=Status&status=PENDING&sort=oldest");
  assertCard(pending, "Pending orders", 1);
  assertCard(pending, "Orders requiring attention", 1);
  assert.ok(pending.includes(orderNumber));
  assert.match(await html(detailsPath), /Order placed/);

  assert.equal((await advance("PENDING", "CONFIRMED", { session: "" })).status, 401);
  await db.query('UPDATE "Admin" SET "isActive"=false WHERE id=$1', ["fixture"]);
  assert.equal((await advance("PENDING", "CONFIRMED")).status, 403);
  await db.query('UPDATE "Admin" SET "isActive"=true WHERE id=$1', ["fixture"]);
  assert.equal((await advance("PENDING", "CONFIRMED", { headers: { origin: "https://outside.example" } })).status, 403);
  assert.equal((await advance("PENDING", "CONFIRMED", { headers: { "sec-fetch-site": "cross-site" } })).status, 403);
  assert.equal((await advance("PENDING", "CONFIRMED", { headers: { "Content-Type": "text/plain" } })).status, 400);
  assert.equal((await advance("PENDING", "CONFIRMED", { orderId: "bad%20id" })).status, 400);
  assert.equal((await advance("PENDING", "CONFIRMED", { orderId: "a".repeat(129) })).status, 400);
  assert.equal((await advance("PENDING", "CONFIRMED", { orderId: "missing" })).status, 404);
  for (const body of ["{", null, [], {}, { expectedStatus: "toString", nextStatus: "CONFIRMED" },
    { expectedStatus: "PENDING", nextStatus: "UNKNOWN" },
    { expectedStatus: "PENDING", nextStatus: "CONFIRMED", adminId: "second" }]) {
    assert.equal((await patch(body)).status, 400);
  }
  assert.equal((await patch({ expectedStatus: "PENDING", nextStatus: "SHIPPED", delivery: { courierName: "Rider" } })).status, 409);
  assert.equal((await advance("PENDING", "CANCELLED")).status, 409);
  assert.equal((await advance("CANCELLED", "CONFIRMED", { orderId: "old-cancelled" })).status, 409);
  const cancelledHtml = await html(ordersPath + "/old-cancelled");
  assert.match(cancelledHtml, /Cancelled is a final order status/);
  assert.match(cancelledHtml, /Earlier status transitions are unavailable/);
  assert.equal((await db.query('SELECT COUNT(*) AS count FROM "OrderStatusHistory"')).rows[0].count.toString(), "0");

  const attempts = await Promise.all([
    advance("PENDING", "CONFIRMED"),
    advance("PENDING", "CONFIRMED", { session: secondCookie }),
  ]);
  assert.deepEqual(attempts.map(attempt => attempt.status).sort(), [200, 409]);
  const winner = attempts[0].status === 200 ? "fixture" : "second";
  const first = attempts.find(attempt => attempt.status === 200);
  assert.equal(first.body.order.status, "CONFIRMED");
  assert.equal(attempts.find(attempt => attempt.status === 409).body.code, "STALE_STATUS");
  assert.equal((await advance("PENDING", "CONFIRMED")).body.code, "STALE_STATUS");
  assert.equal((await advance("CONFIRMED", "PENDING")).status, 409);
  assert.equal((await advance("CONFIRMED", "CONFIRMED")).status, 409);
  assert.deepEqual(await audit(), [{
    fromStatus: "PENDING", toStatus: "CONFIRMED", adminId: winner, createdAt: new Date(first.body.order.updatedAt),
  }]);

  const afterConfirm = await html(ordersPath + "?q=Status&status=PENDING");
  assertCard(afterConfirm, "Pending orders", 0);
  assertCard(afterConfirm, "Orders requiring attention", 1);
  assert.match(afterConfirm, /No matching orders/);
  const confirmed = await html(ordersPath + "?q=Status&status=CONFIRMED&sort=oldest");
  assert.ok(confirmed.includes(orderNumber));
  assert.match(confirmed, />Confirmed<\/span>/);

  // Force the audit insert to fail after the conditional update.
  await db.exec(`ALTER TABLE "OrderStatusHistory" ADD CONSTRAINT fixture_reject_processing CHECK ("toStatus" <> 'PROCESSING')`);
  const beforeFailure = await state();
  const failed = await advance("CONFIRMED", "PROCESSING");
  assert.equal(failed.status, 500);
  assert.doesNotMatch(failed.body.error, /fixture_reject_processing|Prisma|SQL/);
  assert.deepEqual(await state(), beforeFailure);
  assert.equal((await audit()).length, 1);
  await db.exec('ALTER TABLE "OrderStatusHistory" DROP CONSTRAINT fixture_reject_processing');

  for (const [fromStatus, toStatus] of [["CONFIRMED", "PROCESSING"], ["PROCESSING", "SHIPPED"], ["SHIPPED", "DELIVERED"]]) {
    const response = toStatus === "SHIPPED"
      ? await patch({ expectedStatus: fromStatus, nextStatus: toStatus, delivery: { courierName: "Rider" } })
      : await advance(fromStatus, toStatus);
    assert.equal(response.status, 200, `${fromStatus} → ${toStatus}`);
    assert.equal(response.body.order.status, toStatus);
    const record = (await audit()).find(event => event.fromStatus === fromStatus);
    assert.deepEqual(record, { fromStatus, toStatus, adminId: "fixture", createdAt: new Date(response.body.order.updatedAt) });
  }
  assert.equal((await advance("DELIVERED", "PENDING")).status, 409);
  assert.equal((await audit()).length, 4);
  const { status, updatedAt, ...rest } = await state();
  const { status: oldStatus, updatedAt: oldUpdatedAt, ...original } = initial;
  assert.equal(status, "DELIVERED");
  assert.equal(oldStatus, "PENDING");
  assert.ok(updatedAt >= oldUpdatedAt);
  assert.ok(rest.handedOverAt);
  assert.deepEqual(rest, { ...original, handedOverAt: rest.handedOverAt, courierName: "Rider" });
  assert.deepEqual(await item(), originalItem);
  assert.equal(await stock(), 8);

  const delivered = await html(ordersPath + "?q=Status&status=DELIVERED&sort=oldest");
  assertCard(delivered, "Orders requiring attention", 0);
  assert.ok(delivered.includes(orderNumber));
  const details = await html(detailsPath + "?q=Status&status=DELIVERED&sort=oldest");
  assert.match(details, /Delivered is a final order status/);
  assert.match(details, /Pending → Confirmed/);
  assert.match(details, /Shipped → Delivered/);
  assert.match(details, /Test Admin/);
  assert.doesNotMatch(details, /fulfillment@example\.test|passwordHash|Earlier status transitions are unavailable/);
  assert.match(details, /href="\/admin\/dashboard\/orders\?q=Status&amp;status=DELIVERED&amp;sort=oldest"/);
});
