// Run after npm.cmd run build. All requests go to a local app with a fresh in-memory database.
const test = require("node:test");
const assert = require("node:assert/strict");
const { login, startIsolatedApp } = require("./support/built-app.cjs");

test("category management through the built Next.js application", { timeout: 120000 }, async t => {
  const email = "category-admin@example.test";
  const { db, origin, password } = await startIsolatedApp(t, email);
  let cookie = "";
  const categories = "/api/admin/categories";
  const admin = "/admin/dashboard/categories";
  const fields = { name: "Home", slug: "home" };

  async function request(path, method = "GET", body) {
    return fetch(origin + path, {
      method, redirect: "manual", headers: { cookie, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }
  async function expectJson(path, method, body, status) {
    const response = await request(path, method, body);
    assert.equal(response.status, status, method + " " + path);
    const result = await response.json();
    if (status >= 400) {
      assert.equal(typeof result.error, "string");
      assert.doesNotMatch(result.error, /PrismaClient|postgresql:\/\/|P20\d\d|stack trace/i);
    }
    return result;
  }
  async function html(path) {
    const response = await request(path);
    assert.equal(response.status, 200, path);
    return response.text();
  }
  async function denied(status) {
    for (const [method, path] of [["POST", categories], ["PUT", categories + "/missing"], ["DELETE", categories + "/missing"]]) {
      await expectJson(path, method, method === "DELETE" ? undefined : fields, status);
    }
    for (const path of [admin, admin + "/new", admin + "/missing/edit", "/admin/dashboard/products/new"]) {
      const response = await request(path);
      assert.equal(response.status, 307, path);
      assert.equal(new URL(response.headers.get("location"), origin).pathname, "/admin/login");
    }
    await expectJson("/api/admin/products", "POST", {}, status);
  }

  await denied(401);
  cookie = await login(origin, email, password);
  await db.query('UPDATE "Admin" SET "isActive" = false WHERE id = $1', ["fixture"]);
  await denied(403);
  await db.query('UPDATE "Admin" SET "isActive" = true WHERE id = $1', ["fixture"]);

  const create = body => expectJson(categories, "POST", body, 201);
  const { category } = await create({ name: " Home ", slug: " HOME " });
  assert.equal(category.name, "Home");
  assert.equal(category.slug, "home");
  const item = categories + "/" + category.id;
  for (const [method, path] of [["POST", categories], ["PUT", item]]) {
    for (const body of [null, {}, { ...fields, name: " " }, { ...fields, slug: "bad--slug" }]) {
      await expectJson(path, method, body, 400);
    }
  }
  for (const method of ["PUT", "DELETE"]) {
    await expectJson(categories + "/bad%20id", method, method === "PUT" ? fields : undefined, 400);
    await expectJson(categories + "/missing", method, method === "PUT" ? fields : undefined, 404);
  }
  await expectJson(categories, "POST", { name: "HOME", slug: "other" }, 409);
  await expectJson(categories, "POST", { name: "Other", slug: "home" }, 409);
  const other = (await create({ name: "Garden", slug: "garden" })).category;
  for (const duplicate of [{ name: "garden", slug: "home" }, { name: "Home", slug: "garden" }]) {
    await expectJson(item, "PUT", duplicate, 409);
  }
  assert.equal((await expectJson(item, "PUT", fields, 200)).category.id, category.id);
  const editHtml = await html(admin + "/" + category.id + "/edit");
  assert.ok(editHtml.includes('value="Home"') && editHtml.includes('value="home"'), "Edit form prefill");
  assert.equal((await request(admin + "/missing/edit")).status, 404);

  const productFields = {name: "Fixture lamp", slug: "fixture-lamp", categoryId: category.id, price: 200,
    oldPrice: null, stockQuantity: 3, image: "/fixture.png", description: "Fixture lamp", details: ["Test"]};
  const products = "/api/admin/products";
  const product = (await expectJson(products, "POST", productFields, 201)).product;
  await expectJson(products + "/" + product.id, "PUT", { ...productFields, expectedStockQuantity: 3 }, 200);
  await expectJson(item, "DELETE", undefined, 409);
  const updated = { name: "Lighting", slug: "lighting" };
  assert.equal((await expectJson(item, "PUT", updated, 200)).category.id, category.id);
  const detail = await html("/products/fixture-lamp");
  assert.ok(detail.includes("category=lighting&amp;categoryId=" + category.id));
  for (const path of ["/admin/dashboard/products/new", "/admin/dashboard/products/" + product.id + "/edit"]) {
    assert.ok((await html(path)).includes(">Lighting</option>"), "Updated product category selector");
  }
  const oldLink = "/products?category=home&categoryId=" + category.id;
  assert.ok((await html(oldLink)).includes('value="' + category.id + '" selected=""'));
  assert.ok((await html("/products?category=home")).includes("The linked category is unavailable."));
  const archive = products + "/" + product.id + "/archive";
  await expectJson(archive, "PATCH", {isArchived: true}, 200);
  await expectJson(item, "DELETE", undefined, 409);
  assert.equal((await (await request("/api/products")).json()).products.length, 0);
  assert.equal((await request("/products/fixture-lamp")).status, 404);
  const archivedCatalogue = await html(oldLink);
  assert.match(archivedCatalogue, /Lighting(?:<!-- -->|\s)*\((?:<!-- -->)*0/);
  const listing = await html(admin);
  const row = listing.match(/<tr\b[^>]*>(?:(?!<\/tr>)[\s\S])*?>Lighting<\/th>([\s\S]*?)<\/tr>/);
  assert.ok(row && /<td[^>]*>1<\/td>/.test(row[1]), "Admin count includes the archived product");
  const order = {customer: {name: "Fixture", phone: "000", city: "Karachi", province: "Sindh", area: "Fixture", quotedFeePaisa: 0, addressLine1: "Fixture"},
    items: [{productId: product.id, quantity: 1, price: 1}]};
  await expectJson("/api/orders", "POST", order, 409);
  await expectJson(archive, "PATCH", {isArchived: false}, 200);
  const restored = (await (await request("/api/products")).json()).products[0];
  assert.equal(restored.category, updated.name);
  assert.equal(restored.categorySlug, updated.slug);
  const checkout = await request("/api/orders", "POST", order);
  assert.equal(checkout.status, 201);
  const placed = await checkout.json();
  const trackingCookies = checkout.headers.getSetCookie().map(header => header.split(";")[0]).join("; ");
  const confirmation = await fetch(origin + "/order-confirmation/" + placed.orderNumber + "?placed=1", {
    headers: { cookie: trackingCookies },
  });
  assert.equal(confirmation.status, 200);
  assert.match(await confirmation.text(), /Order placed/);

  await expectJson(categories + "/" + other.id, "DELETE", undefined, 200);
  await expectJson(categories + "/" + other.id, "DELETE", undefined, 404);
  assert.ok(!(await html(admin)).includes(">Garden</th>"));
  const history = await db.query('SELECT p."categoryId", p."stockQuantity", i."unitPrice", o.total FROM "Order" o JOIN "OrderItem" i ON i."orderId" = o.id JOIN "Product" p ON p.id = i."productId"');
  assert.equal(history.rows.length, 1);
  assert.equal(history.rows[0].categoryId, category.id);
  assert.equal(history.rows[0].stockQuantity, 2);
  await expectJson(products + "/" + product.id, "DELETE", undefined, 409);
  assert.equal(Number(history.rows[0].total), 200);
  assert.equal(Number(history.rows[0].unitPrice), 200);
  await assert.rejects(db.query('DELETE FROM "Category" WHERE id = $1', [category.id]), {code: "23503"});
  const submissions = await Promise.all([request(categories, "POST", fields), request(categories, "POST", fields)]);
  assert.deepEqual(submissions.map(response => response.status).sort(), [201, 409]);
  const caseVariants = await Promise.all([
    request(categories, "POST", { name: "Table Linen", slug: "linen-a" }),
    request(categories, "POST", { name: "TABLE LINEN", slug: "linen-b" }),
  ]);
  assert.deepEqual(caseVariants.map(response => response.status).sort(), [201, 409]);
  const raceCategory = (await create({ name: "Assignment test", slug: "assignment-test" })).category;
  const [assigned, removed] = await Promise.all([
    request(products, "POST", { ...productFields, categoryId: raceCategory.id, slug: "assignment-lamp" }),
    request(categories + "/" + raceCategory.id, "DELETE"),
  ]);
  if (assigned.status === 201) {
    assert.equal(removed.status, 409, "A referenced category must survive a concurrent delete");
  } else {
    assert.ok([400, 409].includes(assigned.status), "Assignment to a removed category must return a client error");
    assert.equal(removed.status, 200);
  }
  const editTarget = (await create({ name: "Edit assignment", slug: "edit-assignment" })).category;
  const [reassigned, deletedTarget] = await Promise.all([
    request(products + "/" + product.id, "PUT", { ...productFields, categoryId: editTarget.id, stockQuantity: 2, expectedStockQuantity: 2 }),
    request(categories + "/" + editTarget.id, "DELETE"),
  ]);
  if (reassigned.status === 200) {
    assert.equal(deletedTarget.status, 409);
  } else {
    assert.ok([400, 409].includes(reassigned.status), "Editing a product with a stale category must return a client error");
    assert.equal(deletedTarget.status, 200);
    const current = await db.query('SELECT "categoryId" FROM "Product" WHERE id = $1', [product.id]);
    assert.equal(current.rows[0].categoryId, category.id);
  }
  const orphans = await db.query('SELECT p.id FROM "Product" p LEFT JOIN "Category" c ON c.id = p."categoryId" WHERE c.id IS NULL');
  assert.equal(orphans.rows.length, 0);
});
