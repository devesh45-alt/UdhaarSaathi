(() => {
  "use strict";
  const $ = (s) => document.querySelector(s),
    $$ = (s) => [...document.querySelectorAll(s)];
  const state = {
    db: null,
    account: null,
    authView: "login",
    page: "dashboard",
    customerId: null,
    query: "",
    txFilter: "all",
    txCustomer: "all",
    txSearch: "",
    txFrom: "",
    txTo: "",
    reportFrom: "",
    reportTo: "",
    voiceText: "",
    voiceCommand: null,
    recognition: null,
    voiceListening: false,
  };
  const copy = {
    en: { menu: "MENU", dashboard: "Dashboard", customers: "Customers", khata: "Digital Khata", transactions: "Transactions", reports: "Reports", settings: "Settings", search: "Search customers", welcome: "Namaste, welcome back!", subtitle: "Here's how your shop is doing today.", speak: "Speak to Saathi", addCustomer: "Add customer", giveCredit: "Give Udhaar", payment: "Record Payment", viewKhata: "View All Khata", savedCredit: "Udhaar saved successfully.", savedPayment: "Payment saved successfully.", listening: "Listening… speak your transaction now.", confirm: "Please confirm this transaction before it is saved." },
    hi: { menu: "मेन्यू", dashboard: "डैशबोर्ड", customers: "ग्राहक", khata: "डिजिटल खाता", transactions: "लेन-देन", reports: "रिपोर्ट", settings: "सेटिंग्स", search: "ग्राहक खोजें", welcome: "नमस्ते, स्वागत है!", subtitle: "आज आपकी दुकान का हिसाब यहाँ है।", speak: "साथी से बोलें", addCustomer: "ग्राहक जोड़ें", giveCredit: "उधार दें", payment: "भुगतान दर्ज करें", viewKhata: "पूरा खाता देखें", savedCredit: "उधार दर्ज हो गया।", savedPayment: "भुगतान दर्ज हो गया।", listening: "सुन रहे हैं… बोलिए।", confirm: "सेव करने से पहले लेन-देन की पुष्टि करें।" },
    mr: { menu: "मेन्यू", dashboard: "डॅशबोर्ड", customers: "ग्राहक", khata: "डिजिटल खाते", transactions: "व्यवहार", reports: "अहवाल", settings: "सेटिंग्ज", search: "ग्राहक शोधा", welcome: "नमस्कार, स्वागत आहे!", subtitle: "आजच्या दुकानाचा हिशोब येथे आहे.", speak: "साथीशी बोला", addCustomer: "ग्राहक जोडा", giveCredit: "उधार द्या", payment: "परतफेड नोंदवा", viewKhata: "पूर्ण खाते पहा", savedCredit: "उधार नोंदवले.", savedPayment: "परतफेड नोंदवली.", listening: "ऐकत आहे… बोला.", confirm: "जतन करण्यापूर्वी व्यवहाराची पुष्टी करा." },
  };
  const tr = (key) => copy[state.db?.shop?.language || "en"]?.[key] || copy.en[key] || key;
  const money = (n) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(n || 0);
  const dateTime = (s) =>
    new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(s));
  const dateOnly = (s) =>
    new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(s));
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const idInitials = (n) =>
    String(n || "?")
      .split(/\s+/)
      .slice(0, 2)
      .map((x) => x[0])
      .join("")
      .toUpperCase();
  const balances = () => state.db?.balances || {};
  const cust = (id) => state.db?.customers.find((c) => c.id === id);
  const toast = (msg, type = "success") => {
    const n = document.createElement("div");
    n.className = "toast " + type;
    n.textContent = msg;
    $("#toastRoot").append(n);
    setTimeout(() => n.remove(), 3200);
  };
  async function api(url, opts = {}) {
    const r = await fetch(url, {
      ...opts,
      headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    });
    let data;
    try {
      data = await r.json();
    } catch {
      data = { error: "The server returned an unreadable response." };
    }
    if (r.status === 401 && url !== "/api/auth/session") {
      state.db = null; state.account = null;
      renderAuth("login", data.error || "Please log in again.");
    }
    if (!r.ok) throw Error(data.error || "Request failed.");
    return data;
  }
  async function refresh() {
    state.db = await api("/api/state");
    state.account = state.db.account || state.account;
    $("#shopLabel").textContent = state.db.shop.name;
    $("#shopBreadcrumb").textContent = state.db.shop.name;
    $("#ownerLabel").textContent = state.account?.name || state.db.shop.owner || "Shopkeeper";
    $(".profile-mini .avatar").textContent = idInitials(state.account?.name);
    $("#profileButton").textContent = idInitials(state.account?.name);
    render();
  }
  function renderAuth(view = "login", message = "") {
    state.authView = view;
    $("#appShell").hidden = true;
    const root = $("#authRoot");
    const messageHtml = message ? `<div class="auth-message" role="alert">${esc(message)}</div>` : "";
    const brand = `<div class="auth-brand"><span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M7 6.5h13.5A4.5 4.5 0 0 1 25 11v14H11.5A4.5 4.5 0 0 1 7 20.5z"/><path d="M11 11h9M11 15h9M11 19h6M25 12h2v13h-2"/></svg></span><span><b>udhaar<span>saathi</span></b><small>Your digital khata</small></span></div>`;
    if (view === "signup") {
      root.innerHTML = `<main class="auth-page"><section class="auth-panel auth-panel-wide">${brand}<div class="auth-eyebrow">GET STARTED</div><h1>Create your shop account</h1><p class="auth-intro">Your customer ledger stays private to your account.</p>${messageHtml}<form id="signupForm" class="auth-form"><label>Full name<input name="name" autocomplete="name" required minlength="2" maxlength="80" placeholder="Your name"></label><label>Email address<input name="email" type="email" autocomplete="email" required placeholder="you@example.com"></label><label>Mobile number<input name="phone" type="tel" autocomplete="tel" maxlength="24" placeholder="Optional"></label><label>Shop name<input name="shopName" required minlength="2" maxlength="80" placeholder="Your shop"></label><label>Password<input name="password" type="password" autocomplete="new-password" minlength="8" required placeholder="At least 8 characters"></label><label>Confirm password<input name="confirmPassword" type="password" autocomplete="new-password" required placeholder="Repeat password"></label><button class="btn primary auth-submit">Create account</button></form><p class="auth-switch">Already registered? <button type="button" class="text-button" data-auth-view="login">Log in</button></p><p class="auth-disclaimer">Local prototype authentication. Passwords are hashed on this device; this is not production-grade account security.</p></section></main>`;
      $("#signupForm").onsubmit = async (e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget);
        if (f.get("password") !== f.get("confirmPassword")) return renderAuth("signup", "Those passwords do not match.");
        try {
          const result = await api("/api/auth/signup", { method: "POST", body: JSON.stringify(Object.fromEntries(f)) });
          state.account = result.account; renderOnboarding(result.shop);
        } catch (err) { renderAuth("signup", err.message); }
      };
      return;
    }
    if (view === "forgot") {
      root.innerHTML = `<main class="auth-page"><section class="auth-panel">${brand}<div class="auth-eyebrow">ACCOUNT HELP</div><h1>Reset your password</h1><p class="auth-intro">Enter your account email. This local prototype cannot send recovery emails yet.</p>${messageHtml}<form id="forgotForm" class="auth-form"><label>Email address<input name="email" type="email" autocomplete="email" required placeholder="you@example.com"></label><button class="btn primary auth-submit">Request reset link</button></form><p class="auth-switch"><button type="button" class="text-button" data-auth-view="login">← Back to login</button></p></section></main>`;
      $("#forgotForm").onsubmit = async (e) => { e.preventDefault(); try { await api("/api/auth/forgot", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))) }); } catch (err) { renderAuth("forgot", err.message); } };
      return;
    }
    root.innerHTML = `<main class="auth-page"><section class="auth-panel">${brand}<div class="auth-eyebrow">WELCOME BACK</div><h1>Log in to your khata</h1><p class="auth-intro">Your shop records are waiting for you.</p>${messageHtml}<form id="loginForm" class="auth-form"><label>Email address<input name="email" type="email" autocomplete="username" required placeholder="you@example.com"></label><label>Password<span class="password-wrap"><input name="password" id="loginPassword" type="password" autocomplete="current-password" required placeholder="Your password"><button type="button" class="password-toggle" data-toggle-password="loginPassword">Show</button></span></label><div class="auth-options"><label class="remember-option"><input name="remember" type="checkbox"> Remember me</label><button class="text-button" type="button" data-auth-view="forgot">Forgot password?</button></div><button class="btn primary auth-submit">Log in</button></form><p class="auth-switch">New to UdhaarSaathi? <button type="button" class="text-button" data-auth-view="signup">Create an account</button></p><p class="auth-disclaimer">This local prototype hashes passwords but does not provide production-grade security.</p></section></main>`;
    $("#loginForm").onsubmit = async (e) => { e.preventDefault(); await login(Object.fromEntries(new FormData(e.currentTarget))); };
  }
  async function login(credentials) {
    try {
      const result = await api("/api/auth/login", { method: "POST", body: JSON.stringify(credentials) });
      state.account = result.account;
      if (!result.onboardingComplete) renderOnboarding(result.shop);
      else { $("#authRoot").innerHTML = ""; $("#appShell").hidden = false; await refresh(); }
    } catch (err) { renderAuth("login", err.message); }
  }
  function renderOnboarding(shop = {}) {
    const root = $("#authRoot"); $("#appShell").hidden = true;
    root.innerHTML = `<main class="auth-page"><section class="auth-panel"><div class="auth-brand"><span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M7 6.5h13.5A4.5 4.5 0 0 1 25 11v14H11.5A4.5 4.5 0 0 1 7 20.5z"/><path d="M11 11h9M11 15h9M11 19h6M25 12h2v13h-2"/></svg></span><span><b>udhaar<span>saathi</span></b><small>Your digital khata</small></span></div><div class="auth-eyebrow">ONE LAST STEP</div><h1>Set up your shop</h1><p class="auth-intro">Namaste, ${esc(state.account?.name || "shopkeeper")}! Tell us a little about your shop.</p><form id="onboardingForm" class="auth-form"><label>Shop name<input name="shopName" required minlength="2" maxlength="80" value="${esc(shop.name || "")}" placeholder="Your shop name"></label><label>Shop type <span class="optional">Optional</span><input name="shopType" maxlength="80" placeholder="Kirana, clothing, pharmacy…"></label><label>Mobile number<input name="mobile" type="tel" maxlength="24" value="${esc(state.account?.phone || "")}" placeholder="Optional"></label><label>Shop address <span class="optional">Optional</span><input name="address" maxlength="160" placeholder="Area, city"></label><label>Preferred language<select name="language"><option value="hi">हिन्दी · Hindi</option><option value="mr">मराठी · Marathi</option><option value="en">English</option></select></label><button class="btn primary auth-submit">Open my dashboard</button><button type="button" class="text-button skip-onboarding" id="skipOnboarding">Skip optional details</button></form></section></main>`;
    const form = $("#onboardingForm");
    $("#skipOnboarding").onclick = () => { form.elements.shopType.value = ""; form.elements.mobile.value = state.account?.phone || ""; form.elements.address.value = ""; form.requestSubmit(); };
    form.onsubmit = async (e) => { e.preventDefault(); try { await api("/api/onboarding", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form))) }); $("#authRoot").innerHTML = ""; $("#appShell").hidden = false; await refresh(); } catch (err) { renderOnboardingError(err.message); } };
  }
  function renderOnboardingError(message) { const n = document.createElement("div"); n.className = "auth-message"; n.textContent = message; $("#onboardingForm").prepend(n); }
  async function startApp() {
    try {
      const session = await api("/api/auth/session"); state.account = session.account;
      if (!session.onboardingComplete) return renderOnboarding(session.shop);
      $("#authRoot").innerHTML = ""; $("#appShell").hidden = false; await refresh();
    } catch { renderAuth("login"); }
  }
  async function logout() {
    try { await api("/api/auth/logout", { method: "POST" }); }
    finally { state.db = null; state.account = null; state.page = "dashboard"; renderAuth("login", "You have been logged out."); }
  }
  const todayTx = () =>
    state.db.transactions.filter(
      (t) => new Date(t.createdAt).toDateString() === new Date().toDateString(),
    );
  const sum = (list, pred) =>
    list.filter(pred).reduce((a, t) => a + t.amount, 0);
  function heading(kicker, title, desc, actions = "") {
    return `<div class="page-heading"><div><div class="eyebrow">${kicker}</div><h1>${title}</h1><p>${desc}</p></div>${actions ? `<div class="heading-actions">${actions}</div>` : ""}</div>`;
  }
  function stat(label, value, icon, foot) {
    return `<div class="stat-card"><div class="stat-top"><span>${label}</span><span class="stat-icon">${icon}</span></div><div class="stat-value">${value}</div><div class="stat-foot">${foot}</div></div>`;
  }
  function txRows(list, limit = 6) {
    if (!list.length)
      return `<div class="empty-state"><b>No entries yet</b>Your recent khata activity will appear here.</div>`;
    return list
      .slice(0, limit)
      .map((t) => {
        const c = cust(t.customerId),
          credit = t.type === "credit";
        return `<div class="transaction-row"><div class="tx-icon ${credit ? "" : "repayment"}">${credit ? "↗" : "↙"}</div><div class="tx-main"><b>${esc(c?.name || "Deleted customer")}</b><small>${esc(t.description)} · ${dateTime(t.createdAt)}${t.method === "voice" ? " · Voice" : ""}</small></div><div class="tx-amount ${credit ? "credit" : "repayment"}">${credit ? "+" : "−"}${money(t.amount)}<small>${credit ? "Udhaar" : "Repaid"}</small></div></div>`;
      })
      .join("");
  }
  function pendingRows(limit = 5) {
    const rows = state.db.customers
      .map((c) => ({ c, b: balances()[c.id] || 0 }))
      .filter((x) => x.b > 0)
      .sort((a, b) => b.b - a.b)
      .slice(0, limit);
    if (!rows.length)
      return '<div class="empty-state">No pending balances. Lovely!</div>';
    return rows
      .map(
        ({ c, b }) =>
          `<div class="pending-row"><span class="pending-avatar">${idInitials(c.name)}</span><span class="pending-name">${esc(c.name)}<small>${c.phone ? esc(c.phone) : "No mobile number"}</small></span><b class="pending-value">${money(b)}</b></div>`,
      )
      .join("");
  }
  function activity(days = 7, source = state.db.transactions) {
    const rows = [];
    for (let offset = days - 1; offset >= 0; offset--) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const day = source.filter((t) => new Date(t.createdAt).toDateString() === d.toDateString());
      rows.push({ date: d, credit: sum(day, (t) => t.type === "credit"), repayment: sum(day, (t) => t.type === "repayment") });
    }
    return rows;
  }
  function activityChart(days = 7, source = state.db.transactions) {
    const rows = activity(days, source);
    if (!rows.some((r) => r.credit || r.repayment)) return `<div class="empty-state">Business activity will appear here after you record a credit or repayment.</div>`;
    const max = Math.max(1, ...rows.flatMap((r) => [r.credit, r.repayment]));
    return `<div class="activity-chart" role="img" aria-label="Credit given compared with repayments for the last ${days} days">${rows.map((r) => `<div class="chart-day"><div class="chart-bars"><span class="chart-bar credit-bar" style="height:${Math.max(r.credit ? 5 : 0, r.credit / max * 100)}%" title="Credit ${money(r.credit)}"></span><span class="chart-bar repayment-bar" style="height:${Math.max(r.repayment ? 5 : 0, r.repayment / max * 100)}%" title="Repayments ${money(r.repayment)}"></span></div><small>${r.date.toLocaleDateString("en-IN", { weekday: "short" })}</small></div>`).join("")}</div>`;
  }
  function recentTable(list) {
    if (!list.length) return `<div class="empty-state"><b>No transactions yet</b>Your credit and repayment history will appear here.</div>`;
    return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Customer</th><th>Transaction</th><th>Amount</th><th>Date</th><th>Status</th></tr></thead><tbody>${list.slice(0, 6).map((t) => { const c = cust(t.customerId); const reversed = state.db.audit.some((a) => a.originalId === t.id); return `<tr><td><span class="table-person"><span class="pending-avatar">${idInitials(c?.name)}</span>${esc(c?.name || "Customer")}</span></td><td><span class="type-label ${t.type}">${t.type === "credit" ? "Udhaar given" : "Payment received"}</span></td><td class="${t.type === "credit" ? "amount-neg" : "amount-pos"}">${t.type === "credit" ? "+" : "−"}${money(t.amount)}</td><td>${dateTime(t.createdAt)}</td><td><span class="badge ${reversed ? "badge-muted" : "badge-success"}">${reversed ? "Reversed" : "Recorded"}</span></td></tr>`; }).join("")}</tbody></table></div>`;
  }
  function dashboard() {
    const tx = todayTx(),
      credit = sum(tx, (t) => t.type === "credit"),
      repay = sum(tx, (t) => t.type === "repayment"),
      outstanding = Object.values(balances()).reduce((a, b) => a + b, 0);
    const week = activity();
    const owner = state.account?.name || state.db.shop.owner || "shopkeeper";
    const pageHeader = heading(new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" }).toUpperCase(), `Namaste, ${esc(owner)}!`, `Welcome to ${esc(state.db.shop.name)}. Your digital khata is ready.`);
    const stats = `<div class="stats-grid">${stat("Total Outstanding", money(outstanding), "₹", `Across ${state.db.customers.length} customers`)}${stat("Credit Given Today", money(credit), "↗", `${tx.filter((t) => t.type === "credit").length} entries today`)}${stat("Payments Received Today", money(repay), "↙", `${tx.filter((t) => t.type === "repayment").length} entries today`)}${stat("Total Customers", state.db.customers.length, "♙", `${state.db.customers.filter((c) => (balances()[c.id] || 0) > 0).length} with pending balances`)}</div>`;
    if (!state.db.customers.length) return `${pageHeader}${stats}<section class="first-customer-empty"><span class="empty-illustration">खाता</span><div class="eyebrow">A FRESH START</div><h2>No customers yet</h2><p>Add your first customer to start managing your khata. Your dashboard and business summary will fill with your own records.</p><div class="empty-actions"><button class="btn primary" data-action="customer">＋ Add Your First Customer</button><button class="btn" data-action="voice">Try a voice command</button></div><small>Your customer and transaction records are private to this account.</small></section>`;
    const hasWeeklyActivity = week.some((d) => d.credit || d.repayment);
    const weeklySummary = hasWeeklyActivity
      ? `<div class="chart-legend"><span><i class="legend-credit"></i>Credit given</span><span><i class="legend-payment"></i>Payments</span></div>${activityChart()}<div class="chart-totals"><span>Credit <b>${money(week.reduce((n, d) => n + d.credit, 0))}</b></span><span>Received <b>${money(week.reduce((n, d) => n + d.repayment, 0))}</b></span></div>`
      : `<div class="empty-state">Your business summary will appear once you start recording transactions.</div>`;
    return `${pageHeader}${stats}<section class="voice-feature"><div class="voice-feature-copy"><span class="eyebrow">YOUR VOICE · YOUR KHATA</span><h2>Your Khata, Just a Conversation Away</h2><p>Speak naturally. We’ll take care of your records.</p><div class="voice-language-pill"><span class="live-dot"></span>${state.db.shop.language === "hi" ? "हिन्दी" : state.db.shop.language === "mr" ? "मराठी" : "English"} · ${window.SpeechRecognition || window.webkitSpeechRecognition ? "Voice available" : "Manual command available"}</div></div><div class="waveform" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><button class="voice-cta" data-action="voice" aria-label="${tr("speak")}"><svg viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg><span>${tr("speak")}</span></button></section><section class="quick-strip"><button class="quick-action" data-action="customer"><span class="quick-icon">＋</span><b>${tr("addCustomer")}</b></button><button class="quick-action" data-action="transaction" data-type="credit"><span class="quick-icon">↗</span><b>${tr("giveCredit")}</b></button><button class="quick-action" data-action="transaction" data-type="repayment"><span class="quick-icon">↙</span><b>${tr("payment")}</b></button><button class="quick-action" data-page="khata"><span class="quick-icon">▤</span><b>${tr("viewKhata")}</b></button></section><div class="dashboard-grid dashboard-grid-wide"><section class="panel"><div class="panel-head"><div><h2>Recent transactions</h2><p>Latest activity across your customer khatas</p></div><button class="text-button" data-page="transactions">View all →</button></div>${recentTable(state.db.transactions)}</section><section class="panel"><div class="panel-head"><div><h2>Weekly business activity</h2><p>Credit given and payments received</p></div><span class="chart-period">Last 7 days</span></div>${weeklySummary}</section></div><section class="panel top-customers-panel"><div class="panel-head"><div><h2>Outstanding customers</h2><p>Customers with the highest pending balances</p></div><button class="text-button" data-page="customers">All customers →</button></div><div class="top-customer-grid">${pendingRows(5)}</div></section>`;
  }
  function customersPageLegacy() {
    const q = state.query.toLowerCase(),
      list = state.db.customers.filter((c) =>
        `${c.name} ${c.phone}`.toLowerCase().includes(q),
      );
    return `${heading("YOUR PEOPLE", "Customers", "Every customer and their running khata.", `<label class="searchbox"><span>⌕</span><input id="customerSearch" placeholder="Search by name or phone" value="${esc(state.query)}"></label><button class="btn primary" data-action="customer">＋ Add customer</button>`)}<section class="panel"><div class="panel-head"><div><h2>${list.length} customers</h2><p>Tap an entry to manage their profile</p></div></div>${
      list.length
        ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Customer</th><th>Mobile</th><th>Outstanding</th><th>Transactions</th><th>Actions</th></tr></thead><tbody>${list
            .map((c) => {
              const ct = state.db.transactions.filter(
                (t) => t.customerId === c.id,
              );
              return `<tr><td><span class="table-person"><span class="pending-avatar">${idInitials(c.name)}</span>${esc(c.name)}</span></td><td>${esc(c.phone || "—")}</td><td><b>${money(balances()[c.id] || 0)}</b></td><td>${ct.length} entries</td><td><div class="row-actions"><button class="btn small" data-action="profile" data-id="${c.id}">Khata</button><button class="btn small" data-action="edit-customer" data-id="${c.id}">Edit</button><button class="btn small danger" data-action="delete-customer" data-id="${c.id}">Delete</button></div></td></tr>`;
            })
            .join("")}</tbody></table></div>`
        : `<div class="empty-state"><b>No matching customers</b>Try another search, or add your first customer.</div>`
    }</section>`;
  }
  function khataPageLegacy() {
    let list = state.db.transactions;
    if (state.txFilter !== "all")
      list = list.filter((t) => t.type === state.txFilter);
    return `${heading("THE LEDGER", "Digital khata", "A clear, correct record of every rupee.", `<button class="btn" data-action="transaction" data-type="repayment">↙ Record repayment</button><button class="btn primary" data-action="transaction" data-type="credit">↗ Give udhaar</button>`)}<section class="panel"><div class="panel-head"><div><h2>All transactions</h2><p>${list.length} ledger entries · newest first</p></div><select class="btn" id="txFilter" aria-label="Filter transactions"><option value="all" ${state.txFilter === "all" ? "selected" : ""}>All entries</option><option value="credit" ${state.txFilter === "credit" ? "selected" : ""}>Udhaar given</option><option value="repayment" ${state.txFilter === "repayment" ? "selected" : ""}>Repayments</option></select></div>${
      list.length
        ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Customer</th><th>Details</th><th>Date & time</th><th>Entry method</th><th>Amount</th><th>Correction</th></tr></thead><tbody>${list
            .map((t) => {
              const c = cust(t.customerId),
                credit = t.type === "credit",
                reversed = state.db.audit.some((a) => a.originalId === t.id);
              return `<tr><td><span class="table-person"><span class="pending-avatar">${idInitials(c?.name)}</span>${esc(c?.name || "Deleted")}</span></td><td>${esc(t.description)}<br><small style="color:#879087">${credit ? "Credit given" : "Repayment received"}${t.reversalOf ? " · Reversal" : ""}</small></td><td>${dateTime(t.createdAt)}</td><td><span class="badge ${t.method === "voice" ? "voice" : ""}">${t.method === "voice" ? "Voice" : "Manual"}</span></td><td class="${credit ? "amount-neg" : "amount-pos"}">${credit ? "+" : "−"}${money(t.amount)}</td><td>${reversed ? '<span class="badge">Reversed</span>' : `<button class="btn small danger" data-action="reverse" data-id="${t.id}">Reverse</button>`}</td></tr>`;
            })
            .join("")}</tbody></table></div>`
        : `<div class="empty-state"><b>No transactions yet</b>Start by recording credit or a repayment.</div>`
    }</section>`;
  }
  function summaryPageLegacy() {
    const tx = todayTx(),
      credit = sum(tx, (t) => t.type === "credit"),
      repay = sum(tx, (t) => t.type === "repayment"),
      outstanding = Object.values(balances()).reduce((a, b) => a + b, 0),
      pending = state.db.customers.filter(
        (c) => (balances()[c.id] || 0) > 0,
      ).length;
    return `${heading("END OF DAY", "Today’s hisaab", "A simple snapshot of your business, for today.", `<button class="btn" onclick="window.print()">⤓ Print summary</button>`)}<div class="summary-hero"><div class="eyebrow">${new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div><h2>${money(credit - repay)}</h2><p>Net udhaar movement today · credit given less repayments</p></div><div class="summary-stats">${stat("Credit given today", money(credit), "↗", `${tx.filter((t) => t.type === "credit").length} transactions`)}${stat("Repayments received", money(repay), "↙", `${tx.filter((t) => t.type === "repayment").length} transactions`)}${stat("Entries recorded", tx.length, "▤", "Credit + repayment entries")}</div><div class="section-grid"><section class="panel"><div class="panel-head"><div><h2>Shop at a glance</h2><p>Your current running totals</p></div></div><div class="pending-list"><div class="pending-row"><span class="tx-icon">₹</span><span class="pending-name">Total outstanding<small>Across all customers</small></span><b class="pending-value">${money(outstanding)}</b></div><div class="pending-row"><span class="tx-icon">♙</span><span class="pending-name">Customers with balance<small>Pending khata</small></span><b class="pending-value">${pending}</b></div></div></section><section class="panel"><div class="panel-head"><div><h2>Today’s entries</h2><p>Recorded against customer khata</p></div></div><div class="transaction-list">${txRows(tx, 6)}</div></section></div>`;
  }
  function customerLastTransaction(id) {
    return state.db.transactions.filter((t) => t.customerId === id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0]?.createdAt || null;
  }
  function customersPage() {
    const q = state.query.toLowerCase();
    const list = [...state.db.customers].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })).filter((c) => `${c.name} ${c.phone}`.toLowerCase().includes(q));
    return `${heading("YOUR PEOPLE", "Customers", "A clear view of every customer khata.", `<button class="btn primary" data-action="customer">＋ ${tr("addCustomer")}</button>`)}<section class="panel"><div class="panel-head"><div><h2>${list.length} customers</h2><p>Search by name or mobile number</p></div><label class="searchbox"><span>⌕</span><input id="customerSearch" placeholder="Search customers" value="${esc(state.query)}"></label></div>${list.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Customer</th><th>Phone</th><th>Outstanding</th><th>Total credit</th><th>Total payments</th><th>Last transaction</th><th>Status</th><th></th></tr></thead><tbody>${list.map((c) => { const entries = state.db.transactions.filter((t) => t.customerId === c.id); const credit = sum(entries, (t) => t.type === "credit"); const repayment = sum(entries, (t) => t.type === "repayment"); const due = balances()[c.id] || 0; const last = customerLastTransaction(c.id); return `<tr><td><button class="person-link" data-action="profile" data-id="${c.id}"><span class="table-person"><span class="pending-avatar">${idInitials(c.name)}</span>${esc(c.name)}</span></button></td><td>${esc(c.phone || "—")}</td><td><b>${money(due)}</b></td><td>${money(credit)}</td><td>${money(repayment)}</td><td>${last ? dateOnly(last) : "—"}</td><td><span class="badge ${due > 0 ? "badge-pending" : "badge-success"}">${due > 0 ? "Pending" : "Clear"}</span></td><td><div class="row-actions"><button class="btn small" data-action="edit-customer" data-id="${c.id}">Edit</button><button class="btn small danger" data-action="delete-customer" data-id="${c.id}">Delete</button></div></td></tr>`; }).join("")}</tbody></table></div>` : `<div class="empty-state"><b>No matching customers</b>Add a customer or try another search.</div>`}</section>`;
  }
  function customerProfilePage() {
    const c = cust(state.customerId);
    if (!c) return `${heading("CUSTOMER KHATA", "Customer not found", "This customer may have been removed.", `<button class="btn" data-page="customers">← Customers</button>`)}`;
    const rows = state.db.transactions.filter((t) => t.customerId === c.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const credit = sum(rows, (t) => t.type === "credit"), repayment = sum(rows, (t) => t.type === "repayment");
    return `${heading("CUSTOMER KHATA", esc(c.name), `${esc(c.phone || "No mobile number")} · Customer since ${dateOnly(c.createdAt)}`, `<button class="btn" data-page="customers">← Customers</button><button class="btn" data-action="transaction" data-type="repayment" data-customer="${c.id}">${tr("payment")}</button><button class="btn primary" data-action="transaction" data-type="credit" data-customer="${c.id}">${tr("giveCredit")}</button>`)}<div class="summary-stats">${stat("Current outstanding", money(balances()[c.id] || 0), "₹", "Running customer balance")}${stat("Total credit", money(credit), "↗", "Udhaar given")}${stat("Total payments", money(repayment), "↙", "Payments received")}</div><section class="panel"><div class="panel-head"><div><h2>Complete transaction history</h2><p>${rows.length} entries · newest first</p></div></div>${transactionTable(rows)}</section>`;
  }
  function khataPage() {
    const selected = cust(state.customerId) || state.db.customers[0];
    if (!selected) return `${heading("THE LEDGER", "Digital Khata", "Add a customer to start keeping a khata.")}`;
    const rows = state.db.transactions.filter((t) => t.customerId === selected.id).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    let running = 0;
    const ledger = rows.map((t) => { running += t.type === "credit" ? t.amount : -t.amount; return { ...t, running }; });
    const displayed = [...ledger].reverse();
    return `${heading("THE LEDGER", "Digital Khata", "Choose a customer to see their running balance.", `<button class="btn" data-action="transaction" data-type="repayment" data-customer="${selected.id}">${tr("payment")}</button><button class="btn primary" data-action="transaction" data-type="credit" data-customer="${selected.id}">${tr("giveCredit")}</button>`)}<section class="panel khata-select-panel"><div class="field"><label for="khataCustomer">Customer</label><select id="khataCustomer">${state.db.customers.map((c) => `<option value="${c.id}" ${c.id === selected.id ? "selected" : ""}>${esc(c.name)} · ${money(balances()[c.id] || 0)} due</option>`).join("")}</select></div><div class="khata-balance"><span>Outstanding balance</span><b>${money(balances()[selected.id] || 0)}</b><button class="text-button" data-action="profile" data-id="${selected.id}">Customer details →</button></div></section><section class="panel"><div class="panel-head"><div><h2>${esc(selected.name)}’s ledger</h2><p>Running balance after every entry</p></div><span class="badge">${displayed.length} entries</span></div>${displayed.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Description</th><th>Credit</th><th>Payment</th><th>Running balance</th><th>Method</th><th></th></tr></thead><tbody>${displayed.map((t) => `<tr><td>${dateTime(t.createdAt)}</td><td>${esc(t.description)}</td><td class="amount-neg">${t.type === "credit" ? money(t.amount) : "—"}</td><td class="amount-pos">${t.type === "repayment" ? money(t.amount) : "—"}</td><td><b>${money(t.running)}</b></td><td><span class="badge ${t.method === "voice" ? "voice" : ""}">${t.method === "voice" ? "Voice" : "Manual"}</span></td><td><button class="btn small danger" data-action="reverse" data-id="${t.id}">Reverse</button></td></tr>`).join("")}</tbody></table></div>` : `<div class="empty-state"><b>No entries yet</b>Record credit or a payment for ${esc(selected.name)}.</div>`}</section>`;
  }
  function transactionTable(list) {
    if (!list.length) return `<div class="empty-state"><b>No transactions found</b>Adjust the filters or record a new entry.</div>`;
    return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Customer</th><th>Transaction</th><th>Amount</th><th>Date & time</th><th>Method</th><th>Status</th><th></th></tr></thead><tbody>${list.map((t) => { const c = cust(t.customerId); const reversed = state.db.audit.some((a) => a.originalId === t.id); return `<tr><td><button class="person-link" data-action="profile" data-id="${t.customerId}">${esc(c?.name || "Customer")}</button></td><td><span class="type-label ${t.type}">${t.type === "credit" ? "Udhaar given" : "Payment received"}</span><small class="table-subtitle">${esc(t.description)}</small></td><td class="${t.type === "credit" ? "amount-neg" : "amount-pos"}">${t.type === "credit" ? "+" : "−"}${money(t.amount)}</td><td>${dateTime(t.createdAt)}</td><td><span class="badge ${t.method === "voice" ? "voice" : ""}">${t.method === "voice" ? "Voice" : "Manual"}</span></td><td><span class="badge ${reversed ? "badge-muted" : "badge-success"}">${reversed ? "Reversed" : "Recorded"}</span></td><td>${reversed ? "" : `<button class="btn small danger" data-action="reverse" data-id="${t.id}">Reverse</button>`}</td></tr>`; }).join("")}</tbody></table></div>`;
  }
  function transactionsPage() {
    let list = [...state.db.transactions];
    if (state.txFilter !== "all") list = list.filter((t) => t.type === state.txFilter);
    if (state.txCustomer !== "all") list = list.filter((t) => t.customerId === state.txCustomer);
    if (state.txSearch) list = list.filter((t) => `${cust(t.customerId)?.name || ""} ${t.description}`.toLowerCase().includes(state.txSearch.toLowerCase()));
    if (state.txFrom) list = list.filter((t) => new Date(t.createdAt) >= new Date(state.txFrom + "T00:00:00"));
    if (state.txTo) list = list.filter((t) => new Date(t.createdAt) <= new Date(state.txTo + "T23:59:59"));
    list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const actions = `<button class="btn" data-action="transaction" data-type="repayment">↙ ${tr("payment")}</button><button class="btn primary" data-action="transaction" data-type="credit">↗ ${tr("giveCredit")}</button>`;
    return `${heading("THE LEDGER", "Transactions", "Every credit and payment, in one searchable history.", actions)}<section class="panel"><div class="filter-bar"><label class="searchbox"><span>⌕</span><input id="transactionSearch" placeholder="Search customer or description" value="${esc(state.txSearch)}"></label><select class="filter-select" id="transactionType"><option value="all">All types</option><option value="credit" ${state.txFilter === "credit" ? "selected" : ""}>Credit</option><option value="repayment" ${state.txFilter === "repayment" ? "selected" : ""}>Payment</option></select><select class="filter-select" id="transactionCustomer"><option value="all">All customers</option>${state.db.customers.map((c) => `<option value="${c.id}" ${state.txCustomer === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select><input class="date-filter" type="date" id="txFrom" aria-label="From date" value="${state.txFrom}"><input class="date-filter" type="date" id="txTo" aria-label="To date" value="${state.txTo}"></div><div class="panel-head"><div><h2>${list.length} transactions</h2><p>Filter by date, customer, type, or description</p></div></div>${transactionTable(list)}</section>`;
  }
  function reportsPage() {
    let list = [...state.db.transactions];
    if (state.reportFrom) list = list.filter((t) => new Date(t.createdAt) >= new Date(state.reportFrom + "T00:00:00"));
    if (state.reportTo) list = list.filter((t) => new Date(t.createdAt) <= new Date(state.reportTo + "T23:59:59"));
    const credit = sum(list, (t) => t.type === "credit"), repayments = sum(list, (t) => t.type === "repayment");
    const outstanding = Object.values(balances()).reduce((a, b) => a + b, 0);
    const monthRows = [];
    for (let offset = 5; offset >= 0; offset--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - offset); const monthTx = list.filter((t) => { const td = new Date(t.createdAt); return td.getMonth() === d.getMonth() && td.getFullYear() === d.getFullYear(); }); monthRows.push({ label: d.toLocaleDateString("en-IN", { month: "short" }), credit: sum(monthTx, (t) => t.type === "credit"), payment: sum(monthTx, (t) => t.type === "repayment") }); }
    const hasMonthlyActivity = monthRows.some((m) => m.credit || m.payment);
    const monthMax = Math.max(1, ...monthRows.flatMap((m) => [m.credit, m.payment]));
    const monthlyVisual = hasMonthlyActivity
      ? `<div class="chart-legend"><span><i class="legend-credit"></i>Credit given</span><span><i class="legend-payment"></i>Repayments</span></div><div class="monthly-chart">${monthRows.map((m) => `<div class="monthly-row"><span>${m.label}</span><div class="monthly-bars"><i class="monthly-credit" style="width:${m.credit / monthMax * 100}%"></i><i class="monthly-payment" style="width:${m.payment / monthMax * 100}%"></i></div><b>${money(m.credit)}</b></div>`).join("")}</div>`
      : `<div class="empty-state">No transactions in this period. Your business summary will appear once you record a credit or repayment.</div>`;
    const top = state.db.customers.map((c) => ({ c, due: balances()[c.id] || 0 })).filter((x) => x.due > 0).sort((a, b) => b.due - a.due).slice(0, 6);
    return `${heading("YOUR SHOP AT A GLANCE", "Reports", "A simple view of how credit and payments move through your shop.", `<button class="btn" onclick="window.print()">Print report</button>`)}<section class="panel report-filters"><label>From <input type="date" id="reportFrom" value="${state.reportFrom}"></label><label>To <input type="date" id="reportTo" value="${state.reportTo}"></label><span>${list.length} entries in this date range</span></section><div class="summary-stats">${stat("Credit given", money(credit), "↗", "In selected date range")}${stat("Payments received", money(repayments), "↙", "In selected date range")}${stat("Total outstanding", money(outstanding), "₹", "Current shop balance")}${stat("Transactions", list.length, "▤", "Credit + payment entries")}</div><div class="dashboard-grid dashboard-grid-wide"><section class="panel"><div class="panel-head"><div><h2>Monthly activity</h2><p>Credit versus repayments · last six months</p></div></div>${monthlyVisual}</section><section class="panel"><div class="panel-head"><div><h2>Top outstanding</h2><p>Customers with the highest balance</p></div></div><div class="pending-list">${top.map(({ c, due }) => `<button class="pending-row pending-button" data-action="profile" data-id="${c.id}"><span class="pending-avatar">${idInitials(c.name)}</span><span class="pending-name">${esc(c.name)}<small>${esc(c.phone || "Customer")}</small></span><b class="pending-value">${money(due)}</b></button>`).join("") || `<div class="empty-state">No pending balances</div>`}</div></section></div><section class="panel report-summary"><div class="panel-head"><div><h2>Daily hisaab</h2><p>${new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p></div></div><div class="daily-summary-grid"><div><span>Today’s credit</span><b>${money(sum(todayTx(), (t) => t.type === "credit"))}</b></div><div><span>Today’s payments</span><b>${money(sum(todayTx(), (t) => t.type === "repayment"))}</b></div><div><span>Customers with balance</span><b>${state.db.customers.filter((c) => (balances()[c.id] || 0) > 0).length}</b></div></div></section>`;
  }
  function settingsPage() {
    return `${heading("YOUR ACCOUNT", "Profile & settings", "Manage your shop identity, language and account.")}<div class="settings-layout"><section class="panel settings-form"><h2>Shop and profile</h2><p>These details are saved with your account.</p><form id="settingsForm"><div class="field"><label for="ownerName">Full name</label><input id="ownerName" name="name" required minlength="2" maxlength="80" value="${esc(state.account?.name || "")}"></div><div class="field"><label for="accountEmail">Email address</label><input id="accountEmail" value="${esc(state.account?.email || "")}" readonly></div><div class="field"><label for="accountPhone">Mobile number</label><input id="accountPhone" name="phone" maxlength="24" value="${esc(state.account?.phone || "")}"></div><div class="field"><label for="shopName">Shop name</label><input id="shopName" name="shopName" required minlength="2" maxlength="80" value="${esc(state.db.shop.name)}"></div><div class="field"><label for="shopAddress">Shop address</label><input id="shopAddress" name="address" maxlength="160" value="${esc(state.db.shop.address || "")}" placeholder="Optional"></div><div class="field"><label for="shopType">Shop type</label><input id="shopType" name="type" maxlength="80" value="${esc(state.db.shop.type || "")}" placeholder="Optional"></div><div class="field"><label for="language">Preferred language</label><select id="language" name="language"><option value="hi" ${state.db.shop.language === "hi" ? "selected" : ""}>हिन्दी · Hindi</option><option value="mr" ${state.db.shop.language === "mr" ? "selected" : ""}>मराठी · Marathi</option><option value="en" ${state.db.shop.language === "en" ? "selected" : ""}>English</option></select></div><button class="btn primary">Save profile</button></form></section><section class="panel settings-form"><h2>Account access</h2><p>Signed in as <b>${esc(state.account?.email || "")}</b></p><div class="settings-note"><b>Local prototype authentication.</b> Passwords are stored as salted hashes. This setup does not include email recovery or production-grade account security.</div><div style="height:14px"></div><button class="btn" data-action="logout">Log out</button></section><section class="panel settings-form"><h2>Voice and privacy</h2><p>Your digital khata stays scoped to this account on this server.</p><div class="settings-note">Browser speech recognition is used only when available. The browser may process speech according to its own service and privacy terms. UdhaarSaathi does not save audio. Every interpreted transaction still requires your confirmation.</div></section></div>`;
  }
  function notificationStatus(status) {
    return ({ pending: "Accepted · delivery pending", failed: "Failed", prepared: "WhatsApp link prepared · not sent", preview: "SMS preview · not sent", sent: "Sent" })[status] || status;
  }
  function notificationHistoryRows(customerId = "") {
    const rows = (state.db.notifications || []).filter((n) => !customerId || n.customerId === customerId).slice(0, 40);
    if (!rows.length) return `<div class="empty-state">No notification attempts yet. Preview and confirm a message to begin a history.</div>`;
    return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Customer</th><th>Channel</th><th>Type</th><th>Status</th><th>Date</th><th></th></tr></thead><tbody>${rows.map((n) => { const c = cust(n.customerId); const statusClass = n.status === "failed" || ["prepared", "preview"].includes(n.status) ? "badge-muted" : n.status === "pending" ? "badge-pending" : "badge-success"; return `<tr><td>${esc(c?.name || "Customer")}</td><td>${esc(n.channel === "whatsapp" ? "WhatsApp" : "SMS")}</td><td>${esc(n.kind)}</td><td><span class="badge ${statusClass}">${esc(notificationStatus(n.status))}</span>${n.error ? `<small class="table-subtitle">${esc(n.error)}</small>` : ""}</td><td>${dateTime(n.createdAt)}</td><td>${n.status === "failed" ? `<button class="btn small" data-action="retry-notification" data-id="${n.id}">Review retry</button>` : n.status === "prepared" && n.shareUrl ? `<button class="btn small" data-action="open-whatsapp" data-id="${n.id}">Open WhatsApp</button>` : ""}</td></tr>`; }).join("")}</tbody></table></div>`;
  }
  function remindersPage() {
    const due = state.db.customers.map((c) => ({ c, balance: balances()[c.id] || 0, last: (state.db.notifications || []).find((n) => n.customerId === c.id && n.kind === "reminder") })).filter((x) => x.balance > 0).sort((a, b) => b.balance - a.balance);
    const preferences = state.db.reminderPreferences || { enabled: false, cadence: "manual" };
    const rows = due.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Select</th><th>Customer</th><th>Mobile</th><th>Outstanding</th><th>Last reminder</th><th>Eligibility</th><th></th></tr></thead><tbody>${due.map(({ c, balance, last }) => { const eligible = !!c.phone && !!c.phoneVerified && !!c.notificationConsent && !!preferences.enabled; const why = !c.phone ? "Add a mobile number" : !c.phoneVerified ? "Number not checked" : !c.notificationConsent ? "Consent not recorded" : !preferences.enabled ? "Enable reminder workflow" : "Consent + number checked"; return `<tr><td><input type="checkbox" class="reminder-select" value="${c.id}" ${eligible ? "" : "disabled"} aria-label="Select ${esc(c.name)}"></td><td><button class="person-link" data-action="profile" data-id="${c.id}">${esc(c.name)}</button></td><td>${esc(c.phone || "—")}</td><td><b>${money(balance)}</b></td><td>${last ? dateTime(last.createdAt) : "Never"}</td><td><span class="badge ${eligible ? "badge-success" : "badge-muted"}">${why}</span></td><td>${eligible ? `<button class="btn small primary" data-action="remind" data-id="${c.id}">Review reminder</button>` : `<button class="btn small" data-action="edit-customer" data-id="${c.id}">Update customer</button>`}</td></tr>`; }).join("")}</tbody></table></div>` : `<div class="empty-state">No customers currently have an outstanding balance.</div>`;
    return `${heading("CUSTOMER CARE", "Reminders", "Review outstanding balances and prepare a message only when you choose to.", `<button class="btn primary" id="reviewSelectedReminders">Review selected</button>`)}<section class="panel reminder-preferences"><div><h2>Reminder preferences</h2><p>Cadence is a manual planning preference. It never schedules or sends messages automatically.</p></div><label class="preference-toggle"><input id="remindersEnabled" type="checkbox" ${preferences.enabled ? "checked" : ""}> Enable reminder workflow</label><label>Suggested cadence <select id="reminderCadence"><option value="manual" ${preferences.cadence === "manual" ? "selected" : ""}>Manual only</option><option value="weekly" ${preferences.cadence === "weekly" ? "selected" : ""}>Weekly review</option><option value="monthly" ${preferences.cadence === "monthly" ? "selected" : ""}>Monthly review</option></select></label></section><section class="panel"><div class="panel-head"><div><h2>Customers with balances</h2><p>Only customers with recorded consent and a checked number can receive a notification.</p></div><span>${due.length} customers</span></div>${rows}</section><section class="panel"><div class="panel-head"><div><h2>Notification history</h2><p>Provider acceptance is not proof of delivery.</p></div></div>${notificationHistoryRows()}</section>`;
  }
  async function openNotificationPreview(customerId, kind = "reminder", transactionId = "", retryId = "") {
    try {
      const context = await api("/api/notifications/preview", { method: "POST", body: JSON.stringify({ customerId, kind, transactionId }) });
      const retryItem = retryId ? (state.db.notifications || []).find((n) => n.id === retryId) : null;
      const allowed = context.eligible;
      const waConfigured = context.providers.whatsapp;
      const smsConfigured = context.providers.sms;
      const blockReason = !context.customer.phone ? "Add a mobile number" : !context.customer.phoneVerified ? "Check the mobile number with the customer" : !context.customer.notificationConsent ? "Record the customer’s notification consent" : !context.reminderEnabled && kind === "reminder" ? "Enable the reminder workflow in Reminders" : "";
      const waButton = !retryItem || retryItem.channel === "whatsapp" ? `<button class="btn primary" id="prepareWhatsApp">${waConfigured ? "Send WhatsApp template" : "Review in WhatsApp"}</button>` : "";
      const smsButton = !retryItem || retryItem.channel === "sms" ? `<button class="btn" id="prepareSms">${smsConfigured ? "Send SMS" : "Preview SMS"}</button>` : "";
      modal(`<button class="close-modal" aria-label="Close">×</button><div class="eyebrow">MESSAGE REVIEW</div><h2>${kind === "reminder" ? "Review payment reminder" : "Review transaction update"}</h2><p>To ${esc(context.customer.name)} · ${esc(context.customer.phone || "No mobile number")}</p>${waConfigured ? `<pre class="notification-preview">${esc(context.message)}</pre>` : `<label class="field"><span>Message · edit before opening WhatsApp</span><textarea id="notificationMessage" rows="7" maxlength="2000">${esc(context.message)}</textarea></label>`}${allowed ? `<div class="settings-note">Consent and number check are recorded. ${waConfigured ? "The approved WhatsApp template will be submitted to the configured provider." : "WhatsApp API is not configured. This opens a draft only; review the recipient and tap Send in WhatsApp."} SMS: ${smsConfigured ? "configured" : "preview only"}.</div>` : `<div class="auth-message">${blockReason} before preparing this notification.</div>`}<div class="modal-actions" id="notificationActions"><button type="button" class="btn" data-close>Cancel</button>${allowed ? `${smsButton}${waButton}` : ""}</div>`, "notification-modal");
      const send = async (channel) => {
        const fallback = channel === "whatsapp" && !waConfigured;
        const popup = fallback ? window.open("about:blank", "_blank") : null;
        const btn = channel === "whatsapp" ? $("#prepareWhatsApp") : $("#prepareSms");
        if (btn) { btn.disabled = true; btn.textContent = "Preparing…"; }
        try {
          const result = retryId
            ? await api(`/api/notifications/${retryId}/retry`, { method: "POST", body: JSON.stringify({ authorized: true, requestId: crypto.randomUUID() }) })
            : await api("/api/notifications/send", { method: "POST", body: JSON.stringify({ authorized: true, customerId, kind, transactionId, channel, message: channel === "whatsapp" && !waConfigured ? $("#notificationMessage")?.value : undefined, requestId: crypto.randomUUID() }) });
          if (result.shareUrl && popup) popup.location = result.shareUrl;
          else if (popup) popup.close();
          await refresh();
          if (result.shareUrl && !popup) {
            const actions = $("#notificationActions");
            if (actions) actions.innerHTML = `<button type="button" class="btn" data-close>Cancel</button><a class="btn primary" href="${esc(result.shareUrl)}" target="_blank" rel="noopener">Open WhatsApp</a>`;
            toast("Draft prepared, but the browser blocked the new tab. Use Open WhatsApp, then tap Send.", "error");
            return;
          }
          closeModal();
          if (result.status === "failed") toast(`Message failed: ${result.error}`, "error");
          else if (result.status === "pending") toast("Provider accepted the request. Delivery is still pending.");
          else if (result.status === "prepared") toast("WhatsApp draft opened. Review the recipient and tap Send in WhatsApp.");
          else toast("SMS preview recorded. No SMS was sent.");
          if (state.page === "reminders") render();
        } catch (error) {
          if (popup) popup.close();
          if (btn) { btn.disabled = false; btn.textContent = channel === "whatsapp" ? (waConfigured ? "Send WhatsApp template" : "Review in WhatsApp") : (smsConfigured ? "Send SMS" : "Preview SMS"); }
          errorInModal(error.message);
        }
      };
      if (allowed) { if ($("#prepareWhatsApp")) $("#prepareWhatsApp").onclick = () => send("whatsapp"); if ($("#prepareSms")) $("#prepareSms").onclick = () => send("sms"); }
    } catch (error) { toast(error.message, "error"); }
  }
  async function reviewSelectedReminders() {
    const selected = $$(".reminder-select:checked").map((el) => el.value);
    if (!selected.length) return toast("Select at least one eligible customer.", "error");
    const customers = selected.map(cust).filter(Boolean);
    modal(`<button class="close-modal" aria-label="Close">×</button><div class="eyebrow">BATCH REVIEW</div><h2>Review ${customers.length} reminders</h2><p>Each customer has consented and their number has been checked. The confirmed action will prepare one WhatsApp message per customer.</p><div class="pending-list">${customers.map((c) => `<div class="pending-row"><span class="pending-name">${esc(c.name)}</span><b>${money(balances()[c.id] || 0)}</b></div>`).join("")}</div><div class="modal-actions"><button class="btn" data-close>Cancel</button><button class="btn primary" id="confirmBatchReminders">Prepare selected reminders</button></div>`);
    $("#confirmBatchReminders").onclick = async () => {
      const button = $("#confirmBatchReminders"); button.disabled = true; button.textContent = "Preparing…";
      const results = [];
      for (const c of customers) {
        try { results.push(await api("/api/notifications/send", { method: "POST", body: JSON.stringify({ authorized: true, customerId: c.id, kind: "reminder", channel: "whatsapp", requestId: crypto.randomUUID() }) })); }
        catch (e) { results.push({ status: "failed", error: e.message }); }
      }
      closeModal(); await refresh(); render();
      const accepted = results.filter((r) => ["pending", "prepared"].includes(r.status)).length;
      toast(`${accepted} of ${results.length} reminders accepted or prepared. Check notification history for exact statuses.`);
    };
  }
  function render() {
    if (!state.db) return;
    const pages = {
      dashboard,
      customers: customersPage,
      khata: khataPage,
      transactions: transactionsPage,
      reports: reportsPage,
      reminders: remindersPage,
      settings: settingsPage,
      "customer-profile": customerProfilePage,
    };
    const names = {
      dashboard: tr("dashboard"),
      customers: tr("customers"),
      khata: tr("khata"),
      transactions: tr("transactions"),
      reports: tr("reports"),
      reminders: "Reminders",
      settings: tr("settings"),
      "customer-profile": cust(state.customerId)?.name || tr("customers"),
    };
    $("#content").innerHTML = (pages[state.page] || dashboard)();
    $("#pageName").textContent = names[state.page];
    $("#topLanguage").value = state.db.shop.language || "en";
    $("#globalSearch").placeholder = tr("search");
    $$('[data-i18n]').forEach((el) => { el.textContent = tr(el.dataset.i18n); });
    $$(".nav-item[data-page]").forEach((b) => {
      const active = b.dataset.page === (state.page === "customer-profile" ? "customers" : state.page);
      b.classList.toggle("active", active);
      if (active) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
  }
  function navigate(page) {
    if (
      !["dashboard", "customers", "khata", "transactions", "reports", "reminders", "settings", "customer-profile"].includes(page)
    )
      return;
    state.page = page;
    if (page !== "customers") state.query = "";
    $("#sidebar").classList.remove("open");
    render();
    window.scrollTo(0, 0);
  }
  function modal(html, cls = "") {
    const root = $("#modalRoot");
    root.innerHTML = `<div class="modal-backdrop"><section class="modal ${cls}" role="dialog" aria-modal="true">${html}</section></div>`;
    root.querySelector(".modal-backdrop").addEventListener("click", (e) => {
      if (e.target.classList.contains("modal-backdrop")) closeModal();
    });
    root.querySelector(".close-modal")?.addEventListener("click", closeModal);
    root.querySelector("input:not([type=hidden]),select,textarea")?.focus();
  }
  function closeModal() {
    const recognition = state.recognition;
    state.recognition = null;
    state.voicePending = null;
    if (recognition) { try { recognition.abort(); } catch { try { recognition.stop(); } catch {} } }
    state.voiceListening = false;
    $("#modalRoot").innerHTML = "";
  }
  function errorInModal(msg) {
    let el = $("#modalError");
    if (!el) {
      el = document.createElement("div");
      el.id = "modalError";
      el.className = "form-error";
      document.querySelector(".modal-actions")?.before(el);
    }
    el.textContent = msg;
  }
  function customerForm(c, preset = {}) {
    const edit = !!c;
    modal(
      `<button class="close-modal" aria-label="Close">×</button><h2>${edit ? "Edit customer" : "Add a customer"}</h2><p>${edit ? "Update their details. Their ledger history stays intact." : "Add someone new to your neighbourhood khata."}</p><form id="customerForm"><div class="field"><label for="customerName">Full name</label><input id="customerName" name="name" required minlength="2" maxlength="80" placeholder="Enter customer name" value="${esc(c?.name || preset.name || "")}"></div><div class="field"><label for="customerPhone">Mobile number <span class="optional">(optional · India +91)</span></label><input id="customerPhone" name="phone" type="tel" inputmode="tel" maxlength="18" placeholder="+91 98765 43210" value="${esc(c?.phone || preset.phone || "")}"></div><div class="field"><label for="customerAddress">Address <span class="optional">(optional)</span></label><input id="customerAddress" name="address" maxlength="160" placeholder="Area or landmark" value="${esc(c?.address || "")}"></div>${edit ? "" : `<div class="field"><label for="openingBalance">Opening balance <span class="optional">(optional)</span></label><input id="openingBalance" name="openingBalance" type="number" min="0" max="10000000" step="0.01" placeholder="0.00"></div>`}<div class="field"><label for="customerNotes">Notes <span class="optional">(optional)</span></label><textarea id="customerNotes" name="notes" maxlength="500" rows="2" placeholder="Useful details for your shop">${esc(c?.notes || "")}</textarea></div><div class="settings-note customer-consent"><label><input type="checkbox" name="notificationConsent" ${c?.notificationConsent ? "checked" : ""}> Customer has agreed to receive transaction updates and reminders.</label><label><input type="checkbox" name="phoneVerified" ${c?.phoneVerified ? "checked" : ""}> I have checked this mobile number with the customer.</label><small>Both boxes are required before any notification can be prepared or sent. No message is sent automatically.</small></div><div class="modal-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">${edit ? "Save changes" : "Add customer"}</button></div></form>`,
      "",
    );
    $("#customerForm").onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const payload = { name: f.get("name"), phone: f.get("phone"), address: f.get("address"), notes: f.get("notes"), openingBalance: f.get("openingBalance"), notificationConsent: f.get("notificationConsent") === "on", phoneVerified: f.get("phoneVerified") === "on" };
      const openingBalance = Number(payload.openingBalance || 0);
      if (!edit && openingBalance > 0) {
        modal(`<button class="close-modal" aria-label="Close">×</button><div class="eyebrow">PLEASE CONFIRM</div><h2>Save customer and opening balance?</h2><p>This will create an opening credit entry for ${esc(payload.name)}.</p><div class="recognized-card"><b>${esc(payload.name)}</b><p>Opening balance: ${money(openingBalance)}</p></div><div class="modal-actions"><button type="button" class="btn" data-close>Go back</button><button class="btn primary" id="confirmOpeningBalance">Confirm & save</button></div>`);
        $("#confirmOpeningBalance").onclick = () => persistCustomerForm(edit, c, payload);
        return;
      }
      persistCustomerForm(edit, c, payload);
    };
  }
  async function persistCustomerForm(edit, customer, payload) {
      try {
        payload.name = String(payload.name || "").trim().replace(/\s+/g, " ");
        await api(edit ? `/api/customers/${customer.id}` : "/api/customers", {
          method: edit ? "PUT" : "POST",
          body: JSON.stringify(payload),
        });
        closeModal();
        await refresh();
        if (edit) render();
        else { state.query = ""; navigate("customers"); }
        toast(edit ? "Customer updated." : `${payload.name} added to Customers.`);
      } catch (err) {
        errorInModal(err.message);
      }
  }
  function transactionForm(type = "credit", preset = {}) {
    if (!state.db.customers.length) {
      toast("Add a customer before recording a transaction.", "error");
      customerForm();
      return;
    }
    const isCredit = type === "credit";
    modal(
      `<button class="close-modal" aria-label="Close">×</button><h2>${isCredit ? "Give udhaar" : "Record repayment"}</h2><p>This entry will update the customer’s running balance immediately.</p><form id="transactionForm"><div class="field"><label for="txCustomer">Customer</label><select id="txCustomer" name="customerId" required><option value="">Choose a customer</option>${state.db.customers.map((c) => `<option value="${c.id}" ${preset.customerId === c.id ? "selected" : ""}>${esc(c.name)} · ${money(balances()[c.id] || 0)} due</option>`).join("")}</select></div><div class="field"><label for="txAmount">Amount (₹)</label><input id="txAmount" name="amount" type="number" min="0.01" max="10000000" step="0.01" required placeholder="0.00" value="${esc(preset.amount || "")}"></div><div class="field"><label for="txDescription">Description</label><input id="txDescription" name="description" maxlength="160" placeholder="${isCredit ? "e.g. Groceries and essentials" : "e.g. Cash received"}" value="${esc(preset.description || "")}"></div><div class="modal-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Review & confirm</button></div></form>`,
      "",
    );
    $("#transactionForm").onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget),
        customer = cust(f.get("customerId")),
        amount = Number(f.get("amount"));
      if (!customer || !Number.isFinite(amount) || amount <= 0)
        return errorInModal("Choose a customer and enter a positive amount.");
      if (type === "repayment" && amount > (balances()[customer.id] || 0))
        return errorInModal(
          `That is more than ${customer.name} owes (${money(balances()[customer.id] || 0)}).`,
        );
      const details = {
        customerId: customer.id,
        amount,
        type,
        description: f.get("description"),
        method: preset.method || "manual",
      };
      confirmTransaction(details);
    };
  }
  function confirmTransaction(t) {
    t = { ...t, requestId: t.requestId || crypto.randomUUID() };
    const c = cust(t.customerId),
      credit = t.type === "credit";
    modal(
      `<button class="close-modal" aria-label="Close">×</button><div class="eyebrow">PLEASE CONFIRM</div><h2>Is this right?</h2><p>Check the details before adding this to the khata.</p><div class="recognized-card"><b>${esc(c?.name)} · ${credit ? "Udhaar given" : "Repayment received"}</b><p>${money(t.amount)} · ${esc(t.description || (credit ? "Credit given" : "Repayment received"))}</p><p>Entry method: ${t.method === "voice" ? "Voice" : "Manual"}</p></div>${c ? `<label class="notification-opt-in"><input id="notifyAfterSave" type="checkbox" ${c.notificationConsent && c.phoneVerified && c.phone ? "" : "disabled"}> Preview a customer notification after saving</label>${c.notificationConsent && c.phoneVerified && c.phone ? "" : `<small class="table-subtitle">Add and check a mobile number, and record the customer’s consent, to enable notifications.</small>`}` : ""}<div class="modal-actions"><button type="button" class="btn" id="backTx">Go back</button><button class="btn primary" id="saveTx">Confirm & save</button></div>`,
    );
    $("#saveTx").onclick = async () => {
      const button = $("#saveTx");
      const notifyAfterSave = $("#notifyAfterSave")?.checked || false;
      button.disabled = true;
      button.textContent = "Saving…";
      try {
        const savedTransaction = await api("/api/transactions", {
          method: "POST",
          body: JSON.stringify(t),
        });
        closeModal();
        await refresh();
        toast(`${credit ? "Udhaar" : "Repayment"} saved for ${c?.name}.`);
        if (notifyAfterSave) await openNotificationPreview(c.id, t.type, savedTransaction.id);
        if (t.voiceReply && "speechSynthesis" in window)
          speechSynthesis.speak(new SpeechSynthesisUtterance(t.voiceReply));
      } catch (e) {
        button.disabled = false;
        button.textContent = "Confirm & save";
        errorInModal(e.message);
      }
    };
    $("#backTx").onclick = () => transactionForm(t.type, t);
  }
  function deleteCustomer(id) {
    const c = cust(id);
    if (!c) return;
    modal(
      `<button class="close-modal" aria-label="Close">×</button><h2>Delete ${esc(c.name)}?</h2><p>Customers with ledger entries cannot be deleted so the audit trail stays intact. You can edit the name or phone number instead.</p><div class="modal-actions"><button class="btn" data-close>Keep customer</button><button class="btn danger" id="confirmDelete">Delete customer</button></div>`,
    );
    $("#confirmDelete").onclick = async () => {
      try {
        await api(`/api/customers/${id}`, { method: "DELETE" });
        closeModal();
        await refresh();
        toast("Customer deleted.");
      } catch (e) {
        errorInModal(e.message);
      }
    };
  }
  function customerProfile(id) {
    if (!cust(id)) return;
    state.customerId = id;
    navigate("customer-profile");
  }
  function reverseTx(id) {
    const tx = state.db.transactions.find((t) => t.id === id);
    if (!tx) return;
    const c = cust(tx.customerId);
    modal(
      `<button class="close-modal" aria-label="Close">×</button><div class="eyebrow">AUDIT TRAIL</div><h2>Reverse this entry?</h2><p>This adds an equal and opposite transaction. The original record stays in the ledger and will be marked as reversed.</p><div class="recognized-card"><b>${esc(c?.name)} · ${tx.type === "credit" ? "Udhaar given" : "Repayment received"}</b><p>${money(tx.amount)} · ${dateTime(tx.createdAt)}</p></div><div class="modal-actions"><button class="btn" data-close>Keep entry</button><button class="btn danger" id="confirmReverse">Reverse entry</button></div>`,
    );
    $("#confirmReverse").onclick = async () => {
      try {
        await api(`/api/transactions/${id}/reverse`, { method: "POST" });
        closeModal();
        await refresh();
        toast("Entry reversed. Both records remain in the audit trail.");
      } catch (e) {
        errorInModal(e.message);
      }
    };
  }
  function langTag() {
    return (
      { hi: "hi-IN", mr: "mr-IN", en: "en-IN" }[state.voiceLanguage || state.db.shop.language] ||
      "hi-IN"
    );
  }
  function speak(text) {
    if (!("speechSynthesis" in window)) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = langTag();
    speechSynthesis.speak(utterance);
  }
  function voiceModalEnhanced() {
    state.voiceText = "";
    state.voiceCommand = null;
    state.voiceMessages = [];
    state.voiceLanguage = state.db.shop.language || "hi";
    const supported = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    const language = state.db.shop.language === "hi" ? "Hindi" : state.db.shop.language === "mr" ? "Marathi" : "English";
    const unsupportedMessage = "Voice recognition is not supported in this browser. Please use Google Chrome or enter your command manually.";
    modal(`<button class="close-modal" aria-label="Close">×</button><div class="eyebrow">VOICE ASSISTANT · ${language.toUpperCase()}</div><h2>Your shop assistant</h2><label class="voice-language-select">Recognition language <select id="voiceLanguage"><option value="hi" ${state.voiceLanguage === "hi" ? "selected" : ""}>हिन्दी · Hindi</option><option value="mr" ${state.voiceLanguage === "mr" ? "selected" : ""}>मराठी · Marathi</option><option value="en" ${state.voiceLanguage === "en" ? "selected" : ""}>English</option></select></label><div class="voice-status" id="voiceStatus" data-state="idle" role="status" aria-live="polite">${supported ? "Ready · tap the microphone or type a command." : unsupportedMessage}</div><div class="voice-modal-wave" id="voiceWave" aria-hidden="true">${"<i></i>".repeat(21)}</div><button class="voice-mic" id="voiceMic" aria-label="Start listening" ${supported ? "" : "disabled"}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg></button><div class="voice-transcript" id="voiceTranscript">Recognized words will appear here.</div><div id="voiceConversation" class="voice-conversation" aria-live="polite"></div><div id="voiceRecognized"></div><div class="manual-command"><label for="manualCommand">Review recognized text or type a command</label><textarea id="manualCommand" rows="2" placeholder="Try: Ramesh ka balance kitna hai?"></textarea><button class="btn soft" id="interpretManual">Interpret command</button></div><div class="voice-hint"><b>Try:</b> “Ramesh ke khate mein 500 rupaye add karo” · “Ramesh ne 300 wapas kiye” · “Ramesh ka balance batao”<br>Recognized words stay editable. Transactions and messages always require a separate confirmation.</div><div class="modal-actions" style="justify-content:center"><button class="btn" id="manualVoice">Enter transaction manually</button></div>`, "voice-modal");
    $("#voiceMic").onclick = startListening;
    $("#voiceLanguage").onchange = (e) => { state.voiceLanguage = e.target.value; };
    $("#interpretManual").onclick = () => {
      const text = $("#manualCommand").value.trim();
      if (!text) { setVoiceStage("idle", "Type a command first."); return; }
      $("#voiceTranscript").textContent = text;
      const method = state.voiceText && text === state.voiceText ? "voice" : "manual";
      processVoice(text, method);
    };
    $("#manualVoice").onclick = () => { closeModal(); transactionForm("credit"); };
    if (!supported) $("#voiceMic").disabled = true;
  }
  const numberWords = {
    zero: 0,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    hundred: 100,
    thousand: 1000,
    lakh: 100000,
    ek: 1,
    do: 2,
    teen: 3,
    char: 4,
    paanch: 5,
    panch: 5,
    chhe: 6,
    che: 6,
    saat: 7,
    aath: 8,
    nau: 9,
    das: 10,
    sau: 100,
    hazaar: 1000,
    hazar: 1000,
    ekshae: 100,
    डेढ़: 1.5,
    don: 2,
    pach: 5,
    saha: 6,
    daha: 10,
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    sixty: 60,
    seventy: 70,
    eighty: 80,
    ninety: 90,
    एक: 1,
    दो: 2,
    तीन: 3,
    चार: 4,
    पांच: 5,
    पाँच: 5,
    छह: 6,
    सात: 7,
    आठ: 8,
    नौ: 9,
    दस: 10,
    बीस: 20,
    तीस: 30,
    चालीस: 40,
    पचास: 50,
    साठ: 60,
    सत्तर: 70,
    अस्सी: 80,
    नब्बे: 90,
    शंभर: 100,
    सौ: 100,
    हजार: 1000,
    हज़ार: 1000,
    लाख: 100000,
    वीस: 20,
    चाळीस: 40,
    पन्नास: 50,
    ऐंशी: 80,
    नव्वद: 90,
  };
  function parseAmount(s) {
    if (window.UdhaarVoiceParser) return window.UdhaarVoiceParser.parseAmount(s);
    s = s.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)));
    const n = s.match(/(?:₹|rs\.?\s*)?([\d,]+(?:\.\d+)?)/i);
    if (n) return Number(n[1].replace(/,/g, ""));
    const words =
      s
        .toLowerCase()
        .match(
          /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|lakh|ek|do|teen|char|paanch|panch|chhe|che|saat|aath|nau|das|sau|hazaar|hazar)\b/g,
        ) || [];
    words.push(...(s.match(/शून्य|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|दस|बीस|तीस|चालीस|पचास|साठ|सत्तर|अस्सी|नब्बे|सौ|हजार|हज़ार|लाख|शंभर|वीस|चाळीस|पन्नास|ऐंशी|नव्वद/g) || []));
    let total = 0,
      group = 0;
    for (const w of words) {
      const v = numberWords[w];
      if (v === 100) {
        group = (group || 1) * 100;
      } else if (v === 1000) {
        total += (group || 1) * 1000;
        group = 0;
      } else if (v === 100000) {
        total += (group || 1) * 100000;
        group = 0;
      } else group += v || 0;
    }
    return total + group || null;
  }
  function isAmountOnly(text) {
    if (window.UdhaarVoiceParser) return window.UdhaarVoiceParser.isAmountOnly(text);
    const allowed = new Set([...Object.keys(numberWords), "rs", "rupee", "rupees", "rupaye", "rupiya", "rupai", "रुपए", "रुपया", "रुपये", "रूपए", "रूपये", "only", "and"]);
    return text.toLowerCase().replace(/₹/g, " ").split(/\s+/).filter(Boolean).every((raw) => {
      const token = raw.replace(/[,.]/g, "").replace(/^rs\.?$/i, "rs");
      return /^\d+(?:\.\d+)?$/.test(token) || allowed.has(token);
    });
  }
  function interpret(text) {
    const financial = window.UdhaarVoiceParser?.interpret(text, state.db);
    if (financial) return financial;
    const s = text.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d))).toLowerCase().trim();
    const amount = parseAmount(s);
    const customers = state.db.customers;
    const matches = customers.filter((c) => s.includes(c.name.toLowerCase()) || c.name.toLowerCase().split(/\s+/).some((w) => w.length > 2 && s.includes(w)));
    const exact = matches.filter((c) => s.includes(c.name.toLowerCase()));
    const customer = exact.length === 1 ? exact[0] : exact.length > 1 ? null : matches.length === 1 ? matches[0] : null;
    if (matches.length > 1 && !customer) return { type: "ambiguous", customers: matches };
    if (/\b(available commands|help|what can you do|commands)\b|उपलब्ध कमांड/.test(s)) return { type: "help" };
    if (/\b(dashboard|home)\b|डैशबोर्ड/.test(s) && /\b(open|show|go|kholo|dikhao)\b|खोल|दिख/.test(s)) return { type: "navigate", page: "dashboard" };
    if (/\b(customer section|customers|customer list)\b|ग्राहक सूची/.test(s) && /\b(open|show|section|kholo|dikhao)\b|खोल|दिख/.test(s)) return { type: "navigate", page: "customers" };
    if (/\b(reports?|monthly report)\b|रिपोर्ट/.test(s) && /\b(open|show|kholo|dikhao|monthly)\b|खोल|दिख/.test(s)) return { type: "navigate", page: "reports" };
    if (/\bsettings\b|सेटिंग/.test(s) && /\b(open|kholo|dikhao)\b|खोल|दिख/.test(s)) return { type: "navigate", page: "settings" };
    if (/\b(reminders?|pending payments)\b|रिमाइंडर/.test(s) && /\b(open|show|list|kholo|dikhao)\b|खोल|दिख/.test(s)) return { type: "navigate", page: "reminders" };
    if (/\b(transactions?|ledger|history)\b|लेनदेन/.test(s) && /\b(open|show|kholo|dikhao)\b|खोल|दिख/.test(s) && !customer) return { type: "navigate", page: "transactions" };
    if (/\b(naya|new|add|create|jodo)\b|नया ग्राहक|नया ग्राहक जोड़/.test(s)) {
      const match = s.match(/\bnaya customer ([a-z]{2,}) naam/) || s.match(/\b(?:customer )?([a-z]{2,}) naam se add/) || s.match(/\badd customer ([a-z]{2,})/) || s.match(/नया ग्राहक ([\u0900-\u097f]{2,})/);
      return match ? { type: "new-customer", name: match[1][0].toUpperCase() + match[1].slice(1) } : { type: "new-customer-followup" };
    }
    if (/\b(pending payments|customers with pending|payment wale customers|outstanding customers)\b|बाकी भुगतान वाले ग्राहक/.test(s)) return { type: "pending-list" };
    if (/\b(most|highest|maximum|sabse zyada)\b/.test(s) && /\b(udhaar|outstanding|balance|due)\b/.test(s)) return { type: "top-balance" };
    if (/\b(how many|kitne|number of)\b/.test(s) && /\b(customer|payment|balance|pending)\b/.test(s)) return { type: "pending-count" };
    if (/\b(this month|is mahine|monthly credit|month mein)\b/.test(s) && /\b(udhaar|credit|given)\b/.test(s)) {
      const start = new Date(); start.setDate(1); start.setHours(0, 0, 0, 0);
      return { type: "summary", title: "Credit given this month", credit: sum(state.db.transactions.filter((t) => new Date(t.createdAt) >= start), (t) => t.type === "credit"), repayment: 0 };
    }
    if (/\b(today|aaj)\b/.test(s) && /\b(payment|payments|repayment|receive|received|jama)\b|भुगतान|जमा/.test(s)) return { type: "summary", title: "Payments received today", credit: 0, repayment: sum(todayTx(), (t) => t.type === "repayment") };
    if (/\b(aaj|today)\b|आज/.test(s) && /\b(hisaab|summary|total|poora)\b|हिसाब|कुल/.test(s)) {
      const rows = todayTx();
      return { type: "summary", title: "Today’s shop summary", credit: sum(rows, (t) => t.type === "credit"), repayment: sum(rows, (t) => t.type === "repayment") };
    }
    if (/\b(monthly report|monthly summary|this month report)\b|मासिक रिपोर्ट/.test(s)) return { type: "navigate", page: "reports" };
    const notificationIntent = /\b(remind|reminder|whatsapp|sms|message|notify|bhejo|bhej|send)\b|रिमाइंडर|संदेश|भेज/.test(s);
    if (notificationIntent && /\b(pending|outstanding|customers|list)\b|बाकी ग्राहक/.test(s) && !customer) return { type: "navigate", page: "reminders" };
    if (notificationIntent) return customer ? { type: "notification", customer, kind: /\b(received|payment received|confirmation)\b|मिल गया|जमा हुआ/.test(s) ? "repayment" : "reminder" } : { type: "notification-followup" };
    const transactionType = /\b(wapas|repay|repayment|repaid|returned|received|paid|payment|jama|bhar|chukaya)\b|परत|भरले|जमा|वापस|चुकाया|मिळाले/.test(s) ? "repayment" : /\b(udhaar|credit|diya|dila|dile|gave|give|khate|likh|loan)\b|लिख|दिया|उधार|दिलं|दिले|उधारी/.test(s) ? "credit" : null;
    if (/\b(reverse|undo)\b|वापस लो|रिवर्स/.test(s)) {
      if (!customer) return { type: "followup", field: "customer", intent: "reverse" };
      const last = state.db.transactions.filter((t) => t.customerId === customer.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
      return last ? { type: "reverse", customer, transaction: last } : { error: `${customer.name} has no transaction to reverse.` };
    }
    if (transactionType && /\b(reverse|undo|reverse karo)\b|वापस लो|रिवर्स/.test(s)) {
      if (!customer) return { type: "followup", field: "customer", intent: "reverse" };
      const last = state.db.transactions.filter((t) => t.customerId === customer.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
      return last ? { type: "reverse", customer, transaction: last } : { error: `${customer.name} has no transaction to reverse.` };
    }
    if (/\b(search|find|look for)\b|ढूंढ|खोज/.test(s)) return customer ? { type: "customer-search", customer } : { type: "followup", field: "customer", intent: "search" };
    if (/\b(mobile|phone number|number batao)\b|मोबाइल|फोन नंबर/.test(s)) return customer ? { type: "customer-phone", customer } : { type: "followup", field: "customer", intent: "phone" };
    if (/\b(details|detail|profile)\b|जानकारी|विवरण/.test(s)) return customer ? { type: "customer-details", customer } : { type: "followup", field: "customer", intent: "details" };
    if (/\b(transaction history|history dikhao|full history)\b|इतिहास|लेनदेन दिख/.test(s)) return customer ? { type: "customer-history", customer } : { type: "followup", field: "customer", intent: "history" };
    if (/\b(kitna|baaki|balance|hisaab|owe|owes)\b|कितना|बाकी|हिसाब|किती|उधारी/.test(s)) return customer ? { type: "query", customer, balance: balances()[customer.id] || 0 } : { type: "followup", field: "customer", intent: "balance" };
    if (transactionType) {
      if (!customer) return { type: "followup", field: "customer", intent: "transaction", transactionType, amount };
      if (!amount) return { type: "followup", field: "amount", customer, transactionType };
      return { type: "transaction", customer, amount, transactionType };
    }
    if (customer) return { type: "customer-details", customer };
    return { error: "I didn’t catch a clear command. Try a balance, transaction, reminder, customer, report or navigation request." };
  }
  function startListening() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setVoiceStage("idle", "Voice recognition is not supported in this browser. Please use Google Chrome or enter your command manually.");
      return;
    }
    if (state.recognition) {
      if (state.voiceListening) {
        setVoiceStage("listening", "Stopping speech recognition…");
        try { state.recognition.stop(); } catch {}
      }
      return;
    }
    const rec = new SR();
    state.recognition = rec;
    rec.lang = langTag();
    rec.interimResults = true;
    rec.continuous = false;
    setVoiceStage("listening", "Starting speech recognition…");
    rec.onstart = () => {
      if (state.recognition !== rec || !$("#voiceStatus")) return;
      state.voiceListening = true;
      setVoiceStage("listening", "Listening… speak your command now.");
      $("#voiceMic")?.classList.add("listening");
      $("#voiceMic")?.setAttribute("aria-label", "Stop listening");
      $("#voiceWave")?.classList.add("listening");
    };
    rec.onresult = (e) => {
      if (state.recognition !== rec || !$("#voiceStatus")) return;
      let final = "";
      let interim = "";
      for (let i = 0; i < e.results.length; i++) {
        const part = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += part;
        else interim += part;
      }
      const preview = (final || interim).trim();
      $("#voiceTranscript").textContent = preview || "Listening…";
      if (final.trim()) {
        state.voiceText = final.trim();
        $("#manualCommand").value = state.voiceText;
        setVoiceStage("idle", "Speech recognized. Review or edit the text, then choose Interpret command.");
      }
    };
    rec.onerror = (e) => {
      if (state.recognition !== rec || !$("#voiceStatus")) return;
      state.voiceListening = false;
      const message = e.error === "not-allowed" || e.error === "service-not-allowed"
        ? "Microphone permission was denied. Allow microphone access for this site in browser settings, or enter your command manually."
        : e.error === "audio-capture"
          ? "No microphone is available. Connect or enable a microphone, or enter your command manually."
        : e.error === "aborted"
          ? "Listening stopped. Tap the mic to try again, or enter a command below."
        : e.error === "network"
          ? "The browser’s speech service could not connect. Check your internet connection, or type the command below."
          : e.error === "no-speech"
            ? "Speech was not recognized. Try again in a quiet place, or enter your command manually."
            : `Voice recognition could not continue (${e.error}). You can retry or enter a command below.`;
      setVoiceStage("idle", message);
      $("#voiceMic")?.classList.remove("listening");
      $("#voiceWave")?.classList.remove("listening");
    };
    rec.onend = () => {
      if (state.recognition !== rec) return;
      state.voiceListening = false;
      $("#voiceMic")?.classList.remove("listening");
      $("#voiceWave")?.classList.remove("listening");
      $("#voiceMic")?.setAttribute("aria-label", "Start listening");
      const status = $("#voiceStatus")?.textContent || "";
      if (/^(Starting speech recognition|Listening…|Stopping speech recognition)/.test(status)) {
        setVoiceStage("idle", state.voiceText
          ? "Speech recognized. Review or edit the text, then choose Interpret command."
          : "No speech was recognized. Tap the mic to try again, or enter your command manually.");
      }
      state.recognition = null;
    };
    try {
      rec.start();
    } catch (e) {
      state.recognition = null;
      state.voiceListening = false;
      const reason = e?.name === "NotAllowedError" ? "Microphone permission was denied. Allow microphone access for this site or enter your command manually."
        : e?.name === "NotFoundError" || e?.name === "NotReadableError" ? "No microphone is available or it is being used by another app. Connect or enable a microphone, or enter your command manually."
          : "Speech recognition could not start. Check microphone access and try again, or enter your command manually.";
      setVoiceStage("idle", reason);
    }
  }
  function renderVoiceConversation() {
    const box = $("#voiceConversation");
    if (box) box.innerHTML = (state.voiceMessages || []).slice(-8).map((m) => `<div class="voice-message ${m.role}"><b>${m.role === "user" ? "You" : "Saathi"}</b><span>${esc(m.text)}</span></div>`).join("");
  }
  function setVoiceStage(stage, message) {
    const status = $("#voiceStatus");
    if (!status) return;
    status.dataset.state = stage;
    status.textContent = message;
  }
  function voiceReply(message) {
    state.voiceMessages ||= [];
    state.voiceMessages.push({ role: "assistant", text: message });
    renderVoiceConversation();
    const pending = state.voicePending;
    setVoiceStage(pending && ["confirm", "amount", "customer", "new-customer-name"].includes(pending.field) ? "awaiting" : "completed", message);
  }
  function processVoice(text, method = "voice") {
    const phrase = text.trim();
    setVoiceStage("processing", "Processing your command…");
    state.voiceMessages ||= [];
    state.voiceMessages.push({ role: "user", text: phrase });
    renderVoiceConversation();
    const pending = state.voicePending;
    if (pending && pending.expiresAt > Date.now()) {
      if (pending.field === "confirm" && /^(yes|haan|ha|ji|confirm|save|हाँ|हां|जी|ठीक है)$/i.test(phrase)) {
        state.voicePending = null;
        closeModal();
        confirmTransaction({ ...pending.transaction, method, voiceReply: "The transaction has been saved." });
        $("#saveTx")?.click();
        return;
      }
      if (pending.field === "confirm" && /^(no|nahi|nahin|नहीं|नहि)$/i.test(phrase)) {
        state.voicePending = null; voiceReply("Okay, I did not save that transaction. You can edit or say the command again."); return;
      }
      if (pending.field === "amount") {
        if (!isAmountOnly(phrase)) {
          state.voicePending = null;
          const fresh = interpret(phrase);
          if (fresh.type !== "error") { handleVoiceIntent(fresh, method); return; }
          voiceReply("I cleared the earlier request so I don’t use its customer by mistake. Please repeat the full transaction command."); return;
        }
        const amount = parseAmount(phrase);
        if (!amount) { voiceReply("Please tell me the amount in rupees, such as 500."); return; }
        const transaction = { customer: pending.customer, amount, transactionType: pending.transactionType };
        state.voicePending = { field: "confirm", transaction, expiresAt: Date.now() + 120000 };
        voiceReply(`${transaction.customer.name} के खाते में ${money(amount)} ${transaction.transactionType === "credit" ? "उधार" : "भुगतान"} जोड़ दूँ? Say yes or no, or use the buttons.`);
        showVoiceTransaction(transaction, method);
        return;
      }
      if (pending.field === "customer" || pending.field === "new-customer-name") {
        const fresh = interpret(phrase);
        const explicitIntent = ["transaction", "notification", "navigate", "summary", "query", "customer-phone", "customer-history", "customer-search", "reverse", "help", "pending-list", "pending-count", "top-balance", "new-customer"].includes(fresh.type)
          || (fresh.type === "followup" && (fresh.intent === "transaction" || fresh.intent === "notification" || fresh.intent === "reverse"));
        if (explicitIntent) { state.voicePending = null; handleVoiceIntent(fresh, method); return; }
        const parsedName = interpret(phrase);
        const selected = parsedName.customer || (state.db.customers.length === 0 ? null : state.db.customers.find((c) => c.name.toLowerCase() === phrase.toLowerCase()));
        if (pending.intent === "new-customer") {
          state.voicePending = null; closeModal(); customerForm(null, { name: phrase }); return;
        }
        if (!selected) { voiceReply("I could not match that to one customer. Say their full name as saved in Customers."); return; }
        state.voicePending = null;
        const request = pending.intent === "transaction"
          ? { type: "transaction", customer: selected, transactionType: pending.transactionType, amount: pending.amount }
          : pending.intent === "notification"
            ? { type: "notification", customer: selected, kind: pending.kind || "reminder" }
            : pending.intent === "reverse"
              ? { type: "reverse-request", customer: selected }
              : pending.intent === "search" ? { type: "customer-search", customer: selected }
                : pending.intent === "phone" ? { type: "customer-phone", customer: selected }
                  : pending.intent === "history" ? { type: "customer-history", customer: selected }
                    : pending.intent === "details" ? { type: "customer-details", customer: selected }
                      : { type: "query", customer: selected, balance: balances()[selected.id] || 0 };
        if (request.type === "transaction" && !request.amount) { state.voicePending = { field: "amount", customer: selected, transactionType: request.transactionType, expiresAt: Date.now() + 120000 }; voiceReply(`How much ${request.transactionType === "credit" ? "credit" : "repayment"} for ${selected.name}?`); return; }
        return handleVoiceIntent(request, method);
      }
    } else if (pending) state.voicePending = null;
    const parsed = interpret(phrase);
    handleVoiceIntent(parsed, method);
  }
  function showVoiceTransaction(parsed, method) {
    state.voiceCommand = parsed;
    const description = parsed.transactionType === "credit" ? "Voice entry · credit given" : "Voice entry · repayment received";
    $("#voiceRecognized").innerHTML = `<div class="recognized-card"><b>${esc(parsed.customer.name)} · ${parsed.transactionType === "credit" ? "Udhaar given" : "Repayment received"}</b><p>${money(parsed.amount)} · ${description}</p><p>Awaiting confirmation. No record is saved yet.</p></div><div class="modal-actions"><button class="btn" id="voiceEdit">Edit details</button><button class="btn primary" id="voiceConfirm">Confirm transaction</button></div>`;
    $("#voiceEdit").onclick = () => { state.voicePending = null; closeModal(); transactionForm(parsed.transactionType, { customerId: parsed.customer.id, amount: parsed.amount, description, method }); };
    $("#voiceConfirm").onclick = () => { state.voicePending = null; closeModal(); confirmTransaction({ customerId: parsed.customer.id, amount: parsed.amount, type: parsed.transactionType, description, method, voiceReply: "The transaction has been saved." }); };
  }
  function handleVoiceIntent(parsed, method) {
    if (parsed.type === "error") { voiceReply(parsed.error); $("#voiceRecognized").innerHTML = ""; return; }
    if (parsed.type === "followup") {
      state.voicePending = { ...parsed, expiresAt: Date.now() + 120000 };
      if (parsed.field === "amount") voiceReply(`How much ${parsed.transactionType === "credit" ? "credit" : "repayment"} for ${parsed.customer.name}?`);
      else voiceReply("Which customer do you mean? Please say their full name.");
      return;
    }
    if (parsed.type === "new-customer-followup" || parsed.type === "notification-followup") {
      state.voicePending = parsed.type === "new-customer-followup"
        ? { field: "new-customer-name", intent: "new-customer", expiresAt: Date.now() + 120000 }
        : { field: "customer", intent: "notification", kind: "reminder", expiresAt: Date.now() + 120000 };
      voiceReply(parsed.type === "new-customer-followup" ? "What is the customer's full name?" : "Which customer should I prepare a reminder for?"); return;
    }
    if (parsed.type === "ambiguous") { voiceReply(`I found ${parsed.customers.map((c) => c.name).join(" and ")}. Please say the full name so I use the right khata.`); return; }
    if (parsed.type === "unknown-customer") {
      voiceReply(`I couldn’t find “${parsed.customerName}” in this shop’s customer list. No transaction was saved. Add this customer first?`);
      const target = parsed.customerName;
      $("#voiceRecognized").innerHTML = `<div class="recognized-card"><b>Customer not found</b><p>${esc(target)} is not in this shop’s customer list. No financial entry has been created.</p></div><div class="modal-actions"><button class="btn" data-close>Cancel</button><button class="btn primary" id="voiceAddUnknownCustomer">Add customer</button></div>`;
      $("#voiceAddUnknownCustomer").onclick = () => { closeModal(); customerForm(null, { name: target }); };
      return;
    }
    state.voicePending = null;
    if (parsed.type === "transaction") {
      const transaction = { customer: parsed.customer, amount: parsed.amount, transactionType: parsed.transactionType };
      state.voicePending = { field: "confirm", transaction, expiresAt: Date.now() + 120000 };
      voiceReply(`${parsed.customer.name} ke account mein ${money(parsed.amount)} ${parsed.transactionType === "credit" ? "credit" : "repayment"} add kar doon?`);
      showVoiceTransaction(parsed, method); return;
    }
    if (parsed.type === "new-customer") { closeModal(); customerForm(null, { name: parsed.name }); return; }
    if (parsed.type === "notification") { closeModal(); openNotificationPreview(parsed.customer.id, parsed.kind); return; }
    if (parsed.type === "navigate") { closeModal(); navigate(parsed.page); toast(`Opened ${parsed.page}.`); return; }
    if (parsed.type === "help") { voiceReply("I can manage customers, record credit or repayments, check balances and history, prepare reminders, reverse a transaction, open reports, and navigate the app. I will ask before saving or sending anything."); return; }
    if (parsed.type === "summary") {
      const response = `${parsed.title}: credit ${money(parsed.credit)}, payments received ${money(parsed.repayment)}.`;
      voiceReply(response); $("#voiceRecognized").innerHTML = `<div class="recognized-card"><b>${esc(parsed.title)}</b><p>Credit: ${money(parsed.credit)}</p><p>Payments: ${money(parsed.repayment)}</p></div>`; speak(response); return;
    }
    if (parsed.type === "pending-count") {
      const n = state.db.customers.filter((c) => (balances()[c.id] || 0) > 0).length;
      voiceReply(`${n} customers have an outstanding balance.`); return;
    }
    if (parsed.type === "top-balance") {
      const top = state.db.customers.map((c) => ({ c, amount: balances()[c.id] || 0 })).sort((a, b) => b.amount - a.amount)[0];
      voiceReply(top?.amount > 0 ? `${top.c.name} has the highest outstanding balance at ${money(top.amount)}.` : "There are no outstanding balances right now."); return;
    }
    if (parsed.type === "pending-list") {
      const rows = state.db.customers.map((c) => ({ c, amount: balances()[c.id] || 0 })).filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount);
      voiceReply(rows.length ? `${rows.length} customers have pending balances. I’ve listed them below.` : "No customers have a pending balance.");
      $("#voiceRecognized").innerHTML = rows.map((x) => `<div class="pending-row"><span class="pending-name">${esc(x.c.name)}</span><b>${money(x.amount)}</b></div>`).join(""); return;
    }
    if (parsed.type === "query") { voiceReply(`${parsed.customer.name} has ${money(parsed.balance)} outstanding.`); $("#voiceRecognized").innerHTML = `<div class="recognized-card"><b>${esc(parsed.customer.name)} · balance</b><p>${money(parsed.balance)} outstanding</p></div>`; speak(`${parsed.customer.name} ka balance ${parsed.balance} rupees hai`); return; }
    if (parsed.type === "customer-phone") { voiceReply(parsed.customer.phone ? `${parsed.customer.name}’s saved mobile number is ${parsed.customer.phone}.` : `There is no mobile number saved for ${parsed.customer.name}.`); speak(`${parsed.customer.name}: ${parsed.customer.phone || "no phone number saved"}`); return; }
    if (parsed.type === "customer-search") { closeModal(); state.query = parsed.customer.name; navigate("customers"); return; }
    if (parsed.type === "customer-details" || parsed.type === "customer-history") { closeModal(); customerProfile(parsed.customer.id); return; }
    if (parsed.type === "reverse") { closeModal(); reverseTx(parsed.transaction.id); return; }
    if (parsed.type === "reverse-request") { voiceReply("Which customer's most recent entry should I review for reversal?"); state.voicePending = { field: "customer", intent: "reverse", expiresAt: Date.now() + 120000 }; return; }
    if (parsed.error) { voiceReply(parsed.error); return; }
    voiceReply("I could not safely interpret that. Please try a shorter command or use the manual forms.");
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("#reviewSelectedReminders")) { reviewSelectedReminders(); return; }
    const authView = e.target.closest("[data-auth-view]");
    if (authView) { renderAuth(authView.dataset.authView); return; }
    const passwordToggle = e.target.closest("[data-toggle-password]");
    if (passwordToggle) {
      const input = $("#" + passwordToggle.dataset.togglePassword);
      if (input) { input.type = input.type === "password" ? "text" : "password"; passwordToggle.textContent = input.type === "password" ? "Show" : "Hide"; }
      return;
    }
    const pg = e.target.closest("[data-page]");
    if (pg) {
      navigate(pg.dataset.page);
      return;
    }
    if (e.target.closest("[data-close]")) {
      closeModal();
      return;
    }
    const b = e.target.closest("[data-action]");
    if (!b) return;
    switch (b.dataset.action) {
      case "customer":
        customerForm();
        break;
      case "edit-customer":
        customerForm(cust(b.dataset.id));
        break;
      case "delete-customer":
        deleteCustomer(b.dataset.id);
        break;
      case "transaction":
        transactionForm(b.dataset.type || "credit", { customerId: b.dataset.customer });
        break;
      case "profile":
        customerProfile(b.dataset.id);
        break;
      case "reverse":
        reverseTx(b.dataset.id);
        break;
      case "voice":
        voiceModalEnhanced();
        break;
      case "remind":
        openNotificationPreview(b.dataset.id, "reminder");
        break;
      case "retry-notification": {
        const item = (state.db.notifications || []).find((n) => n.id === b.dataset.id);
        if (item) openNotificationPreview(item.customerId, item.kind, item.transactionId, item.id);
        break;
      }
      case "open-whatsapp": {
        const item = (state.db.notifications || []).find((n) => n.id === b.dataset.id);
        if (item?.shareUrl) window.open(item.shareUrl, "_blank", "noopener");
        break;
      }
      case "logout":
        logout();
        break;
    }
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "globalSearch") {
      state.query = e.target.value;
      if (state.page !== "customers") navigate("customers");
      else render();
      return;
    }
    if (e.target.id === "customerSearch") {
      const at = e.target.selectionStart;
      state.query = e.target.value;
      render();
      const n = $("#customerSearch");
      n?.focus();
      n?.setSelectionRange(at, at);
    }
    if (e.target.id === "transactionSearch") {
      const at = e.target.selectionStart;
      state.txSearch = e.target.value;
      render();
      const n = $("#transactionSearch"); n?.focus(); n?.setSelectionRange(at, at);
    }
  });
  document.addEventListener("change", (e) => {
    if (e.target.id === "topLanguage" || e.target.id === "language") {
      const profile = { name: state.account?.name, phone: state.account?.phone, shopName: state.db.shop.name, address: state.db.shop.address, type: state.db.shop.type, mobile: state.db.shop.mobile, language: e.target.value };
      api("/api/settings", { method: "PUT", body: JSON.stringify(profile) }).then(refresh).catch((err) => toast(err.message, "error"));
    }
    if (e.target.id === "khataCustomer") { state.customerId = e.target.value; render(); }
    if (["transactionType", "transactionCustomer", "txFrom", "txTo"].includes(e.target.id)) {
      if (e.target.id === "transactionType") state.txFilter = e.target.value;
      if (e.target.id === "transactionCustomer") state.txCustomer = e.target.value;
      if (e.target.id === "txFrom") state.txFrom = e.target.value;
      if (e.target.id === "txTo") state.txTo = e.target.value;
      render();
    }
    if (e.target.id === "reportFrom" || e.target.id === "reportTo") {
      if (e.target.id === "reportFrom") state.reportFrom = e.target.value;
      if (e.target.id === "reportTo") state.reportTo = e.target.value;
      render();
    }
    if (e.target.id === "reminderCadence" || e.target.id === "remindersEnabled") {
      api("/api/reminders/preferences", { method: "PUT", body: JSON.stringify({ cadence: $("#reminderCadence")?.value || "manual", enabled: $("#remindersEnabled")?.checked || false }) })
        .then(async () => { await refresh(); if (state.page === "reminders") render(); toast("Reminder preference saved. Nothing will be sent automatically."); })
        .catch((error) => toast(error.message, "error"));
    }
  });
  document.addEventListener("submit", async (e) => {
    if (e.target.id !== "settingsForm") return;
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      await api("/api/settings", {
        method: "PUT",
        body: JSON.stringify(Object.fromEntries(f)),
      });
      await refresh();
      toast("Your settings have been saved.");
    } catch (err) {
      toast(err.message, "error");
    }
  });
  $("#menuToggle").onclick = () => $("#sidebar").classList.toggle("open");
  $("#sidebarCollapse").onclick = (event) => {
    const collapsed = $("#sidebar").classList.toggle("collapsed");
    $("#appShell").classList.toggle("sidebar-collapsed", collapsed);
    event.currentTarget.setAttribute("aria-expanded", String(!collapsed));
    event.currentTarget.setAttribute("aria-label", collapsed ? "Expand sidebar" : "Collapse sidebar");
    event.currentTarget.title = collapsed ? "Expand sidebar" : "Collapse sidebar";
  };
  $("#notificationBtn").onclick = () => navigate("reminders");
  $("#profileButton").onclick = () => navigate("settings");
  $("#helpBtn")?.addEventListener("click", () =>
    modal(
      `<button class="close-modal" aria-label="Close">×</button><div class="eyebrow">YOUR DIGITAL KHATA</div><h2>Meet UdhaarSaathi</h2><p>A simple, voice-first ledger for neighbourhood shops. Add customers, keep credit and repayments in one running khata, and review your daily hisaab.</p><div class="settings-note">Voice uses the speech recognition built into supported browsers, which may require an internet connection. The app asks you to confirm every voice transaction before saving. If speech recognition isn’t available, the manual workflow still works.</div><div class="modal-actions"><button class="btn primary" data-close>Got it</button></div>`,
    ));
  $("#todayLabel").textContent = new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date());
  startApp();
})();

