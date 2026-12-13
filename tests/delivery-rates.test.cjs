const test = require("node:test");
const assert = require("node:assert/strict");
const { login, startIsolatedApp } = require("./support/built-app.cjs");
const { readdirSync, readFileSync } = require("node:fs");
const { PGlite } = require("@electric-sql/pglite");

test("rates migration preserves a Phase 8.2 shipment and starts with explicitly empty coverage", async t => {
  const db = await PGlite.create();
  t.after(() => db.close());
  const root = "prisma/migrations";
  const migration = "20261212120000_delivery_rates";
  const apply = name => db.exec(readFileSync(root + "/" + name + "/migration.sql", "utf8"));
  for (const name of readdirSync(root).filter(name => /^\d/.test(name) && name < migration).sort()) await apply(name);
  await db.exec(`
    INSERT INTO "Order" (id, "orderNumber", "customerName", "customerPhone", "addressLine1", city, province,
      subtotal, "deliveryFee", total, status, "courierName", "trackingNumber", "updatedAt")
    VALUES ('old','VC-OLD','Fixture','Fixture','Fixture','Karachi','Sindh',100,25.50,125.50,'SHIPPED','Fixture','000A',now())
  `);
  const before = (await db.query('SELECT * FROM "Order"')).rows[0];
  await apply(migration);
  const { deliveryArea, actualDeliveryCost, ...after } = (await db.query('SELECT * FROM "Order"')).rows[0];
  assert.deepEqual(after, before);
  assert.equal(deliveryArea, null);
  assert.equal(actualDeliveryCost, null);
  assert.deepEqual((await db.query('SELECT * FROM "DeliverySettings"')).rows, [{ id: 1, nationwide: false, revision: 0 }]);
  assert.deepEqual((await db.query('SELECT * FROM "DeliveryZone"')).rows, []);
});

