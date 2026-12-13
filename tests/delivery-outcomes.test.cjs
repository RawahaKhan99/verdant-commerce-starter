const test = require("node:test");
const assert = require("node:assert/strict");
const { login, startIsolatedApp } = require("./support/built-app.cjs");

test("delivery outcomes protect private attempts and restore only received sellable orders once", { timeout: 120000 }, async t => {
  const email = "returns@example.test";
  const { db, origin, password } = await startIsolatedApp(t, email);
  const admin = await login(origin, email, password);
  await db.exec(`
    INSERT INTO "Category" (id,name,slug,"updatedAt") VALUES ('c','Fixtures','fixtures',now());
    INSERT INTO "Product" (id,slug,name,"categoryId",price,image,description,details,"stockQuantity","updatedAt")
    VALUES ('a','a','A','c',20,'/a.png','A','{}',100,now()), ('b','b','B','c',40,'/b.png','B','{}',100,now());
  `);
  const rows = async (sql, args = []) => (await db.query(sql, args)).rows;
  const inventory = () => rows('SELECT id, "stockQuantity" AS qty FROM "Product" ORDER BY id');
  const finances = id => rows('SELECT total, subtotal, "deliveryFee", "actualDeliveryCost", "paymentMethod", "paymentStatus" FROM "Order" WHERE id=$1', [id]);
  const history = id => rows('SELECT "toStatus", "attemptReason", restocked FROM "OrderStatusHistory" WHERE "orderId"=$1 ORDER BY "createdAt", "deliveryRevision"', [id]);
  const moves = id => rows('SELECT "productId","quantityBefore","quantityAfter","quantityChange","adminId" FROM "StockMovement" WHERE "orderId"=$1 AND reason=\'RETURN_RESTORATION\' ORDER BY "productId"', [id]);
  async function place() {
    const response = await fetch(origin + "/api/orders", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customer: { name: "Fixture", phone: "03001112222", addressLine1: "Fixture", city: "Karachi",
        province: "Sindh", area: "Fixture", quotedFeePaisa: 0 }, items: [{ productId: "a", quantity: 2 }, { productId: "b", quantity: 3 }] }) });
    assert.equal(response.status, 201);
    const { orderNumber } = await response.json();
    const [{ id }] = await rows('UPDATE "Order" SET status=\'PROCESSING\' WHERE "orderNumber"=$1 RETURNING id', [orderNumber]);
    const cookie = response.headers.getSetCookie().find(c => c.startsWith("verdant-order-access=")).split(";")[0];
    return { id, path: "/order-confirmation/" + orderNumber, cookie };
  }
  async function change(order, expectedStatus, nextStatus, revision, extra = {}, cookie = admin) {
    return (await fetch(origin + "/api/admin/orders/" + order.id + "/status", { method: "PATCH",
      headers: { cookie, origin, "Content-Type": "application/json" },
      body: JSON.stringify({ expectedStatus, nextStatus, revision, ...extra }) })).status;
  }
  async function guest(order, path = "") {
    const r = await fetch(origin + order.path + path, { headers: { cookie: order.cookie } });
    assert.equal(r.status, 200);
    return r.text();
  }
  const trackingUrl = "https://courier.example/track/ABC";
  const dispatch = order => change(order, "PROCESSING", "SHIPPED", 0, { delivery: { courierName: "Local rider" } });
  const retry = await place();
  assert.equal(await change(retry, "PROCESSING", "SHIPPED", 0, { delivery: { courierName: "Courier", trackingUrl: "javascript:alert(1)" } }), 400);
  assert.equal(await change(retry, "PROCESSING", "SHIPPED", 0, { delivery: { courierName: "Courier", trackingNumber: "ABC", trackingUrl } }), 200);
  const afterCheckout = await inventory();
  const reason = { reason: "Confidential driver note" };
  assert.equal(await change(retry, "SHIPPED", "ATTEMPT_FAILED", 0, reason, ""), 401);
  assert.equal(await change(retry, "SHIPPED", "ATTEMPT_FAILED", 0), 400);
  assert.equal(await change(retry, "SHIPPED", "RETURNED", 0, { restock: true }), 409);
  assert.equal(await change(retry, "SHIPPED", "ATTEMPT_FAILED", 0, reason), 200);
  const date = { redeliveryDate: "2099-03-07" };
  assert.equal(await change(retry, "ATTEMPT_FAILED", "REDELIVERY_SCHEDULED", 1, { redeliveryDate: "2099-02-30" }), 400);
  assert.equal(await change(retry, "ATTEMPT_FAILED", "REDELIVERY_SCHEDULED", 1, date), 200);
  assert.equal(await change(retry, "REDELIVERY_SCHEDULED", "ATTEMPT_FAILED", 2, reason), 200);
  assert.equal(await change(retry, "ATTEMPT_FAILED", "REDELIVERY_SCHEDULED", 1, date), 409);
  assert.equal(await change(retry, "ATTEMPT_FAILED", "REDELIVERY_SCHEDULED", 3, date), 200);
  assert.equal(await change(retry, "REDELIVERY_SCHEDULED", "DELIVERED", 4), 200);
  const snapshot = await guest(retry, "/status");
  assert.doesNotMatch(snapshot, /Confidential|attemptReason|adminId|restocked/);
  assert.deepEqual(JSON.parse(snapshot).shipmentUpdates.map(e => e.status),
    ["ATTEMPT_FAILED", "REDELIVERY_SCHEDULED", "ATTEMPT_FAILED", "REDELIVERY_SCHEDULED"]);
  const customer = await guest(retry);
  assert.doesNotMatch(customer, /Confidential driver note/);
  for (const label of ["Dispatched", "Delivery attempt failed", "Redelivery scheduled", date.redeliveryDate, "Delivered", 'href="' + trackingUrl + '"']) assert.ok(customer.includes(label), label);
  const adminHtml = await (await fetch(origin + "/admin/dashboard/orders/" + retry.id, { headers: {cookie: admin} })).text();
  assert.match(adminHtml, /Confidential driver note/);
  assert.deepEqual(await inventory(), afterCheckout);

  const returned = await place();
  const originalFinance = await finances(returned.id);
  const before = await inventory();
  assert.equal(await dispatch(returned), 200);
  assert.equal(await change(returned, "SHIPPED", "RETURN_IN_TRANSIT", 0), 200);
  assert.match(await guest(returned), /Return in transit/);
  assert.deepEqual(await inventory(), before);
  assert.deepEqual(await moves(returned.id), []);
  const receive = () => change(returned, "RETURN_IN_TRANSIT", "RETURNED", 1, { restock: true });
  assert.equal(await change(returned, "RETURN_IN_TRANSIT", "RETURNED", 1), 400);
  assert.equal(await change(returned, "RETURN_IN_TRANSIT", "DELIVERED", 1), 409);
  await db.exec(`ALTER TABLE "OrderStatusHistory" ADD CONSTRAINT reject_receipt CHECK ("toStatus" <> 'RETURNED')`);
  assert.equal(await receive(), 500);
  assert.deepEqual(await inventory(), before);
  assert.deepEqual(await moves(returned.id), []);
  await db.exec('ALTER TABLE "OrderStatusHistory" DROP CONSTRAINT reject_receipt');
  assert.deepEqual((await Promise.all([receive(), receive()])).sort(), [200, 409]);
  assert.equal(await receive(), 409);
  assert.equal(await change(returned, "RETURNED", "DELIVERED", 2), 409);
  const movements = await moves(returned.id);
  const after = await inventory();
  assert.deepEqual(movements, before.map(({id, qty}, i) => ({ productId: id, quantityBefore: qty,
    quantityAfter: qty + i + 2, quantityChange: String(i + 2), adminId: "fixture" })));
  assert.deepEqual(after, before.map(({id, qty}, i) => ({id, qty: qty + i + 2})));
  assert.deepEqual(await finances(returned.id), originalFinance);
  const receipts = (await history(returned.id)).filter(event => event.toStatus === "RETURNED");
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].restocked, true);
  assert.match(await guest(returned), /Returned to sender/);

  for (const mode of ["no-restock", "legacy", "previously-restored"]) {
    const order = await place();
    if (mode === "legacy") {
      await rows('UPDATE "Order" SET status=\'SHIPPED\', "stockDeductedAt"=NULL WHERE id=$1', [order.id]);
      assert.doesNotMatch(await guest(order), /Track with delivery provider/);
    } else {
      assert.equal(await dispatch(order), 200);
    }
    if (mode === "previously-restored") await rows(`INSERT INTO "StockMovement"
      ("orderId","orderNumber","adminId","adminName","productId","productName","quantityChange","quantityBefore","quantityAfter",reason)
      SELECT id,"orderNumber",'fixture','Test Admin','a','A',2,0,2,'CANCELLATION_RESTORATION' FROM "Order" WHERE id=$1`, [order.id]);
    const baseline = await inventory();
    assert.equal(await change(order, "SHIPPED", "RETURN_IN_TRANSIT", 0), 200);
    if (mode !== "no-restock") assert.equal(await change(order, "RETURN_IN_TRANSIT", "RETURNED", 1, { restock: true }), 409);
    assert.equal(await change(order, "RETURN_IN_TRANSIT", "RETURNED", 1, { restock: false }), 200);
    assert.deepEqual(await inventory(), baseline);
    assert.deepEqual(await moves(order.id), []);
    assert.equal((await history(order.id)).at(-1).restocked, false);
  }
});
