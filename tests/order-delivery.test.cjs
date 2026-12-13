const test = require("node:test");
const assert = require("node:assert/strict");
const { login, startIsolatedApp } = require("./support/built-app.cjs");

test("dispatch and delivery corrections preserve shipment history and guest tracking privacy", { timeout: 120000 }, async t => {
  const email = "dispatch-admin@example.test";
  const { db, origin, password } = await startIsolatedApp(t, email);
  const admin = await login(origin, email, password);
  await db.exec(`
    INSERT INTO "Category" (id,name,slug,"updatedAt") VALUES ('c','Fixture','fixture',now());
    INSERT INTO "Product" (id,slug,name,"categoryId",price,image,description,details,"stockQuantity","updatedAt")
    VALUES ('p','fixture-product','Fixture','c',25,'/fixture.png','Test','{}',10,now());
  `);

  const customer = { name: "Private Buyer", phone: "03001112222", addressLine1: "Private Address", city: "Karachi", province: "Sindh", area: "Fixture", quotedFeePaisa: 0 };
  async function place(status) {
    const response = await fetch(origin + "/api/orders", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customer, items: [{ productId: "p", quantity: 1 }] }),
    });
    assert.equal(response.status, 201);
    const { orderNumber } = await response.json();
    const cookie = response.headers.getSetCookie().find(value => value.startsWith("verdant-order-access=")).split(";")[0];
    const { id } = (await db.query('UPDATE "Order" SET status=$1 WHERE "orderNumber"=$2 RETURNING id', [status, orderNumber])).rows[0];
    return { id, path: "/order-confirmation/" + orderNumber, cookie };
  }
  const tracked = await place("PROCESSING");
  await db.query(`UPDATE "Order" SET "createdAt"=$2::timestamptz AT TIME ZONE 'UTC' WHERE id=$1`,
    [tracked.id, new Date(Date.now() - 2 * 3600000).toISOString()]);
  const actualHandover = new Date(Math.floor((Date.now() - 3600000) / 60000) * 60000);
  const pakistanTime = new Date(actualHandover.getTime() + 5 * 3600000).toISOString().slice(0, 16);
  const local = await place("PROCESSING");
  const legacy = await place("SHIPPED");
  const pending = await place("PENDING");
  const empty = { courierName: null, trackingNumber: null };
  const original = { courierName: "Fixture Courier", trackingNumber: "000A-010" };

  const patch = (order, route, data, { cookie = admin, requestOrigin = origin } = {}) =>
    fetch(origin + "/api/admin/orders/" + order.id + "/" + route, {
      method: "PATCH", headers: { cookie, origin: requestOrigin, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  const dispatch = (order, delivery, options) => patch(order, "status", {
    expectedStatus: "PROCESSING", nextStatus: "SHIPPED", delivery, handoverTime: order === tracked ? pakistanTime : undefined,
  }, options);
  const correct = (order, expectedDelivery, delivery, options) => patch(order, "delivery", { expectedDelivery, delivery }, options);
  async function snapshot(order) {
    const response = await fetch(origin + order.path + "/status", { headers: { cookie: order.cookie } });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control"), /private, no-store/);
    return response.json();
  }
  async function html(path, cookie) {
    const response = await fetch(origin + path, { headers: { cookie } });
    assert.equal(response.status, 200);
    return (await response.text()).replaceAll("<!-- -->", "");
  }
  const adminPath = order => "/admin/dashboard/orders/" + order.id;
  const audit = async order => (await db.query(`
    SELECT "fromStatus", "toStatus", "adminId", "createdAt" AT TIME ZONE 'UTC' AS "createdAt"
    FROM "OrderStatusHistory" WHERE "orderId"=$1 ORDER BY "fromStatus"
  `, [order.id])).rows;
  const orderState = async order => (await db.query(`
    SELECT *, "handedOverAt" AT TIME ZONE 'UTC' AS "handedOverAt" FROM "Order" WHERE id=$1
  `, [order.id])).rows[0];

  const processingPage = await html(adminPath(tracked), admin);
  assert.match(processingPage, /Delivery provider/);
  assert.match(processingPage, /Record dispatch/);
  const processing = await snapshot(tracked);
  assert.equal(processing.status, "PROCESSING");
  assert.equal((await dispatch(tracked, original, { cookie: "" })).status, 401);
  assert.equal((await correct(legacy, empty, original, { cookie: tracked.cookie })).status, 401);
  assert.equal((await correct(legacy, empty, original, { requestOrigin: "https://other.example" })).status, 403);
  await db.exec('UPDATE "Admin" SET "isActive"=false');
  assert.equal((await dispatch(tracked, original)).status, 403);
  assert.equal((await correct(legacy, empty, original)).status, 403);
  await db.exec('UPDATE "Admin" SET "isActive"=true');

  const initial = await orderState(tracked);
  const ship = { expectedStatus: "PROCESSING", nextStatus: "SHIPPED" };
  assert.equal((await patch(tracked, "status", ship)).status, 400);
  assert.equal((await dispatch(tracked, { courierName: " " })).status, 400);
  for (const handoverTime of [null, 0, "", "2024-02-30T22:00", "invalid", "2000-01-01T00:00", "2999-01-01T00:00"]) {
    assert.equal((await patch(tracked, "status", { ...ship, delivery: original, handoverTime })).status, 400);
  }
  assert.equal((await patch(pending, "status", { expectedStatus: "PENDING", nextStatus: "SHIPPED", delivery: original })).status, 409);
  assert.equal((await patch(pending, "status", { expectedStatus: "PENDING", nextStatus: "CONFIRMED", delivery: original })).status, 400);
  assert.equal((await correct(tracked, empty, original)).status, 409);
  const invalid = await dispatch(tracked, { trackingNumber: "0001" });
  assert.equal(invalid.status, 400);
  assert.match((await invalid.json()).fieldErrors.courierName, /courier name/);
  for (const trackingNumber of [1, "x".repeat(101), "A\nB"]) {
    const response = await dispatch(tracked, { courierName: "Courier", trackingNumber });
    assert.equal(response.status, 400);
    assert.ok((await response.json()).fieldErrors.trackingNumber);
  }

  const before = await orderState(tracked);
  assert.deepEqual(before, initial);
  assert.deepEqual(await audit(tracked), []);
  await db.exec(`ALTER TABLE "OrderStatusHistory" ADD CONSTRAINT reject_dispatch CHECK ("toStatus" <> 'SHIPPED')`);
  const failed = await dispatch(tracked, original);
  assert.equal(failed.status, 500, await failed.text());
  assert.deepEqual(await orderState(tracked), before);
  assert.deepEqual(await audit(tracked), []);
  await db.exec('ALTER TABLE "OrderStatusHistory" DROP CONSTRAINT reject_dispatch');

  const competing = { courierName: "Second Courier", trackingNumber: "000B-020" };
  const attempts = await Promise.all([
    dispatch(tracked, { courierName: "  Fixture Courier  ", trackingNumber: " 000A-010 " }),
    dispatch(tracked, competing),
  ]);
  assert.deepEqual(attempts.map(response => response.status).sort(), [200, 409]);
  const winner = attempts[0].ok ? original : competing;
  const [shipment] = await audit(tracked);
  assert.equal(shipment.adminId, "fixture");
  assert.equal(shipment.fromStatus, "PROCESSING");
  assert.equal(shipment.toStatus, "SHIPPED");
  const shipped = await snapshot(tracked);
  assert.deepEqual(shipped, {
    status: "SHIPPED", paymentStatus: "PENDING", delivery: winner,
    timestamps: { ...processing.timestamps, SHIPPED: actualHandover.toISOString() },
  });
  const adminPage = await html(adminPath(tracked), admin);
  assert.ok(adminPage.includes(winner.trackingNumber));
  assert.ok(adminPage.includes(winner.courierName));
  assert.ok(adminPage.includes(`dateTime="${actualHandover.toISOString()}"`));
  assert.match(adminPage, /Processing → Shipped/);
  assert.match(adminPage, /Test Admin/);

  const corrected = { courierName: "Corrected Courier", trackingNumber: "000Z-99" };
  assert.equal((await dispatch(tracked, corrected)).status, 409);
  assert.equal((await correct(tracked, winner, empty)).status, 400);
  assert.equal((await correct(tracked, winner, { courierName: " Corrected Courier ", trackingNumber: " 000Z-99 " })).status, 200);
  assert.equal((await correct(tracked, winner, original)).status, 409);
  assert.deepEqual(await audit(tracked), [shipment]);
  assert.deepEqual(await snapshot(tracked), { ...shipped, delivery: corrected });
  const guestPage = await html(tracked.path, tracked.cookie);
  assert.match(guestPage, /aria-current="step".*?>Shipped<span/);
  assert.match(guestPage, /Corrected Courier/);
  assert.match(guestPage, /000Z-99/);
  assert.doesNotMatch(guestPage, /Test Admin|Private Buyer|Private Address|adminId/);
  for (const cookie of ["", local.cookie, admin]) {
    const denied = await fetch(origin + tracked.path + "/status", { headers: { cookie } });
    assert.equal(denied.status, 404);
    assert.doesNotMatch(await denied.text(), /000Z-99|Corrected Courier/);
  }
  assert.doesNotMatch(await html(tracked.path, ""), /000Z-99|Corrected Courier/);

  const start = Date.now();
  assert.equal((await dispatch(local, { courierName: "Karachi rider" })).status, 200);
  const rider = await orderState(local);
  assert.ok(rider.handedOverAt.getTime() >= start && rider.handedOverAt.getTime() <= Date.now(),
    `Expected current handover between ${new Date(start).toISOString()} and ${new Date().toISOString()}, got ${rider.handedOverAt.toISOString()}`);
  const localPage = await html(adminPath(local), admin);
  assert.ok(localPage.includes("Karachi rider"));
  assert.ok(localPage.includes(rider.handedOverAt.toISOString()));
  assert.equal((await audit(local)).length, 1);
  assert.deepEqual((await snapshot(local)).delivery, { courierName: "Karachi rider", trackingNumber: null });
  assert.equal((await snapshot(legacy)).timestamps.SHIPPED, undefined);
  assert.equal((await snapshot(legacy)).delivery, undefined);
  assert.match(await html(legacy.path, legacy.cookie), /Some stage times are unavailable/);
  assert.match(await html(adminPath(legacy), admin), /Handover time \(PKT\).*?>Not recorded/);
  assert.equal((await correct(legacy, empty, { courierName: "Local delivery" })).status, 200);
  assert.deepEqual(await audit(legacy), []);
  assert.deepEqual((await snapshot(legacy)).delivery, { courierName: "Local delivery", trackingNumber: null });

  assert.equal((await patch(tracked, "status", { expectedStatus: "SHIPPED", nextStatus: "DELIVERED" })).status, 200);
  assert.equal((await correct(tracked, corrected, empty)).status, 409);
  assert.deepEqual((await snapshot(tracked)).delivery, corrected);
  const after = await orderState(tracked);
  const { status, updatedAt, courierName, trackingNumber, handedOverAt, ...rest } = after;
  assert.deepEqual(handedOverAt, actualHandover);
  assert.equal(status, "DELIVERED");
  assert.ok(updatedAt >= before.updatedAt);
  assert.deepEqual({ ...rest, status: before.status, updatedAt: before.updatedAt, handedOverAt: null, ...empty }, before);
  assert.deepEqual({ courierName, trackingNumber }, corrected);
  assert.equal((await db.query('SELECT "stockQuantity" FROM "Product" WHERE id=\'p\'')).rows[0].stockQuantity, 6);
});
