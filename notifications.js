const API_VERSION = process.env.WHATSAPP_API_VERSION || "v27.0";

function providerConfig() {
  return {
    whatsapp: !!(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_TEMPLATE_NAME),
    sms: !!(process.env.MSG91_AUTH_KEY && process.env.MSG91_TEMPLATE_ID),
  };
}

function buildMessage({ customer, shop, kind, amount, previousBalance, balance }) {
  const name = customer.name;
  const shopName = shop.shop.name || "your shop";
  if (kind === "repayment") return `Namaste ${name} ji!\n\nWe received your payment of ₹${Number(amount).toLocaleString("en-IN")} at ${shopName}.\nRemaining outstanding balance: ₹${Number(balance).toLocaleString("en-IN")}\n\nThank you!`;
  if (kind === "credit") return `Namaste ${name} ji!\n\nA transaction of ₹${Number(amount).toLocaleString("en-IN")} has been added to your khata at ${shopName}.\nPrevious balance: ₹${Number(previousBalance).toLocaleString("en-IN")}\nNew transaction: ₹${Number(amount).toLocaleString("en-IN")}\nTotal outstanding balance: ₹${Number(balance).toLocaleString("en-IN")}\n\nPlease make the payment at your convenience.\n\nThank you!`;
  return `Namaste ${name} ji!\n\nA friendly reminder from ${shopName}: your outstanding khata balance is ₹${Number(balance).toLocaleString("en-IN")}. Please make the payment at your convenience.\n\nThank you!`;
}

async function readProviderResponse(response) {
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw.slice(0, 300) }; }
  if (!response.ok) throw new Error(String(data.message || data.error || `Provider returned HTTP ${response.status}`).slice(0, 300));
  return data;
}

async function sendWhatsAppTemplate({ customer, kind, amount, previousBalance, balance }) {
  const config = providerConfig();
  if (!config.whatsapp) return { status: "prepared", provider: "WhatsApp share", configured: false };
  const url = `https://graph.facebook.com/${API_VERSION}/${encodeURIComponent(process.env.WHATSAPP_PHONE_NUMBER_ID)}/messages`;
  const event = kind === "credit" ? `Credit ₹${Number(amount).toLocaleString("en-IN")}` : kind === "repayment" ? `Payment received ₹${Number(amount).toLocaleString("en-IN")}` : "Payment reminder";
  const body = {
    messaging_product: "whatsapp",
    to: customer.phone.replace(/\D/g, ""),
    type: "template",
    template: {
      name: process.env.WHATSAPP_TEMPLATE_NAME,
      language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE || "en" },
      components: [{ type: "body", parameters: [customer.name, event, `₹${Number(previousBalance).toLocaleString("en-IN")}`, `₹${Number(balance).toLocaleString("en-IN")}`].map((text) => ({ type: "text", text })) }],
    },
  };
  const response = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const data = await readProviderResponse(response);
  const messageId = data.messages?.[0]?.id;
  if (!messageId) throw new Error("WhatsApp accepted no message ID; delivery was not confirmed.");
  return { status: "pending", provider: "WhatsApp Business Cloud API", providerMessageId: messageId, providerResponse: { messages: [{ id: messageId, message_status: data.messages[0].message_status }] } };
}

async function sendMsg91Sms({ customer, kind, amount, previousBalance, balance }) {
  if (!providerConfig().sms) return { status: "preview", provider: "SMS preview", configured: false };
  const event = kind === "credit" ? `Credit ₹${Number(amount).toLocaleString("en-IN")}` : kind === "repayment" ? `Payment received ₹${Number(amount).toLocaleString("en-IN")}` : "Payment reminder";
  const response = await fetch("https://control.msg91.com/api/v5/flow", {
    method: "POST",
    headers: { accept: "application/json", authkey: process.env.MSG91_AUTH_KEY, "content-type": "application/json" },
    body: JSON.stringify({ template_id: process.env.MSG91_TEMPLATE_ID, realTimeResponse: "1", recipients: [{ mobiles: customer.phone.replace(/\D/g, ""), VAR1: customer.name, VAR2: event, VAR3: `₹${Number(previousBalance).toLocaleString("en-IN")}`, VAR4: `₹${Number(balance).toLocaleString("en-IN")}` }] }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await readProviderResponse(response);
  const requestId = data.request_id || data.requestId || data.message;
  if (data.type === "error" || data.status === "error" || !requestId) throw new Error(String(data.message || "MSG91 did not return an accepted request identifier.").slice(0, 300));
  return { status: "pending", provider: "MSG91", providerMessageId: String(requestId).slice(0, 160), providerResponse: { type: data.type || data.status || "accepted" } };
}

module.exports = { providerConfig, buildMessage, sendWhatsAppTemplate, sendMsg91Sms };
