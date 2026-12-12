const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { readdirSync, readFileSync } = require("node:fs");
const { createServer } = require("node:net");
const { join } = require("node:path");
const { hash } = require("bcryptjs");
const { Client } = require("pg");
const { PGlite } = require("@electric-sql/pglite");
const { PGLiteSocketServer } = require("@electric-sql/pglite-socket");

async function startApp(t, databaseAddress, useRequestOrigin) {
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
      AUTH_URL: useRequestOrigin ? undefined : origin, NEXTAUTH_URL: useRequestOrigin ? undefined : origin,
      AUTH_SECRET: secret, NEXTAUTH_SECRET: secret,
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

async function startIsolatedApp(t, email, { useRequestOrigin = false } = {}) {
  const db = await PGlite.create();
  const socket = new PGLiteSocketServer({ db, host: "127.0.0.1", port: 0, maxConnections: 10 });
  let fixtures;
  t.after(async () => {
    await fixtures?.end();
    await socket.stop();
    await db.close();
  });
  const migrations = "prisma/migrations";
  for (const entry of readdirSync(migrations, { withFileTypes: true }).filter(entry => entry.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    await db.exec(readFileSync(join(migrations, entry.name, "migration.sql"), "utf8"));
  }
  await db.exec(`INSERT INTO "DeliveryZone" (id,province,city,area,"feePaisa",enabled)
    VALUES ('local','sindh','karachi','fixture',0,true)`);
  const password = randomUUID();
  await db.query('INSERT INTO "Admin" (id, name, email, "passwordHash", "updatedAt") VALUES ($1,$2,$3,$4,now())',
    ["fixture", "Test Admin", email, await hash(password, 4)]);
  await socket.start();
  const databaseAddress = socket.getServerConn();
  // Fixture queries share the socket queue so they wait for application transactions to finish.
  fixtures = new Client({ connectionString: "postgresql://postgres@" + databaseAddress + "/postgres" });
  await fixtures.connect();
  const query = fixtures.query.bind(fixtures);
  const origin = await startApp(t, databaseAddress, useRequestOrigin);
  return { db: { query, exec: query }, origin, password };
}

module.exports = { login, startIsolatedApp };
