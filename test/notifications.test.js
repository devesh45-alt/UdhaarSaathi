const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { appServer, normalizeIndianPhone } = require("../server");

for (const key of ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_TEMPLATE_NAME", "MSG91_AUTH_KEY", "MSG91_TEMPLATE_ID"]) delete process.env[key];

function request(server, method, url, data, cookie = "") {
  return new Promise((resolve) => {
    const req = new EventEmitter(); req.method = method; req.url = url; req.headers = cookie ? { cookie } : {};
    const res = { writeHead(status, headers) { this.status = status; this.headers = headers; }, end(text) { resolve({ status: this.status, headers: this.headers, body: JSON.parse(text) }); } };
    server.emit("request", req, res);
    if (data !== undefined) queueMicrotask(() => { req.emit("data", Buffer.from(JSON.stringify(data))); req.emit("end"); });
  });
}
const cookieOf = (response) => response.headers["Set-Cookie"].split(";")[0];

test("customer phone, opening balance, consent, previews and explicit notification authorization", async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "udhaarsaathi-notify-"));
  const server = appServer(path.join(directory, "store.json"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));

  const signup = await request(server, "POST", "/api/auth/signup", { name: "Shop Owner", email: "notify@example.test", password: "password-123", shopName: "Kulkarni Stores" });
  assert.equal(signup.status, 201);
  const cookie = cookieOf(signup);
  await request(server, "POST", "/api/onboarding", { shopName: "Kulkarni Stores", language: "en" }, cookie);

  assert.equal(normalizeIndianPhone("98765 43210"), "+919876543210");
  assert.equal(normalizeIndianPhone("+91 98765-43210"), "+919876543210");
  assert.equal(normalizeIndianPhone("123456"), null);
  const invalid = await request(server, "POST", "/api/customers", { name: "Bad Number", phone: "123456" }, cookie);
  assert.equal(invalid.status, 400);

  const created = await request(server, "POST", "/api/customers", {
    name: "Mina Kulkarni", phone: "9876543210", openingBalance: 200, notificationConsent: true, phoneVerified: true,
  }, cookie);
  assert.equal(created.status, 201);
  assert.equal(created.body.phone, "+919876543210");
  const customerId = created.body.id;
  let state = (await request(server, "GET", "/api/state", undefined, cookie)).body;
  assert.equal(state.balances[customerId], 200);
  assert.equal(state.transactions[0].description, "Opening balance");

  const credit = await request(server, "POST", "/api/transactions", { customerId, amount: 500, type: "credit", requestId: "tx-1" }, cookie);
  assert.equal(credit.status, 201);
  const preview = await request(server, "POST", "/api/notifications/preview", { customerId, transactionId: credit.body.id, kind: "credit" }, cookie);
  assert.equal(preview.status, 200);
  assert.equal(preview.body.previousBalance, 200);
  assert.equal(preview.body.balance, 700);
  assert.match(preview.body.message, /Previous balance: ₹200/);
  assert.match(preview.body.message, /Total outstanding balance: ₹700/);

  const unconfirmed = await request(server, "POST", "/api/notifications/send", { customerId, kind: "credit", transactionId: credit.body.id, channel: "whatsapp" }, cookie);
  assert.equal(unconfirmed.status, 400);
  const editedDraft = "Namaste Mina ji!\nYour balance is ₹700.\nThanks & see you soon!";
  const sent = await request(server, "POST", "/api/notifications/send", { authorized: true, customerId, kind: "credit", transactionId: credit.body.id, channel: "whatsapp", message: editedDraft, requestId: "notification-1" }, cookie);
  assert.equal(sent.status, 200);
  assert.equal(sent.body.status, "prepared");
  assert.match(sent.body.shareUrl, /^https:\/\/wa\.me\/919876543210\?/);
  assert.equal(new URL(sent.body.shareUrl).searchParams.get("text"), editedDraft);
  assert.equal(sent.body.message, editedDraft);
  assert.notEqual(sent.body.status, "delivered");
  const replay = await request(server, "POST", "/api/notifications/send", { authorized: true, customerId, kind: "credit", transactionId: credit.body.id, channel: "whatsapp", requestId: "notification-1" }, cookie);
  assert.equal(replay.body.id, sent.body.id);
  const distinctCredit = await request(server, "POST", "/api/transactions", { customerId, amount: 25, type: "credit", requestId: "tx-2" }, cookie);
  const distinctMessage = await request(server, "POST", "/api/notifications/send", { authorized: true, customerId, kind: "credit", transactionId: distinctCredit.body.id, channel: "whatsapp", requestId: "notification-2" }, cookie);
  assert.equal(distinctMessage.status, 200);
  const prefs = await request(server, "PUT", "/api/reminders/preferences", { enabled: true, cadence: "weekly" }, cookie);
  assert.equal(prefs.body.enabled, true);
  const reminder = await request(server, "POST", "/api/notifications/send", { authorized: true, customerId, kind: "reminder", channel: "sms", requestId: "reminder-1" }, cookie);
  assert.equal(reminder.status, 200);
  assert.equal(reminder.body.status, "preview");
  const duplicateReminder = await request(server, "POST", "/api/notifications/send", { authorized: true, customerId, kind: "reminder", channel: "sms", requestId: "reminder-duplicate" }, cookie);
  assert.equal(duplicateReminder.status, 409);
  state = (await request(server, "GET", "/api/state", undefined, cookie)).body;
  assert.equal(state.notifications.length, 3);
  assert.equal(state.notifications.some((n) => n.status === "delivered"), false);
  const checked = await request(server, "POST", "/api/customers", { name: "Nisha Rao", phone: "9876501234", notificationConsent: true, phoneVerified: true }, cookie);
  await request(server, "PUT", `/api/customers/${checked.body.id}`, { name: "Nisha Rao", phone: "9876509999", notificationConsent: true, phoneVerified: true }, cookie);
  state = (await request(server, "GET", "/api/state", undefined, cookie)).body;
  const changedPhone = state.customers.find((c) => c.id === checked.body.id);
  assert.equal(changedPhone.phone, "+919876509999");
  assert.equal(changedPhone.notificationConsent, false);
  assert.equal(changedPhone.phoneVerified, false);
});

