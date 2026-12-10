const test = require("node:test");
const assert = require("node:assert/strict");
const { getSalesReport, weeklyAmounts } = require("../app/admin/dashboard/report-week.ts");
const { formatPrice } = require("../lib/format-price.ts");
const { login, startIsolatedApp } = require("./support/built-app.cjs");

test("reporting uses Karachi calendar days and rounds the seven-day mean once, to the nearest paisa", () => {
  const beforeMidnight = getSalesReport(false, new Date("2026-12-31T18:59:59.999Z"));
  const afterMidnight = getSalesReport(false, new Date("2026-12-31T19:00:00.000Z"));
  assert.equal(beforeMidnight.days[6].iso, "2026-12-31");
  assert.deepEqual(afterMidnight.days.map(day => day.iso), [
    "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01",
  ]);
  assert.deepEqual(afterMidnight.amounts, { total: 0, average: 0 });
  assert.deepEqual(weeklyAmounts([10001, 0, 0, 3, 0, 200, 0]), { total: 10204, average: 1458 });
  assert.equal(weeklyAmounts([10001, 0, null, 3, 0, 200, 0]), null);
});

test("the authenticated dashboard distinguishes recorded zeros, undated payments, and failed reads", { timeout: 120000 }, async t => {
  const email = "dashboard@example.test";
  const { db, origin, password } = await startIsolatedApp(t, email);
  const cookie = await login(origin, email, password);
  const path = "/admin/dashboard";
  const get = (route, session = cookie) => fetch(origin + route, { headers: { cookie: session }, redirect: "manual" });
  async function dashboard() {
    const response = await get(path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control"), /no-store/);
    return (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "").replaceAll("<!-- -->", "");
  }
  function counts(html, expected) {
    for (const [index, label] of ["Total Products", "Total Orders", "Pending Orders"].entries()) {
      const amount = html.match(new RegExp(">" + label + "</span><span[^>]*>([^<]+)</span>"))?.[1];
      assert.equal(amount, String(expected[index]), label);
    }
  }
  function dailyValues(html) {
    const table = html.match(/<tbody>(.*?)<\/tbody>/s)?.[1] ?? "";
    return [...table.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map(match => match[1].replaceAll("\u00a0", " "));
  }
  for (const route of [path, path + "/products", path + "/orders/missing", "/admin/inventory/missing/history"]) {
    assert.match((await get(route, "")).headers.get("location") ?? "", /\/admin\/login$/);
  }
  assert.doesNotMatch(await (await get("/admin/login")).text(), /id="admin-page-search"/);

  let html = await dashboard();
  counts(html, [0, 0, 0]);
  const zero = formatPrice(0, 2).replaceAll("\u00a0", " ");
  assert.deepEqual(dailyValues(html), Array(7).fill(zero));
  assert.match(html, /href="\/admin\/dashboard\/orders\?status=PENDING"/);
  assert.match(html, /Weekly Earnings Overview/);
  assert.match(html, /Today so far/);
  assert.match(html, /Profits<\/dt><dd[^>]*>Unavailable/);
  assert.match(html, /Expense<\/dt><dd[^>]*>Unavailable/);

  await db.exec(`
    INSERT INTO "Category" (id,name,slug,"updatedAt") VALUES ('c','Fixture','fixture',now());
    INSERT INTO "Product" (id,slug,name,"categoryId",price,image,description,details,"stockQuantity","isArchived","updatedAt")
    SELECT id,id,id,'c',10,'/fixture.png','Fixture','{}',stock,archived,now()
    FROM (VALUES ('p1',5,false),('p2',0,false),('p3',10,true)) AS products(id,stock,archived);
  `);
  async function order(id, status, payment, total = "123.45", currency = "PKR") {
    await db.query(`
      INSERT INTO "Order" (id,"orderNumber","customerName","customerPhone","addressLine1",city,province,
        subtotal,total,currency,status,"paymentStatus","createdAt","updatedAt")
      VALUES ($1,$1,'Fixture','03000000000','Fixture','Fixture','Fixture',$2,$2,$3,$4,$5,'2020-01-01',now())`,
      [id, total, currency, status, payment]);
  }
  await order("pending", "PENDING", "PENDING");
  await order("delivered", "DELIVERED", "PENDING");
  await order("cancelled", "CANCELLED", "PENDING");
  await order("legacy-cancelled", "CANCELLED", "PAID");
  await order("refunded", "DELIVERED", "REFUNDED");
  await order("failed", "SHIPPED", "FAILED");
  await order("foreign", "DELIVERED", "PAID", "123.45", "USD");
  await order("free", "DELIVERED", "PAID", "0.00");
  await db.exec(`INSERT INTO "OrderStatusHistory" (id,"orderId","adminId","fromStatus","toStatus")
    VALUES ('delivery','delivered','fixture','SHIPPED','DELIVERED')`);
  html = await dashboard();
  counts(html, [2, 8, 1]);
  assert.deepEqual(dailyValues(html), Array(7).fill(zero));
  assert.ok(html.split('id="daily-heading"')[1].includes(formatPrice(0, 2)));

  await order("undated", "DELIVERED", "PAID");
  await db.exec(`INSERT INTO "OrderStatusHistory" (id,"orderId","adminId","fromStatus","toStatus")
    VALUES ('another-delivery','undated','fixture','SHIPPED','DELIVERED')`);
  html = await dashboard();
  counts(html, [2, 9, 1]);
  assert.deepEqual(dailyValues(html), Array(7).fill("Unavailable"));
  assert.match(html, /Paid orders have no recorded collection date/);
  assert.doesNotMatch(html, /Rs\.?\s*\d/);

  // Rename fields only in this disposable database to exercise independent query failures.
  await db.exec('ALTER TABLE "Order" RENAME COLUMN "paymentStatus" TO "missingPaymentStatus"');
  html = await dashboard();
  counts(html, [2, 9, 1]);
  assert.deepEqual(dailyValues(html), Array(7).fill("Unavailable"));
  assert.match(html, /Payment records could not be loaded/);
  await db.exec('ALTER TABLE "Product" RENAME COLUMN "isArchived" TO "missingArchiveFlag"');
  counts(await dashboard(), ["Unavailable", 9, 1]);
  await db.exec('ALTER TABLE "Order" RENAME COLUMN status TO "missingStatus"');
  counts(await dashboard(), Array(3).fill("Unavailable"));

  await db.exec('UPDATE "Admin" SET "isActive"=false');
  assert.match((await get(path)).headers.get("location") ?? "", /\/admin\/login$/);
});
