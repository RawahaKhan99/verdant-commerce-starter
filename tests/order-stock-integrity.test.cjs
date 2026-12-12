const test = require("node:test");
const assert = require("node:assert/strict");
const { readdirSync, readFileSync } = require("node:fs");
const { join } = require("node:path");
const { PGlite } = require("@electric-sql/pglite");
const { startIsolatedApp } = require("./support/built-app.cjs");

test("stock deduction migration preserves existing orders with unknown deduction", async t => {
  const db = await PGlite.create();
  t.after(() => db.close());
  const root = "prisma/migrations";
  const migration = "20261208120000_record_order_stock_deduction";
  const apply = name => db.exec(readFileSync(join(root, name, "migration.sql"), "utf8"));
  for (const name of readdirSync(root).filter(name => /^\d/.test(name) && name < migration).sort()) {
    await apply(name);
  }
  await db.exec(`
    INSERT INTO "Order" (id,"orderNumber","customerName","customerPhone","addressLine1",city,province,subtotal,total,"updatedAt")
    VALUES ('legacy','VC-LEGACY','Fixture','03000000000','Fixture','Test','Test',10,10,now());
  `);
  const before = (await db.query('SELECT * FROM "Order"')).rows[0];
  await apply(migration);
  const [{ stockDeductedAt, ...after }] = (await db.query('SELECT * FROM "Order"')).rows;
  assert.equal(stockDeductedAt, null);
  assert.deepEqual(after, before);
});

test("checkout reserves available stock once and commits it with the order", { timeout: 120000 }, async t => {
  const { db, origin } = await startIsolatedApp(t, "order-stock@example.test");
  await db.exec(`
    INSERT INTO "Category" (id,name,slug,"updatedAt") VALUES ('c','Fixture','fixture',now());
    INSERT INTO "Product" (id,slug,name,"categoryId",price,image,description,details,"stockQuantity","isArchived","updatedAt")
    VALUES ('a','fixture-a','Fixture A','c',12.35,'/fixture.png','Test','{}',10,false,now()),
           ('b','fixture-b','Fixture B','c',45.60,'/fixture.png','Test','{}',5,false,now()),
           ('last','fixture-last','Last unit','c',10,'/fixture.png','Test','{}',1,false,now()),
           ('hidden','fixture-hidden','Archived','c',10,'/fixture.png','Test','{}',10,true,now());
  `);
  const line = (productId, quantity) => ({ productId, quantity });
  const checkout = items => fetch(origin + "/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customer: { name: "Fixture", phone: "03000000000", addressLine1: "Fixture", city: "Karachi", province: "Sindh", area: "Fixture", quotedFeePaisa: 0 },
      items,
    }),
  });
  const stock = async () => Object.fromEntries((await db.query('SELECT id, "stockQuantity" FROM "Product"')).rows
    .map(({ id, stockQuantity }) => [id, stockQuantity]));
  const orders = async () => (await db.query('SELECT "orderNumber", "stockDeductedAt", status, total FROM "Order"')).rows;

  const purchase = await checkout([line("a", 2), { product: { id: "a" }, quantity: 3 }]);
  assert.equal(purchase.status, 201);
  const { orderNumber } = await purchase.json();
  const [saved] = await orders();
  assert.equal(saved.orderNumber, orderNumber);
  assert.ok(saved.stockDeductedAt instanceof Date);
  assert.equal(saved.status, "PENDING");
  assert.equal(saved.total, "61.75");
  assert.deepEqual((await db.query('SELECT "productId", quantity FROM "OrderItem"')).rows, [{ productId: "a", quantity: 5 }]);
  const afterPurchase = { a: 5, b: 5, last: 1, hidden: 10 };
  assert.deepEqual(await stock(), afterPurchase);

  const insufficient = await checkout([line("a", 3), line("a", 3)]);
  assert.equal(insufficient.status, 409);
  assert.match((await insufficient.json()).error, /Insufficient stock/);
  assert.equal((await checkout([line("a", 1), line("hidden", 1)])).status, 409);
  for (const invalid of [0, -1, 1.5, "1", 1001]) {
    assert.equal((await checkout([line("a", invalid)])).status, 400);
  }
  assert.equal((await checkout([line("a", 500), line("a", 501)])).status, 400);

  // Make the second guarded update match no row after the first one deducts stock.
  await db.exec(`
    CREATE FUNCTION reject_fixture_deduction() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END; $$;
    CREATE TRIGGER reject_fixture_deduction BEFORE UPDATE ON "Product" FOR EACH ROW
    WHEN (OLD.id = 'b' AND NEW."stockQuantity" < OLD."stockQuantity") EXECUTE FUNCTION reject_fixture_deduction();
  `);
  const failedItem = await checkout([line("b", 1), line("a", 1)]);
  assert.equal(failedItem.status, 409);
  assert.match((await failedItem.json()).error, /stock changed/);
  assert.deepEqual(await stock(), afterPurchase);
  assert.deepEqual(await orders(), [saved]);
  await db.exec('DROP TRIGGER reject_fixture_deduction ON "Product"');

  // A failure inserting the order after both decrements also rolls back both products.
  await db.exec('ALTER TABLE "Order" ADD CONSTRAINT fixture_reject_order CHECK (total <> 57.95)');
  assert.equal((await checkout([line("a", 1), line("b", 1)])).status, 500);
  assert.deepEqual(await stock(), afterPurchase);
  assert.deepEqual(await orders(), [saved]);

  const contenders = await Promise.all([checkout([line("last", 1)]), checkout([line("last", 1)])]);
  assert.deepEqual(contenders.map(response => response.status).sort(), [201, 409]);
  assert.deepEqual(await stock(), { ...afterPurchase, last: 0 });
  const savedOrders = await orders();
  assert.equal(savedOrders.length, 2);
  assert.ok(savedOrders.every(order => order.stockDeductedAt instanceof Date));
  assert.deepEqual((await db.query('SELECT "productId", quantity FROM "OrderItem" ORDER BY "productId"')).rows,
    [{ productId: "a", quantity: 5 }, { productId: "last", quantity: 1 }]);
});
