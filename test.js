// اختبارات بسيطة بدون مكتبات إضافية (Node 18+)
process.env.ACCESS_PASSWORD = "test-pass"; process.env.DATA_DIR = require("os").tmpdir() + "/wa-test-" + Date.now();
const assert = require("assert"); const http = require("http");
const app = require("./server");
const calls = [];
global.fetch = async (url, opts) => { calls.push({ url, opts }); return { ok: true, status: 200, text: async () => JSON.stringify({ messages: [{ id: "wamid.X" }], id: "123", data: [{ name: "t", language: "ar", components: [] }] }) }; };
const realFetch = global.fetch;
function req(method, path, headers = {}, body) {
  return new Promise((resolve) => {
    const srv = app.listen(0, () => {
      const port = srv.address().port;
      // use node http directly so mocked fetch isn't involved
      const r = http.request({ port, method, path, headers: Object.assign({ "content-type": "application/json" }, headers) }, (res) => { let d = ""; res.on("data", (c) => (d += c)); res.on("end", () => { srv.close(); resolve({ status: res.statusCode, json: d ? JSON.parse(d) : null }); }); });
      if (body) r.write(typeof body === "string" ? body : JSON.stringify(body)); r.end();
    });
  });
}
(async () => {
  const P = { "x-access-password": "test-pass" };
  assert.strictEqual((await req("GET", "/api/settings")).status, 401);
  assert.strictEqual((await req("GET", "/api/settings", { "x-access-password": "bad" })).status, 401);
  assert.strictEqual((await req("GET", "/api/health")).status, 200);
  let r = await req("POST", "/api/send", P, { to: "966500000000", text: "hi" });
  assert.strictEqual(r.status, 400); // settings missing
  await req("POST", "/api/settings", P, { token: "SECRETTOKEN1234", phoneNumberId: "111", wabaId: "222" });
  r = await req("GET", "/api/settings", P);
  assert.ok(!JSON.stringify(r.json).includes("SECRETTOKEN"));
  r = await req("POST", "/api/send", P, { to: "+966 50 000 0000", text: "hi" });
  assert.strictEqual(r.status, 200);
  const c = calls[calls.length - 1];
  assert.strictEqual(c.url, "https://graph.facebook.com/v21.0/111/messages");
  const b = JSON.parse(c.opts.body); assert.strictEqual(b.messaging_product, "whatsapp"); assert.strictEqual(b.to, "966500000000"); assert.strictEqual(b.type, "text");
  assert.strictEqual(c.opts.headers.Authorization, "Bearer SECRETTOKEN1234");
  r = await req("GET", "/api/templates", P); assert.strictEqual(r.status, 200);
  assert.ok(calls[calls.length - 1].url.startsWith("https://graph.facebook.com/v21.0/222/message_templates"));
  r = await req("POST", "/api/send-template", P, { to: "966500000000", name: "hello", language: "ar", params: ["x"] });
  assert.strictEqual(JSON.parse(calls[calls.length - 1].opts.body).template.components[0].parameters[0].text, "x");
  r = await req("POST", "/api/send-media", P, { to: "966500000000", type: "image", link: "https://e.com/a.jpg" });
  assert.strictEqual(JSON.parse(calls[calls.length - 1].opts.body).image.link, "https://e.com/a.jpg");
  r = await req("GET", "/api/log", P); assert.ok(!JSON.stringify(r.json).includes("SECRETTOKEN"));
  console.log("all tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
