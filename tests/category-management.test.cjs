// Run after npm.cmd run build. All requests go to a local app with a fresh in-memory database.
const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { readdirSync, readFileSync } = require("node:fs");
const { createServer } = require("node:net");
const { join } = require("node:path");
const { hash } = require("bcryptjs");
const { PGlite } = require("@electric-sql/pglite");
const { PGLiteSocketServer } = require("@electric-sql/pglite-socket");

async function startApp(t, databaseAddress) {
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const origin = "http://127.0.0.1:" + port;
  const secret = randomUUID();
  const child = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(port)], {
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env, DATABASE_URL: "postgresql://postgres@" + databaseAddress + "/postgres",
      AUTH_URL: origin, NEXTAUTH_URL: origin, AUTH_SECRET: secret, NEXTAUTH_SECRET: secret,
      AUTH_TRUST_HOST: "true", NEXT_TELEMETRY_DISABLED: "1",
    },
  });
  child.stderr.resume();
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const closed = once(child, "close");
      child.kill();
      await closed;
    }
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("Timed out waiting for the built app.")), 30000);
    child.once("error", error => { clearTimeout(timer); reject(error); });
    child.once("exit", () => { clearTimeout(timer); reject(Error("Build the app before running this test.")); });
    child.stdout.on("data", data => {
      if (String(data).includes("Ready in")) { clearTimeout(timer); resolve(); }
    });
  });
  return origin;
}

async function login(origin, email, password) {
  const jar = new Map();
  function acceptCookies(response) {
    for (const header of response.headers.getSetCookie()) {
      const pair = header.split(";")[0];
      jar.set(pair.slice(0, pair.indexOf("=")), pair);
    }
  }
  const csrf = await fetch(origin + "/api/auth/csrf");
  acceptCookies(csrf);
  const { csrfToken } = await csrf.json();
  const response = await fetch(origin + "/api/auth/callback/credentials", {
    method: "POST", redirect: "manual",
    headers: { cookie: [...jar.values()].join("; "), "X-Auth-Return-Redirect": "1" },
    body: new URLSearchParams({ csrfToken, email, password, callbackUrl: origin + "/admin/dashboard" }),
  });
  acceptCookies(response);
  const cookie = [...jar.values()].join("; ");
  const session = await fetch(origin + "/api/auth/session", { headers: { cookie } });
  assert.equal((await session.json())?.user?.email, email, "Fixture administrator should sign in");
  return cookie;
}

test("category management through the built Next.js application", { timeout: 120000 }, async t => {
  const db = await PGlite.create();
  const socket = new PGLiteSocketServer({ db, host: "127.0.0.1", port: 0, maxConnections: 10 });
  const migrations = "prisma/migrations";
  for (const entry of readdirSync(migrations, { withFileTypes: true }).filter(entry => entry.isDirectory()).sort((a,b) => a.name.localeCompare(b.name))) {
    await db.exec(readFileSync(join(migrations, entry.name, "migration.sql"), "utf8"));
  }
  const password = randomUUID();
  const email = "category-admin@example.test";
  await db.query('INSERT INTO "Admin" (id, name, email, "passwordHash", "updatedAt") VALUES ($1,$2,$3,$4,now())',
    ["fixture", "Test Admin", email, await hash(password, 4)]);
  await socket.start();
  t.after(async () => { await socket.stop(); await db.close(); });
  const origin = await startApp(t, socket.getServerConn());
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
  await expectJson(products + "/" + product.id, "PUT", productFields, 200);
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
  const order = {customer: {name: "Fixture", phone: "000", city: "Test", province: "Test", addressLine1: "Fixture"},
    items: [{productId: product.id, quantity: 1, price: 1}]};
  await expectJson("/api/orders", "POST", order, 409);
  await expectJson(archive, "PATCH", {isArchived: false}, 200);
  const restored = (await (await request("/api/products")).json()).products[0];
  assert.equal(restored.category, updated.name);
  assert.equal(restored.categorySlug, updated.slug);
  const placed = await expectJson("/api/orders", "POST", order, 201);
  assert.ok((await html("/order-confirmation/" + placed.orderNumber)).includes(placed.orderNumber));

  await expectJson(categories + "/" + other.id, "DELETE", undefined, 200);
  await expectJson(categories + "/" + other.id, "DELETE", undefined, 404);
  assert.ok(!(await html(admin)).includes(">Garden</th>"));
  const history = await db.query('SELECT p."categoryId", p."stockQuantity", i."unitPrice", o.total FROM "Order" o JOIN "OrderItem" i ON i."orderId" = o.id JOIN "Product" p ON p.id = i."productId"');
  assert.equal(history.rows.length, 1);
  assert.equal(history.rows[0].categoryId, category.id);
  assert.equal(history.rows[0].stockQuantity, 2);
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
    request(products + "/" + product.id, "PUT", { ...productFields, categoryId: editTarget.id }),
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
