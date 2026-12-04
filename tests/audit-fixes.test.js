// Test perbaikan hasil pemeriksaan menyeluruh: batas paket, absensi pelatih per unit, nomor WA pelatih, iuran di chatbot,
// dan kuota harian Analisa Video. Jalankan: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { HAS_SQLITE, world } = require("./_harness.js");

const opt = { skip: HAS_SQLITE ? false : "butuh Node 22.5+ (node:sqlite)" };
const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);

// Klub garuda di paket Basic (maks. 2 murid aktif, 1 unit) supaya batas mudah diuji
async function basicClub() {
  const w = await world();
  w.put("billing_settings", "main", { plans: [{ id: "basic", name: "Basic", price: 59000, maxStudents: 2, maxUnits: 1, ai: true }] });
  const row = w.dbRow("clubs", "garuda");
  w.put("clubs", "garuda", { ...row, plan: "Basic" });
  const G = await w.login("garuda", "pin-garuda-1", "1.1.1.1");
  assert.ok(G);
  return { ...w, G };
}

test("batas paket: murid cuti lalu diaktifkan (PATCH) tetap kena batas", opt, async () => {
  const { call, G } = await basicClub();
  for (const id of ["a", "b"]) assert.equal((await call("PUT", "/api/docs/students/" + id, { headers: G, body: { n: id } })).status, 200);
  assert.equal((await call("PUT", "/api/docs/students/c", { headers: G, body: { n: "c" } })).status, 402, "murid ke-3 aktif ditolak");
  // cuti boleh disimpan (tidak dihitung)
  assert.equal((await call("PUT", "/api/docs/students/c", { headers: G, body: { n: "c", cuti: true } })).status, 200);
  // tapi mengaktifkannya lagi lewat PATCH atau PUT ditolak
  assert.equal((await call("PATCH", "/api/docs/students/c", { headers: G, body: { cuti: false } })).status, 402);
  assert.equal((await call("PUT", "/api/docs/students/c", { headers: G, body: { n: "c", cuti: false } })).status, 402);
  // PATCH yang membuat murid baru juga dicek
  assert.equal((await call("PATCH", "/api/docs/students/d", { headers: G, body: { n: "d" } })).status, 402);
  // mengubah murid aktif yang sudah ada tetap boleh
  assert.equal((await call("PATCH", "/api/docs/students/a", { headers: G, body: { note: "ok" } })).status, 200);
  // setelah satu murid cuti, slot terbuka lagi
  assert.equal((await call("PATCH", "/api/docs/students/b", { headers: G, body: { cuti: true } })).status, 200);
  assert.equal((await call("PATCH", "/api/docs/students/c", { headers: G, body: { cuti: false } })).status, 200);
});

test("batas paket: unit baru lewat PATCH juga dicek", opt, async () => {
  const { call, G } = await basicClub();
  assert.equal((await call("PUT", "/api/docs/units/u1", { headers: G, body: { name: "U1" } })).status, 200);
  assert.equal((await call("PATCH", "/api/docs/units/u2", { headers: G, body: { name: "U2" } })).status, 402);
  assert.equal((await call("PATCH", "/api/docs/units/u1", { headers: G, body: { fee: 1 } })).status, 200);
});

// pelatih dengan akun dibatasi unit
async function coachWorld() {
  const w = await world();
  const G = await w.login("garuda", "pin-garuda-1", "1.1.1.1");
  await w.call("PUT", "/api/docs/students/s-a", { headers: G, body: { n: "Andi", unit: "A" } });
  await w.call("PUT", "/api/docs/students/s-b", { headers: G, body: { n: "Bima", unit: "B" } });
  await w.call("POST", "/api/staff", { headers: G, body: { action: "save", username: "pel-a", name: "Pelatih A", password: "rahasia123", perm: { absen: true, nilai: true }, units: ["A"] } });
  const lg = await w.call("POST", "/api/staff", { body: { action: "login", club: "garuda", username: "pel-a", password: "rahasia123" }, ip: "3.3.3.3" });
  assert.ok(lg.body.token);
  return { ...w, G, C: { "X-Dojang-Token": lg.body.token } };
}

