const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { totals, normalizeStore, createEmptyStore, loadEnv } = require("../server");

test("local environment loading preserves process overrides and reads optional values", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "udhaarsaathi-env-"));
  const envFile = path.join(directory, ".env");
  fs.writeFileSync(envFile, "UDHAAR_TEST_FROM_FILE=\"quoted value\"\nUDHAAR_TEST_OVERRIDE=from-file\n# comment\n");
  const before = { file: process.env.UDHAAR_TEST_FROM_FILE, override: process.env.UDHAAR_TEST_OVERRIDE };
  process.env.UDHAAR_TEST_OVERRIDE = "from-process";
  try {
    loadEnv(envFile);
    assert.equal(process.env.UDHAAR_TEST_FROM_FILE, "quoted value");
    assert.equal(process.env.UDHAAR_TEST_OVERRIDE, "from-process");
  } finally {
    for (const [key, value] of Object.entries({ UDHAAR_TEST_FROM_FILE: before.file, UDHAAR_TEST_OVERRIDE: before.override })) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("a new store contains no seeded accounts or business records", () => {
  assert.deepEqual(createEmptyStore(), { accounts: [], shops: {}, sessions: [] });
});

test("outstanding balances equal credits less repayments", () => {
  const db = {
    customers: [{ id: "customer-1" }, { id: "customer-2" }],
    transactions: [
      { customerId: "customer-1", type: "credit", amount: 500 },
      { customerId: "customer-1", type: "repayment", amount: 200 },
      { customerId: "customer-2", type: "credit", amount: 80 },
    ],
  };
  assert.deepEqual(totals(db), { "customer-1": 300, "customer-2": 80 });
});

test("invalid customer references do not affect calculated balances", () => {
  const db = {
    customers: [{ id: "known" }],
    transactions: [
      { customerId: "known", type: "credit", amount: 80 },
      { customerId: "missing", type: "credit", amount: 999 },
      { customerId: "known", type: "repayment", amount: 25 },
    ],
  };
  assert.deepEqual(totals(db), { known: 55 });
});

test("store cleanup removes the evaluator account and keeps real accounts intact", () => {
  const realAccount = { id: "real-account", email: "owner@example.com" };
  const realShop = { shop: { name: "My shop" }, customers: [{ id: "my-customer" }], transactions: [{ id: "my-entry" }] };
  const cleaned = normalizeStore({
    accounts: [{ id: "demo-account", demo: true }, realAccount],
    shops: { "demo-account": { customers: [{ id: "fake" }] }, "real-account": realShop },
    sessions: [{ accountId: "demo-account" }, { accountId: "real-account" }],
  });
  assert.deepEqual(cleaned.accounts, [realAccount]);
  assert.deepEqual(cleaned.shops, { "real-account": realShop });
  assert.deepEqual(cleaned.sessions, [{ accountId: "real-account" }]);
});
