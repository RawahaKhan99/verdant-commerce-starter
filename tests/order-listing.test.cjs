// Run after npm.cmd run build. The app and all fixtures use an isolated, in-memory database.
const test = require("node:test");
const assert = require("node:assert/strict");
const { login, startIsolatedApp } = require("./support/built-app.cjs");

const ordersPath = "/admin/dashboard/orders";

function rowNumbers(html) {
  const tableBody = html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/)?.[1] ?? "";
  return [...tableBody.matchAll(/<th scope="row"[^>]*><a[^>]*>([^<]+)<\/a><\/th>/g)].map(match => match[1]);
}

function rowValues(row) {
  return [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(match =>
    match[1].replace(/<[^>]*>/g, "").replaceAll("\u00a0", " "));
}

test("admin order listing through the built Next.js application", { timeout: 120000 }, async t => {
  const email = "orders-admin@example.test";
  const { db, origin, password } = await startIsolatedApp(t, email);
  const cookie = await login(origin, email, password);
  const orderRequest = (query = "", session = cookie, headers = {}) => fetch(origin + ordersPath + query, {
    redirect: "manual", headers: { cookie: session, ...headers },
  });
  async function listing(query = "") {
    const response = await orderRequest(query);
    assert.equal(response.status, 200, query);
    assert.match(response.headers.get("cache-control"), /no-store/);
    return response.text();
  }
  async function assertDenied(session, orderNumber) {
    for (const headers of [{}, { RSC: "1" }]) {
      const response = await orderRequest("?q=Fixture", session, headers);
      const body = await response.text();
      if (headers.RSC && response.status === 200) {
        assert.match(body, /NEXT_REDIRECT;replace;\/admin\/login;307;/);
      } else {
        assert.equal(response.status, 307);
        assert.equal(new URL(response.headers.get("location"), origin).pathname, "/admin/login");
      }
      assert.ok(!body.includes(orderNumber) && !body.includes("VC-FIXTURE-"), "Protected data must not be returned");
    }
  }

  assert.match(await listing(), /No orders yet/);
  const dashboard = await fetch(origin + "/admin/dashboard", { headers: { cookie } });
  const navigation = (await dashboard.text()).match(/<nav aria-label="Admin navigation"[^>]*>(.*?)<\/nav>/s)?.[1] ?? "";
  assert.match(navigation, /<a\b[^>]*href="\/admin\/dashboard\/orders"[^>]*>(?:<svg\b.*?<\/svg>)?Orders<\/a>/s);

  await db.exec(`
    INSERT INTO "Category" (id, name, slug, "updatedAt") VALUES ('c', 'Order fixtures', 'order-fixtures', now());
    INSERT INTO "Product" (id, slug, name, "categoryId", price, image, description, details, "stockQuantity", "updatedAt")
    VALUES ('p1', 'order-fixture-one', 'Fixture one', 'c', 20.25, '/fixture.png', 'Test', '{}', 10, now()),
           ('p2', 'order-fixture-two', 'Fixture two', 'c', 500.55, '/fixture.png', 'Test', '{}', 10, now());
  `);
  const checkout = await fetch(origin + "/api/orders", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customer: {
        name: "Amina Checkout", phone: "03001234987", email: "private-buyer@example.test",
        addressLine1: "Private checkout address", city: "Karachi", province: "Sindh", area: "Fixture", quotedFeePaisa: 0,
      },
      items: [{ productId: "p1", quantity: 2, price: 1 }, { productId: "p2", quantity: 3, price: 1 }],
    }),
  });
  assert.equal(checkout.status, 201);
  const { orderNumber } = await checkout.json();
  const history = await db.query(`
    SELECT o.total, o."createdAt" AT TIME ZONE 'UTC' AS "createdAt", SUM(i.quantity) AS quantity, COUNT(*) AS lines
    FROM "Order" o JOIN "OrderItem" i ON i."orderId" = o.id
    WHERE o."orderNumber" = $1 GROUP BY o.id`, [orderNumber]);
  const saved = history.rows[0];
  assert.equal(Number(saved.total), 1542.15);
  assert.equal(Number(saved.quantity), 5);
  assert.equal(Number(saved.lines), 2);

  const statuses = ["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED", "CANCELLED"];
  const payments = ["PAID", "FAILED", "PAID", "PAID", "REFUNDED", "PENDING"];
  const tiedDate = new Date(saved.createdAt.getTime() - 86_400_000).toISOString();
  for (let index = 1; index <= 30; index++) {
    const number = String(index).padStart(2, "0");
    const buyer = index === 26 ? "Fixture Under_score % Buyer" : `Fixture Buyer ${number}`;
    await db.query(`
      INSERT INTO "Order" (id, "orderNumber", "customerName", "customerPhone", "addressLine1", city, province,
        subtotal, total, status, "paymentStatus", "paymentMethod", "createdAt", "updatedAt")
      VALUES ($1, $2, $3, '03110000000', 'Private seed address', 'Test', 'Test', 0, 0, $4, $5, $6, $7, $7)`,
      [`fixture-${number}`, `VC-FIXTURE-${number}`, buyer, statuses[index - 25] ?? "PENDING",
        payments[index - 25] ?? "PENDING", index >= 25 ? "ONLINE" : "COD", tiedDate]);
  }

  await assertDenied("", orderNumber);
  await db.query('UPDATE "Admin" SET "isActive" = false WHERE id = $1', ["fixture"]);
  await assertDenied(cookie, orderNumber);
  await db.query('UPDATE "Admin" SET "isActive" = true WHERE id = $1', ["fixture"]);
  assert.equal((await fetch(origin + "/api/orders")).status, 405);

  const newest = await listing();
  const newestNumbers = rowNumbers(newest);
  assert.equal(newestNumbers.length, 20);
  assert.deepEqual(newestNumbers.slice(0, 3), [orderNumber, "VC-FIXTURE-30", "VC-FIXTURE-29"]);
  assert.match(newest, /Page (?:<!-- -->)?1(?:<!-- -->)? of (?:<!-- -->)?2/);
  assert.match(newest, /<meta name="referrer" content="no-referrer"/);
  assert.doesNotMatch(newest, /03001234987|03110000000|Private (?:checkout|seed) address|private-buyer@example\.test/);
  const checkoutRow = newest.match(/<tbody[^>]*>(<tr[^>]*>[\s\S]*?<\/tr>)/)?.[1];
  assert.ok(checkoutRow);
  const [, timestamp, total, status, method, collection, settlement, units] = rowValues(checkoutRow);
  const expectedTime = new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" }).format(saved.createdAt);
  assert.equal(timestamp, expectedTime);
  assert.ok(checkoutRow.includes(`dateTime="${saved.createdAt.toISOString()}"`));
  assert.match(total, /^(?:Rs\.?|PKR)\s?1,542\.15$/);
  assert.deepEqual([status, method, collection, settlement, units],
    ["Pending", "Cash on Delivery", "Collection unrecorded", "Undetermined", String(saved.quantity)]);
  const refundedRow = newest.match(/<tr[^>]*>(?:(?!<\/tr>)[\s\S])*?VC-FIXTURE-29<\/a>(?:(?!<\/tr>)[\s\S])*?<\/tr>/)?.[0];
  assert.deepEqual(rowValues(refundedRow).slice(3, 7), ["Cancelled", "Online", "Refunded", "—"]);
  const orderId = (await db.query('SELECT id FROM "Order" WHERE "orderNumber" = $1', [orderNumber])).rows[0].id;
  assert.equal(checkoutRow.split(`href="${ordersPath}/${orderId}"`).length - 1, 2, "Number and View link to the database ID");

  await t.test("read-only order details preserve checkout snapshots and restrict access", async () => {
    const path = "/" + orderId;
    async function denied(session) {
      for (const headers of [{}, { RSC: "1" }]) {
        const response = await orderRequest(path, session, headers);
        const body = await response.text();
        if (headers.RSC && response.status === 200) assert.match(body, /NEXT_REDIRECT;replace;\/admin\/login;307;/);
        else {
          assert.equal(response.status, 307);
          assert.equal(new URL(response.headers.get("location"), origin).pathname, "/admin/login");
        }
        for (const secret of [orderNumber, "private-buyer@example.test", "Private checkout address", "03001234987"]) {
          assert.ok(!body.includes(secret));
        }
      }
    }
    await denied("");
    await db.query('UPDATE "Admin" SET "isActive" = false WHERE id = $1', ["fixture"]);
    await denied(cookie);
    await db.query('UPDATE "Admin" SET "isActive" = true WHERE id = $1', ["fixture"]);
    for (const bad of ["/bad%20id", "/missing-order", "/" + "a".repeat(129)]) {
      const missing = await orderRequest(bad);
      assert.equal(missing.status, 404);
      assert.match(await missing.text(), /Order not found/);
    }
    await db.query('UPDATE "Product" SET name = $1, slug = $2, price = 900, "isArchived" = true WHERE id = $3',
      ["Renamed current product", "renamed-current", "p1"]);
    const html = await listing(path + "?returnTo=https%3A%2F%2Foutside.example&q=checkout&status=PENDING&page=2");
    assert.match(html, /href="\/admin\/dashboard\/orders\?q=checkout&amp;status=PENDING&amp;page=2">[^]*?Back to Orders/);
    assert.doesNotMatch(html, /href="https?:\/\/outside\.example|Renamed current product|renamed-current|900\.00/);
    for (const expected of [orderNumber, "Amina Checkout", "Private checkout address", "private-buyer@example.test",
      "Fixture one", "order-fixture-one", "Fixture two", "20.25", "40.50", "500.55", "1,501.65", "1,542.15",
      "Delivery fee", "0.00", "PKR", "Internal order summary"]) assert.ok(html.includes(expected), expected);
    assert.doesNotMatch(html, /Review stored amounts/);
    const optional = await listing("/fixture-28");
    assert.match(optional, /Not provided/);
    assert.doesNotMatch(optional, /Copy email address|Delivery instructions/);
    await db.query('UPDATE "Order" SET "deliveryInstructions" = $1 WHERE id = $2',
      ['<b data-fixture="buyer">Leave at reception</b>', "fixture-28"]);
    const escaped = await listing("/fixture-28");
    assert.match(escaped, /&lt;b data-fixture=&quot;buyer&quot;&gt;Leave at reception&lt;\/b&gt;/);
    assert.doesNotMatch(escaped, /<b data-fixture="buyer">/);
    // Introduce a discrepancy only in this disposable historical fixture.
    await db.query('UPDATE "Order" SET total = 17.23 WHERE id = $1', ["fixture-28"]);
    const inconsistent = await listing("/fixture-28");
    assert.match(inconsistent, /Review stored amounts/);
    assert.match(inconsistent, /17\.23/);
  });

  const cases = [
    ["?q=%20amina%20CHECKOUT%20", [orderNumber]],
    ["?q=1234987", [orderNumber]],
    ["?q=" + orderNumber.toLowerCase(), [orderNumber]],
    ["?q=under_score%20%25&status=PROCESSING&paymentStatus=FAILED&paymentMethod=ONLINE", ["VC-FIXTURE-26"]],
    ["?q=%25", ["VC-FIXTURE-26"]],
    ["?q=underXscore", []],
    ["?status=CANCELLED&paymentStatus=REFUNDED&paymentMethod=ONLINE", ["VC-FIXTURE-29"]],
    ["?status=DELIVERED&paymentStatus=FAILED", []],
  ];
  for (const [query, expected] of cases) assert.deepEqual(rowNumbers(await listing(query)), expected, query);

  const noMatches = await listing("?q=missing&paymentStatus=PAID");
  assert.match(noMatches, /No matching orders/);
  assert.match(noMatches, /Clear search and filters/);
  for (const [label, expected] of [["Total orders", "31"], ["Pending orders", "25"], ["Orders requiring attention", "27"]]) {
    assert.match(noMatches, new RegExp(`${label}<\\/dt><dd[^>]*>${expected}<\\/dd>`));
  }
  for (const query of [
    "?q=%20&status=BOGUS&paymentStatus=toString&paymentMethod=__proto__&sort=bad&page=-5",
    "?q=one&q=two&status=SHIPPED&status=DELIVERED&page=1&page=2",
    "?q=%00&page=999999999999999999999", "?page=1.5", "?page=1e1", "?page=0",
  ]) assert.deepEqual(rowNumbers(await listing(query)), newestNumbers, query);
  const longQuery = "a".repeat(121);
  assert.match(await listing("?q=" + longQuery), new RegExp(`value="${longQuery.slice(0, 120)}"`));
  assert.match(await listing("?q=" + encodeURIComponent("a".repeat(119) + "🧾")), /No matching orders/);

  const filters = "?q=fixture&status=PENDING&paymentStatus=PENDING&paymentMethod=COD&sort=oldest";
  const first = await listing(filters);
  const second = await listing(filters + "&page=2");
  const fixtureNumbers = Array.from({ length: 24 }, (_, index) => `VC-FIXTURE-${String(index + 1).padStart(2, "0")}`);
  assert.deepEqual(rowNumbers(first), fixtureNumbers.slice(0, 20));
  assert.deepEqual(rowNumbers(second), fixtureNumbers.slice(20));
  assert.deepEqual(rowNumbers(await listing(filters + "&page=999999")), fixtureNumbers.slice(20));
  assert.ok(first.includes(`href="${ordersPath + (filters + "&page=2").replaceAll("&", "&amp;")}"`), "Next preserves every criterion");
  assert.ok(second.includes(`href="${ordersPath + filters.replaceAll("&", "&amp;")}"`), "Previous returns to the first page");
  assert.match(second, /Showing (?:<!-- -->)?21(?:<!-- -->)?–(?:<!-- -->)?24(?:<!-- -->)? of (?:<!-- -->)?24/);
  assert.match(second, /href="[^"]+\?status=PENDING&amp;paymentStatus=PENDING&amp;paymentMethod=COD&amp;sort=oldest">Clear search<\/a>/);
  assert.match(second, /href="[^"]+\?q=fixture&amp;sort=oldest">Reset filters<\/a>/);
});
