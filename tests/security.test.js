// Test pengamanan hasil audit keamanan: token Super Admin, batas login per akun, rahasia token pelatih,
// dokumen tanpa pemilik, daftar koleksi, logo/gambar, nama anak di portal, tarif publik, path deploy, PIN admin.
// Jalankan: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { HAS_SQLITE, world } = require("./_harness.js");

const opt = { skip: HAS_SQLITE ? false : "butuh Node 22.5+ (node:sqlite)" };
const b64u = b => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const payloadOf = tok => JSON.parse(Buffer.from(tok.split(".")[0].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString());
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==";
const EVIL = 'data:image/png;base64,AAAA" onerror="alert(1)';

test("token Super Admin tidak memuat hash PIN yang bisa ditebak offline", opt, async () => {
  const w = await world();
  const r = await w.call("POST", "/api/login", { body: { user: "superadmin", pin: "super-test-2026-abc" } });
  assert.equal(r.status, 200);
  const p = payloadOf(r.body.token);
  // versi lama: 10 karakter pertama SHA-256("s|" + PIN) → bisa dicocokkan dengan tebakan PIN tanpa server
  const old = b64u(crypto.createHash("sha256").update("s|super-test-2026-abc").digest()).slice(0, 10);
  assert.notEqual(p.pv, old);
  assert.ok(!String(p.pv).startsWith(old));
  const H = { "X-Dojang-Admin-Token": r.body.token };
  assert.equal((await w.call("GET", "/api/all", { headers: H })).status, 200);
  // PIN Super Admin diganti → token lama tidak berlaku
  w.env.SUPERADMIN_PIN = "pin-baru-super-2027";
  assert.equal((await w.call("GET", "/api/all", { headers: H })).status, 401);
});

test("batas login admin per username: tebakan dari banyak IP tetap dihentikan", opt, async () => {
  const w = await world();
  for (let i = 0; i < 20; i++) {
    const r = await w.call("POST", "/api/login", { body: { user: "garuda", pin: "tebak-" + i }, ip: "9.9.9." + i });
    assert.equal(r.status, 403);
  }
  const blok = await w.call("POST", "/api/login", { body: { user: "garuda", pin: "tebak-x" }, ip: "9.9.8.1" });
  assert.equal(blok.status, 429, "percobaan ke-21 untuk akun yang sama ditolak walau dari IP baru");
  // akun lain tidak terpengaruh
  assert.equal((await w.call("POST", "/api/login", { body: { user: "macan", pin: "pin-macan-2" }, ip: "9.9.8.2" })).status, 200);
});

test("login pelatih: batas atomik per akun (paralel dari banyak IP maksimal 5 diproses)", opt, async () => {
  const w = await world();
  const G = await w.login("garuda", "pin-garuda-1");
  await w.call("POST", "/api/staff", { headers: G, body: { action: "save", username: "budi", name: "Budi", password: "rahasia123" } });
  const rs = await Promise.all(Array.from({ length: 20 }, (_, i) =>
    w.call("POST", "/api/staff", { body: { action: "login", club: "garuda", username: "budi", password: "salah-" + i + "a1" }, ip: "6.6.6." + i })));
  assert.equal(rs.filter(r => r.status === 401).length, 5);
  assert.equal(rs.filter(r => r.status === 429).length, 15);
  // admin memberi sandi baru → kunci akun dibuka
  await w.call("POST", "/api/staff", { headers: G, body: { action: "save", username: "budi", name: "Budi", password: "sandibaru99" } });
  assert.equal((await w.call("POST", "/api/staff", { body: { action: "login", club: "garuda", username: "budi", password: "sandibaru99" }, ip: "6.6.7.1" })).status, 200);
  // paralel dari satu IP: maksimal 15 diproses
  const w2 = await world();
  const rs2 = await Promise.all(Array.from({ length: 30 }, (_, i) =>
    w2.call("POST", "/api/staff", { body: { action: "login", club: "garuda", username: "u" + i + "xx", password: "x" }, ip: "6.6.9.9" })));
  assert.equal(rs2.filter(r => r.status === 429).length, 15);
});

test("token pelatih wajib TOKEN_SECRET (tidak lagi memakai PIN Super Admin sebagai cadangan)", opt, async () => {
  const w = await world({ TOKEN_SECRET: "" });
  const r = await w.call("POST", "/api/staff", { body: { action: "login", club: "garuda", username: "budi", password: "rahasia123" } });
  assert.equal(r.status, 500);
  // token yang ditandatangani dengan PIN Super Admin ditolak
  const payload = b64u(JSON.stringify({ c: "garuda", u: "budi", pv: "x", exp: Date.now() + 864e5 }));
  const sig = b64u(crypto.createHmac("sha256", "dojang-staff-v2|super-test-2026-abc").update(payload).digest());
  assert.equal((await w.call("GET", "/api/staff", { headers: { "X-Dojang-Token": payload + "." + sig } })).status, 401);
});

test("dokumen tanpa clubId tidak bisa dibaca, ditimpa, atau dihapus klub mana pun", opt, async () => {
  const w = await world();
  const G = await w.login("garuda", "pin-garuda-1");
  w.put("students", "yatim-1", { n: "Data Lama", wa: "08123" });
  assert.equal((await w.call("PUT", "/api/docs/students/yatim-1", { headers: G, body: { n: "Diklaim" } })).status, 403);
  assert.equal((await w.call("PATCH", "/api/docs/students/yatim-1", { headers: G, body: { n: "Diklaim" } })).status, 403);
  await w.call("DELETE", "/api/docs/students/yatim-1", { headers: G });
  assert.deepEqual(w.dbRow("students", "yatim-1"), { n: "Data Lama", wa: "08123" });
});

test("API umum hanya menerima koleksi data klub yang dikenal", opt, async () => {
  const w = await world();
  const G = await w.login("garuda", "pin-garuda-1");
  for (const c of ["gudang", "staff_rl", "billing_settings", "pose_cfg"])
    assert.equal((await w.call("PUT", "/api/docs/" + c + "/x1", { headers: G, body: { a: 1 } })).status, 403, c);
  for (const c of ["students", "payments", "leads", "settings", "tc_absen", "coach_evaluations"])
    assert.equal((await w.call("PUT", "/api/docs/" + c + "/x1", { headers: G, body: { a: 1 } })).status, 200, c);
});

test("logo/gambar: hanya data URI base64 gambar; teks yang bisa keluar dari atribut src ditolak/dibuang", opt, async () => {
  const w = await world();
  const G = await w.login("garuda", "pin-garuda-1");
  assert.equal((await w.call("PUT", "/api/docs/settings/logo", { headers: G, body: { data: EVIL } })).status, 400);
  assert.equal((await w.call("PUT", "/api/docs/settings/logo", { headers: G, body: { data: "javascript:alert(1)" } })).status, 400);
  assert.equal((await w.call("PUT", "/api/docs/settings/logo", { headers: G, body: { data: PNG } })).status, 200);
  assert.equal((await w.call("PUT", "/api/docs/settings/logo", { headers: G, body: { data: "" } })).status, 200);
  // logo nakal yang sudah terlanjur tersimpan tidak pernah dikirim ke halaman publik / Super Admin
  w.put("settings", "garuda@logo", { data: EVIL, clubId: "garuda" });
  const pub = await w.call("GET", "/api/coach?club=garuda");
  assert.equal(pub.body.club.logo, "");
  w.put("clubs", "macan", { ...w.dbRow("clubs", "macan"), logo: EVIL });
  const S = await w.login("superadmin", "super-test-2026-abc");
  const all = await w.call("GET", "/api/all", { headers: S });
  assert.equal(all.body.clubs.find(c => c.id === "macan").logo, "");
  const bill = await w.call("GET", "/api/billing?club=macan");
  assert.equal(bill.body.club.logo, "");
  // Super Admin menyimpan logo klub: teks nakal dibuang
  await w.call("PATCH", "/api/docs/clubs/macan", { headers: S, body: { logo: EVIL } });
  assert.equal(w.dbRow("clubs", "macan").logo, "");
});

test("portal: kata nama yang terlihat di ID murid tidak cukup, harus nama lengkap", opt, async () => {
  const w = await world();
  w.put("students", "alya-g", { n: "Alya Putri Lestari", clubId: "garuda" });
  const v = name => w.call("POST", "/api/portal", { body: { action: "verify", id: "alya-g", name }, ip: "2.2.2." + name.length });
  assert.equal((await v("Alya")).status, 403, "kata 'alya' terlihat di tautan");
  assert.equal((await v("alya")).status, 403);
  assert.ok((await v("Putri")).body.token, "kata lain dari nama tetap diterima");
  assert.ok((await v("Alya Putri Lestari")).body.token);
});

test("profil publik pelatih tidak mengirim tarif unit; data pelatih tanpa riwayat bayar", opt, async () => {
  const w = await world();
  const G = await w.login("garuda", "pin-garuda-1");
  await w.call("PUT", "/api/docs/units/utama", { headers: G, body: { name: "Utama", fee: 350000 } });
  await w.call("PUT", "/api/docs/students/s1", { headers: G, body: { n: "Sari", unit: "Utama", paidMonths: ["2026-11"], wa: "0812", fee: 300000 } });
  const pub = await w.call("GET", "/api/coach?club=garuda");
  assert.equal(pub.status, 200);
  assert.ok(pub.body.units.length && pub.body.units.every(u => !("fee" in u)));
  await w.call("POST", "/api/staff", { headers: G, body: { action: "save", username: "budi", name: "Budi", password: "rahasia123" } });
  const lg = await w.call("POST", "/api/staff", { body: { action: "login", club: "garuda", username: "budi", password: "rahasia123" } });
  const st = await w.call("GET", "/api/staff", { headers: { "X-Dojang-Token": lg.body.token } });
  const s1 = st.body.students.find(s => s.id === "s1");
  assert.ok(s1 && !("paidMonths" in s1) && !("wa" in s1) && !("fee" in s1));
});

test("deploy: path file wajib relatif biasa (tanpa '..'), dicek sebelum menghubungi GitHub", opt, async () => {
  const w = await world();
  const S = await w.login("superadmin", "super-test-2026-abc");
  const orig = global.fetch;
  let called = 0;
  global.fetch = async () => { called++; throw new Error("tidak boleh dipanggil"); };
  try {
    for (const p of ["../../collaborators/x", "/etc/passwd", "js/../../x", "a//b", ".git/config", "js/app.js?ref=x"]) {
      const r = await w.call("POST", "/api/deploy", { headers: S, body: { token: "t", files: [{ path: p, content: "x" }] } });
      assert.equal(r.status, 400, p);
    }
    assert.equal(called, 0);
  } finally { global.fetch = orig; }
});

test("PIN admin klub minimal 6 karakter", opt, async () => {
  const w = await world();
  const S = await w.login("superadmin", "super-test-2026-abc");
  assert.equal((await w.call("PUT", "/api/docs/clubs/elang", { headers: S, body: { name: "Elang", adminPin: "1234" } })).status, 400);
  assert.equal((await w.call("PATCH", "/api/docs/clubs/macan", { headers: S, body: { adminPin: "12345" } })).status, 400);
  assert.equal((await w.call("PUT", "/api/docs/clubs/elang", { headers: S, body: { name: "Elang", adminPin: "elang-2026" } })).status, 200);
  assert.ok(w.dbRow("clubs", "elang").adminPinHash);
});

test("ID dokumen baru di aplikasi admin memakai generator kriptografi", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "js", "app-admin.js"), "utf8");
  const line = src.split("\n").find(l => l.startsWith("const __rid"));
  assert.ok(line && /crypto\.getRandomValues/.test(line) && !/Math\.random/.test(line));
});

