const test = require("node:test");
const assert = require("node:assert/strict");
const { login, startIsolatedApp } = require("./support/built-app.cjs");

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
  async function save(fields) {
    const form = new FormData();
    form.set(action, "");
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    const response = await fetch(page, {
      method: "POST", headers: { cookie: admin, origin }, body: form, redirect: "manual",
    });
    return response.headers.get("location");
  }
  const local = { revision: "0", id: "local", city: "Karachi", province: "Sindh", area: "Fixture", fee: "250", enabled: "on" };
  assert.match(await save(local), /saved/);
  assert.match(await save(local), /conflict/);
  const buyer = { name: "Test", phone: "03001112222", addressLine1: "Fixture", city: "Karachi", province: "Sindh", area: " Fixture ", quotedFeePaisa: 25000 };
  const order = (changes = {}) => fetch(origin + "/api/orders", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ customer: { ...buyer, ...changes }, items: [{ productId: "p", quantity: 1 }] }),
  });
  assert.equal((await order({ area: "unknown" })).status, 400);
  assert.equal((await order({ quotedFeePaisa: 0 })).status, 409);
  assert.equal((await order()).status, 201);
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
});
