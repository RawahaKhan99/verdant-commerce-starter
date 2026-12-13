const test = require("node:test");
const assert = require("node:assert/strict");
const { login, startIsolatedApp } = require("./support/built-app.cjs");

test("admin inventory protects active products and preserves concurrent stock changes", { timeout: 120000 }, async t => {
  const email = "inventory@example.test";
  const { db, origin, password } = await startIsolatedApp(t, email);
  const path = origin + "/admin/inventory";
  const admin = await login(origin, email, password);
  const patch = (id, body, cookie = admin, headers = {}) => fetch(origin + "/api/admin/inventory/" + id, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", cookie, origin, ...headers },
    body: JSON.stringify(body),
  });
  const page = (cookie = admin) => fetch(path, { headers: { cookie }, redirect: "manual" });
  const checkout = () => fetch(origin + "/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customer: { name: "Fixture", phone: "03000000000", addressLine1: "Fixture", city: "Karachi", province: "Sindh", area: "Fixture", quotedFeePaisa: 0 },
      items: [{ productId: "six", quantity: 1 }],
    }),
  });
  const restock = quantity => ({ action: "restock", quantity });
  const correct = (quantity, version) => ({ action: "correct", quantity, version });
  const count = async id => (await db.query(
    'SELECT "stockQuantity", "isArchived", xmin::text AS version FROM "Product" WHERE id=$1', [id],
  )).rows[0];

  assert.match((await page("")).headers.get("location") ?? "", /\/admin\/login$/);
  assert.equal((await patch("zero", restock(1), "")).status, 401);
  assert.match(await (await page()).text(), /There are no active products/);
  await db.exec(`
    INSERT INTO "Category" (id,name,slug,"updatedAt") VALUES ('c','Fixture Category','fixture',now());
    INSERT INTO "Product" (id,slug,name,"categoryId",price,image,description,details,"stockQuantity","isArchived","updatedAt")
    SELECT id,id,name,'c',10,'/fixture.png','Fixture','{}',quantity,archived,now()
    FROM (VALUES ('zero','Zero SKU',0,false), ('one','One SKU',1,false), ('five','Five SKU',5,false),
      ('six','Six SKU',6,false), ('hidden','Archived SKU',0,true), ('full','Full SKU',2147483647,false))
      AS products(id,name,quantity,archived);
  `);
  async function rows() {
    const response = await page();
    assert.equal(response.status, 200);
    return (await response.text()).match(/<tbody[^>]*>(.*?)<\/tbody>/s)?.[1] ?? "";
  }
  let displayed = await rows();
  assert.doesNotMatch(displayed, /Archived SKU/);
  for (const [name, quantity, status] of [
    ["Zero", 0, "Out of stock"], ["One", 1, "Low stock"], ["Five", 5, "Low stock"], ["Six", 6, "In stock"],
  ]) {
    const row = displayed.match(new RegExp(`<tr>(?:(?!</tr>).)*>${name} SKU<.*?</tr>`, "s"))?.[0] ?? "";
    assert.match(row, new RegExp(`Fixture Category</td><td[^>]*>${quantity}</td>.*?${status}`));
  }
  assert.match(await (await fetch(origin + "/admin/dashboard", { headers: { cookie: admin } })).text(), /href="\/admin\/inventory"/);
  await db.exec('UPDATE "Admin" SET "isActive"=false');
  assert.match((await page()).headers.get("location") ?? "", /\/admin\/login$/);
  assert.equal((await patch("zero", restock(1))).status, 403);
  await db.exec('UPDATE "Admin" SET "isActive"=true');

  assert.equal((await patch("zero", restock(1), admin, { origin: "https://outside.example" })).status, 403);
  for (const input of [0, -1, 1.5, "1", null, 2147483648]) {
    assert.equal((await patch("zero", restock(input))).status, 400);
  }
  for (const input of [-1, 1.5, "0", null, 2147483648]) {
    assert.equal((await patch("zero", correct(input, (await count("zero")).version))).status, 400);
  }
  assert.equal((await patch("zero", correct(0, undefined))).status, 400);
  assert.equal((await patch("missing", restock(1))).status, 404);
  assert.equal((await patch("hidden", restock(1))).status, 409);
  assert.equal((await patch("hidden", correct(2, (await count("hidden")).version))).status, 409);
  assert.deepEqual({ ...(await count("hidden")), version: undefined }, { stockQuantity: 0, isArchived: true, version: undefined });
  assert.equal((await patch("full", restock(1))).status, 409);
  assert.equal((await count("full")).stockQuantity, 2147483647);

  assert.deepEqual(await (await patch("zero", restock(8))).json(), { stockQuantity: 8 });
  assert.deepEqual(await (await patch("zero", restock(5))).json(), { stockQuantity: 13 });
  assert.deepEqual(await (await patch("one", correct(0, (await count("one")).version))).json(), { stockQuantity: 0 });
  displayed = await rows();
  assert.match(displayed, /Zero SKU<\/th>.*?>13<\/td>.*?>In stock<\/span>/);
  assert.match(displayed, /One SKU<\/th>.*?>0<\/td>.*?>Out of stock<\/span>/);

  const beforeCheckout = await count("six");
  assert.equal((await checkout()).status, 201);
  const stale = await patch("six", correct(20, beforeCheckout.version));
  assert.equal(stale.status, 409);
  const { current } = await stale.json();
  assert.equal(current.stockQuantity, 5);
  assert.notEqual(current.version, beforeCheckout.version);
  assert.equal((await count("six")).stockQuantity, 5);
  assert.equal((await patch("six", correct(6, current.version))).status, 200);
  assert.equal((await patch("six", correct(20, beforeCheckout.version))).status, 409, "Returning to the original count keeps the old version stale");

  const concurrent = await Promise.all([checkout(), patch("six", restock(5)), patch("six", restock(2))]);
  assert.deepEqual(concurrent.map(response => response.status), [201, 200, 200]);
  assert.equal((await count("six")).stockQuantity, 12);
});
