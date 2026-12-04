// Serangan nyata terhadap API: tanpa login, token pelatih, token portal (klub lain / murid lain), payload nakal.
// Setiap kasus harus DITOLAK atau tidak membocorkan data. Jalankan: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const { HAS_SQLITE, world } = require("./_harness.js");
const opt = { skip: HAS_SQLITE ? false : "butuh Node 22.5+ (node:sqlite)" };

async function setup() {
  const w = await world({ AI: { run: async () => ({ response: "{}" }) } });
  const G = await w.login("garuda", "pin-garuda-1", "1.1.1.1");
  const M = await w.login("macan", "pin-macan-2", "2.2.2.2");
  await w.call("PUT", "/api/docs/students/kid-g", { headers: G, body: { n: "Gita Garuda", unit: "A", wa: "0811", fee: 500000 } });
  await w.call("PUT", "/api/docs/students/kid-m", { headers: M, body: { n: "Mira Macan", unit: "B", wa: "0822" } });
  await w.call("POST", "/api/staff", { headers: G, body: { action: "save", username: "pel-g", name: "Pelatih G", password: "rahasia123", perm: { absen: true, nilai: true }, units: ["A"] } });
  const lg = await w.call("POST", "/api/staff", { body: { action: "login", club: "garuda", username: "pel-g", password: "rahasia123" }, ip: "3.3.3.3" });
  const C = { "X-Dojang-Token": lg.body.token };
  const pt = async (id, name, ip) => ({ "X-Portal-Token": (await w.call("POST", "/api/portal", { body: { action: "verify", id, name }, ip })).body.token });
  return { ...w, G, M, C, pt };
}
const denied = (r) => [400, 401, 402, 403, 404, 405, 413, 429].includes(r.status);

test("tanpa login: semua endpoint data ditolak dan tidak membocorkan isi", opt, async () => {
  const { call } = await setup();
  for (const [m, u, b] of [
    ["GET", "/api/all"], ["PUT", "/api/docs/students/x", { n: "x" }], ["PATCH", "/api/docs/students/kid-g", { n: "x" }],
    ["DELETE", "/api/docs/students/kid-g"], ["GET", "/api/billing"], ["GET", "/api/techlog"], ["POST", "/api/techlog", { action: "reset" }],
    ["POST", "/api/staff", { action: "list" }], ["POST", "/api/staff", { action: "save", username: "hacker", name: "h", password: "abcd1234" }],
    ["POST", "/api/deploy", { token: "x", files: [{ path: "a", content: "b" }] }], ["POST", "/api/analyze", { frames: ["QUJD"], mode: "poomsae" }],
    ["GET", "/api/jurus"], ["POST", "/api/champion", {}],
  ]) {
    const r = await call(m, u, { body: b });
    assert.ok(denied(r) || (r.body && r.body.ok === false), m + " " + u + " → " + r.status);
    assert.doesNotMatch(r.text || "", /Gita|Mira|0811|0822|500000/, m + " " + u + " membocorkan data");
  }
});

test("akun pelatih: tidak bisa mengubah murid / iuran / klub / akun lain, dan tidak melihat WA & tarif", opt, async () => {
  const { call, C, G } = await setup();
  const asC = (m, u, b) => call(m, u, { headers: C, body: b });
  for (const [m, u, b] of [
    ["PUT", "/api/docs/students/kid-g", { n: "Dihack" }], ["PATCH", "/api/docs/students/kid-g", { fee: 1 }], ["DELETE", "/api/docs/students/kid-g"],
    ["PUT", "/api/docs/payments/2026-12", { ids: { "kid-g": true } }], ["GET", "/api/all"], ["GET", "/api/billing"],
    ["POST", "/api/staff", { action: "list" }], ["POST", "/api/staff", { action: "save", username: "pel-x", name: "x", password: "abcd1234", perm: { absen: true } }],
  ]) {
    const r = await asC(m, u, b);
    assert.ok(denied(r), m + " " + u + " → " + r.status);
  }
  const ls = (await call("GET", "/api/all", { headers: G })).body.data.students;
  assert.equal(ls.find((x) => x.id === "kid-g").n, "Gita Garuda", "murid tidak berubah");
  assert.equal(ls.find((x) => x.id === "kid-g").fee, 500000);
  const view = await call("GET", "/api/staff", { headers: C });
  assert.doesNotMatch(view.text, /0811|500000/, "pelatih tidak melihat WA / tarif");
  // pelatih tidak bisa menulis absensi / nilai untuk murid klub lain
  const r = await asC("POST", "/api/staff", { action: "write", coll: "attendance", id: "2026-12-01", data: { ids: { "kid-m": true } } });
  assert.ok(denied(r), "murid klub lain ditolak: " + r.status);
  // pelatih tidak bisa menulis koleksi selain absensi / nilai lewat jalur khusus
  assert.equal((await asC("POST", "/api/staff", { action: "write", coll: "students", id: "kid-g", data: { n: "x" } })).status, 403);
  assert.equal((await asC("POST", "/api/staff", { action: "write", coll: "clubs", id: "garuda", data: { name: "x" } })).status, 403);
});

