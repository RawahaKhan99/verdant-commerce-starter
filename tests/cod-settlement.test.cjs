const test = require("node:test");
const assert = require("node:assert/strict");
const { login, startIsolatedApp } = require("./support/built-app.cjs");

test("manual COD settlement reconciles cumulative facts without altering the delivery or guest order", { timeout: 120000 }, async t => {
  const email = "settlement@example.test";
  const { origin, db, password } = await startIsolatedApp(t, email);
  const admin = await login(origin, email, password);
  await db.exec(`
    INSERT INTO "Category" (id,name,slug,"updatedAt") VALUES ('c','Fixture','fixture',now());
    INSERT INTO "Product" (id,slug,name,"categoryId",price,image,description,details,"stockQuantity","updatedAt")
      VALUES ('p','p','Fixture','c',3800,'/p.png','Fixture','{}',5,now());
    UPDATE "DeliveryZone" SET "feePaisa"=25000;
  `);
  const rows = async (sql,args=[]) => (await db.query(sql,args)).rows;
  async function checkout() {
    const response = await fetch(origin + "/api/orders", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customer: { name: "Buyer", phone: "03001112222", addressLine1: "Street", city: "Karachi",
        province: "Sindh", area: "Fixture", quotedFeePaisa: 25000 }, items: [{ productId: "p", quantity: 1 }] }) });
    assert.equal(response.status, 201);
    const { orderNumber } = await response.json();
    const [{id}] = await rows('SELECT id FROM "Order" WHERE "orderNumber"=$1', [orderNumber]);
    const access = response.headers.getSetCookie().find(c=>c.startsWith("verdant-order-access=")).split(";")[0];
    return { id, guest: origin + "/order-confirmation/" + orderNumber, access };
  }
  const order = await checkout();
  const patch = (route, data, cookie=admin, requestOrigin=origin) => fetch(origin + "/api/admin/orders/" + order.id + "/" + route,
    { method: "PATCH", headers: { cookie, origin: requestOrigin, "Content-Type": "application/json" }, body: JSON.stringify(data) });
  const change = async (expectedStatus,nextStatus,extra={}) => {
    assert.equal((await patch("status",{expectedStatus,nextStatus,...extra})).status,200);
  };
  const blank = { codCollected:"", actualDeliveryCost:"", courierWithheld:"", payoutReceived:"" };
  const save = (revision,amounts,session,requestOrigin) => patch("settlement",{revision,...amounts},session,requestOrigin);
  const detail = async () => (await (await fetch(origin+"/admin/dashboard/orders/"+order.id,{headers:{cookie:admin}})).text()).replaceAll("<!-- -->","");
  const audit = () => rows('SELECT revision,before,after,"adminId" FROM "SettlementChange" WHERE "orderId"=$1 ORDER BY revision',[order.id]);
  const baseline = async () => ({
    order: await rows('SELECT status, "paymentStatus", subtotal,total,"deliveryFee","deliveryRevision","handedOverAt" FROM "Order" WHERE id=$1',[order.id]),
    history: await rows('SELECT * FROM "OrderStatusHistory" WHERE "orderId"=$1 ORDER BY "createdAt"',[order.id]),
    movements: await rows('SELECT * FROM "StockMovement" ORDER BY id'),
    stock: await rows('SELECT "stockQuantity" FROM "Product"'),
  });
  assert.equal((await save(0,blank)).status,409);
  await change("PENDING","CONFIRMED");
  await change("CONFIRMED","PROCESSING");
  await change("PROCESSING","SHIPPED",{delivery:{courierName:"Local rider"}});
  assert.equal((await save(0,{...blank, actualDeliveryCost:"250"})).status,200);
  await change("SHIPPED","DELIVERED");
  const initial = await baseline();
  assert.equal(initial.order[0].total,"4050.00");
  assert.equal(initial.order[0].paymentStatus,"PENDING");
  assert.match(await detail(),/Figures missing/);
  const full = { codCollected:"4050",actualDeliveryCost:"250",courierWithheld:"250",payoutReceived:"3800" };
  assert.equal((await save(1,full,"")).status,401);
  assert.equal((await save(1,full,admin,"https://elsewhere.example")).status,403);
  await db.exec('UPDATE "Admin" SET "isActive"=false');
  assert.equal((await save(1,full)).status,403);
  await db.exec('UPDATE "Admin" SET "isActive"=true');
  for (const extra of [{courierWithheld:"250.01"},{codCollected:"12.345"},{codCollected:"-1"},{payoutReceived:"1e5"},
    {payoutReceived:"100000000"},{actualDeliveryCost:null},{total:"0"}]) assert.equal((await save(1,{...full,...extra})).status,400);
  await db.exec('ALTER TABLE "SettlementChange" ADD CONSTRAINT fixture_rollback CHECK (revision <> 2)');
  assert.equal((await save(1,full)).status,500);
  assert.equal((await audit()).length,1);
  await db.exec('ALTER TABLE "SettlementChange" DROP CONSTRAINT fixture_rollback');
  const competing = await Promise.all([save(1,full),save(1,{...full,payoutReceived:"3000"})]);
  assert.deepEqual(competing.map(r=>r.status).sort(),[200,409]);
  const winner = competing[0].ok ? full : {...full,payoutReceived:"3000"};
  assert.equal((await save(1,full)).status,409);
  assert.equal((await save(2,winner)).status,200);
  assert.equal((await audit()).length,2);
  // Exercise both matching examples regardless of which concurrent request won.
  let revision = 2;
  if (winner !== full) {
    assert.equal((await save(revision,full)).status,200);
    revision++;
  }
  assert.match(await detail(),/Amounts match/);
  const separate = {...full,courierWithheld:"0",payoutReceived:"4050"};
  assert.equal((await save(revision++,separate)).status,200);
  assert.match(await detail(),/Amounts match/);
  assert.equal((await save(revision++,{...separate,codCollected:"4000.15",payoutReceived:"0"})).status,200);
  let page = await detail();
  assert.match(page,/Collection shortfall[^<]*49\.85/);
  assert.match(page,/Payout outstanding[^<]*4,000\.15/);
  assert.equal((await save(revision++,{...separate,payoutReceived:"1000.05"})).status,200);
  assert.match(await detail(),/Partial payout[^<]*3,049\.95/);
  assert.equal((await save(revision++,separate)).status,200);
  assert.match(await detail(),/Amounts match/);
  assert.equal((await save(revision++,{...separate,codCollected:"100",courierWithheld:"250"})).status,200);
  assert.match(await detail(),/Withheld fee exceeds collection by[^<]*150\.00/);
  assert.equal((await save(revision++,{...blank,codCollected:"0"})).status,200);
  const last=(await audit()).at(-1);
  assert.equal(last.adminId,"fixture");
  assert.equal(last.before.courierWithheld,"250.00");
  assert.equal(last.after.courierWithheld,null);
  assert.equal(last.after.codCollected,"0.00");
  assert.equal((await save(revision++,{...full, payoutReceived:"3800.01"})).status,200);
  assert.match(await detail(),/Payout exceeds expected remittance by[^<]*0\.01/);
  assert.deepEqual(await baseline(),initial);
  for (const url of [order.guest,order.guest+"/status"]) {
    const response=await fetch(url,{headers:{cookie:order.access}});
    assert.equal(response.status,200);
    assert.doesNotMatch(await response.text(),/settlement|courierWithheld|actualDeliveryCost|payoutReceived|Total received so far/i);
  }

  const returned=await checkout();
  // Legacy returned COD order with a saved cost and no settlement history.
  await rows('UPDATE "Order" SET status=\'RETURNED\',"actualDeliveryCost"=250 WHERE id=$1',[returned.id]);
  const returnSave = amounts => fetch(origin+"/api/admin/orders/"+returned.id+"/settlement",{
    method:"PATCH",headers:{cookie:admin,origin,"Content-Type":"application/json"},body:JSON.stringify(amounts)});
  assert.equal((await returnSave({...blank,codCollected:"0",actualDeliveryCost:"250",courierWithheld:"0",payoutReceived:"0",revision:0})).status,200);
  const returnHtml = async () => (await (await fetch(origin+"/admin/dashboard/orders/"+returned.id,{headers:{cookie:admin}})).text()).replaceAll("<!-- -->","");
  page = await returnHtml();
  assert.match(page,/No payout due/);
  assert.match(page,/Amounts match/);
  assert.equal((await returnSave({...separate,revision:1})).status,200);
  assert.match(await returnHtml(),/Customer collection on returned parcel[^<]*4,050\.00/);
});
