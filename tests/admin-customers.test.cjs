const test = require("node:test");
const assert = require("node:assert/strict");
const { login, startIsolatedApp } = require("./support/built-app.cjs");

test("read-only customer directory groups checkout phones and protects paginated histories", { timeout: 120000 }, async t => {
  const email = "customers@example.test";
  const { db, origin, password } = await startIsolatedApp(t, email);
  const admin = await login(origin, email, password);
  const get = (path = "", cookie = admin, headers = {}) => fetch(origin + "/admin/customers" + path, {
    headers: { cookie, ...headers }, redirect: "manual",
  });
  const table = html => html.match(/<tbody[^>]*>(.*?)<\/tbody>/s)?.[1] ?? "";
  const html = async path => {
    const response = await get(path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control"), /private/);
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    return (await response.text()).replace(/<!--.*?-->/gs, "");
  };
  for (const path of ["", "?q=secret", "/repeat-21", "/repeat-21?page=2"]) {
    const response = await get(path, "");
    assert.match(response.headers.get("location") ?? "", /\/admin\/login$/);
    assert.doesNotMatch(await response.text(), /03001112222|Latest Repeat/);
  }
  assert.match(await html(""), /No checkout contacts yet/);
  await db.exec(`
    INSERT INTO "Order" (id,"orderNumber","customerName","customerPhone","customerEmail","addressLine1",city,province,subtotal,total,"createdAt","updatedAt",status)
    SELECT 'repeat-'||n, 'VC-REPEAT-'||n,
      CASE WHEN n=21 THEN 'Latest Repeat' ELSE 'Old Contact' END,
      '03001112222', CASE WHEN n=21 THEN NULL ELSE 'old@example.test' END,
      'PRIVATE DELIVERY ADDRESS','Test','Test',100,100,
      timestamp '2026-01-01' + n * interval '1 day',now(),
      CASE WHEN n=1 THEN 'CANCELLED'::"OrderStatus" ELSE 'PENDING'::"OrderStatus" END
    FROM generate_series(1,21) n;
    INSERT INTO "Order" (id,"orderNumber","customerName","customerPhone","customerEmail","addressLine1",city,province,subtotal,total,"createdAt","updatedAt")
    SELECT 'other-'||n, 'VC-OTHER-'||n, 'Latest Repeat',
      CASE WHEN n=1 THEN '+923001112222' ELSE '0310'||lpad(n::text,7,'0') END,
      'same@example.test','PRIVATE DELIVERY ADDRESS','Test','Test',200,200,
      timestamp '2025-01-01',now() FROM generate_series(1,22) n;
    INSERT INTO "Order" (id,"orderNumber","customerName","customerPhone","addressLine1",city,province,subtotal,total,"updatedAt")
    VALUES ('legacy-empty','VC-LEGACY-EMPTY','Missing phone','','PRIVATE','Test','Test',1,1,now()),
      ('legacy-space','VC-LEGACY-SPACE','Blank phone','   ','PRIVATE','Test','Test',1,1,now());
  `);
  let content = await html("");
  let rows = table(content);
  assert.equal((rows.match(/<tr /g) ?? []).length, 20);
  assert.match(content, /of 23 checkout contacts/);
  assert.match(rows, /^<tr[^>]*>.*?href="\/admin\/customers\/repeat-21".*?Latest Repeat.*?03001112222.*?Not provided.*?>21<\/td>/);
  assert.doesNotMatch(rows, /PRIVATE DELIVERY|Missing phone|Blank phone|old@example/);
  assert.doesNotMatch(rows, /href="[^"]*(03001112222|same@example)/);
  assert.equal((table(await html("?page=2")).match(/<tr /g) ?? []).length, 3);
  assert.match(await html("?page=999999"), /Page 2 of 2/);
  assert.match(await html("?page=-1"), /Page 1 of 2/);
  assert.match(await html("?q=03001112222"), /of 1 checkout contacts/);
  assert.match(await html("?q=latest%20repeat"), /of 23 checkout contacts/);
  assert.match(await html("?q=SAME%40EXAMPLE.TEST"), /of 22 checkout contacts/);
  assert.match(await html("?q=old%40example.test"), /No matching checkout contacts/);
  for (const query of ["no-such-contact", "%", "_", "' OR 1=1 --"]) {
    assert.match(await html("?q=" + encodeURIComponent(query)), /No matching checkout contacts/);
  }
  content = await html("/repeat-21");
  rows = table(content);
  assert.equal((rows.match(/<tr /g) ?? []).length, 20);
  assert.match(content, /of 21 orders/);
  assert.match(rows, /href="\/admin\/dashboard\/orders\/repeat-21"/);
  assert.doesNotMatch(content, /PRIVATE DELIVERY ADDRESS|old@example.test|VC-OTHER/);
  const secondPage = await html("/repeat-21?page=2");
  assert.equal((table(secondPage).match(/<tr /g) ?? []).length, 1);
  assert.match(table(secondPage), /VC-REPEAT-1.*?Cancelled.*?100\.00/);
  assert.match(await html("/repeat-1"), /Latest Repeat/);
  const detail = await fetch(origin + "/admin/dashboard/orders/repeat-21", { headers: { cookie: admin } });
  assert.equal(detail.status, 200);
  assert.match(await detail.text(), /PRIVATE DELIVERY ADDRESS/);
  for (const id of ["missing", "legacy-empty", "legacy-space"]) {
    const response = await get("/" + id);
    // A loading boundary can commit HTTP 200 before Next.js streams notFound().
    assert.ok([200, 404].includes(response.status));
    assert.match(await response.text(), /Checkout contact not found/);
  }
  const dashboard = await fetch(origin + "/admin/dashboard", { headers: { cookie: admin } });
  assert.match(await dashboard.text(), /href="\/admin\/customers"/);
  await db.exec('UPDATE "Admin" SET "isActive"=false');
  for (const path of ["", "?q=Latest", "/repeat-21", "/repeat-21?page=2"]) {
    const response = await get(path);
    const body = await response.text();
    if (response.headers.get("location")) assert.match(response.headers.get("location"), /\/admin\/login$/);
    else assert.match(body, /NEXT_REDIRECT.*?\/admin\/login/);
    assert.doesNotMatch(body, /03001112222|Latest Repeat|old@example.test/);
    const rsc = await get(path, admin, { RSC: "1" });
    assert.doesNotMatch(await rsc.text(), /03001112222|Latest Repeat|old@example.test/);
  }
  assert.equal(Number((await db.query('SELECT count(*) AS count FROM "Order"')).rows[0].count), 45);
});
