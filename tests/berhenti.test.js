// Murid berhenti (keluar dari klub) dan tunggakan murid cuti. Berhenti disimpan sebagai cuti + keluar:
// tidak dihitung kuota paket, tidak ditagih sejak tanggal berhenti, tapi tunggakan sebelumnya tetap ada.
// Murid cuti juga tetap punya tunggakan bulan sebelum cuti. Jalankan: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { HAS_SQLITE, world } = require("./_harness.js");

const opt = { skip: HAS_SQLITE ? false : "butuh Node 22.5+ (node:sqlite)" };
const chatMod = () => import(pathToFileURL(path.join(__dirname, "..", "functions", "api", "chat.js")).href);
const TODAY = "2026-12-03";
const raw = () => ({
  data: {
    students: [
      { id: "a", n: "Andi", unit: "A", daftar: "2026-09-01", cuti: true, cutiTgl: "2026-11-20" },
      { id: "b", n: "Bima", unit: "A", daftar: "2026-08-01", cuti: true, cutiTgl: "2026-10-15", keluar: true, keluarTgl: "2026-10-15" },
      { id: "c", n: "Citra", unit: "A", daftar: "2026-08-01", cuti: true, cutiTgl: "2026-09-01", keluar: true, keluarTgl: "2026-09-01" },
      { id: "d", n: "Dewi", unit: "A", daftar: "2026-09-01" },
    ],
    attendance: [],
    payments: ["2026-09", "2026-10", "2026-11", "2026-12"].map((m) => ({ id: m, ids: { d: true } })),
    pengumuman: [], settings: [], units: [{ id: "a", name: "A", fee: 300000 }],
  },
});

test("chatbot admin: tunggakan sebelum cuti / berhenti tetap dihitung, bulan sesudahnya tidak", async () => {
  const chat = await chatMod();
  const owed = Object.fromEntries(chat.clubFacts("admin", raw(), TODAY).list.map((x) => [x.id, x.owed]));
  // Andi cuti 20 Nov: Nov tercover cuti < separuh bulan → tetap ditagih; Des cuti penuh → bebas
  assert.deepEqual(owed.a, ["2026-09", "2026-10", "2026-11"]);
  // Bima berhenti 15 Okt: Okt tercover >= separuh bulan → bebas (aturan separuh bulan); Sep tetap tunggakan
  assert.deepEqual(owed.b, ["2026-09"]);
  assert.deepEqual(owed.c, []);
  const a = chat.quickAnswer("admin", raw(), "siapa yang belum bayar iuran?", TODAY);
  assert.match(a, /Andi \(A\) \[cuti\]: 2026-09, 2026-10, 2026-11/);
  assert.match(a, /Bima \(A\) \[sudah berhenti\]: 2026-09/);
  assert.doesNotMatch(a, /Citra|Dewi/);
  const ctx = chat.clubContext("admin", raw(), TODAY);
  assert.match(ctx, /Bima[^\n]*SUDAH BERHENTI[^\n]*belum bayar: 2026-09/);
  assert.doesNotMatch(ctx, /Citra/, "murid berhenti tanpa tunggakan tidak disebut");
  assert.match(ctx, /Murid aktif: 1, cuti: 1/, "murid berhenti tidak dihitung cuti");
  assert.match(chat.quickAnswer("admin", raw(), "berapa jumlah murid?", TODAY), /Murid aktif: 1 \(ditambah 1 cuti\)/);
});

test("chatbot orang tua: anak cuti / berhenti tetap diberi tahu tunggakan sebelumnya", async () => {
  const chat = await chatMod();
  const pays = [{ month: "2026-10", lunas: false }, { month: "2026-11", lunas: true }, { month: "2026-12", lunas: false, cuti: true }];
  const cuti = chat.quickAnswer("ortu", { student: { n: "Andi", daftar: "2026-09-01", cuti: true }, payments: pays }, "iuran belum bayar?", TODAY);
  assert.match(cuti, /sedang cuti.*2026-10/);
  const kel = chat.quickAnswer("ortu", { student: { n: "Bima", daftar: "2026-09-01", cuti: true, keluar: true }, payments: pays }, "iuran belum bayar?", TODAY);
  assert.match(kel, /sudah berhenti.*2026-10/);
  assert.doesNotMatch(kel, /2026-12/);
  const lunas = chat.quickAnswer("ortu", { student: { n: "Andi", daftar: "2026-09-01", cuti: true }, payments: [{ month: "2026-10", lunas: true }] }, "iuran belum bayar?", TODAY);
  assert.match(lunas, /sedang cuti/);
  assert.doesNotMatch(lunas, /belum tercatat/);
  assert.match(chat.portalContext({ student: { n: "Bima", keluar: true, keluarTgl: "2026-10-15", cuti: true }, payments: [] }, TODAY), /SUDAH BERHENTI dari klub sejak 2026-10-15/);
});

test("berhenti: tidak dihitung kuota paket, diaktifkan lagi dicek kuota dan masa berhenti dicatat bebas iuran", opt, async () => {
  const w = await world();
  w.put("billing_settings", "main", { plans: [{ id: "basic", name: "Basic", price: 59000, maxStudents: 2, maxUnits: 1, ai: true }] });
  w.put("clubs", "garuda", { ...w.dbRow("clubs", "garuda"), plan: "Basic" });
  const G = await w.login("garuda", "pin-garuda-1", "1.1.1.1");
  const put = (id, body) => w.call("PUT", "/api/docs/students/" + id, { headers: G, body });
  const patch = (id, body) => w.call("PATCH", "/api/docs/students/" + id, { headers: G, body });
  assert.equal((await put("a", { n: "A" })).status, 200);
  assert.equal((await put("b", { n: "B" })).status, 200);
  assert.equal((await put("c", { n: "C" })).status, 402);
  // B berhenti → slot terbuka
  assert.equal((await patch("b", { keluar: true, keluarTgl: "2026-01-10", cuti: true, cutiTgl: "2026-01-10" })).status, 200);
  assert.equal((await put("c", { n: "C" })).status, 200);
  // kuota penuh lagi: B tidak bisa diaktifkan
  const back = { keluar: false, keluarTgl: "", cuti: false, cutiTgl: "" };
  assert.equal((await patch("b", back)).status, 402);
  assert.equal((await patch("c", { cuti: true, cutiTgl: "2026-02-01" })).status, 200);
  assert.equal((await patch("b", back)).status, 200);
  const b = w.dbRow("students", "b") || w.dbRow("students", "garuda@b");
  assert.equal(b.keluar, false);
  assert.equal(b.cutiHist.length, 1);
  assert.equal(b.cutiHist[0].dari, "2026-01-10");
});
