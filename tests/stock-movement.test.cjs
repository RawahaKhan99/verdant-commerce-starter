const test = require("node:test");
const assert = require("node:assert/strict");
const { readdirSync, readFileSync } = require("node:fs");
const { join } = require("node:path");
const { PGlite } = require("@electric-sql/pglite");
const { login, startIsolatedApp } = require("./support/built-app.cjs");

test("stock movement migration starts with empty history and preserves existing stock", async t => {
  const db = await PGlite.create();
  t.after(() => db.close());
  const root = "prisma/migrations";
  const migration = "20261208130000_add_stock_movement_history";
  const apply = name => db.exec(readFileSync(join(root, name, "migration.sql"), "utf8"));
  for (const name of readdirSync(root).filter(name => /^\d/.test(name) && name < migration).sort()) await apply(name);
  await db.exec(`
    INSERT INTO "Category" (id,name,slug,"updatedAt") VALUES ('c','Fixture','fixture',now());
    INSERT INTO "Product" (id,slug,name,"categoryId",price,image,description,details,"stockQuantity","updatedAt")
    VALUES ('legacy','legacy','Legacy stock','c',10,'/fixture.png','Fixture','{}',42,now());
  `);
  const before = (await db.query('SELECT * FROM "Product"')).rows;
  await apply(migration);
  assert.deepEqual((await db.query('SELECT * FROM "Product"')).rows, before);
  assert.deepEqual((await db.query('SELECT * FROM "StockMovement"')).rows, []);
});

