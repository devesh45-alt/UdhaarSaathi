const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
function loadEnv(file = path.join(__dirname, ".env")) {
  if (!fs.existsSync(file)) return;
  const contents = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || Object.hasOwn(process.env, match[1])) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, "");
    process.env[match[1]] = value.replace(/\\n/g, "\n");
  }
}
loadEnv();
const { providerConfig, buildMessage, sendWhatsAppTemplate, sendMsg91Sms } = require("./notifications");

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "127.0.0.1";
const DATA_FILE = path.resolve(process.env.DATA_FILE || "./data/store.json");
const SUPABASE_URL = String(process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const SUPABASE_STORE_URL = SUPABASE_URL ? SUPABASE_URL + "/rest/v1/udhaarsaathi_store" : "";
const PUBLIC = path.join(__dirname, "public");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

function emptyShop(profile) {
  return {
    shop: { name: "", owner: profile.name, language: "hi", type: "", address: "", mobile: profile.phone || "" },
    customers: [], transactions: [], audit: [], notifications: [], reminderPreferences: { cadence: "manual", enabled: false }, onboardingComplete: false,
  };
}
function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}
function accountWithPassword(profile, password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return { ...profile, passwordSalt: salt, passwordHash: hashPassword(password, salt), createdAt: new Date().toISOString() };
}
function createEmptyStore() { return { accounts: [], shops: {}, sessions: [] }; }
function normalizeStore(raw) {
  if (raw && Array.isArray(raw.accounts) && raw.shops && Array.isArray(raw.sessions)) {
    // Discard only explicitly marked evaluator/demo accounts. Keep every
    // ordinary account and its complete user-created ledger intact.
    const accounts = raw.accounts.filter((a) => !a.demo && a.id !== "demo-account");
    const accountIds = new Set(accounts.map((a) => a.id));
    return {
      ...raw,
      accounts,
      shops: Object.fromEntries(Object.entries(raw.shops).filter(([id]) => accountIds.has(id))),
      sessions: raw.sessions.filter((s) => accountIds.has(s.accountId)),
    };
  }
  // Legacy unscoped demo stores have no account owner or credentials. Preserve
  // them outside the live store rather than assigning their records to a user.
  return createEmptyStore();
}
function ensureStore(file = DATA_FILE) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!fs.existsSync(file)) {
    save(createEmptyStore(), file);
    return;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const normalized = normalizeStore(raw);
    if (JSON.stringify(normalized) !== JSON.stringify(raw)) {
      if (Array.isArray(raw.customers) && Array.isArray(raw.transactions)) {
        fs.copyFileSync(file, file + ".legacy-" + Date.now() + ".json");
      }
      save(normalized, file);
    }
  } catch {
    fs.copyFileSync(file, file + ".corrupt-" + Date.now());
    save(createEmptyStore(), file);
  }
}
function load(file = DATA_FILE) {
  ensureStore(file);
  try { return normalizeStore(JSON.parse(fs.readFileSync(file, "utf8"))); }
  catch { return createEmptyStore(); }
}
function save(db, file = DATA_FILE) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = file + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(db, null, 2), { mode: 0o600 });
  fs.renameSync(temp, file);
}
class StoreUnavailableError extends Error {
  constructor(message = "Persistent storage is unavailable. Please try again.") { super(message); this.status = 503; }
}
class StoreConflictError extends Error {
  constructor() { super("The ledger changed in another request. Refresh and retry."); this.status = 409; }
}
function usesSupabase(file) {
  if (file !== DATA_FILE) return false;
  if (process.env.VERCEL && (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY)) {
    throw new StoreUnavailableError("Persistent database is not configured.");
  }
  return !!(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);
}
function supabaseHeaders(extra = {}) {
  return { apikey: SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json", ...extra };
}
async function supabaseRequest(url, options) {
  let response;
  try { response = await fetch(url, options); }
  catch { throw new StoreUnavailableError(); }
  if (!response.ok) throw new StoreUnavailableError("Persistent database request failed.");
  return response;
}
async function loadStore(file = DATA_FILE) {
  if (!usesSupabase(file)) return { db: load(file), revision: null };
  const response = await supabaseRequest(SUPABASE_STORE_URL + "?id=eq.primary&select=revision,data", { headers: supabaseHeaders({ Accept: "application/json" }) });
  let rows = await response.json();
  if (!Array.isArray(rows)) throw new StoreUnavailableError();
  if (!rows.length) {
    await supabaseRequest(SUPABASE_STORE_URL + "?on_conflict=id", {
      method: "POST",
      headers: supabaseHeaders({ Prefer: "resolution=ignore-duplicates,return=minimal" }),
      body: JSON.stringify({ id: "primary", revision: 0, data: createEmptyStore() }),
    });
    const initialized = await supabaseRequest(SUPABASE_STORE_URL + "?id=eq.primary&select=revision,data", { headers: supabaseHeaders({ Accept: "application/json" }) });
    rows = await initialized.json();
  }
  const row = rows[0];
  if (!row || !Number.isInteger(Number(row.revision)) || !row.data) throw new StoreUnavailableError();
  const db = normalizeStore(row.data);
  const revision = Number(row.revision);
  if (JSON.stringify(db) !== JSON.stringify(row.data)) return { db, revision: await saveStore(db, file, revision) };
  return { db, revision };
}
async function saveStore(db, file = DATA_FILE, revision = null) {
  if (!usesSupabase(file)) { save(db, file); return revision; }
  if (!Number.isInteger(revision)) throw new StoreUnavailableError();
  const response = await supabaseRequest(SUPABASE_STORE_URL + "?id=eq.primary&revision=eq." + revision, {
    method: "PATCH",
    headers: supabaseHeaders({ Prefer: "return=representation" }),
    body: JSON.stringify({ revision: revision + 1, data: db, updated_at: new Date().toISOString() }),
  });
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new StoreUnavailableError();
  if (!rows.length) throw new StoreConflictError();
  return revision + 1;
}
function totals(db) {
  const balances = {};
  db.customers.forEach((c) => { balances[c.id] = 0; });
  db.transactions.forEach((t) => { if (balances[t.customerId] !== undefined) balances[t.customerId] += t.type === "credit" ? t.amount : -t.amount; });
  return balances;
}
function normalizeIndianPhone(input) {
  const raw = String(input || "").trim();
  if (!raw) return "";
  const digits = raw.replace(/[\s().-]/g, "");
  const local = digits.startsWith("+91") ? digits.slice(3) : digits.startsWith("91") && digits.length === 12 ? digits.slice(2) : digits;
  if (!/^[6-9]\d{9}$/.test(local)) return null;
  return "+91" + local;
}
function normalizeCustomerName(input) {
  return String(input || "").trim().replace(/\s+/g, " ");
}
function notificationContext(shop, input) {
  const customer = shop.customers.find((c) => c.id === input.customerId && !c.archivedAt);
  if (!customer) throw new Error("Customer not found.");
  const currentBalance = totals(shop)[customer.id] || 0;
  const kind = ["credit", "repayment", "reminder"].includes(input.kind) ? input.kind : "reminder";
  const tx = input.transactionId ? shop.transactions.find((t) => t.id === input.transactionId && t.customerId === customer.id) : ["credit", "repayment"].includes(kind) ? shop.transactions.find((t) => t.customerId === customer.id && t.type === kind) : null;
  if (["credit", "repayment"].includes(kind) && !tx) throw new Error(`No ${kind} transaction exists for this customer yet.`);
  if (input.transactionId && !tx) throw new Error("Transaction not found for this customer.");
  const amount = tx?.amount || Number(input.amount) || 0;
  if (tx && tx.type !== kind) throw new Error("Notification type does not match the transaction.");
  const txIndex = tx ? shop.transactions.indexOf(tx) : -1;
  const balanceBeforeTx = tx ? totals({ customers: [customer], transactions: shop.transactions.slice(txIndex + 1) })[customer.id] || 0 : currentBalance;
  const previousBalance = tx ? balanceBeforeTx : currentBalance;
  const message = buildMessage({ customer, shop, kind, amount, previousBalance, balance: currentBalance });
  return { customer, kind, amount, previousBalance, balance: currentBalance, message, transactionId: tx?.id || "" };
}
function send(res, status, data, extraHeaders = {}) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extraHeaders });
  res.end(JSON.stringify(data));
}
const requestBodies = new WeakMap();
function body(req) {
  if (requestBodies.has(req)) return requestBodies.get(req);
  const parsed = new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => { data += chunk; if (data.length > 1e6) reject(new Error("Request too large")); });
    req.on("end", () => { try { resolve(data ? JSON.parse(data) : {}); } catch { reject(new Error("Invalid JSON")); } });
    req.on("error", reject);
  });
  requestBodies.set(req, parsed);
  return parsed;
}
function cookieValue(req, name) {
  const header = req.headers.cookie || "";
  for (const piece of header.split(";")) {
    const [key, ...value] = piece.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return "";
}
function publicAccount(account) {
  return { id: account.id, name: account.name, email: account.email, phone: account.phone || "" };
}
function jsonCookie(token, maxAge) {
  const flags = ["Path=/", "HttpOnly", "SameSite=Lax"];
  if (maxAge) flags.push("Max-Age=" + maxAge);
  if (process.env.NODE_ENV === "production") flags.push("Secure");
  return "udhaarsaathi_session=" + encodeURIComponent(token) + "; " + flags.join("; ");
}
function clearCookie() { return "udhaarsaathi_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"; }
function createSession(db, account, remember) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + (remember ? 30 : 1) * 24 * 60 * 60 * 1000;
  db.sessions = db.sessions.filter((s) => s.expiresAt > Date.now());
  db.sessions.push({ tokenHash: crypto.createHash("sha256").update(token).digest("hex"), accountId: account.id, expiresAt });
  return { token, maxAge: remember ? 30 * 24 * 60 * 60 : 0 };
}
function getSession(req, db) {
  const token = cookieValue(req, "udhaarsaathi_session");
  if (!token) return null;
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const session = db.sessions.find((s) => s.tokenHash === tokenHash && s.expiresAt > Date.now());
  if (!session) return null;
  const account = db.accounts.find((a) => a.id === session.accountId);
  if (!account) return null;
  return { account, shop: db.shops[account.id], session };
}
function validEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email); }
function cleanProfile(b, account, shop) {
  if (b.name !== undefined) account.name = String(b.name).trim().slice(0, 80);
  if (b.phone !== undefined) account.phone = String(b.phone).trim().slice(0, 24);
  if (b.name !== undefined) shop.shop.owner = account.name;
  if (b.mobile !== undefined) { shop.shop.mobile = String(b.mobile).trim().slice(0, 24); account.phone = shop.shop.mobile; }
  if (b.name === undefined && b.owner !== undefined) { account.name = String(b.owner).trim().slice(0, 80); shop.shop.owner = account.name; }
  if (b.name === undefined && b.phone === undefined && b.mobile === undefined && b.owner === undefined) {
    if (b.shopName !== undefined || b.name !== undefined) shop.shop.name = String(b.shopName || b.name || "").trim().slice(0, 80);
  } else if (b.shopName !== undefined) shop.shop.name = String(b.shopName).trim().slice(0, 80);
  if (b.name === undefined && b.owner === undefined && b.shopName === undefined && b.address !== undefined) shop.shop.address = String(b.address).trim().slice(0, 160);
  else if (b.address !== undefined) shop.shop.address = String(b.address).trim().slice(0, 160);
  if (b.language !== undefined) shop.shop.language = ["hi", "mr", "en"].includes(b.language) ? b.language : shop.shop.language;
  if (b.type !== undefined || b.shopType !== undefined) shop.shop.type = String(b.type || b.shopType || "").trim().slice(0, 80);
}
function appServer(storePath = DATA_FILE) {
  let writeQueue = Promise.resolve();
  return http.createServer(async (req, res) => {
    let releaseWrite;
    try {
      const url = new URL(req.url, "http://localhost");
      const pathname = decodeURIComponent(url.pathname);
      if (pathname.startsWith("/api/") && ["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
        // Read the body before queueing so concurrent request streams keep flowing.
        await body(req);
        const previousWrite = writeQueue;
        writeQueue = new Promise((resolve) => { releaseWrite = resolve; });
        await previousWrite;
      }
      const stored = await loadStore(storePath);
      const db = stored.db;
      let revision = stored.revision;
      if (pathname === "/api/health" || pathname === "/api/health/v2") return send(res, 200, { ok: true, version: 2 });

      if (pathname === "/api/auth/signup" && req.method === "POST") {
        const b = await body(req);
        const name = String(b.name || "").trim().slice(0, 80);
        const email = String(b.email || "").trim().toLowerCase();
        const phone = String(b.phone || "").trim().slice(0, 24);
        const password = String(b.password || "");
        if (name.length < 2) return send(res, 400, { error: "Enter your full name." });
        if (!validEmail(email)) return send(res, 400, { error: "Enter a valid email address." });
        if (password.length < 8) return send(res, 400, { error: "Use a password with at least 8 characters." });
        if (db.accounts.some((a) => a.email === email)) return send(res, 409, { error: "An account already exists for this email." });
        const account = accountWithPassword({ id: crypto.randomUUID(), name, email, phone, demo: false }, password);
        db.accounts.push(account);
        db.shops[account.id] = emptyShop(account);
        db.shops[account.id].shop.name = String(b.shopName || "").trim().slice(0, 80);
        const session = createSession(db, account, true);
        revision = await saveStore(db, storePath, revision);
        return send(res, 201, { account: publicAccount(account), shop: db.shops[account.id].shop, onboardingComplete: false }, { "Set-Cookie": jsonCookie(session.token, session.maxAge) });
      }
      if (pathname === "/api/auth/login" && req.method === "POST") {
        const b = await body(req);
        const email = String(b.email || "").trim().toLowerCase();
        const password = String(b.password || "");
        const account = db.accounts.find((a) => a.email === email);
        const candidate = account ? hashPassword(password, account.passwordSalt) : "";
        const valid = account && candidate.length === account.passwordHash.length && crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(account.passwordHash));
        if (!valid) return send(res, 401, { error: "Email or password is incorrect." });
        const session = createSession(db, account, !!b.remember);
        revision = await saveStore(db, storePath, revision);
        return send(res, 200, { account: publicAccount(account), shop: db.shops[account.id].shop, onboardingComplete: !!db.shops[account.id].onboardingComplete }, { "Set-Cookie": jsonCookie(session.token, session.maxAge) });
      }
      if (pathname === "/api/auth/forgot" && req.method === "POST") {
        await body(req);
        return send(res, 501, { error: "Password reset email is not configured for this local prototype. No reset email was sent." });
      }
      if (pathname === "/api/auth/logout" && req.method === "POST") {
        const token = cookieValue(req, "udhaarsaathi_session");
        const tokenHash = token ? crypto.createHash("sha256").update(token).digest("hex") : "";
        db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
        revision = await saveStore(db, storePath, revision);
        return send(res, 200, { ok: true }, { "Set-Cookie": clearCookie() });
      }
      const auth = getSession(req, db);
      if (pathname === "/api/auth/session" && req.method === "GET") {
        if (!auth) return send(res, 401, { error: "Please log in." });
        return send(res, 200, { account: publicAccount(auth.account), shop: auth.shop.shop, onboardingComplete: !!auth.shop.onboardingComplete });
      }
      if (pathname.startsWith("/api/") && !auth) return send(res, 401, { error: "Please log in to continue." });
      const shop = auth && db.shops[auth.account.id];
      if (auth && !shop) return send(res, 500, { error: "Shop data is unavailable." });
      if (shop) {
        let changed = false;
        if (!Array.isArray(shop.notifications)) { shop.notifications = []; changed = true; }
        if (!shop.reminderPreferences) { shop.reminderPreferences = { cadence: "manual", enabled: false }; changed = true; }
        for (const customer of shop.customers) {
          if (customer.notificationConsent === undefined) customer.notificationConsent = false;
          if (customer.phoneVerified === undefined) customer.phoneVerified = false;
        }
        if (changed) revision = await saveStore(db, storePath, revision);
      }

      if (pathname === "/api/onboarding" && req.method === "POST") {
        const b = await body(req);
        const shopName = String(b.shopName || b.name || "").trim().slice(0, 80);
        if (shopName.length < 2) return send(res, 400, { error: "Enter your shop name to continue." });
        cleanProfile({ shopName, type: b.shopType || b.type, language: b.language, mobile: b.mobile || b.phone, address: b.address }, auth.account, shop);
        shop.onboardingComplete = true;
        revision = await saveStore(db, storePath, revision);
        return send(res, 200, { account: publicAccount(auth.account), shop: shop.shop, onboardingComplete: true });
      }
      if (pathname === "/api/state" && req.method === "GET")
        return send(res, 200, { ...shop, account: publicAccount(auth.account), customers: shop.customers.filter((c) => !c.archivedAt), balances: totals(shop) });
      if (pathname === "/api/notifications/config" && req.method === "GET")
        return send(res, 200, { providers: providerConfig(), whatsappTemplateConfigured: !!process.env.WHATSAPP_TEMPLATE_NAME, smsTemplateConfigured: !!process.env.MSG91_TEMPLATE_ID });
      if (pathname === "/api/reminders/preferences" && req.method === "PUT") {
        const b = await body(req);
        const cadence = ["manual", "weekly", "monthly"].includes(b.cadence) ? b.cadence : "manual";
        shop.reminderPreferences = { enabled: !!b.enabled, cadence };
        revision = await saveStore(db, storePath, revision);
        return send(res, 200, shop.reminderPreferences);
      }
      if (pathname === "/api/notifications/preview" && req.method === "POST") {
        const b = await body(req);
        const context = notificationContext(shop, b);
        const reminderEnabled = !!shop.reminderPreferences?.enabled;
        const eligible = !!context.customer.notificationConsent && !!context.customer.phoneVerified && !!context.customer.phone && (context.kind !== "reminder" || reminderEnabled);
        return send(res, 200, { ...context, eligible, reminderEnabled, providers: providerConfig() });
      }
      if (pathname === "/api/notifications/send" && req.method === "POST") {
        const b = await body(req);
        if (b.authorized !== true) return send(res, 400, { error: "Shopkeeper confirmation is required before sending." });
        const requestId = String(b.requestId || "").slice(0, 100);
        if (requestId) {
          const previous = shop.notifications.find((n) => n.requestId === requestId);
          if (previous) return send(res, 200, previous);
        }
        const context = notificationContext(shop, b);
        const customer = context.customer;
        if (context.kind === "reminder" && !shop.reminderPreferences?.enabled) return send(res, 403, { error: "Enable the reminder workflow in Reminders before preparing a reminder." });
        if (!customer.notificationConsent) return send(res, 403, { error: "This customer has not consented to transaction notifications." });
        if (!customer.phoneVerified) return send(res, 403, { error: "Verify this customer’s mobile number before preparing a notification." });
        if (!customer.phone) return send(res, 400, { error: "Add and verify a mobile number first." });
        const channel = ["whatsapp", "sms"].includes(b.channel) ? b.channel : "whatsapp";
        let message = context.message;
        if (channel === "whatsapp" && !providerConfig().whatsapp && b.message !== undefined) {
          if (typeof b.message !== "string" || !b.message.trim() || b.message.length > 2000) return send(res, 400, { error: "WhatsApp draft must contain 1 to 2,000 characters." });
          message = b.message.trim();
        }
        const now = Date.now();
        const duplicate = shop.notifications.find((n) => n.customerId === customer.id && n.kind === context.kind && n.channel === channel && (context.kind === "reminder" ? !n.transactionId : n.transactionId === context.transactionId) && n.status !== "failed" && now - new Date(n.createdAt).getTime() < 24 * 60 * 60 * 1000);
        if (duplicate) return send(res, 409, { error: "A matching notification was already prepared or accepted in the last 24 hours. Check Reminders before retrying.", notification: duplicate });
        let result;
        try {
          result = channel === "whatsapp"
            ? providerConfig().whatsapp
              ? await sendWhatsAppTemplate({ customer, ...context })
              : { status: "prepared", provider: "WhatsApp share", configured: false, shareUrl: `https://wa.me/${customer.phone.replace(/\D/g, "")}?text=${encodeURIComponent(message)}` }
            : providerConfig().sms
              ? await sendMsg91Sms({ customer, ...context })
              : { status: "preview", provider: "SMS preview", configured: false };
        } catch (error) {
          result = { status: "failed", provider: channel === "whatsapp" ? "WhatsApp Business Cloud API" : "MSG91", error: String(error.message || "Provider request failed.").slice(0, 300) };
        }
        const notification = { id: crypto.randomUUID(), requestId, customerId: customer.id, transactionId: context.transactionId, kind: context.kind, channel, phone: customer.phone, message, amount: context.amount, previousBalance: context.previousBalance, balance: context.balance, status: result.status, provider: result.provider, providerMessageId: result.providerMessageId || "", providerResponse: result.providerResponse || null, error: result.error || "", shareUrl: result.shareUrl || "", createdAt: new Date().toISOString(), ...(b.retryOf ? { retryOf: String(b.retryOf).slice(0, 80) } : {}) };
        shop.notifications.unshift(notification);
        revision = await saveStore(db, storePath, revision);
        return send(res, 200, notification);
      }
      const retryNotification = pathname.match(/^\/api\/notifications\/([^/]+)\/retry$/);
      if (retryNotification && req.method === "POST") {
        const original = shop.notifications.find((n) => n.id === retryNotification[1]);
        if (!original || original.status !== "failed") return send(res, 400, { error: "Only a failed notification can be retried." });
        const b = await body(req);
        if (b.authorized !== true) return send(res, 400, { error: "Shopkeeper confirmation is required before retrying." });
        const retryRequestId = String(b.requestId || "").slice(0, 100);
        if (retryRequestId) {
          const previous = shop.notifications.find((n) => n.requestId === retryRequestId);
          if (previous) return send(res, 200, previous);
        }
        const context = notificationContext(shop, { customerId: original.customerId, kind: original.kind, transactionId: original.transactionId, amount: original.amount });
        if (context.kind === "reminder" && !shop.reminderPreferences?.enabled) return send(res, 403, { error: "Enable the reminder workflow before retrying a reminder." });
        if (!context.customer.notificationConsent || !context.customer.phoneVerified || !context.customer.phone) return send(res, 403, { error: "Customer consent, a verified number, and a mobile number are required." });
        let result;
        try {
          result = original.channel === "whatsapp"
            ? providerConfig().whatsapp
              ? await sendWhatsAppTemplate({ customer: context.customer, ...context })
              : { status: "prepared", provider: "WhatsApp share", configured: false, shareUrl: `https://wa.me/${context.customer.phone.replace(/\D/g, "")}?text=${encodeURIComponent(context.message)}` }
            : providerConfig().sms
              ? await sendMsg91Sms({ customer: context.customer, ...context })
              : { status: "preview", provider: "SMS preview", configured: false };
        } catch (error) {
          result = { status: "failed", provider: original.provider, error: String(error.message || "Provider request failed.").slice(0, 300) };
        }
        const notification = { ...original, ...result, id: crypto.randomUUID(), requestId: retryRequestId || crypto.randomUUID(), providerMessageId: result.providerMessageId || "", providerResponse: result.providerResponse || null, error: result.error || "", shareUrl: result.shareUrl || "", message: context.message, amount: context.amount, previousBalance: context.previousBalance, balance: context.balance, createdAt: new Date().toISOString(), retryOf: original.id };
        shop.notifications.unshift(notification);
        revision = await saveStore(db, storePath, revision);
        return send(res, 200, notification);
      }
      if (pathname === "/api/settings" && req.method === "PUT") {
        const b = await body(req);
        cleanProfile(b, auth.account, shop);
        revision = await saveStore(db, storePath, revision);
        return send(res, 200, { account: publicAccount(auth.account), shop: shop.shop });
      }
      if (pathname === "/api/customers" && req.method === "POST") {
        const b = await body(req);
        const name = normalizeCustomerName(b.name);
        if (name.length < 2) return send(res, 400, { error: "Enter a customer name with at least 2 characters." });
        if (shop.customers.some((c) => !c.archivedAt && c.name.toLowerCase() === name.toLowerCase())) return send(res, 409, { error: "A customer with this name already exists." });
        const phone = normalizeIndianPhone(b.phone);
        if (phone === null) return send(res, 400, { error: "Enter a valid Indian mobile number (10 digits, or +91 followed by 10 digits)." });
        const openingBalance = Number(b.openingBalance || 0);
        if (!Number.isFinite(openingBalance) || openingBalance < 0 || openingBalance > 10000000) return send(res, 400, { error: "Opening balance must be between ₹0 and ₹1 crore." });
        const customer = { id: crypto.randomUUID(), name: name.slice(0, 80), phone, address: String(b.address || "").trim().slice(0, 160), notes: String(b.notes || "").trim().slice(0, 500), notificationConsent: b.notificationConsent === true, phoneVerified: b.phoneVerified === true, createdAt: new Date().toISOString() };
        shop.customers.unshift(customer);
        if (openingBalance > 0) shop.transactions.unshift({ id: crypto.randomUUID(), customerId: customer.id, amount: Math.round(openingBalance * 100) / 100, type: "credit", description: "Opening balance", method: "manual", createdAt: new Date().toISOString() });
        revision = await saveStore(db, storePath, revision);
        return send(res, 201, customer);
      }
      const customerMatch = pathname.match(/^\/api\/customers\/([^/]+)$/);
      if (customerMatch && req.method === "PUT") {
        const b = await body(req);
        const customer = shop.customers.find((c) => c.id === customerMatch[1] && !c.archivedAt);
        if (!customer) return send(res, 404, { error: "Customer not found." });
        const name = normalizeCustomerName(b.name);
        if (name.length < 2) return send(res, 400, { error: "Enter a customer name with at least 2 characters." });
        if (shop.customers.some((c) => c.id !== customer.id && !c.archivedAt && c.name.toLowerCase() === name.toLowerCase())) return send(res, 409, { error: "A customer with this name already exists." });
        customer.name = name.slice(0, 80);
        const phone = normalizeIndianPhone(b.phone);
        if (phone === null) return send(res, 400, { error: "Enter a valid Indian mobile number (10 digits, or +91 followed by 10 digits)." });
        const phoneChanged = phone !== customer.phone;
        customer.phone = phone;
        customer.address = String(b.address || "").trim().slice(0, 160);
        customer.notes = String(b.notes || "").trim().slice(0, 500);
        customer.notificationConsent = !phoneChanged && b.notificationConsent === true;
        customer.phoneVerified = !phoneChanged && b.phoneVerified === true;
        revision = await saveStore(db, storePath, revision);
        return send(res, 200, customer);
      }
      if (customerMatch && req.method === "DELETE") {
        const customer = shop.customers.find((c) => c.id === customerMatch[1] && !c.archivedAt);
        if (!customer) return send(res, 404, { error: "Customer not found." });
        const balance = totals(shop)[customer.id] || 0;
        if (balance > 0) return send(res, 409, { error: "This customer still has an outstanding balance. Record or reverse it before removing them." });
        customer.archivedAt = new Date().toISOString();
        revision = await saveStore(db, storePath, revision);
        return send(res, 200, { ok: true });
      }
      if (pathname === "/api/transactions" && req.method === "POST") {
        const b = await body(req);
        if (b.requestId && shop.transactions.some((t) => t.requestId === b.requestId)) return send(res, 200, shop.transactions.find((t) => t.requestId === b.requestId));
        const amount = Number(b.amount);
        if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) return send(res, 400, { error: "Amount must be a positive number up to ₹1 crore." });
        if (!["credit", "repayment"].includes(b.type)) return send(res, 400, { error: "Choose credit or repayment." });
        const customer = shop.customers.find((c) => c.id === b.customerId && !c.archivedAt);
        if (!customer) return send(res, 400, { error: "Select a valid customer." });
        const rounded = Math.round(amount * 100) / 100;
        const existing = totals(shop)[customer.id] || 0;
        if (b.type === "repayment" && rounded > existing) return send(res, 400, { error: "Repayment exceeds the outstanding balance of ₹" + existing.toLocaleString("en-IN") + "." });
        const tx = { id: crypto.randomUUID(), customerId: customer.id, amount: rounded, type: b.type, description: String(b.description || "").trim().slice(0, 160) || (b.type === "credit" ? "Credit given" : "Repayment received"), method: b.method === "voice" ? "voice" : "manual", createdAt: new Date().toISOString(), ...(typeof b.requestId === "string" ? { requestId: b.requestId.slice(0, 80) } : {}) };
        shop.transactions.unshift(tx);
        revision = await saveStore(db, storePath, revision);
        return send(res, 201, tx);
      }
      const reverse = pathname.match(/^\/api\/transactions\/([^/]+)\/reverse$/);
      if (reverse && req.method === "POST") {
        const original = shop.transactions.find((t) => t.id === reverse[1]);
        if (!original) return send(res, 404, { error: "Transaction not found." });
        if (shop.audit.some((a) => a.originalId === original.id)) return send(res, 409, { error: "This transaction has already been reversed." });
        const newBalance = (totals(shop)[original.customerId] || 0) + (original.type === "credit" ? -original.amount : original.amount);
        if (newBalance < 0) return send(res, 400, { error: "Reversal would create an invalid negative balance. Reverse later repayments first." });
        const reversal = { id: crypto.randomUUID(), customerId: original.customerId, amount: original.amount, type: original.type === "credit" ? "repayment" : "credit", description: "Reversal of " + original.id, method: "manual", createdAt: new Date().toISOString(), reversalOf: original.id };
        shop.transactions.unshift(reversal);
        shop.audit.unshift({ id: crypto.randomUUID(), originalId: original.id, reversalId: reversal.id, createdAt: reversal.createdAt });
        revision = await saveStore(db, storePath, revision);
        return send(res, 201, reversal);
      }
      if (pathname.startsWith("/api/")) return send(res, 404, { error: "API route not found." });
      const relative = pathname === "/" ? "index.html" : pathname.slice(1);
      const file = path.resolve(PUBLIC, relative);
      if (!file.startsWith(PUBLIC + path.sep) && file !== path.join(PUBLIC, "index.html")) return send(res, 403, { error: "Forbidden" });
      fs.readFile(file, (err, content) => {
        if (err) { res.writeHead(404); res.end("Not found"); return; }
        res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
        res.end(content);
      });
    } catch (err) {
      send(res, err.status || 400, { error: err.message || "Something went wrong." });
    } finally {
      releaseWrite?.();
    }
  });
}
const server = appServer();
if (require.main === module) server.listen(PORT, HOST, () => console.log("UdhaarSaathi listening at http://" + HOST + ":" + PORT));
module.exports = { server, totals, hashPassword, emptyShop, normalizeStore, appServer, createEmptyStore, normalizeIndianPhone, normalizeCustomerName, notificationContext, loadEnv };