test("customer names are trimmed, saved per account and immediately available from the customer list API", async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "udhaarsaathi-customers-"));
  const file = path.join(directory, "store.json");
  const server = appServer(file);
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));

  const owner = await request(server, "POST", "/api/auth/signup", { name: "Owner One", email: "customers-one@example.test", password: "password-123", shopName: "Shop One" });
  const otherOwner = await request(server, "POST", "/api/auth/signup", { name: "Owner Two", email: "customers-two@example.test", password: "password-123", shopName: "Shop Two" });
  const ownerCookie = cookieOf(owner), otherCookie = cookieOf(otherOwner);
  const emptyName = await request(server, "POST", "/api/customers", { name: "   ", phone: "9876543210" }, ownerCookie);
  assert.equal(emptyName.status, 400);
  const invalidPhone = await request(server, "POST", "/api/customers", { name: "Ramesh", phone: "555" }, ownerCookie);
  assert.equal(invalidPhone.status, 400);

  const created = await request(server, "POST", "/api/customers", { name: "  Ramesh   Patil  ", phone: "+91 98765 43210" }, ownerCookie);
  assert.equal(created.status, 201);
  assert.equal(created.body.name, "Ramesh Patil");
  const persisted = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.ok(persisted.shops[owner.body.account.id].customers.some((c) => c.id === created.body.id));
  const ownerState = await request(server, "GET", "/api/state", undefined, ownerCookie);
  assert.equal(ownerState.body.customers.some((c) => c.name === "Ramesh Patil"), true);
  const otherState = await request(server, "GET", "/api/state", undefined, otherCookie);
  assert.equal(otherState.body.customers.some((c) => c.id === created.body.id), false);
  const duplicate = await request(server, "POST", "/api/customers", { name: "Ramesh Patil", phone: "9876543210" }, ownerCookie);
  assert.equal(duplicate.status, 409);
});

