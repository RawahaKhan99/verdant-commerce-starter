const test = require("node:test");
const assert = require("node:assert/strict");
const { readdirSync, readFileSync } = require("node:fs");
const { PGlite } = require("@electric-sql/pglite");
const { hash } = require("bcryptjs");
const { login, startIsolatedApp } = require("./support/built-app.cjs");

const listingPath = "/admin/dashboard/orders";
const migration = "20261126120000_add_order_cancellation_reason";

test("cancellation migration preserves pre-existing audit history and uniqueness", async t => {
  const db = await PGlite.create();
  t.after(() => db.close());
  const root = "prisma/migrations";
  for (const name of readdirSync(root).filter(name => /^\d/.test(name) && name < migration).sort()) {
    await db.exec(readFileSync(root + "/" + name + "/migration.sql", "utf8"));
  }
  await db.exec(`
    INSERT INTO "Admin" (id,name,email,"passwordHash","updatedAt") VALUES ('admin','Fixture','fixture@example.test','unused',now());
    INSERT INTO "Order" (id,"orderNumber","customerName","customerPhone","addressLine1",city,province,subtotal,total,status,"updatedAt")
    VALUES ('order','VC-PRE-MIGRATION','Fixture','03000000000','Fixture','Test','Test',10,10,'CONFIRMED',now());
    INSERT INTO "OrderStatusHistory" (id,"orderId","adminId","fromStatus","toStatus")
    VALUES ('history','order','admin','PENDING','CONFIRMED');
  `);
  const existing = (await db.query('SELECT * FROM "OrderStatusHistory"')).rows;
  await db.exec(readFileSync(root + "/" + migration + "/migration.sql", "utf8"));
  const [{ cancellationReason, cancellationNote, ...event }] = (await db.query('SELECT * FROM "OrderStatusHistory"')).rows;
  assert.equal(cancellationReason, null);
  assert.equal(cancellationNote, null);
  assert.deepEqual([event], existing);
  await assert.rejects(db.exec(`
    INSERT INTO "OrderStatusHistory" (id,"orderId","adminId","fromStatus","toStatus")
    VALUES ('duplicate','order','admin','PENDING','CONFIRMED');
  `), { code: "23505" });
});