test("stock history follows committed inventory changes and remains readable after archive or deletion", { timeout: 120000 }, async t => {
  const email = "stock-movements@example.test";
  const { db, origin, password } = await startIsolatedApp(t, email);
  const cookie = await login(origin, email, password);
  await db.exec(`
    INSERT INTO "Category" (id,name,slug,"updatedAt") VALUES ('c','Fixture','fixture',now());
    INSERT INTO "Product" (id,slug,name,"categoryId",price,image,description,details,"stockQuantity","updatedAt")
    VALUES ('a','fixture-a','Fixture A','c',10,'/fixture.png','Fixture','{}',10,now()),
           ('b','fixture-b','Fixture B','c',10,'/fixture.png','Fixture','{}',5,now());
  `);

  const adminRequest = (path, method, body) => fetch(origin + path, {
    method,
    headers: { cookie, origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const checkout = items => fetch(origin + "/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customer: { name: "Fixture", phone: "03000000000", addressLine1: "Fixture", city: "Karachi", province: "Sindh", area: "Fixture", quotedFeePaisa: 0 },
      items,
    }),
  });
  const line = (productId, quantity) => ({ productId, quantity });
  const inventory = (id, action, quantity, version) => adminRequest("/api/admin/inventory/" + id, "PATCH",
    { action, quantity, version, adminId: "forged", adminName: "Forged" });
  const cancel = id => adminRequest("/api/admin/orders/" + id + "/cancel", "PATCH",
    { expectedStatus: "PENDING", reason: "CUSTOMER_REQUEST" });
  const count = async id => (await db.query(
    'SELECT "stockQuantity", xmin::text AS version FROM "Product" WHERE id=$1', [id],
  )).rows[0];
  const movements = async id => (await db.query(
    'SELECT * FROM "StockMovement" WHERE "productId"=$1 ORDER BY id', [id],
  )).rows;
  const balances = async id => (await movements(id)).map(row =>
    [row.reason, Number(row.quantityChange), row.quantityBefore, row.quantityAfter]);
  const historyPath = id => "/admin/inventory/" + id + "/history";
  async function page(path, session = cookie) {
    return fetch(origin + path, { headers: { cookie: session }, redirect: "manual" });
  }

  const anonymous = await page(historyPath("a"), "");
  assert.match(anonymous.headers.get("location") ?? "", /\/admin\/login$/);
  assert.doesNotMatch(await anonymous.text(), /Fixture A/);
  const empty = await page(historyPath("b"));
  assert.equal(empty.status, 200);
  assert.match(await empty.text(), /No stock movements have been recorded/);
  assert.match(await (await page("/admin/inventory")).text(), /\/admin\/inventory\/a\/history/);

  const initial = await count("a");
  const placed = await checkout([line("a", 1), line("a", 2)]);
  assert.equal(placed.status, 201);
  const { orderNumber } = await placed.json();
  const [{ id: orderId }] = (await db.query('SELECT id FROM "Order" WHERE "orderNumber"=$1', [orderNumber])).rows;
  assert.deepEqual(await balances("a"), [["ORDER_DEDUCTION", -3, 10, 7]]);
  const [deduction] = await movements("a");
  assert.equal(deduction.orderId, orderId);
  assert.equal(deduction.orderNumber, orderNumber);
  assert.equal(deduction.adminId, null);
  assert.ok(deduction.createdAt instanceof Date);

  assert.equal((await inventory("a", "correct", 25, initial.version)).status, 409);
  assert.equal((await inventory("a", "correct", 7, (await count("a")).version)).status, 200);
  assert.equal((await movements("a")).length, 1);

  // A ledger insert failure occurs after both product updates and the order insert.
  await db.exec(`ALTER TABLE "StockMovement" ADD CONSTRAINT fixture_reject_movement
    CHECK ("productId" <> 'b' OR reason <> 'ORDER_DEDUCTION')`);
  assert.equal((await checkout([line("a", 1), line("b", 1)])).status, 500);
  assert.equal((await count("a")).stockQuantity, 7);
  assert.equal((await count("b")).stockQuantity, 5);
  assert.equal((await db.query('SELECT count(*)::int AS count FROM "Order"')).rows[0].count, 1);
  assert.deepEqual(await movements("a"), [deduction]);
  assert.deepEqual(await movements("b"), []);
  await db.exec('ALTER TABLE "StockMovement" DROP CONSTRAINT fixture_reject_movement');

  assert.equal((await inventory("a", "restock", 5)).status, 200);
  assert.equal((await inventory("a", "correct", 4, (await count("a")).version)).status, 200);
  assert.equal((await adminRequest("/api/admin/products/a/archive", "PATCH", { isArchived: true })).status, 200);
  await db.exec(`ALTER TABLE "OrderStatusHistory" ADD CONSTRAINT fixture_reject_cancel_history CHECK ("toStatus" <> 'CANCELLED')`);
  assert.equal((await cancel(orderId)).status, 500);
  assert.equal((await count("a")).stockQuantity, 4);
  assert.equal((await movements("a")).length, 3);
  await db.exec('ALTER TABLE "OrderStatusHistory" DROP CONSTRAINT fixture_reject_cancel_history');
  assert.equal((await cancel(orderId)).status, 200);
  assert.equal((await cancel(orderId)).status, 409);
  assert.deepEqual(await balances("a"), [
    ["ORDER_DEDUCTION", -3, 10, 7], ["ADMIN_RESTOCK", 5, 7, 12],
    ["COUNT_CORRECTION", -8, 12, 4], ["CANCELLATION_RESTORATION", 3, 4, 7],
  ]);
  for (const movement of (await movements("a")).slice(1)) {
    assert.equal(movement.adminId, "fixture");
    assert.equal(movement.adminName, "Test Admin");
  }
  assert.equal((await movements("a"))[3].orderId, orderId);
  const archived = await (await page(historyPath("a"))).text();
  assert.match(archived, /Archived/);
  assert.match(archived, new RegExp(`href="/admin/dashboard/orders/${orderId}"`));
  assert.match(archived, /Test Admin/);
  assert.ok(archived.indexOf("Cancellation restoration") < archived.indexOf("Order deduction"));
  assert.match(await (await page("/admin/dashboard/products")).text(), /\/admin\/inventory\/a\/history/);
  assert.doesNotMatch(await (await page("/admin/inventory")).text(), /\/admin\/inventory\/a\/history/);
  assert.equal((await adminRequest("/api/admin/products/a", "DELETE")).status, 409);

  const payload = { name: "Opening fixture", slug: "opening-fixture", categoryId: "c", price: 10,
    oldPrice: null, image: "/fixture.png", description: "Fixture", details: [], stockQuantity: 8 };
  const created = await adminRequest("/api/admin/products", "POST", { ...payload, adminId: "forged" });
  assert.equal(created.status, 201);
  const { product } = await created.json();
  assert.deepEqual(await balances(product.id), [["OPENING_STOCK", 8, 0, 8]]);
  assert.equal((await movements(product.id))[0].adminId, "fixture");
  const edit = (stockQuantity, expectedStockQuantity) => adminRequest("/api/admin/products/" + product.id, "PUT",
    { ...payload, name: "Renamed fixture", stockQuantity, expectedStockQuantity });
  assert.equal((await edit(8, 8)).status, 200);
  assert.equal((await edit(20, 7)).status, 409);
  assert.equal((await edit(5, 8)).status, 200);
  assert.deepEqual(await balances(product.id), [["OPENING_STOCK", 8, 0, 8], ["COUNT_CORRECTION", -3, 8, 5]]);
  const zeroCreated = await adminRequest("/api/admin/products", "POST",
    { ...payload, name: "Zero fixture", slug: "zero-fixture", stockQuantity: 0 });
  assert.equal(zeroCreated.status, 201);
  assert.deepEqual(await movements((await zeroCreated.json()).product.id), []);

  assert.equal((await adminRequest("/api/admin/products/" + product.id, "DELETE")).status, 200);
  assert.equal((await movements(product.id)).length, 2);
  const deleted = await page(historyPath(product.id));
  assert.equal(deleted.status, 200);
  assert.match(await deleted.text(), /Renamed fixture.*Deleted/);

  const concurrent = await Promise.all([
    checkout([line("b", 1)]), inventory("b", "restock", 3), inventory("b", "restock", 5),
  ]);
  assert.deepEqual(concurrent.map(response => response.status), [201, 200, 200]);
  let balance = 5;
  for (const [, delta, before, after] of await balances("b")) {
    assert.equal(before, balance);
    balance += delta;
    assert.equal(after, balance);
  }
  assert.equal(balance, 12);
  assert.equal((await count("b")).stockQuantity, balance);
  for (let index = 0; index < 20; index++) assert.equal((await inventory("b", "restock", 1)).status, 200);
  const firstPage = await (await page(historyPath("b"))).text();
  assert.match(firstPage, /Page <!-- -->1<!-- --> of <!-- -->2/);
  assert.match(firstPage, /history\?page=2/);
  const secondPage = await (await page(historyPath("b") + "?page=2")).text();
  assert.match(secondPage, /Order deduction/);
  assert.equal((secondPage.match(/<tr>/g) ?? []).length, 4);
  assert.doesNotMatch(firstPage, /Order deduction/);

  await assert.rejects(db.query('UPDATE "StockMovement" SET "productName"=\'edited\' WHERE "productId"=\'b\''),
    { code: "55000" });
  await assert.rejects(db.query('DELETE FROM "StockMovement" WHERE "productId"=\'b\''), { code: "55000" });
  await db.exec('UPDATE "Admin" SET "isActive"=false');
  assert.match((await page(historyPath("a"))).headers.get("location") ?? "", /\/admin\/login$/);
});