test("rates enforce area, coverage, quote and order snapshots", { timeout: 120000 }, async t => {
  const email = "dispatch-admin@example.test";
  const { db, origin, password } = await startIsolatedApp(t, email);
  const admin = await login(origin, email, password);
  await db.exec(`
    INSERT INTO "Category" (id,name,slug,"updatedAt") VALUES ('c','Fixture','fixture',now());
    INSERT INTO "Product" (id,slug,name,"categoryId",price,image,description,details,"stockQuantity","updatedAt")
    VALUES ('p','fixture-product','Fixture','c',25,'/fixture.png','Test','{}',10,now());
  `);

  const page = origin + "/admin/dashboard/delivery-rates";
  assert.equal((await fetch(page, { redirect: "manual" })).status, 307);
  const html = await (await fetch(page, { headers: { cookie: admin } })).text();
  assert.match(html, /How rates work/);
  const action = html.slice(html.indexOf("How rates work")).match(/name="(\$ACTION_ID_[a-f0-9]+)"/)[1];
  async function save(fields, cookie = admin) {
    const form = new FormData();
    form.set(action, "");
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    const response = await fetch(page, {
      method: "POST", headers: { cookie, origin }, body: form, redirect: "manual",
    });
    return response.headers.get("location");
  }
  const local = { revision: "0", id: "local", city: "Karachi", province: "Sindh", area: "Fixture", fee: "250", enabled: "on" };
  assert.match(await save(local, ""), /admin\/login/);
  for (const fee of ["-1", "1.009", "", "1e3", "10000000", "NaN"]) {
    assert.match(await save({ ...local, fee }), /invalid/);
  }
  assert.match(await save({ ...local, id: "", area: "  FiXTure  " }), /duplicate/);
  assert.match(await save({ ...local, revision: "" }), /conflict/);
  const concurrent = await Promise.all([save(local), save(local)]);
  assert.deepEqual(concurrent.map(path => new URL(path, origin).searchParams.get("result")).sort(), ["conflict", "saved"]);
  assert.match(await save(local), /conflict/);
  const buyer = { name: "Test", phone: "03001112222", addressLine1: "Fixture", city: "Karachi", province: "Sindh", area: " Fixture ", quotedFeePaisa: 25000 };
  const order = (changes = {}, extras = {}) => fetch(origin + "/api/orders", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...extras, customer: { ...buyer, ...changes }, items: [{ productId: "p", quantity: 1 }] }),
  });
  assert.equal((await order({ area: "unknown" })).status, 400);
  assert.equal((await order({ quotedFeePaisa: 0 })).status, 409);
  for (const quotedFeePaisa of [null, -1, 0.1, "25000", 9999999999]) {
    assert.equal((await order({ quotedFeePaisa })).status, 409);
  }
  const staleProducts = await order({}, { quotedSubtotalPaisa: 1 });
  assert.equal(staleProducts.status, 409);
  assert.equal((await staleProducts.json()).prices.p, 2500);
  assert.equal((await db.query('SELECT "stockQuantity" FROM "Product"')).rows[0].stockQuantity, 10);
  const checkout = await order({}, { deliveryFee: 0, total: 0, actualDeliveryCost: 19, quotedSubtotalPaisa: 2500 });
  assert.equal(checkout.status, 201);
  const { orderNumber } = await checkout.json();
  const cookie = checkout.headers.getSetCookie().find(h => h.startsWith("verdant-order-access=")).split(";")[0];
  assert.match(await save({ ...local, revision: "1", fee: "200" }), /saved/);
  assert.equal((await order()).status, 409);
  assert.equal((await order({ quotedFeePaisa: 20000 })).status, 201);
  const other = { city: "Lahore", province: "Punjab" };
  assert.match(await save({ ...local, ...other, revision: "2", id: "" }), /saved/);
  assert.equal((await order(other)).status, 400);
  assert.match(await save({ revision: "3", action: "coverage", nationwide: "on" }), /saved/);
  assert.equal((await order(other)).status, 201);
  const rows = await db.query('SELECT total FROM "Order" ORDER BY total');
  assert.deepEqual(rows.rows.map(row => Number(row.total)), [225, 275, 275]);
  assert.equal((await db.query('SELECT "stockQuantity" FROM "Product"')).rows[0].stockQuantity, 7);
  const { id } = (await db.query('SELECT id FROM "Order" WHERE "orderNumber"=$1', [orderNumber])).rows[0];
  const details = origin + "/admin/dashboard/orders/" + id;
  const detailHtml = async () => (await (await fetch(details, { headers: { cookie: admin } })).text()).replaceAll("<!-- -->", "");
  const costForm = (await detailHtml()).match(/<form\b[^>]*>(?:(?!<\/form>)[\s\S])*?Actual rider \/ courier cost/)[0];
  async function cost(amount, session = admin) {
    const fields = new FormData();
    for (const [, name, value = ""] of costForm.matchAll(/name="(\$ACTION[^"]+)"(?: value="([^"]*)")?/g)) {
      fields.set(name, value.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
    }
    fields.set("cost", amount);
    const res = await fetch(details, { method: "POST", headers: { cookie: session, origin }, body: fields, redirect: "manual" });
    return res.headers.get("location") || String(res.status);
  }
  assert.match(await cost("1", ""), /admin\/login/);
  assert.match(await cost("-1"), /invalid/);
  assert.match(await cost("300.27"), /saved/);
  assert.match(await cost("100"), /conflict/);
  assert.match(await detailHtml(), /Delivery loss.*?50\.27/s);
  const guest = origin + "/order-confirmation/" + orderNumber;
  for (const path of [guest, guest + "/status"]) {
    const res = await fetch(path, { headers: { cookie } });
    assert.equal(res.status, 200);
    assert.doesNotMatch(await res.text(), /actualDeliveryCost|300\.27|50\.27|Delivery loss/);
  }
  const disabled = { ...local, revision: "4" };
  delete disabled.enabled;
  assert.match(await save(disabled), /saved/);
  assert.equal((await order()).status, 400);
  assert.match(await save({ ...local, fee: "0.00", revision: "5" }), /saved/);
  assert.equal((await order()).status, 409);
  assert.equal((await order({ quotedFeePaisa: 0 })).status, 201);
  assert.deepEqual((await db.query('SELECT subtotal, "deliveryFee", total, "actualDeliveryCost" FROM "Order" WHERE id=$1', [id])).rows[0],
    { subtotal: "25.00", deliveryFee: "250.00", total: "275.00", actualDeliveryCost: "300.27" });
  await db.exec('UPDATE "DeliveryZone" SET enabled=false');
  assert.deepEqual(await (await fetch(origin + "/api/delivery-rates")).json(), []);
  assert.equal((await order({ quotedFeePaisa: 0 })).status, 400);
  await db.exec('UPDATE "Admin" SET "isActive"=false');
  assert.match(await cost("1"), /admin\/login/);
  assert.match(await save({ ...local, revision: "6" }), /admin\/login/);
  assert.equal((await fetch(page, { headers: { cookie: admin }, redirect: "manual" })).status, 307);
});
