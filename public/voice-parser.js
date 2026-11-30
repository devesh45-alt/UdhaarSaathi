(function (root, factory) {
  const parser = factory();
  if (typeof module === "object" && module.exports) module.exports = parser;
  if (root) root.UdhaarVoiceParser = parser;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const words = {
    zero:0, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10,
    eleven:11, twelve:12, thirteen:13, fourteen:14, fifteen:15, sixteen:16, seventeen:17, eighteen:18, nineteen:19,
    twenty:20, thirty:30, forty:40, fifty:50, sixty:60, seventy:70, eighty:80, ninety:90,
    hundred:100, thousand:1000, lakh:100000,
    ek:1, eka:1, don:2, do:2, teen:3, tin:3, char:4, chaar:4, paanch:5, panch:5, pach:5, paach:5, chhe:6, che:6,
    saha:6, saat:7, sat:7, aath:8, aat:8, nau:9, nav:9, das:10, daha:10, bees:20, bis:20, tis:30,
    chalis:40, chaalis:40, pachas:50, assi:80, navvad:90, sau:100, shae:100, shambhar:100, hazaar:1000, hazar:1000, pachshe:500, panchshe:500, donshe:200, tinshe:300, charshe:400,
    शून्य:0, एक:1, दो:2, तीन:3, चार:4, पांच:5, पाँच:5, छह:6, सात:7, आठ:8, नौ:9, दस:10,
    ग्यारह:11, बारह:12, तेरह:13, चौदह:14, पंद्रह:15, सोलह:16, सत्रह:17, अठारह:18, उन्नीस:19,
    बीस:20, तीस:30, चालीस:40, पचास:50, साठ:60, सत्तर:70, अस्सी:80, नब्बे:90,
    सौ:100, शंभर:100, हजार:1000, हज़ार:1000, लाख:100000, पाच:5, पाचशे:500, दोन:2, दोनशे:200, तीनशे:300, चारशे:400, दीड:1.5,
    वीस:20, तीस:30, चाळीस:40, पन्नास:50, साठ:60, सत्तर:70, ऐंशी:80, नव्वद:90,
  };
  const currency = new Set(["rs", "rupee", "rupees", "rupaye", "rupaya", "rupai", "rupiya", "रुपये", "रुपए", "रुपया", "रूपये", "रुपय", "रुपये"]);
  const normalize = (text) => String(text || "")
    .replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)))
    .normalize("NFKC").toLocaleLowerCase("hi-IN")
    .replace(/,(?=\d)/g, "").replace(/[’']/g, " ").replace(/[.,!?;:।॥]/g, " ").replace(/\s+/g, " ").trim();

  function transliterate(text) {
    const consonants = { क:"k",ख:"kh",ग:"g",घ:"gh",च:"ch",छ:"chh",ज:"j",झ:"jh",ट:"t",ठ:"th",ड:"d",ढ:"dh",ण:"n",त:"t",थ:"th",द:"d",ध:"dh",न:"n",प:"p",फ:"ph",ब:"b",भ:"bh",म:"m",य:"y",र:"r",ल:"l",व:"v",श:"sh",ष:"sh",स:"s",ह:"h",ळ:"l" };
    const vowels = { अ:"a",आ:"aa",इ:"i",ई:"ee",उ:"u",ऊ:"oo",ए:"e",ऐ:"ai",ओ:"o",औ:"au" };
    const signs = { "ा":"a", "ि":"i", "ी":"i", "ु":"u", "ू":"u", "ृ":"ri", "े":"e", "ै":"ai", "ो":"o", "ौ":"au" };
    const chars = Array.from(normalize(text)); let out = "";
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (consonants[ch]) {
        out += consonants[ch];
        if (signs[chars[i + 1]]) out += signs[chars[++i]];
        else if (chars[i + 1] === "्") i++;
        else if (chars[i + 1] !== undefined && !/\s/.test(chars[i + 1])) out += "a";
      } else if (vowels[ch]) out += vowels[ch];
      else if (ch === "ं" || ch === "ँ") out += "n";
      else if (ch === "़") continue;
      else out += ch;
    }
    return out;
  }

  function parseAmount(text) {
    const s = normalize(text);
    const numeric = s.match(/(-?)\s*(?:₹|rs\.?\s*)?([\d,]+(?:\.\d+)?)/i);
    if (numeric) return Number(numeric[1] + numeric[2].replace(/,/g, ""));
    const tokens = s.split(/\s+/);
    const values = tokens.map((t) => words[t]);
    if (tokens.includes("dedh") || tokens.includes("deedh") || tokens.includes("डेढ़") || tokens.includes("दीड")) {
      let multiplier = 1;
      if (tokens.includes("hazaar") || tokens.includes("hazar") || tokens.includes("हजार") || tokens.includes("हज़ार") || tokens.includes("हजार")) multiplier = 1000;
      else if (tokens.includes("lakh") || tokens.includes("लाख")) multiplier = 100000;
      return 1.5 * multiplier;
    }
    let total = 0, group = 0, found = false;
    for (const value of values) {
      if (value === undefined) continue;
      found = true;
      if (value === 100) group = (group || 1) * 100;
      else if (value === 1000 || value === 100000) { total += (group || 1) * value; group = 0; }
      else if (value >= 20 && value < 100) group += value;
      else group += value;
    }
    return found ? total + group : null;
  }

  function isAmountOnly(text) {
    return normalize(text).replace(/₹/g, " ").split(/\s+/).filter(Boolean).every((token) =>
      /^\d+(?:\.\d+)?$/.test(token) || currency.has(token) || ["₹", "only", "and", "dedh", "deedh", "डेढ़", "दीड"].includes(token) || words[token] !== undefined,
    );
  }

  const financialIntent = (s) => {
    const repayment = /\b(repayment|repay|repaid|paid back|payment received|received from|got from|ne .*?(?:diye|diya|die|dile|dila|wapas|lautaye|lautae|bhar|bhare)|se .*?(?:mila|mile|mili|aaye|aaya|vasool)|wapas kiye|wapas kiya|jama kiya)\b|ने .*?(?:वापस|लौटा|दिए|दिया|जमा)|से .*?(?:मिले|मिला|प्राप्त)|परतफेड|परत केले/.test(s);
    if (repayment) return "repayment";
    const credit = /\b(add|credit|udhaar|udhar|loan|gave credit|give credit|khata|khate|account|to .*?(?:add|credit)|ko .*?(?:diya|dile|dila|udhaar)|la .*?(?:dile|dila)|udhaar diya|udhar diya)\b|खाते|खात्यात|खाता|उधार|कर्ज|जोड़|जमा करो|दुकान उधार/.test(s);
    return credit ? "credit" : null;
  };

  function resolveCustomer(s, customers) {
    const normalized = (customers || []).map((c) => ({ c, name: normalize(c.name) }));
    const roman = transliterate(s);
    const romanForms = [roman, roman.replace(/(la|ne|se|ko|ka|ki|ke)$/i, "")];
    const exact = normalized.filter(({ name }) => {
      const key = transliterate(name);
      return name && ((` ${s} `).includes(` ${name} `) || romanForms.some((form) => (` ${form} `).includes(` ${key} `)) || roman.split(/\s+/).some((part) => part.startsWith(key) && /^(?:a)?(?:la|ne|se|ko|ka|ki|ke)$/.test(part.slice(key.length))));
    });
    if (exact.length === 1) {
      const exactName = exact[0].name;
      const overlaps = normalized.filter(({ name, c }) => c.id !== exact[0].c.id && transliterate(name) !== transliterate(exactName) && name.split(/\s+/).some((part) => part.startsWith(exactName) || transliterate(part).startsWith(transliterate(exactName))));
      if (overlaps.length) return { ambiguous: [exact[0].c, ...overlaps.map((x) => x.c)] };
      return { customer: exact[0].c };
    }
    if (exact.length > 1) return { ambiguous: exact.map((x) => x.c) };
    const tokens = `${s} ${roman} ${romanForms[1]}`.split(/\s+/).filter(Boolean);
    const partial = normalized.filter(({ name }) => name.split(/\s+/).some((part) => part.length > 2 && tokens.includes(part)) || transliterate(name).split(/\s+/).some((part) => part.length > 2 && tokens.includes(part)));
    if (partial.length === 1) return { customer: partial[0].c };
    if (partial.length > 1) return { ambiguous: partial.map((x) => x.c) };
    return {};
  }

  function guessUnknownName(text) {
    const cleaned = normalize(text)
      .replace(/₹|\b\d[\d,]*(?:\.\d+)?\b/g, " ")
      .replace(/\b(?:add|added|to|for|the|in|my|account|khata|khate|mein|me|par|ko|ke|ka|ki|ne|se|rupees?|rupaye|rupaya|rs|udhaar|udhar|credit|loan|give|gave|add|diya|diyo|dile|dila|de|do|karo|kar|karna|record|repayment|payment|received|receive|back|wapas|kiye|kiya|mila|mile|hai|batao|kitna|balance|owe|owes|outstanding|please|customer)\b/g, " ")
      .replace(/रुपये|रुपए|रुपया|रूपये|खाते|खात्यात|खाता|में|पर|को|के|का|की|ने|से|ला|च्या|उधार|जोड़|दो|करो|कितना|बैलेंस|बाकी|हिसाब|दिया|दिए|दिले|वापस|मिले|मिला|है|बताओ/g, " ")
      .replace(/\s+/g, " ").trim();
    return cleaned.split(" ").filter((x) => x.length > 1).slice(0, 4).join(" ");
  }

  function interpret(text, db = {}) {
    const s = normalize(text);
    if (!s) return { type: "error", error: "Type a command first." };
    const transactions = db.transactions || [];
    const add = (items, type) => items.filter((t) => t.type === type).reduce((n, t) => n + Number(t.amount || 0), 0);
    const today = transactions.filter((t) => new Date(t.createdAt).toDateString() === new Date().toDateString());
    if ((/\b(today|aaj)\b|आज/.test(s)) && (/\b(payment|payments|repayment|receive|received|jama)\b|भुगतान|जमा/.test(s))) return { type: "summary", title: "Payments received today", credit: 0, repayment: add(today, "repayment") };
    if ((/\b(today|aaj)\b|आज/.test(s)) && (/\b(hisaab|summary|total|poora)\b|हिसाब|कुल/.test(s))) return { type: "summary", title: "Today’s shop summary", credit: add(today, "credit"), repayment: add(today, "repayment") };
    if (/\b(this month|is mahine|monthly credit|month mein)\b|इस महीने|मासिक उधार/.test(s) && /\b(udhaar|udhar|credit|given)\b|उधार/.test(s)) {
      const start = new Date(); start.setDate(1); start.setHours(0, 0, 0, 0);
      return { type: "summary", title: "Credit given this month", credit: add(transactions.filter((t) => new Date(t.createdAt) >= start), "credit"), repayment: 0 };
    }
    const amount = parseAmount(s);
    const customers = db.customers || [];
    const matched = resolveCustomer(s, customers);
    const balanceIntent = /\b(balance|owe|owes|outstanding|due|kitna|baaki|hisaab|baki)\b|कितना|बाकी|उधार .*?(?:कितना|बाकी)/.test(s);
    if (balanceIntent) {
      if (matched.ambiguous) return { type: "ambiguous", customers: matched.ambiguous };
      if (!matched.customer) return { type: "followup", field: "customer", intent: "balance" };
      return { type: "query", customer: matched.customer, balance: (db.balances || {})[matched.customer.id] || 0 };
    }
    const type = financialIntent(s);
    if (!type) return null;
    if (matched.ambiguous) return { type: "ambiguous", customers: matched.ambiguous };
    if (!matched.customer) {
      const customerName = guessUnknownName(s);
      return customerName ? { type: "unknown-customer", customerName, amount, transactionType: type } : { type: "followup", field: "customer", intent: "transaction", transactionType: type, amount };
    }
    if (amount !== null && (!Number.isFinite(amount) || amount <= 0 || amount > 10000000)) return { type: "error", error: "Enter an amount greater than ₹0 and no more than ₹1 crore." };
    if (amount === null) return { type: "followup", field: "amount", customer: matched.customer, transactionType: type };
    return { type: "transaction", customer: matched.customer, amount, transactionType: type };
  }

  return { normalize, transliterate, parseAmount, isAmountOnly, interpret, financialIntent };
});