test("cancellation restores inventory once and records the authenticated actor", { timeout: 120000 }, async t => {
  const email = "cancellation@example.test";
  const { db, origin, password } = await startIsolatedApp(t, email);
  const cookie = await login(origin, email, password);
  await db.exec(`
    INSERT INTO "Category" (id,name,slug,"updatedAt") VALUES ('c','Fixture','fixture',now());
    INSERT INTO "Product" (id,slug,name,"categoryId",price,image,description,details,"stockQuantity","updatedAt")
    VALUES ('a','fixture-a','Fixture A','c',12.35,'/fixture-a.png','Test A','{}',100,now()),
           ('b','fixture-b','Fixture B','c',45.60,'/fixture-b.png','Test B','{}',100,now());
  `);
  const secondEmail = "second-cancellation@example.test";
  await db.query('INSERT INTO "Admin" (id,name,email,"passwordHash","updatedAt") VALUES ($1,$2,$3,$4,now())',
    ["second", "Second Admin", secondEmail, await hash(password, 4)]);
  const secondCookie = await login(origin, secondEmail, password);

  const one = [{ productId: "a", quantity: 2 }];
  const multiple = [{ productId: "b", quantity: 2 }, { productId: "a", quantity: 3 }];
  function submitCheckout(items) {
    return fetch(origin + "/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer: { name: "Cancellation Fixture", phone: "03000000000", addressLine1: "Fixture", city: "Karachi", province: "Sindh", area: "Fixture", quotedFeePaisa: 0 },
        items,
      }),
    });
  }
  async function checkout(items = one) {
    const response = await submitCheckout(items);
    assert.equal(response.status, 201);
    const { orderNumber } = await response.json();
    return (await db.query('SELECT id, "orderNumber" FROM "Order" WHERE "orderNumber"=$1', [orderNumber])).rows[0];
  }
  async function patch(id, route, payload, { session = cookie, headers = {} } = {}) {
    const response = await fetch(origin + "/api/admin/orders/" + id + "/" + route, {
      method: "PATCH",
      headers: { cookie: session, origin, "Content-Type": "application/json", ...headers },
      body: typeof payload === "string" ? payload : JSON.stringify(payload),
    });
    return { status: response.status, body: await response.json() };
  }
  const cancel = (id, expectedStatus = "PENDING", reason = "CUSTOMER_REQUEST") =>
    patch(id, "cancel", { expectedStatus, reason });
  const advance = (id, expectedStatus, nextStatus) => patch(id, "status", { expectedStatus, nextStatus });
  const stock = async () => (await db.query('SELECT "stockQuantity" FROM "Product" ORDER BY id')).rows.map(row => row.stockQuantity);
  const order = async id => (await db.query('SELECT * FROM "Order" WHERE id=$1', [id])).rows[0];
  const items = async id => (await db.query('SELECT * FROM "OrderItem" WHERE "orderId"=$1 ORDER BY id', [id])).rows;
  const audits = async id => (await db.query(`
    SELECT "adminId","fromStatus","toStatus","cancellationReason","cancellationNote","createdAt" AT TIME ZONE 'UTC' AS "createdAt"
    FROM "OrderStatusHistory" WHERE "orderId"=$1 AND "toStatus"='CANCELLED'`, [id])).rows;
  async function page(path) {
    const response = await fetch(origin + path, { headers: { cookie } });
    assert.equal(response.status, 200);
    return (await response.text()).replaceAll("<!-- -->", "");
  }
  const valid = { expectedStatus: "PENDING", reason: "CUSTOMER_REQUEST" };

  assert.equal((await submitCheckout([{ productId: "a", quantity: 101 }])).status, 409);
  assert.equal((await submitCheckout([{ productId: "a", quantity: 0 }])).status, 400);
  const invalidJson = await fetch(origin + "/api/orders", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{",
  });
  assert.equal(invalidJson.status, 400);
  assert.deepEqual(await stock(), [100, 100]);
  const pending = await checkout();
  assert.deepEqual(await stock(), [98, 100]);
  assert.equal((await patch(pending.id, "cancel", valid, { session: "" })).status, 401);
  await db.exec('UPDATE "Admin" SET "isActive"=false WHERE id=\'fixture\'');
  assert.equal((await cancel(pending.id)).status, 403);
  await db.exec('UPDATE "Admin" SET "isActive"=true WHERE id=\'fixture\'');
  for (const headers of [{ origin: "https://outside.example" }, { "sec-fetch-site": "cross-site" }]) {
    assert.equal((await patch(pending.id, "cancel", valid, { headers })).status, 403);
  }
  assert.equal((await patch(pending.id, "cancel", valid, { headers: { "Content-Type": "text/plain" } })).status, 400);
  assert.equal((await cancel("bad%20id")).status, 400);
  assert.equal((await cancel("a".repeat(129))).status, 400);
  assert.equal((await cancel("missing")).status, 404);
  for (const payload of ["{", null, [], {}, { ...valid, reason: "toString" },
    { ...valid, expectedStatus: "INVALID" }, { ...valid, adminId: "forged" }, { ...valid, quantity: 90 },
    { ...valid, note: "Unexpected note" }, { ...valid, reason: "OTHER" }, { ...valid, reason: "OTHER", note: "  " },
    { ...valid, reason: "OTHER", note: 20 }, { ...valid, reason: "OTHER", note: "a".repeat(241) },
    { ...valid, reason: "OTHER", note: "Nul\0byte" }]) {
    assert.equal((await patch(pending.id, "cancel", payload)).status, 400, JSON.stringify(payload));
  }
  assert.deepEqual(await audits(pending.id), []);
  assert.equal((await advance(pending.id, "PENDING", "CANCELLED")).status, 409);
  assert.match(await page(listingPath + "/" + pending.id), /Units to restore<\/dt><dd[^>]*>2<\/dd>/);

  const options = "?q=Cancellation&status=PENDING&sort=oldest";
  const before = await order(pending.id);
  const savedItems = await items(pending.id);
  const result = await patch(pending.id, "cancel", { ...valid, reason: "OTHER", note: "  Customer placed a replacement order  " });
  assert.equal(result.status, 200);
  assert.equal(result.body.restoredUnits, 2);
  assert.deepEqual(await stock(), [100, 100]);
  assert.deepEqual(await audits(pending.id), [{
    adminId: "fixture", fromStatus: "PENDING", toStatus: "CANCELLED", cancellationReason: "OTHER",
    cancellationNote: "Customer placed a replacement order", createdAt: new Date(result.body.order.updatedAt),
  }]);
  const { status, updatedAt, ...stored } = await order(pending.id);
  assert.equal(status, "CANCELLED");
  assert.ok(updatedAt >= before.updatedAt);
  assert.deepEqual(stored, Object.fromEntries(Object.entries(before).filter(([key]) => key !== "status" && key !== "updatedAt")));
  assert.deepEqual(await items(pending.id), savedItems);
  assert.equal((await cancel(pending.id)).body.code, "STALE_STATUS");
  assert.equal((await cancel(pending.id, "CANCELLED")).status, 409);
  assert.equal((await advance(pending.id, "CANCELLED", "CONFIRMED")).status, 409);
  assert.equal((await audits(pending.id)).length, 1);
  assert.deepEqual(await stock(), [100, 100]);

  const details = await page(listingPath + "/" + pending.id + options);
  assert.match(details, /Pending → Cancelled/);
  assert.match(details, /Order cancelled\. Units returned to stock: 2/);
  assert.match(details, /Customer placed a replacement order/);
  assert.match(details, /Cancellation summary/);
  assert.doesNotMatch(details, /Confirm Cancellation|cancellation@example\.test|passwordHash/);
  assert.ok(details.includes('href="' + listingPath + options.replaceAll("&", "&amp;") + '"'));
  const listing = await page(listingPath + "?q=Cancellation&status=CANCELLED&sort=oldest");
  assert.ok(listing.includes(pending.orderNumber));
  assert.match(listing, />Cancelled<\/span>/);
  assert.match(listing, /Pending orders<\/dt><dd[^>]*>0<\/dd>/);
  assert.match(listing, /Orders requiring attention<\/dt><dd[^>]*>0<\/dd>/);

  await db.exec(`
    INSERT INTO "Order" (id,"orderNumber","customerName","customerPhone","addressLine1",city,province,subtotal,total,"updatedAt")
    VALUES ('legacy','VC-LEGACY','Fixture','03000000000','Fixture','Test','Test',12.35,12.35,now());
    INSERT INTO "OrderItem" (id,"orderId","productId","productName","productSlug","unitPrice",quantity,"lineTotal")
    VALUES ('legacy-item','legacy','a','Fixture A','fixture-a',12.35,1,12.35);
  `);
  assert.equal((await order("legacy")).stockDeductedAt, null);
  const legacyDetails = await page(listingPath + "/legacy");
  assert.match(legacyDetails, /checkout deduction is unverified/);
  assert.match(legacyDetails, /Units to restore<\/dt><dd[^>]*>0<\/dd>/);
  const legacyCancellation = await cancel("legacy");
  assert.equal(legacyCancellation.status, 200);
  assert.equal(legacyCancellation.body.restoredUnits, 0);
  assert.equal((await order("legacy")).status, "CANCELLED");
  assert.equal((await order("legacy")).stockDeductedAt, null);
  assert.equal((await cancel("legacy")).status, 409);
  assert.equal((await audits("legacy")).length, 1);
  assert.deepEqual(await stock(), [100, 100]);
  const legacyCancelledDetails = await page(listingPath + "/legacy");
  assert.match(legacyCancelledDetails, /Inventory restoration details are unavailable/);
  assert.doesNotMatch(legacyCancelledDetails, /Units returned to stock/);

  const confirmed = await checkout();
  assert.equal((await advance(confirmed.id, "PENDING", "CONFIRMED")).status, 200);
  const concurrent = await Promise.all([
    cancel(confirmed.id, "CONFIRMED"),
    patch(confirmed.id, "cancel", { ...valid, expectedStatus: "CONFIRMED" }, { session: secondCookie }),
  ]);
  assert.deepEqual(concurrent.map(result => result.status).sort(), [200, 409]);
  assert.equal((await audits(confirmed.id)).length, 1);
  assert.equal((await audits(confirmed.id))[0].adminId, concurrent[0].status === 200 ? "fixture" : "second");
  assert.deepEqual(await stock(), [100, 100]);

  const processing = await checkout(multiple);
  assert.equal((await advance(processing.id, "PENDING", "CONFIRMED")).status, 200);
  assert.equal((await advance(processing.id, "CONFIRMED", "PROCESSING")).status, 200);
  // A split snapshot with a verified deduction exercises aggregation during restoration.
  await db.query(`UPDATE "OrderItem" SET quantity=1, "lineTotal"="unitPrice" WHERE "orderId"=$1 AND "productId"='a'`, [processing.id]);
  await db.query(`
    INSERT INTO "OrderItem" (id,"orderId","productId","productName","productSlug","unitPrice",quantity,"lineTotal")
    SELECT 'split-item',"orderId","productId","productName","productSlug","unitPrice",2,"unitPrice"*2
    FROM "OrderItem" WHERE "orderId"=$1 AND "productId"='a'`, [processing.id]);
  await db.exec('UPDATE "Product" SET "isArchived"=true WHERE id=\'b\'');
  const splitItems = await items(processing.id);
  const archivedResult = await cancel(processing.id, "PROCESSING", "UNABLE_TO_FULFILL");
  assert.equal(archivedResult.status, 200);
  assert.equal(archivedResult.body.restoredUnits, 5);
  assert.deepEqual(await stock(), [100, 100]);
  assert.deepEqual(await items(processing.id), splitItems);
  assert.equal((await db.query('SELECT "isArchived" FROM "Product" WHERE id=\'b\'')).rows[0].isArchived, true);
  assert.equal((await fetch(origin + "/products/fixture-b")).status, 404);
  assert.ok(!(await (await fetch(origin + "/api/products")).json()).products.some(product => product.id === "b"));
  await db.exec('UPDATE "Product" SET "isArchived"=false WHERE id=\'b\'');

  const blocked = await checkout();
  const blockedStock = await stock();
  for (const [paymentStatus, paymentMethod, reason] of [
    ["PAID", "COD", /already been paid/], ["REFUNDED", "COD", /already been refunded/],
    ["PENDING", "ONLINE", /Cash on Delivery/], ["FAILED", "COD", /unsupported/],
  ]) {
    await db.query('UPDATE "Order" SET "paymentStatus"=$1,"paymentMethod"=$2 WHERE id=$3', [paymentStatus, paymentMethod, blocked.id]);
    const denied = await cancel(blocked.id);
    assert.equal(denied.status, 409);
    assert.match(denied.body.error, reason);
    assert.match(await page(listingPath + "/" + blocked.id), reason);
  }
  for (const state of ["SHIPPED","DELIVERED"]) {
    await db.query('UPDATE "Order" SET status=$1,"paymentStatus"=\'PENDING\' WHERE id=$2', [state, blocked.id]);
    const denied = await cancel(blocked.id, state);
    assert.equal(denied.status, 409);
    assert.match(denied.body.error, /before shipment/);
  }
  assert.deepEqual(await audits(blocked.id), []);
  assert.deepEqual(await stock(), blockedStock);

  const both = await checkout();
  const raceStock = (await stock())[0];
  const race = await Promise.all([cancel(both.id), advance(both.id, "PENDING", "CONFIRMED")]);
  assert.deepEqual(race.map(result => result.status).sort(), [200, 409]);
  const cancelled = race[0].status === 200;
  assert.equal((await order(both.id)).status, cancelled ? "CANCELLED" : "CONFIRMED");
  assert.equal((await stock())[0], raceStock + (cancelled ? 2 : 0));
  assert.equal((await audits(both.id)).length, cancelled ? 1 : 0);

  const inventoryRace = await checkout(multiple);
  const beforeRace = await stock();
  const [cancellation] = await Promise.all([cancel(inventoryRace.id), checkout([...multiple].reverse())]);
  assert.equal(cancellation.status, 200);
  assert.deepEqual(await stock(), beforeRace);

  const failure = await checkout(multiple);
  const beforeFailure = await order(failure.id);
  const originalStock = await stock();
  await db.exec(`ALTER TABLE "Product" ADD CONSTRAINT fixture_reject_restore CHECK (id <> 'b' OR "stockQuantity" <= ${originalStock[1]})`);
  assert.equal((await cancel(failure.id)).status, 500);
  assert.deepEqual(await stock(), originalStock);
  assert.deepEqual(await order(failure.id), beforeFailure);
  assert.deepEqual(await audits(failure.id), []);
  await db.exec('ALTER TABLE "Product" DROP CONSTRAINT fixture_reject_restore');
  await db.exec('ALTER TABLE "OrderStatusHistory" ADD CONSTRAINT fixture_reject_cancellation CHECK ("toStatus" <> \'CANCELLED\') NOT VALID');
  const rejectedAudit = await cancel(failure.id);
  assert.equal(rejectedAudit.status, 500);
  assert.doesNotMatch(rejectedAudit.body.error, /Prisma|constraint|fixture/);
  assert.deepEqual(await stock(), originalStock);
  assert.deepEqual(await order(failure.id), beforeFailure);
  assert.deepEqual(await audits(failure.id), []);
  await db.exec('ALTER TABLE "OrderStatusHistory" DROP CONSTRAINT fixture_reject_cancellation');
  assert.equal((await cancel(failure.id)).status, 200);

  // Two tabs opened before purchase and cancellation must not overwrite either stock movement.
  const [beforeEdit] = await stock();
  const stockEditOrder = await checkout([{ productId: "a", quantity: 1 }]);
  const productFields = {
    name: "Fixture A edited", slug: "fixture-a", categoryId: "c", price: 12.35, oldPrice: null,
    image: "/fixture-a.png", description: "Test A", details: [],
  };
  const editProduct = async (stockQuantity, expectedStockQuantity) => fetch(origin + "/api/admin/products/a", {
    method: "PUT", headers: { cookie, "Content-Type": "application/json" },
    body: JSON.stringify({ ...productFields, stockQuantity, expectedStockQuantity }),
  });
  assert.equal((await editProduct(beforeEdit, beforeEdit)).status, 200, "Metadata edit can keep current inventory");
  assert.equal((await stock())[0], beforeEdit - 1);
  const staleCheckoutEdit = await editProduct(beforeEdit + 5, beforeEdit);
  assert.equal(staleCheckoutEdit.status, 409);
  assert.match((await staleCheckoutEdit.json()).error, /Stock changed/);
  assert.equal((await cancel(stockEditOrder.id)).status, 200);
  assert.equal((await editProduct(beforeEdit + 5, beforeEdit - 1)).status, 409);
  assert.equal((await stock())[0], beforeEdit);
  assert.equal((await editProduct(beforeEdit + 5)).status, 400, "A direct stock edit requires its original quantity");
  assert.equal((await editProduct(null, beforeEdit)).status, 400, "Null must not be treated as zero");
  assert.equal((await editProduct(beforeEdit + 5, beforeEdit)).status, 200);
  assert.equal((await stock())[0], beforeEdit + 5);

  const [beforeConcurrentEdit] = await stock();
  const [concurrentEdit, concurrentCheckout] = await Promise.all([
    editProduct(beforeConcurrentEdit + 5, beforeConcurrentEdit),
    checkout([{ productId: "a", quantity: 1 }]),
  ]);
  assert.ok([200, 409].includes(concurrentEdit.status));
  const stockAfterEdit = beforeConcurrentEdit + (concurrentEdit.status === 200 ? 5 : 0);
  assert.equal((await stock())[0], stockAfterEdit - 1);
  assert.equal((await cancel(concurrentCheckout.id)).status, 200);
  assert.equal((await stock())[0], stockAfterEdit);

  const inconsistent = await checkout();
  await db.query('UPDATE "OrderItem" SET quantity=0 WHERE "orderId"=$1', [inconsistent.id]);
  const beforeInconsistent = await stock();
  assert.equal((await cancel(inconsistent.id)).status, 409);
  assert.equal((await order(inconsistent.id)).status, "PENDING");
  assert.deepEqual(await stock(), beforeInconsistent);
  assert.deepEqual(await audits(inconsistent.id), []);
});
