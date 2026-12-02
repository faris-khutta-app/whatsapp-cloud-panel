// لوحة واتساب الرسمية: WhatsApp Business Cloud API (Graph API) فقط.
const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const GRAPH = "https://graph.facebook.com/v21.0";
const PORT = process.env.PORT || 3000;
const ACCESS_PASSWORD = process.env.ACCESS_PASSWORD || "";
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

// ---------- settings (token never leaves the server) ----------
let settings = { token: process.env.WA_TOKEN || "", phoneNumberId: process.env.WA_PHONE_NUMBER_ID || "", wabaId: process.env.WA_WABA_ID || "" };
try { Object.assign(settings, JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8"))); } catch (_) {}
function saveSettings() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings), { mode: 0o600 }); } catch (_) {}
}
const mask = (t) => (t ? "••••" + t.slice(-4) : "");

// ---------- response log (token redacted) ----------
const LOG = [];
function redact(v) {
  let s = typeof v === "string" ? v : JSON.stringify(v, null, 2);
  if (settings.token) s = s.split(settings.token).join("[TOKEN]");
  return s;
}
function log(action, status, body) {
  LOG.unshift({ time: new Date().toISOString(), action, status, body: redact(body) });
  LOG.length = Math.min(LOG.length, 100);
}

// ---------- password protection ----------
const fails = new Map();
function safeEqual(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}
function auth(req, res, next) {
  if (!ACCESS_PASSWORD) return res.status(503).json({ error: "كلمة مرور الدخول غير مضبوطة في الخادم، لذلك اللوحة مقفلة." });
  const ip = req.ip;
  const f = fails.get(ip) || { n: 0, until: 0 };
  if (f.until > Date.now()) return res.status(429).json({ error: "محاولات كثيرة خاطئة. انتظر بضع دقائق ثم حاول." });
  if (!safeEqual(req.get("x-access-password") || "", ACCESS_PASSWORD)) {
    f.n += 1;
    if (f.n >= 8) { f.until = Date.now() + 10 * 60 * 1000; f.n = 0; }
    fails.set(ip, f);
    return res.status(401).json({ error: "كلمة المرور مطلوبة أو غير صحيحة" });
  }
  fails.delete(ip);
  next();
}

// ---------- helpers ----------
const digits = (s) => String(s || "").replace(/[^\d]/g, "");
function needSettings(res, fields) {
  for (const f of fields) {
    if (!settings[f]) { res.status(400).json({ error: "أكمل صفحة الإعدادات أولا: الحقل ناقص (" + f + ")." }); return false; }
  }
  return true;
}
async function graph(action, method, url, opts = {}) {
  const headers = Object.assign({ Authorization: "Bearer " + settings.token }, opts.headers || {});
  let r, text;
  try {
    r = await fetch(url, { method, headers, body: opts.body });
    text = await r.text();
  } catch (e) {
    const out = { ok: false, status: 0, data: { error: "تعذر الاتصال بخوادم Meta: " + e.message } };
    log(action, 0, out.data);
    return out;
  }
  let data; try { data = JSON.parse(text); } catch (_) { data = { raw: text }; }
  log(action, r.status, data);
  return { ok: r.ok, status: r.status, data };
}
function reply(res, out) { res.status(out.ok ? 200 : (out.status || 502)).json({ ok: out.ok, status: out.status, response: out.data }); }

// ---------- API ----------
app.get("/api/health", (req, res) => res.json({ ok: true, protected: Boolean(ACCESS_PASSWORD), configured: Boolean(settings.token && settings.phoneNumberId) }));

app.use("/api", auth);

app.get("/api/ping", (req, res) => res.json({ ok: true }));

app.get("/api/settings", (req, res) => res.json({ tokenMasked: mask(settings.token), hasToken: Boolean(settings.token), phoneNumberId: settings.phoneNumberId, wabaId: settings.wabaId }));

app.post("/api/settings", (req, res) => {
  const { token, phoneNumberId, wabaId } = req.body || {};
  if (typeof token === "string" && token.trim()) settings.token = token.trim();
  if (typeof phoneNumberId === "string") settings.phoneNumberId = digits(phoneNumberId);
  if (typeof wabaId === "string") settings.wabaId = digits(wabaId);
  saveSettings();
  res.json({ ok: true, tokenMasked: mask(settings.token), phoneNumberId: settings.phoneNumberId, wabaId: settings.wabaId });
});