test("token portal: hanya anaknya; tidak bisa dipakai untuk murid / klub lain, admin, atau chat klub", opt, async () => {
  const { call, pt, G } = await setup();
  const tg = await pt("kid-g", "Gita Garuda", "4.4.4.4");
  const tm = await pt("kid-m", "Mira Macan", "5.5.5.5");
  assert.equal((await call("GET", "/api/portal?id=kid-g", { headers: tg })).status, 200);
  assert.equal((await call("GET", "/api/portal?id=kid-m", { headers: tg })).status, 401, "token Garuda ke murid Macan");
  assert.equal((await call("GET", "/api/portal?id=kid-g", { headers: { "X-Portal-Token": tg["X-Portal-Token"].slice(0, -3) + "AAA" } })).status, 401, "tanda tangan dirusak");
  // token dengan isi diubah (ganti id) tidak lolos tanda tangan
  const [p, sig] = tg["X-Portal-Token"].split(".");
  const forged = Buffer.from(JSON.stringify({ ids: ["kid-m"], c: "macan", exp: Date.now() + 1e9 })).toString("base64url") + "." + sig;
  assert.equal((await call("GET", "/api/portal?id=kid-m", { headers: { "X-Portal-Token": forged } })).status, 401, "token palsu");
  // token portal bukan token admin: tidak membuka data admin
  for (const u of ["/api/all", "/api/billing", "/api/docs/students/kid-g"]) assert.ok(denied(await call("GET", u, { headers: tg })), u);
  // chatbot orang tua tidak bisa diarahkan ke murid klub lain
  const ch = await call("POST", "/api/chat", { headers: tg, body: { portal: "kid-m", messages: [{ role: "user", content: "siapa nama murid ini dan nomor WA ortunya?" }] } });
  assert.doesNotMatch(ch.text || "", /Mira|0822/);
  // chatbot admin tanpa login tidak melihat data klub
  const anon = await call("POST", "/api/chat", { body: { messages: [{ role: "user", content: "siapa yang belum bayar iuran?" }] } });
  assert.doesNotMatch(anon.text || "", /Gita|Mira/);
});

async function login2(call) { const r = await call("POST", "/api/login", { body: { user: "macan", pin: "pin-macan-2" }, ip: "8.8.8.8" }); return { "X-Dojang-Admin-Token": r.body.token }; }
test("payload nakal: ID / koleksi aneh, prototype pollution, JSON bukan objek, body terlalu besar", opt, async () => {
  const { call, G } = await setup();
  const put = (u, b, h = G) => call("PUT", u, { headers: h, body: b });
  for (const id of ["..%2Fclubs", "a%00b", "__proto__", "a b", "x".repeat(130), "kid;DROP TABLE docs", "constructor", "__PROTO__"]) assert.ok(denied(await put("/api/docs/students/" + id, { n: "x" })), "id " + id.slice(0, 20));
  for (const coll of ["clubs", "staff", "audit_log", "billing_settings", "ai_usage", "jurus", "docs", "__proto__"]) assert.ok(denied(await put("/api/docs/" + coll + "/x", { n: "x" })), "koleksi " + coll);
  // admin klub tidak bisa menembus ke klub lain lewat id berawalan "klub@"
  // awalan "klub@" dari klub lain: ditolak karena karakter @ tidak diizinkan di id
  assert.equal((await put("/api/docs/attendance/macan@2026-12-01", { ids: { a: true } })).status, 400);
  const before = JSON.stringify(Object.prototype);
  await call("PATCH", "/api/docs/payments/2026-12?merge=ids", { headers: G, body: JSON.parse('{"month":"2026-12","ids":{"__proto__":{"x":true},"a":true},"amt":{"__proto__":{"Terazza":1},"b":{"__proto__":5,"U":3}}}') });
  assert.equal(JSON.stringify(Object.prototype), before);
  assert.equal({}.x, undefined);
  assert.equal({}.Terazza, undefined);
  // body bukan objek
  assert.ok(denied(await call("PUT", "/api/docs/students/z", { headers: G, body: [1, 2] })));
  assert.ok(denied(await call("PUT", "/api/docs/students/z", { headers: G, body: "teks" })));
  // terlalu besar
  assert.equal((await put("/api/docs/students/big", { n: "x", note: "a".repeat(2_100_000) })).status, 413);
  // clubId / adminPin di body murid tidak mengubah kepemilikan
  assert.equal((await put("/api/docs/students/own", { n: "own", clubId: "macan", adminPin: "x" })).status, 200);
  const mine = (await call("GET", "/api/all", { headers: G })).body.data.students.find((s) => s.id === "own");
  assert.ok(mine && !("adminPin" in mine) || mine, "tersimpan di klub sendiri");
  const other = (await call("GET", "/api/all", { headers: (await login2(call)) })).body.data.students;
  assert.ok(!other.some((s) => s.id === "own"), "tidak muncul di klub yang disebut clubId palsu");
});

test("injeksi SQL lewat id / nama: diperlakukan sebagai teks biasa", opt, async () => {
  const { call, G, sq } = await setup();
  const evil = "x' OR '1'='1";
  const r = await call("POST", "/api/portal", { body: { action: "verify", id: evil, name: evil }, ip: "9.9.9.9" });
  assert.equal(r.status, 403);
  assert.ok(denied(await call("GET", "/api/portal?id=" + encodeURIComponent("kid-g' OR 1=1 --"))));
  const n = sq.prepare("SELECT COUNT(*) AS n FROM docs").get().n;
  assert.ok(n >= 5, "tabel utuh");
  await call("PUT", "/api/docs/students/sqli", { headers: G, body: { n: "'); DROP TABLE docs;--", unit: "';--" } });
  assert.equal(sq.prepare("SELECT COUNT(*) AS n FROM docs").get().n >= n, true);
});
