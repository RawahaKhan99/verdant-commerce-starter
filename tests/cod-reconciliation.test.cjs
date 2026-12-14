const test = require("node:test");
const assert = require("node:assert/strict");
const { login, startIsolatedApp } = require("./support/built-app.cjs");

const path = "/admin/dashboard/cod-reconciliation";
const day = { from: "2026-12-13", to: "2026-12-13" };

function total(page, label) {
  const card = page.match(new RegExp(`<dt[^>]*>${label}</dt>(.*?)</div>`))?.[1];
  assert.ok(card, `Missing total for ${label}`);
  return card.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().replace(/^(?:Rs\.?|PKR)\s*/, "");
}

function row(page, id) {
  const rows = page.match(/<tr[^>]*>.*?<\/tr>/g) ?? [];
  return rows.find(item => item.includes(`href="/admin/dashboard/orders/${id}"`));
}

test("COD reconciliation uses Karachi placement dates, current receipts and totals across pages", { timeout: 120000 }, async t => {
  const email = "reconciliation@example.test";
  const { origin, db, password } = await startIsolatedApp(t, email);
  const admin = await login(origin, email, password);
  async function seed(id, {
    date = "2026-12-13T10:00:00Z", partner = null, cost = null, collected = null, withheld = null, received = null,
    orderTotal = 2050, status = "DELIVERED", paymentMethod = "COD", currency = "PKR",
  } = {}) {
    await db.query(`
      INSERT INTO "Order" (id,"orderNumber","customerName","customerPhone","addressLine1",city,province,
        subtotal,total,currency,status,"paymentMethod","courierName","actualDeliveryCost","codCollected",
        "courierWithheld","payoutReceived","createdAt","updatedAt")
      VALUES ($1,$2,'Fixture','03100000000','Private fixture address','Karachi','Sindh',$3,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12)
    `, [id, `VC-${id.toUpperCase()}`, orderTotal, currency, status, paymentMethod, partner, cost, collected, withheld, received, date]);
  }
  async function report(filters = {}) {
    const response = await fetch(origin + path + "?" + new URLSearchParams({ ...day, ...filters }), { headers: { cookie: admin } });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control"), /no-store/);
    return (await response.text()).replaceAll("<!-- -->", "").replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
  }
  async function save(id, revision, collected, withheld, cost, received) {
    const response = await fetch(origin + "/api/admin/orders/" + id + "/settlement", {
      method: "PATCH", headers: { cookie: admin, origin, "Content-Type": "application/json" },
      body: JSON.stringify({ revision, codCollected: collected, courierWithheld: withheld, actualDeliveryCost: cost, payoutReceived: received }),
    });
    assert.equal(response.status, 200);
  }

  await seed("karachi", {
    date: "2026-12-12T19:00:00Z", partner: "Karachi Rider", collected: 2050, withheld: 0, received: 2050, cost: 100,
  });
  await seed("lahore", {
    date: "2026-12-13T18:59:59.999Z", partner: "Lahore Courier", orderTotal: 4050, collected: 4050, withheld: 300, received: 2000, cost: 300,
  });
  await seed("previous", { date: "2026-12-12T18:59:59.999Z", collected: 2050, withheld: 0, received: 0 });
  await seed("next-day", { date: "2026-12-13T19:00:00Z", collected: 2050, withheld: 0, received: 0 });
  await seed("online", { paymentMethod: "ONLINE" });
  await seed("foreign", { currency: "USD" });

  let page = await report();
  assert.match(page, /Order placed \(PKT\)/);
  assert.match(page, /current recorded totals/);
  assert.match(page, /href="\/admin\/dashboard\/cod-reconciliation"/);
  assert.doesNotMatch(page, /Private fixture address|03100000000/);
  assert.match(row(page, "karachi"), /100\.00 billed separately.*Fully settled/);
  assert.match(row(page, "lahore"), /3,750\.00.*2,000\.00.*1,750\.00.*Partially settled/);
  for (const id of ["previous", "next-day", "online", "foreign"]) assert.equal(row(page, id), undefined);
  for (const [label, expected] of [
    ["Customer collections", "6,100.00"], ["Fees withheld", "300.00"], ["Remittances received", "4,050.00"],
    ["Outstanding remittance", "1,750.00"], ["Over-remittance", "0.00"],
  ]) assert.equal(total(page, label), expected);

  page = await report({ partner: "name:Karachi Rider", settlement: "Fully settled" });
  assert.ok(row(page, "karachi"));
  assert.equal(row(page, "lahore"), undefined);
  assert.equal(total(page, "Customer collections"), "2,050.00");
  assert.equal(total(page, "Outstanding remittance"), "0.00");
  assert.match(await report({ partner: "name:Karachi Rider", settlement: "Partially settled" }), /No PKR COD orders/);
  page = await report({ settlement: "Partially settled" });
  assert.ok(row(page, "lahore"));
  assert.equal(row(page, "karachi"), undefined);
  assert.equal(total(page, "Outstanding remittance"), "1,750.00");
  page = await report({ from: "2026-12-12", to: "2026-12-12" });
  assert.ok(row(page, "previous"));
  assert.equal(row(page, "karachi"), undefined);
  assert.equal(total(page, "Outstanding remittance"), "2,050.00");
  assert.match(await report({ from: "2026-02-30" }), /Enter valid placement dates/);

  await save("lahore", 0, "4050", "300", "", "2500");
  assert.equal(total(await report(), "Outstanding remittance"), "1,250.00");
  await save("lahore", 1, "4050", "300", "", "2000");
  const [{ count }] = (await db.query('SELECT count(*) AS count FROM "SettlementChange" WHERE "orderId"=$1', ["lahore"])).rows;
  assert.equal(Number(count), 2);
  assert.equal(total(await report(), "Remittances received"), "4,050.00");
  await save("karachi", 0, "2050", "0", "100", "2200");
  page = await report();
  assert.match(row(page, "karachi"), /150\.00.*Excess.*Over-remitted/);
  assert.equal(total(page, "Remittances received"), "4,200.00");
  assert.equal(total(page, "Outstanding remittance"), "1,750.00");
  assert.equal(total(page, "Over-remittance"), "150.00");

  await seed("legacy");
  await seed("cancelled", { status: "CANCELLED" });
  await seed("invalid", { collected: 100, withheld: 120, cost: 200, received: 0 });
  page = await report();
  assert.match(row(page, "legacy"), /Unrecorded.*Undetermined/);
  assert.match(row(page, "cancelled"), /Not applicable.*No remittance due/);
  assert.match(row(page, "invalid"), /120\.00.*Needs review.*Withheld fee exceeds collection/);
  assert.match(total(page, "Customer collections"), /6,200\.00 Incomplete · 1 order/);
  assert.match(total(page, "Fees withheld"), /300\.00 Incomplete · 2 orders/);
  assert.match(total(page, "Outstanding remittance"), /1,750\.00 Incomplete · 2 orders/);
  page = await report({ partner: "unrecorded", settlement: "Undetermined" });
  assert.ok(row(page, "legacy"));
  assert.equal(row(page, "cancelled"), undefined);
  assert.match(total(page, "Outstanding remittance"), /Unknown Incomplete · 1 order/);

  for (let i = 0; i < 21; i++) {
    await seed(`paged-${i}`, {
      date: "2026-12-14T10:00:00Z", partner: "Paged partner", orderTotal: 1.05, collected: 1.05, withheld: 0, received: 0.05,
    });
  }
  const pagedFilters = { from: "2026-12-14", to: "2026-12-14", partner: "name:Paged partner", settlement: "Partially settled" };
  page = await report(pagedFilters);
  assert.match(page, /Showing 1–20 of 21 orders/);
  assert.equal(total(page, "Outstanding remittance"), "21.00");
  page = await report({ ...pagedFilters, page: "2" });
  assert.match(page, /Showing 21–21 of 21 orders/);
  assert.equal(total(page, "Customer collections"), "22.05");
  assert.equal(total(page, "Outstanding remittance"), "21.00");
  assert.match(page, /settlement=Partially\+settled">Previous/);

  await db.exec('UPDATE "Admin" SET "isActive" = false');
  for (const cookie of ["", admin]) {
    const response = await fetch(origin + path, { redirect: "manual", headers: { cookie } });
    assert.equal(response.status, 307);
    assert.equal(new URL(response.headers.get("location"), origin).pathname, "/admin/login");
    assert.doesNotMatch(await response.text(), /VC-KARACHI|VC-LAHORE/);
  }
});