app.post("/api/verify", async (req, res) => {
  if (!needSettings(res, ["token", "phoneNumberId", "wabaId"])) return;
  const phone = await graph("تحقق: رقم الهاتف", "GET", `${GRAPH}/${settings.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`);
  const waba = await graph("تحقق: حساب الأعمال", "GET", `${GRAPH}/${settings.wabaId}?fields=name,currency,timezone_id`);
  res.json({ ok: phone.ok && waba.ok, phone: { ok: phone.ok, status: phone.status, response: phone.data }, waba: { ok: waba.ok, status: waba.status, response: waba.data } });
});

app.post("/api/send", async (req, res) => {
  if (!needSettings(res, ["token", "phoneNumberId"])) return;
  const to = digits(req.body && req.body.to); const text = String((req.body && req.body.text) || "");
  if (to.length < 8) return res.status(400).json({ error: "اكتب الرقم بصيغة دولية كاملة بدون + مثل 9665XXXXXXXX" });
  if (!text.trim()) return res.status(400).json({ error: "اكتب نص الرسالة" });
  const out = await graph("إرسال نص", "POST", `${GRAPH}/${settings.phoneNumberId}/messages`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { preview_url: false, body: text } }),
  });
  reply(res, out);
});

app.get("/api/templates", async (req, res) => {
  if (!needSettings(res, ["token", "wabaId"])) return;
  const out = await graph("قوالب معتمدة", "GET", `${GRAPH}/${settings.wabaId}/message_templates?status=APPROVED&limit=100&fields=name,language,status,category,components`);
  reply(res, out);
});

app.post("/api/send-template", async (req, res) => {
  if (!needSettings(res, ["token", "phoneNumberId"])) return;
  const b = req.body || {}; const to = digits(b.to);
  if (to.length < 8) return res.status(400).json({ error: "اكتب الرقم بصيغة دولية كاملة بدون +" });
  if (!b.name) return res.status(400).json({ error: "اختر قالبا" });
  const template = { name: String(b.name), language: { code: String(b.language || "ar") } };
  const params = Array.isArray(b.params) ? b.params.filter((p) => String(p).trim() !== "") : [];
  if (params.length) template.components = [{ type: "body", parameters: params.map((p) => ({ type: "text", text: String(p) })) }];
  const out = await graph("إرسال قالب", "POST", `${GRAPH}/${settings.phoneNumberId}/messages`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "template", template }),
  });
  reply(res, out);
});

// raw upload: body = file bytes, query ?filename=..., header Content-Type = file mime type
app.post("/api/media", express.raw({ type: () => true, limit: "16mb" }), async (req, res) => {
  if (!needSettings(res, ["token", "phoneNumberId"])) return;
  if (!req.body || !req.body.length) return res.status(400).json({ error: "اختر ملفا أولا" });
  const mime = (req.get("content-type") || "application/octet-stream").split(";")[0];
  const filename = String(req.query.filename || "file");
  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", mime);
  form.append("file", new Blob([req.body], { type: mime }), filename);
  const out = await graph("رفع وسائط", "POST", `${GRAPH}/${settings.phoneNumberId}/media`, { body: form });
  reply(res, out);
});

app.post("/api/send-media", async (req, res) => {
  if (!needSettings(res, ["token", "phoneNumberId"])) return;
  const b = req.body || {}; const to = digits(b.to);
  if (to.length < 8) return res.status(400).json({ error: "اكتب الرقم بصيغة دولية كاملة بدون +" });
  const type = b.type === "document" ? "document" : "image";
  const ref = {};
  if (b.mediaId) ref.id = String(b.mediaId).trim();
  else if (b.link) ref.link = String(b.link).trim();
  else return res.status(400).json({ error: "اكتب رابط الملف أو معرّف الوسائط (Media ID)" });
  if (b.caption) ref.caption = String(b.caption);
  if (type === "document" && b.filename) ref.filename = String(b.filename);
  const out = await graph("إرسال وسائط", "POST", `${GRAPH}/${settings.phoneNumberId}/messages`, {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, type, [type]: ref }),
  });
  reply(res, out);
});

app.get("/api/log", (req, res) => res.json({ log: LOG }));

app.use(express.static(path.join(__dirname, "public")));
app.use((err, req, res, next) => { res.status(err.status || 500).json({ error: "خطأ: " + (err.message || "غير معروف") }); });

if (require.main === module) app.listen(PORT, () => console.log("listening on " + PORT));
module.exports = app;
