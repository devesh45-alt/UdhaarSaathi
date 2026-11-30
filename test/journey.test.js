const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { appServer } = require("../server");
const voice = require("../public/voice-parser");

function request(server, method, url, data, cookie = "") {
  return new Promise((resolve) => {
    const req = new EventEmitter();
    req.method = method; req.url = url; req.headers = cookie ? { cookie } : {};
    const res = {
      writeHead(status, headers) { this.status = status; this.headers = headers; },
      end(text) { resolve({ status: this.status, headers: this.headers, body: JSON.parse(text) }); },
    };
    server.emit("request", req, res);
    if (data !== undefined) queueMicrotask(() => { req.emit("data", Buffer.from(JSON.stringify(data))); req.emit("end"); });
  });
}
const cookieOf = (r) => r.headers["Set-Cookie"].split(";")[0];

test("end-to-end shopkeeper journey uses an isolated store and preserves the ledger", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "udhaarsaathi-journey-"));
  const file = path.join(dir, "store.json");
  const server = appServer(file);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const signup = await request(server, "POST", "/api/auth/signup", {
    name: "Demo Shopkeeper", email: `journey-${Date.now()}@example.test`, phone: "9876543210",
    password: "journey-password-123", shopName: "Demo Kirana",
  });
  assert.equal(signup.status, 201);
  assert.equal(signup.body.onboardingComplete, false);
  let cookie = cookieOf(signup);

  const onboarding = await request(server, "POST", "/api/onboarding", {
    shopName: "Demo Kirana", shopType: "Grocery", mobile: "9876543210", language: "en",
  }, cookie);
  assert.equal(onboarding.status, 200);
  assert.equal(onboarding.body.onboardingComplete, true);

  const customerResponse = await request(server, "POST", "/api/customers", {
    name: "Ramesh", phone: "9876543210", notificationConsent: true, phoneVerified: true,
  }, cookie);
  assert.equal(customerResponse.status, 201);
  const customer = customerResponse.body;
  assert.equal(customer.phone, "+919876543210");

  let state = (await request(server, "GET", "/api/state", undefined, cookie)).body;
  const creditProposal = voice.interpret("Ramesh ke khate mein 500 rupaye add karo.", state);
  assert.deepEqual({ intent: creditProposal.type, customerId: creditProposal.customer.id, amount: creditProposal.amount, transactionType: creditProposal.transactionType }, {
    intent: "transaction", customerId: customer.id, amount: 500, transactionType: "credit",
  });
  const creditPayload = { customerId: customer.id, amount: creditProposal.amount, type: creditProposal.transactionType, method: "voice", description: "Voice entry · credit given", requestId: "journey-credit-500" };
  const duplicateSubmissions = await Promise.all([
    request(server, "POST", "/api/transactions", creditPayload, cookie),
    request(server, "POST", "/api/transactions", creditPayload, cookie),
  ]);
  const credit = duplicateSubmissions[0];
  assert.equal(credit.status, 201);
  assert.equal(duplicateSubmissions[1].body.id, credit.body.id);
  state = (await request(server, "GET", "/api/state", undefined, cookie)).body;
  assert.equal(state.transactions.filter((tx) => tx.requestId === creditPayload.requestId).length, 1);
  assert.equal(state.balances[customer.id], 500);
  assert.equal(state.transactions[0].customerId, customer.id);

  const repaymentProposal = voice.interpret("Ramesh ne 200 rupaye wapas kiye.", state);
  assert.equal(repaymentProposal.transactionType, "repayment");
  const repayment = await request(server, "POST", "/api/transactions", {
    customerId: customer.id, amount: repaymentProposal.amount, type: repaymentProposal.transactionType,
    method: "voice", description: "Voice entry · repayment received", requestId: "journey-repayment-200",
  }, cookie);
  assert.equal(repayment.status, 201);
  state = (await request(server, "GET", "/api/state", undefined, cookie)).body;
  assert.equal(state.balances[customer.id], 300);
  assert.equal(state.transactions.length, 2);
  assert.equal(state.transactions.reduce((balance, tx) => balance + (tx.type === "credit" ? tx.amount : -tx.amount), 0), 300);
  assert.deepEqual(state.transactions.map((tx) => tx.customerId), [customer.id, customer.id]);

  // The profile view consumes these same account-scoped state records.
  const customerLedger = state.transactions.filter((tx) => tx.customerId === customer.id);
  assert.equal(customerLedger.length, 2);
  assert.deepEqual(new Set(customerLedger.map((tx) => tx.type)), new Set(["credit", "repayment"]));
  const preview = await request(server, "POST", "/api/notifications/preview", {
    customerId: customer.id, transactionId: repayment.body.id, kind: "repayment",
  }, cookie);
  assert.equal(preview.status, 200);
  assert.equal(preview.body.balance, 300);
  assert.match(preview.body.message, /Ramesh/);
  assert.match(preview.body.message, /Demo Kirana/);
  assert.match(preview.body.message, /₹200/);
  assert.match(preview.body.message, /₹300/);
  const draft = await request(server, "POST", "/api/notifications/send", {
    authorized: true, customerId: customer.id, transactionId: repayment.body.id,
    kind: "repayment", channel: "whatsapp", requestId: "journey-whatsapp-draft",
  }, cookie);
  assert.equal(draft.status, 200);
  assert.equal(draft.body.status, "prepared");
  assert.match(draft.body.shareUrl, /^https:\/\/wa\.me\/919876543210\?text=/);
  assert.match(draft.body.shareUrl, /%E2%82%B9200/);
  assert.equal(new URL(draft.body.shareUrl).searchParams.get("text"), draft.body.message);
  assert.notEqual(draft.body.status, "delivered");

  assert.equal((await request(server, "POST", "/api/auth/logout", {}, cookie)).status, 200);
  assert.equal((await request(server, "GET", "/api/state", undefined, cookie)).status, 401);
  const login = await request(server, "POST", "/api/auth/login", {
    email: signup.body.account.email, password: "journey-password-123", remember: true,
  });
  assert.equal(login.status, 200);
  cookie = cookieOf(login);
  const persisted = (await request(server, "GET", "/api/state", undefined, cookie)).body;
  assert.equal(persisted.customers[0].name, "Ramesh");
  assert.equal(persisted.balances[customer.id], 300);
  assert.equal(persisted.transactions.length, 2);
  assert.equal(persisted.notifications[0].status, "prepared");
  const stored = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(stored.shops[signup.body.account.id].customers[0].id, customer.id);
  assert.equal(stored.shops[signup.body.account.id].transactions.length, 2);

  const reversal = await request(server, "POST", `/api/transactions/${repayment.body.id}/reverse`, {}, cookie);
  assert.equal(reversal.status, 201);
  const afterCorrection = (await request(server, "GET", "/api/state", undefined, cookie)).body;
  assert.equal(afterCorrection.transactions.length, 3);
  assert.equal(afterCorrection.transactions.some((tx) => tx.id === repayment.body.id), true);
  assert.equal(afterCorrection.transactions.find((tx) => tx.id === reversal.body.id).reversalOf, repayment.body.id);
  assert.equal(afterCorrection.audit.some((entry) => entry.originalId === repayment.body.id), true);
  assert.equal(afterCorrection.balances[customer.id], 500);
  assert.equal((await request(server, "POST", `/api/transactions/${repayment.body.id}/reverse`, {}, cookie)).status, 409);
});