test("provider failure is recorded and retry requires a second authorization", async (t) => {
  const previousFetch = global.fetch;
  const previous = { token: process.env.WHATSAPP_ACCESS_TOKEN, phoneId: process.env.WHATSAPP_PHONE_NUMBER_ID, template: process.env.WHATSAPP_TEMPLATE_NAME };
  process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "test-phone-id";
  process.env.WHATSAPP_TEMPLATE_NAME = "approved_test_template";
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "udhaarsaathi-provider-"));
  const server = appServer(path.join(directory, "store.json"));
  t.after(() => {
    global.fetch = previousFetch;
    for (const [key, value] of [["WHATSAPP_ACCESS_TOKEN", previous.token], ["WHATSAPP_PHONE_NUMBER_ID", previous.phoneId], ["WHATSAPP_TEMPLATE_NAME", previous.template]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const signup = await request(server, "POST", "/api/auth/signup", { name: "Owner Three", email: "provider@example.test", password: "password-123", shopName: "Shop Three" });
  const cookie = cookieOf(signup);
  await request(server, "POST", "/api/onboarding", { shopName: "Shop Three" }, cookie);
  const customer = await request(server, "POST", "/api/customers", { name: "Customer Three", phone: "9000000001", openingBalance: 50, notificationConsent: true, phoneVerified: true }, cookie);
  const credit = await request(server, "POST", "/api/transactions", { customerId: customer.body.id, amount: 10, type: "credit", requestId: "provider-tx" }, cookie);
  global.fetch = async () => new Response(JSON.stringify({ error: { message: "temporary provider failure" } }), { status: 502 });
  const failed = await request(server, "POST", "/api/notifications/send", { authorized: true, customerId: customer.body.id, transactionId: credit.body.id, kind: "credit", channel: "whatsapp", requestId: "failed-1" }, cookie);
  assert.equal(failed.body.status, "failed");
  const unauthorizedRetry = await request(server, "POST", `/api/notifications/${failed.body.id}/retry`, { authorized: false }, cookie);
  assert.equal(unauthorizedRetry.status, 400);
  global.fetch = async () => new Response(JSON.stringify({ messages: [{ id: "wamid.test-accepted" }] }), { status: 200 });
  const retried = await request(server, "POST", `/api/notifications/${failed.body.id}/retry`, { authorized: true, requestId: "retry-1" }, cookie);
  assert.equal(retried.body.status, "pending");
  assert.equal(retried.body.providerMessageId, "wamid.test-accepted");
  assert.equal(retried.body.status === "delivered", false);
});

test("reminder sending requires the preference, consent and a checked customer number", async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "udhaarsaathi-reminder-"));
  const server = appServer(path.join(directory, "store.json"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const signup = await request(server, "POST", "/api/auth/signup", { name: "Owner Two", email: "reminder@example.test", password: "password-123", shopName: "Shop Two" });
  const cookie = cookieOf(signup);
  await request(server, "POST", "/api/onboarding", { shopName: "Shop Two" }, cookie);
  const customer = await request(server, "POST", "/api/customers", { name: "Customer One", phone: "9123456789", openingBalance: 100 }, cookie);
  let result = await request(server, "POST", "/api/notifications/send", { authorized: true, customerId: customer.body.id, kind: "reminder", channel: "whatsapp" }, cookie);
  assert.equal(result.status, 403);
  await request(server, "PUT", "/api/reminders/preferences", { enabled: true, cadence: "manual" }, cookie);
  result = await request(server, "POST", "/api/notifications/send", { authorized: true, customerId: customer.body.id, kind: "reminder", channel: "whatsapp" }, cookie);
  assert.equal(result.status, 403);
});
