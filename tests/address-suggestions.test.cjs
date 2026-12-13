const test = require("node:test");
const assert = require("node:assert/strict");
const { matchesArea, suggestAddresses } = require("../lib/address-suggestions.ts");

test("autocomplete scopes requests to Pakistan and ranks the selected area first", async t => {
  const signal = new AbortController().signal;
  const local = { country_code: "pk", formatted: "12 Street, Clifton, Karachi", city: "Karachi" };
  const ambiguous = { country_code: "pk", formatted: "12 Street", city: "Karachi" };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const params = new URL(url).searchParams;
    assert.equal(params.get("filter"), "countrycode:pk");
    assert.equal(params.get("text"), "12 Street, clifton, karachi");
    assert.equal(options.signal, signal);
    return Response.json({ results: [ambiguous, local, local, { country_code: "de", formatted: "12 Street" }] });
  });
  const results = await suggestAddresses("12 Street", "karachi", "clifton", "fixture", signal);
  assert.deepEqual(results.map(row => row.formatted), [local.formatted, ambiguous.formatted]);
  assert.ok(matchesArea(results[0], "karachi", "clifton"));
  assert.equal(matchesArea(results[1], "karachi", "clifton"), false);
  assert.equal(matchesArea({ ...results[0], city: "Lahore" }, "karachi", "clifton"), false);
});
