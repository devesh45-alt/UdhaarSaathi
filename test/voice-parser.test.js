const test = require("node:test");
const assert = require("node:assert/strict");
const parser = require("../public/voice-parser");

const customers = [
  { id: "ramesh", name: "Ramesh" },
  { id: "amit", name: "Amit" },
];
const db = { customers, balances: { ramesh: 1200, "ramesh-patil": 450, amit: 0 } };

const cases = [
  ["Ramesh ke khate mein 500 rupaye add karo.", "ramesh", 500, "credit"],
  ["Ramesh ke khate mein 500 add karo.", "ramesh", 500, "credit"],
  ["Ramesh ke account mein 500 rupaye jodo.", "ramesh", 500, "credit"],
  ["Ramesh ko 500 rupaye udhaar diya.", "ramesh", 500, "credit"],
  ["Add 500 rupees to Ramesh's khata", "ramesh", 500, "credit"],
  ["Add 500 to Ramesh", "ramesh", 500, "credit"],
  ["Ramesh ko paanch sau udhaar diya.", "ramesh", 500, "credit"],
  ["Ramesh ne 300 wapas kiye.", "ramesh", 300, "repayment"],
  ["Ramesh ne 200 rupaye wapas kiye.", "ramesh", 200, "repayment"],
  ["Ramesh se 300 rupaye mile.", "ramesh", 300, "repayment"],
  ["Ramesh se 200 rupaye mile.", "ramesh", 200, "repayment"],
  ["Ramesh ka balance batao.", "ramesh", null, "query"],
  ["Ramesh ka udhaar kitna hai?", "ramesh", null, "query"],
  ["Add credit for Ramesh", "ramesh", null, "credit"],
  ["रमेश के खाते में 500 रुपये जोड़ दो।", "ramesh", 500, "credit"],
  ["रमेश ने 300 रुपये वापस दिए।", "ramesh", 300, "repayment"],
  ["रमेशला 500 रुपये उधार दिले", "ramesh", 500, "credit"],
];

for (const [phrase, customerId, amount, expectedType] of cases) {
  test(`interprets: ${phrase}`, () => {
    const result = parser.interpret(phrase, db);
    assert.ok(["transaction", "followup", "query"].includes(result.type));
    assert.equal(result.customer.id, customerId);
    if (expectedType === "query") assert.equal(result.type, "query");
    else {
      assert.equal(result.transactionType, expectedType);
      if (amount === null) assert.equal(result.type, "followup");
      else { assert.equal(result.type, "transaction"); assert.equal(result.amount, amount); }
    }
  });
}

test("extracts Indian number words and validates missing or invalid amounts", () => {
  assert.equal(parser.parseAmount("paanch sau"), 500);
  assert.equal(parser.parseAmount("एक हजार"), 1000);
  assert.equal(parser.parseAmount("do hazaar paanch sau"), 2500);
  assert.equal(parser.parseAmount("dedh hazaar"), 1500);
  assert.equal(parser.parseAmount("पाचशे"), 500);
  assert.equal(parser.parseAmount("₹1,25,000"), 125000);
  assert.equal(parser.interpret("Add credit for Ramesh", db).field, "amount");
  assert.equal(parser.interpret("Add 500 credit", db).field, "customer");
  assert.equal(parser.interpret("Add -500 credit to Ramesh", db).type, "error");
  assert.equal(parser.interpret("Add 0 credit to Ramesh", db).type, "error");
  assert.equal(parser.interpret("Add 10000001 credit to Ramesh", db).type, "error");
});

test("suggests adding an unknown customer and asks when a name is ambiguous", () => {
  const unknown = parser.interpret("Add 500 credit to Rahim", db);
  assert.equal(unknown.type, "unknown-customer");
  assert.equal(unknown.customerName, "rahim");
  const ambiguous = parser.interpret("Add 50 credit to Ramesh", { ...db, customers: [...customers, { id: "ramesh-patil", name: "Ramesh Patil" }] });
  assert.equal(ambiguous.type, "ambiguous");
  assert.deepEqual(ambiguous.customers.map((c) => c.id), ["ramesh", "ramesh-patil"]);
});

test("does not treat an unrelated command as a transaction", () => {
  assert.equal(parser.interpret("Open the dashboard", db), null);
});

test("business summaries are calculated from actual dated transactions", () => {
  const now = new Date();
  const dbWithToday = { ...db, transactions: [
    { type: "credit", amount: 500, createdAt: now.toISOString() },
    { type: "repayment", amount: 200, createdAt: now.toISOString() },
    { type: "credit", amount: 900, createdAt: new Date(now.getFullYear(), now.getMonth(), 1 - 1).toISOString() },
  ] };
  assert.deepEqual(parser.interpret("Aaj ka total hisaab batao", dbWithToday), {
    type: "summary", title: "Today’s shop summary", credit: 500, repayment: 200,
  });
  assert.deepEqual(parser.interpret("Aaj kitna payment receive hua?", dbWithToday), {
    type: "summary", title: "Payments received today", credit: 0, repayment: 200,
  });
  assert.equal(parser.interpret("Is mahine kitna udhaar diya?", dbWithToday).credit, 500);
});
