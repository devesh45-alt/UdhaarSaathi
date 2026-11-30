const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { appServer, hashPassword, emptyShop } = require("../server");

function request(server, method, url, data, cookie = "") {
  return new Promise((resolve) => {
    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.headers = cookie ? { cookie } : {};
    const res = {
      writeHead(status, headers) { this.status = status; this.headers = headers; },
      end(body) { resolve({ status: this.status, headers: this.headers, body: JSON.parse(body) }); },
    };
    server.emit("request", req, res);
    if (data !== undefined) {
      queueMicrotask(() => {
        req.emit("data", Buffer.from(JSON.stringify(data)));
        req.emit("end");
      });
    }
  });
}
function cookieOf(response) { return response.headers["Set-Cookie"].split(";")[0]; }

test("prototype auth isolates shops and preserves the full ledger workflow", async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "udhaarsaathi-auth-"));
  const dataFile = path.join(directory, "store.json");
  const server = appServer(dataFile);
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));

  const signup = await request(server, "POST", "/api/auth/signup", {
    name: "Test Shopkeeper", email: "test.one@example.com", phone: "9876501234",
    shopName: "Test Kirana", password: "test-password-123", confirmPassword: "test-password-123",
  });
  assert.equal(signup.status, 201);
  let cookie = cookieOf(signup);
  assert.equal(signup.body.onboardingComplete, false);
  assert.equal((await request(server, "GET", "/api/state")).status, 401);

  const onboard = await request(server, "POST", "/api/onboarding", {
    shopName: "Test Kirana", shopType: "Grocery", mobile: "9876501234", language: "en",
  }, cookie);
  assert.equal(onboard.status, 200);
  assert.equal(onboard.body.shop.name, "Test Kirana");
  let state = (await request(server, "GET", "/api/state", undefined, cookie)).body;
  assert.equal(state.customers.length, 0);
  assert.equal(Object.values(state.balances).reduce((a, b) => a + b, 0), 0);

  const customer = await request(server, "POST", "/api/customers", {
    name: "Ramesh", phone: "9876509999", address: "Market Road", notes: "Regular customer",
  }, cookie);
  assert.equal(customer.status, 201);
  const customerId = customer.body.id;
  const credit = await request(server, "POST", "/api/transactions", {
    customerId, amount: 500, type: "credit", method: "manual", requestId: "test-credit-1",
  }, cookie);
  assert.equal(credit.status, 201);
  const replay = await request(server, "POST", "/api/transactions", {
    customerId, amount: 500, type: "credit", method: "manual", requestId: "test-credit-1",
  }, cookie);
  assert.equal(replay.body.id, credit.body.id);
  const repayment = await request(server, "POST", "/api/transactions", {
    customerId, amount: 200, type: "repayment", method: "voice", requestId: "test-payment-1",
  }, cookie);
  assert.equal(repayment.status, 201);
  const tooMuch = await request(server, "POST", "/api/transactions", {
    customerId, amount: 301, type: "repayment",
  }, cookie);
  assert.equal(tooMuch.status, 400);

  state = (await request(server, "GET", "/api/state", undefined, cookie)).body;
  assert.equal(state.customers[0].name, "Ramesh");
  assert.equal(state.balances[customerId], 300);
  assert.equal(state.transactions.length, 2);
  await request(server, "POST", "/api/auth/logout", {}, cookie);
  assert.equal((await request(server, "GET", "/api/state", undefined, cookie)).status, 401);

  const login = await request(server, "POST", "/api/auth/login", {
    email: "test.one@example.com", password: "test-password-123", remember: true,
  });
  assert.equal(login.status, 200);
  cookie = cookieOf(login);
  state = (await request(server, "GET", "/api/state", undefined, cookie)).body;
  assert.equal(state.balances[customerId], 300);

  const second = await request(server, "POST", "/api/auth/signup", {
    name: "Second Owner", email: "test.two@example.com", phone: "", shopName: "Second Shop", password: "other-password-456",
  });
  assert.equal(second.status, 201);
  const secondCookie = cookieOf(second);
  await request(server, "POST", "/api/onboarding", { shopName: "Second Shop", language: "mr" }, secondCookie);
  const secondState = (await request(server, "GET", "/api/state", undefined, secondCookie)).body;
  assert.equal(secondState.customers.length, 0);
  assert.equal(secondState.transactions.length, 0);
  assert.equal(secondState.shop.name, "Second Shop");
  assert.equal(state.customers[0].name, "Ramesh");

  const stored = JSON.parse(fs.readFileSync(dataFile, "utf8"));
  assert.equal(stored.accounts.length, 2); // two isolated user accounts
  assert.ok(stored.accounts.every((account) => account.passwordHash && account.passwordSalt));
  assert.ok(stored.accounts.every((account) => !Object.hasOwn(account, "password")));
});

test("new shop profiles start empty and password hashing is salted", () => {
  const profile = { id: "one", name: "Asha", phone: "" };
  assert.deepEqual(emptyShop(profile).customers, []);
  assert.deepEqual(emptyShop(profile).transactions, []);
  assert.equal(emptyShop(profile).onboardingComplete, false);
  assert.notEqual(hashPassword("same-password", "salt-one"), hashPassword("same-password", "salt-two"));
});