test("absensi: kiriman lengkap pelatih unit A tidak menghapus centang unit B", opt, async () => {
  const { call, G, C } = await coachWorld();
  await call("PUT", "/api/docs/attendance/" + today, { headers: G, body: { date: today, ids: { "s-b": true } } });
  // aplikasi lama: kirim semua (tanpa patch)
  const r = await call("POST", "/api/staff", { headers: C, body: { action: "write", coll: "attendance", id: today, data: { ids: { "s-a": true } } } });
  assert.equal(r.status, 200);
  const all = (await call("GET", "/api/all", { headers: G })).body.data.attendance;
  assert.deepEqual(all.find(x => x.id === today).ids, { "s-a": true, "s-b": true });
});

test("nomor WA pelatih: token portal klub lain tidak membukanya", opt, async () => {
  const w = await world();
  const G = await w.login("garuda", "pin-garuda-1", "1.1.1.1");
  const M = await w.login("macan", "pin-macan-2", "2.2.2.2");
  await w.call("PUT", "/api/docs/coaches/c1", { headers: G, body: { name: "Sabeum G", wa: "0811111" } });
  await w.call("PUT", "/api/docs/students/kid-g", { headers: G, body: { n: "Gita" } });
  await w.call("PUT", "/api/docs/students/kid-m", { headers: M, body: { n: "Mira" } });
  const tg = (await w.call("POST", "/api/portal", { body: { action: "verify", id: "kid-g", name: "Gita" } })).body.token;
  const tm = (await w.call("POST", "/api/portal", { body: { action: "verify", id: "kid-m", name: "Mira" }, ip: "4.4.4.4" })).body.token;
  const wa = async t => (await w.call("GET", "/api/coach?club=garuda", { headers: { "X-Portal-Token": t } })).body.coaches[0].wa;
  assert.equal(await wa(tg), "0811111", "orang tua klub sendiri melihat WA");
  assert.equal(await wa(tm), undefined, "orang tua klub lain tidak");
});

test("chatbot orang tua: bulan sebelum anak mulai berlatih tidak dihitung belum lunas", async () => {
  const chat = await import(pathToFileURL(path.join(__dirname, "..", "functions", "api", "chat.js")).href);
  const raw = {
    student: { n: "Alya", sejak: "2026-11-15", daftar: "2026-10-05" }, // sejak = tanggal sabuk sekarang, bukan mulai latihan
    payments: [{ month: "2026-08", lunas: false }, { month: "2026-09", lunas: false }, { month: "2026-10", lunas: true }, { month: "2026-11", lunas: false }, { month: "2027-01", lunas: false }]
  };
  const a = chat.quickAnswer("ortu", raw, "iuran bulan apa yang belum bayar?", "2026-11-20");
  assert.match(a, /2026-11/);
  assert.doesNotMatch(a, /2026-08|2026-09|2027-01/);
  const cuti = chat.quickAnswer("ortu", { ...raw, student: { ...raw.student, cuti: true } }, "iuran belum bayar?", "2026-11-20");
  assert.match(cuti, /cuti/);
  const ctx = chat.portalContext(raw, "2026-11-20");
  assert.doesNotMatch(ctx, /2026-08|2026-09/);
});

test("Analisa Video: kuota harian tidak bisa dilewati dengan permintaan bersamaan, dan dikembalikan bila AI gagal", opt, async () => {
  let fail = false;
  const AI = { run: async () => { await new Promise(r => setTimeout(r, 5)); if (fail) throw new Error("down"); return { response: '{"poomsae":3,"catatan":"ok","saran":[],"keyakinan":"sedang"}' }; } };
  const w = await world({ AI, ANALYZE_DAILY_LIMIT: "3" });
  const G = await w.login("garuda", "pin-garuda-1", "1.1.1.1");
  const frames = Array(4).fill("QUJD");
  const go = () => w.call("POST", "/api/analyze", { headers: G, body: { frames, mode: "poomsae" } });
  const rs = await Promise.all(Array.from({ length: 8 }, go));
  assert.equal(rs.filter(r => r.status === 200).length, 3, "hanya 3 yang lolos");
  assert.equal(w.dbRow("ai_usage", "garuda@" + today).n, 3);
  // klub lain (kuota sendiri), AI gagal: kuota dikembalikan
  const M = await w.login("macan", "pin-macan-2", "2.2.2.2");
  fail = true;
  const r = await w.call("POST", "/api/analyze", { headers: M, body: { frames, mode: "poomsae" } });
  assert.equal(r.status, 502);
  assert.equal(w.dbRow("ai_usage", "macan@" + today).n, 0);
});