test("portal: nama anak saja tidak cukup bila nomor WA orang tua tercatat", opt, async () => {
  const w = await world();
  w.put("students", "rafi-g", { n: "Rafi Pratama", clubId: "garuda", wa: "0812-3456-7788" });
  w.put("students", "sasa-g", { n: "Sasa Pratama", clubId: "garuda", wa: "081234567788" });   // saudara (WA sama)
  w.put("students", "tanpa-g", { n: "Tono Wijaya", clubId: "garuda" });                     // tanpa nomor WA
  let ip = 0;
  const v = (id, name, wa) => w.call("POST", "/api/portal", { body: { action: "verify", id, name, wa }, ip: "3.3.4." + ++ip });
  assert.equal((await v("rafi-g", "Rafi Pratama")).status, 403, "tanpa 4 angka WA");
  assert.equal((await v("rafi-g", "Rafi Pratama", "1234")).status, 403, "4 angka salah");
  const ok = await v("rafi-g", "Rafi Pratama", "7788");
  assert.ok(ok.body.token);
  assert.deepEqual(ok.body.ids.sort(), ["rafi-g", "sasa-g"]);
  assert.ok((await v("rafi-g", "Sasa", "7788")).body.token, "nama saudara + WA");
  assert.equal((await v("rafi-g", "Orang Lain", "7788")).status, 403, "WA benar tapi nama salah");
  assert.ok((await v("tanpa-g", "Tono Wijaya")).body.token, "murid tanpa WA: cukup nama");
});

test("PIN admin klub baru minimal 8 karakter, huruf dan angka", opt, async () => {
  const w = await world();
  const S = await w.login("superadmin", "super-test-2026-abc");
  for (const pin of ["abc123", "abcdefgh", "12345678"])
    assert.equal((await w.call("PATCH", "/api/docs/clubs/macan", { headers: S, body: { adminPin: pin } })).status, 400, pin);
  assert.equal((await w.call("PATCH", "/api/docs/clubs/macan", { headers: S, body: { adminPin: "macan2027x" } })).status, 200);
});
