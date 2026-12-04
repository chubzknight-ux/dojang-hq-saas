// Test aturan iuran saat cuti / libur: "separuh" (bawaan, bulan bebas bila cuti >= separuh bulan / dicentang di libur)
// dan "prorata" (dipotong per hari cuti + hari libur bulan yang dicentang, dibulatkan Rp 1.000).
// Helper klien (app-core.js, app-admin.js) dan server (_libur.js) harus memberi angka yang sama. Jalankan: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { HAS_SQLITE, world } = require("./_harness.js");
const src = require("./_src.js").appSource();

const opt = { skip: HAS_SQLITE ? false : "butuh Node 22.5+ (node:sqlite)" };
const block = (a, b) => {
  const i = src.indexOf(a), j = src.indexOf(b, i);
  assert.ok(i >= 0 && j > i, "blok " + a + " ditemukan");
  return src.slice(i, j).replace(/^[^\n]*\n/, "");
};
function client(cache = {}, Um = [], fee = 300000, extra = {}) {
  const code = block("==LIBUR-START==", "==LIBUR-END==") + "\n" + block("==IURAN-START==", "==IURAN-END==") +
    "\n;({ iuranBulan, feeOffDays, iuranMode, iurOf, dueOf, paidAmt, paidSnap, noFee, proLbl, feeAt })";
  const ctx = vm.createContext({ T: (a) => a, isEN: () => false, fmtTgl: (x) => x, esc: (x) => String(x), __cache: cache, Um, studentFee: () => fee, feeParts: (s) => [{ u: (s && s.unit) || "Utama", fee }], ROLE: "owner", ...extra });
  return vm.runInContext(code, ctx);
}
const server = () => import(pathToFileURL(path.join(__dirname, "..", "functions", "api", "_libur.js")).href);
const plain = (x) => JSON.parse(JSON.stringify(x));

const libA = { libur: true, liburDari: "2026-12-24", liburSampai: "2026-12-31", unit: "A", bebasIuran: ["2026-12"] };
const libAll = { libur: true, liburDari: "2026-12-29", liburSampai: "2027-01-03", unit: "", bebasIuran: ["2026-12", "2027-01"] };
const noTick = { libur: true, liburDari: "2026-12-01", liburSampai: "2026-12-05", unit: "", bebasIuran: [] };
const CASES = [
  // [nama, murid, pengumuman, bulan, tarif]
  ["tanpa cuti/libur", { unit: "A" }, [], "2026-12", 300000],
  ["cuti berjalan sejak 22 Nov (9 dari 30 hari)", { unit: "A", cuti: true, cutiTgl: "2026-11-22" }, [], "2026-11", 300000],
  ["cuti 10 hari di bulan 30 hari", { unit: "A", cutiHist: [{ dari: "2026-11-01", sampai: "2026-11-10" }] }, [], "2026-11", 300000],
  ["cuti 16 hari (lebih dari separuh)", { unit: "A", cutiHist: [{ dari: "2026-11-15", sampai: "2026-11-30" }] }, [], "2026-11", 300000],
  ["cuti sebulan penuh", { unit: "A", cutiHist: [{ dari: "2026-10-20", sampai: "2026-12-05" }] }, [], "2026-11", 300000],
  ["libur unit A dicentang (8 hari)", { unit: "A" }, [libA], "2026-12", 310000],
  ["libur unit A, murid unit B", { unit: "B" }, [libA], "2026-12", 310000],
  ["libur tanpa centang bulan", { unit: "A" }, [noTick], "2026-12", 310000],
  ["libur lintas tahun, bulan Januari", { unit: "A" }, [libAll], "2027-01", 310000],
  ["cuti + libur tumpang tindih dihitung sekali", { unit: "A", cutiHist: [{ dari: "2026-12-20", sampai: "2026-12-26" }] }, [libA, libAll], "2026-12", 310000],
  ["tarif kecil tetap minimal Rp 1.000", { unit: "A", cutiHist: [{ dari: "2026-11-01", sampai: "2026-11-29" }] }, [], "2026-11", 20000],
  ["tarif gratis", { unit: "A", cutiHist: [{ dari: "2026-11-01", sampai: "2026-11-10" }] }, [], "2026-11", 0],
  ["Februari (28 hari)", { unit: "A", cutiHist: [{ dari: "2027-02-01", sampai: "2027-02-07" }] }, [], "2027-02", 280000],
];

test("pro-rata: angka per kasus", () => {
  const c = client();
  const r = (i, mode) => plain(c.iuranBulan(CASES[i][2], CASES[i][1], CASES[i][3], CASES[i][4], mode));
  assert.equal(r(0, "prorata").amt, 300000);
  assert.deepEqual(r(1, "prorata"), { amt: 210000, full: 300000, off: 9, days: 30, why: "prorata" });
  assert.equal(r(2, "prorata").amt, 200000, "contoh di layar: Rp 300.000, cuti 10 hari dari 30 → Rp 200.000");
  assert.equal(r(3, "prorata").amt, 140000);
  assert.deepEqual(r(4, "prorata"), { amt: 0, full: 300000, off: 30, days: 30, why: "cuti" });
  assert.equal(r(5, "prorata").amt, 230000, "31 hari, libur 24-31 = 8 hari → 310.000 × 23/31");
  assert.equal(r(6, "prorata").amt, 310000, "libur unit lain tidak memotong");
  assert.equal(r(7, "prorata").amt, 310000, "libur tanpa centang tidak memotong");
  assert.equal(r(8, "prorata").amt, 280000, "1-3 Januari → 28/31");
  assert.equal(r(9, "prorata").off, 12, "20-26 cuti + 24-31 libur = 20..31");
  assert.equal(r(10, "prorata").amt, 1000);
  assert.equal(r(11, "prorata").amt, 0);
  assert.equal(r(12, "prorata").amt, 210000);
});

test("separuh bulan (bawaan) tetap seperti sebelumnya", () => {
  const c = client();
  const r = (i) => plain(c.iuranBulan(CASES[i][2], CASES[i][1], CASES[i][3], CASES[i][4], "separuh"));
  assert.equal(r(1).amt, 300000, "cuti 9 hari: tarif penuh");
  assert.equal(r(2).amt, 300000);
  assert.deepEqual([r(3).amt, r(3).why], [0, "cuti"], "cuti 16 dari 30 hari: bebas");
  assert.deepEqual([r(5).amt, r(5).why], [0, "libur"], "bulan dicentang di libur: bebas");
  assert.equal(r(6).amt, 310000);
  assert.equal(r(7).amt, 310000);
});

test("klien dan server menghitung sama untuk semua kasus dan kedua aturan", async () => {
  const c = client(), sv = await server();
  for (const mode of ["separuh", "prorata"])
    for (const [nm, st, list, m, fee] of CASES)
      assert.deepEqual(plain(c.iuranBulan(list, st, m, fee, mode)), plain(sv.iuranBulan(list, st, m, fee, mode)), mode + ": " + nm);
});

test("admin: aturan dibaca dari settings/iuran; noFee hanya untuk bebas penuh, label pro-rata", () => {
  const st = { unit: "A", cutiHist: [{ dari: "2026-11-01", sampai: "2026-11-10" }] };
  const sep = client({ settings: [] });
  assert.equal(sep.iuranMode(), "separuh");
  assert.equal(sep.dueOf(st, "2026-11"), 300000);
  assert.equal(sep.proLbl(st, "2026-11"), "");
  const pr = client({ settings: [{ id: "logo", data: "" }, { id: "iuran", mode: "prorata" }] });
  assert.equal(pr.iuranMode(), "prorata");
  assert.equal(pr.dueOf(st, "2026-11"), 200000);
  assert.equal(pr.noFee(st, "2026-11"), "", "sebagian dipotong tetap ditagih");
  assert.equal(pr.proLbl(st, "2026-11"), "pro-rata 20/30 hari");
  const full = { unit: "A", cuti: true, cutiTgl: "2026-10-01" };
  assert.equal(pr.noFee(full, "2026-11"), "cuti");
  assert.equal(pr.paidAmt(full, "2026-11"), 300000, "ditandai lunas walau bebas: dihitung tarif penuh");
  const libur = client({ settings: [{ id: "iuran", mode: "prorata" }] }, [libA], 310000);
  assert.equal(libur.dueOf({ unit: "A" }, "2026-12"), 230000);
  assert.equal(libur.noFee({ unit: "A" }, "2026-12"), "");
  assert.equal(client({}, [libA]).noFee({ unit: "A" }, "2026-12"), "libur", "separuh: bulan dicentang bebas");
});

test("portal: tarif unit dikirim benar (bukan Rp 500.000) dan iuran bulan ini dipotong pro-rata", opt, async () => {
  const { call, login } = await world();
  const G = await login("garuda", "pin-garuda-1", "1.1.1.1");
  const ymNow = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7);
  const days = new Date(Date.UTC(+ymNow.slice(0, 4), +ymNow.slice(5, 7), 0)).getUTCDate();
  const put = async (coll, id, body) => assert.equal((await call("PUT", "/api/docs/" + coll + "/" + id, { headers: G, body })).status, 200, coll + "/" + id);
  await put("units", "a", { name: "A", fee: 300000 });
  await put("students", "s-a", { n: "Andi", unit: "A", cutiHist: [{ dari: ymNow + "-01", sampai: ymNow + "-10" }] });
  await put("students", "s-k", { n: "Kiki", unit: "A", fee: 150000 });
  // aturan bawaan: separuh bulan → 10 hari cuti tetap tarif penuh
  let r = await call("GET", "/api/portal?id=s-a", { headers: G });
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.iuran.mode, r.body.iuran.full, r.body.iuran.amt], ["separuh", 300000, 300000]);
  assert.equal((await call("GET", "/api/portal?id=s-k", { headers: G })).body.iuran.full, 150000, "tarif khusus murid");
  // aturan pro-rata
  await put("settings", "iuran", { mode: "prorata" });
  await put("payments", ymNow, { ids: {} });
  r = await call("GET", "/api/portal?id=s-a", { headers: G });
  const exp = Math.round(300000 * (days - 10) / days / 1000) * 1000;
  assert.deepEqual([r.body.iuran.mode, r.body.iuran.amt, r.body.iuran.why, r.body.iuran.off], ["prorata", exp, "prorata", 10]);
  const pm = r.body.payments.find((p) => p.month === ymNow);
  assert.deepEqual([pm.lunas, pm.amt, pm.prorata], [false, exp, true]);
  // sudah lunas: tidak ada tagihan
  await put("payments", ymNow, { ids: { "s-a": true } });
  r = await call("GET", "/api/portal?id=s-a", { headers: G });
  assert.deepEqual(r.body.payments.find((p) => p.month === ymNow), { id: ymNow, month: ymNow, lunas: true });
});

test("chatbot admin: aturan pro-rata — bulan yang hanya dipotong sebagian tetap tunggakan, sebulan penuh cuti tidak", async () => {
  const chat = await import(pathToFileURL(path.join(__dirname, "..", "functions", "api", "chat.js")).href);
  const raw = (mode) => ({
    data: {
      students: [
        { id: "a", n: "Andi", unit: "A", daftar: "2026-09-01", cutiHist: [{ dari: "2026-10-01", sampai: "2026-10-31" }] },
        { id: "b", n: "Bima", unit: "A", daftar: "2026-09-01", cutiHist: [{ dari: "2026-11-01", sampai: "2026-11-20" }] },
      ],
      attendance: [],
      payments: [{ id: "2026-10", ids: {} }, { id: "2026-11", ids: {} }, { id: "2026-12", ids: { a: true, b: true } }],
      pengumuman: [],
      settings: mode ? [{ id: "iuran", mode }] : [],
    },
  });
  const owed = (mode) => Object.fromEntries(chat.clubFacts("admin", raw(mode), "2026-12-03").list.map((x) => [x.id, x.owed]));
  assert.deepEqual(owed(""), { a: ["2026-11"], b: ["2026-10"] }, "separuh: Bima cuti 20/30 hari → November bebas");
  assert.deepEqual(owed("prorata"), { a: ["2026-11"], b: ["2026-10", "2026-11"] }, "pro-rata: November Bima dipotong, tetap ditagih");
});

// Murid 2 unit (mis. Terazza + Chevalier PIK 2): iuran tiap unit, libur satu unit hanya menghapus / memotong iuran unit itu
const TWO = [{ u: "Terazza", fee: 300000 }, { u: "Chevalier PIK 2", fee: 250000 }];
const libCv = { libur: true, liburDari: "2026-12-01", liburSampai: "2026-12-31", unit: "Chevalier PIK 2", bebasIuran: ["2026-12"] };
const libCvHalf = { libur: true, liburDari: "2026-12-22", liburSampai: "2026-12-31", unit: "chevalier pik 2 ", bebasIuran: ["2026-12"] };
const libAllDec = { libur: true, liburDari: "2026-12-01", liburSampai: "2026-12-31", unit: "", bebasIuran: ["2026-12"] };
const MULTI = [
  // [nama, murid, pengumuman, rincian tarif]
  ["2 unit tanpa libur", { unit: "Terazza", unit2: ["Chevalier PIK 2"] }, [], TWO],
  ["Chevalier libur sebulan", { unit: "Terazza", unit2: ["Chevalier PIK 2"] }, [libCv], TWO],
  ["Chevalier libur 10 hari", { unit: "Terazza", unit2: ["Chevalier PIK 2"] }, [libCvHalf], TWO],
  ["semua unit libur", { unit: "Terazza", unit2: ["Chevalier PIK 2"] }, [libAllDec], TWO],
  ["cuti sebulan", { unit: "Terazza", unit2: ["Chevalier PIK 2"], cutiHist: [{ dari: "2026-11-20", sampai: "2027-01-05" }] }, [], TWO],
  ["Chevalier gratis (tarif 0), Chevalier libur", { unit: "Terazza", unit2: ["Chevalier PIK 2"] }, [libCv], [TWO[0], { ...TWO[1], fee: 0 }]],
];

test("2 unit: iuran tiap unit, libur satu unit hanya menghapus iuran unit itu", () => {
  const c = client();
  const r = (i, mode) => plain(c.iuranBulan(MULTI[i][2], MULTI[i][1], "2026-12", MULTI[i][3], mode));
  for (const mode of ["separuh", "prorata"]) {
    assert.deepEqual([r(0, mode).amt, r(0, mode).full, r(0, mode).why], [550000, 550000, ""], mode + ": 2x iuran");
    assert.deepEqual([r(1, mode).amt, r(1, mode).why], [300000, "prorata"], mode + ": Chevalier libur → bayar Terazza saja");
    assert.deepEqual([r(3, mode).amt, r(3, mode).why], [0, "libur"], mode + ": semua unit libur → bebas");
    assert.deepEqual([r(4, mode).amt, r(4, mode).why], [0, "cuti"], mode + ": cuti sebulan → bebas");
    assert.deepEqual([r(5, mode).amt, r(5, mode).why], [300000, ""], mode + ": unit gratis yang libur tidak mengubah apa-apa");
  }
  assert.equal(r(2, "separuh").amt, 300000, "separuh: bulan dicentang di libur Chevalier → iuran Chevalier bebas");
  assert.equal(r(2, "prorata").amt, 300000 + Math.round(250000 * 21 / 31 / 1000) * 1000, "pro-rata: Chevalier dipotong 10/31 hari, Terazza penuh");
  assert.deepEqual(r(2, "prorata").parts.map((p) => [p.u, p.why]), [["Terazza", ""], ["Chevalier PIK 2", "prorata"]]);
});

test("2 unit: klien dan server menghitung sama", async () => {
  const c = client(), sv = await server();
  for (const mode of ["separuh", "prorata"])
    for (const [nm, st, list, parts] of MULTI)
      assert.deepEqual(plain(c.iuranBulan(list, st, "2026-12", parts, mode)), plain(sv.iuranBulan(list, st, "2026-12", parts, mode)), mode + ": " + nm);
});

test("2 unit: rincian tarif server (tarif unit, tarif khusus unit utama, tarif khusus per unit tambahan)", async () => {
  const sv = await server();
  const units = [{ name: "Terazza", fee: 300000 }, { id: "chevalier-pik-2", name: "Chevalier PIK 2", fee: 250000 }];
  assert.deepEqual(sv.feeParts({ unit: "Terazza", unit2: ["Chevalier PIK 2"] }, units), TWO);
  assert.equal(sv.feeOf({ unit: "Terazza", unit2: ["Chevalier PIK 2"] }, units), 550000, "2 unit = 2x iuran");
  assert.deepEqual(sv.feeParts({ unit: "Terazza", unit2: ["Chevalier PIK 2"], fee: 200000, feeU: { "chevalier-pik-2": 0 } }, units),
    [{ u: "Terazza", fee: 200000 }, { u: "Chevalier PIK 2", fee: 0 }], "tarif khusus (mis. gratis di unit kedua)");
  assert.equal(sv.feeOf({ unit: "Terazza", unit2: ["terazza"] }, units), 300000, "unit tambahan sama dengan unit utama tidak dihitung dua kali");
});

test("portal & chatbot: murid 2 unit, libur Chevalier dicentang → hanya bayar Terazza; tidak dianggap bebas", opt, async () => {
  const { call, login } = await world();
  const G = await login("garuda", "pin-garuda-1", "1.1.1.1");
  const ym = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7);
  const days = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
  const put = async (coll, id, body) => assert.equal((await call("PUT", "/api/docs/" + coll + "/" + id, { headers: G, body })).status, 200, coll + "/" + id);
  await put("units", "terazza", { name: "Terazza", fee: 300000 });
  await put("units", "chevalier-pik-2", { name: "Chevalier PIK 2", fee: 250000 });
  await put("students", "ed", { n: "Edbert Valentine", unit: "Terazza", unit2: ["Chevalier PIK 2"] });
  await put("pengumuman", "lib", { judul: "Libur", libur: true, unit: "Chevalier PIK 2", liburDari: ym + "-01", liburSampai: ym + "-" + days, mulai: ym + "-01", sampai: ym + "-" + days, bebasIuran: [ym] });
  await put("payments", ym, { ids: {} });
  const r = await call("GET", "/api/portal?id=ed", { headers: G });
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.iuran.full, r.body.iuran.amt, r.body.iuran.why], [550000, 300000, "prorata"]);
  assert.deepEqual(r.body.iuran.parts.map((p) => [p.u, p.amt, p.why]), [["Terazza", 300000, ""], ["Chevalier PIK 2", 0, "libur"]]);
  const pm = r.body.payments.find((p) => p.month === ym);
  assert.deepEqual([pm.lunas, pm.amt, !!pm.libur], [false, 300000, false], "bulan ini tetap ditagih Terazza");
  const chat = await import(pathToFileURL(path.join(__dirname, "..", "functions", "api", "chat.js")).href);
  const raw = { data: { students: [{ id: "ed", n: "Edbert", unit: "Terazza", unit2: ["Chevalier PIK 2"], daftar: "2026-01-01" }], attendance: [], payments: [{ id: "2026-12", ids: {} }],
    pengumuman: [libCv], units: [{ name: "Terazza", fee: 300000 }, { name: "Chevalier PIK 2", fee: 250000 }], settings: [] } };
  assert.deepEqual(chat.clubFacts("admin", raw, "2026-12-10").list[0].owed, ["2026-12"], "libur Chevalier tidak membebaskan iuran Terazza");
});

// Murid baru (isian Mulai latihan = masuk): bulan pertama ikut aturan klub
const BARU = [
  ["masuk 20 Des (19 dari 31 hari belum latihan)", { unit: "A", masuk: "2026-12-20" }, "2026-12"],
  ["masuk 16 Nov (15 dari 30 hari)", { unit: "A", masuk: "2026-11-16" }, "2026-11"],
  ["masuk 10 Nov", { unit: "A", masuk: "2026-11-10" }, "2026-11"],
  ["bulan sebelum masuk", { unit: "A", masuk: "2027-01-05" }, "2026-12"],
  ["masuk tanggal 1", { unit: "A", masuk: "2026-12-01" }, "2026-12"],
  ["masuk 20 Des + 2 unit", { unit: "A", unit2: ["B"], masuk: "2026-12-20" }, "2026-12", [{ u: "A", fee: 310000 }, { u: "B", fee: 155000 }]],
];
test("murid baru: bulan pertama ikut aturan klub (pro-rata per hari / separuh bulan)", async () => {
  const c = client(), sv = await server();
  const r = (i, mode) => plain(c.iuranBulan([], BARU[i][1], BARU[i][2], BARU[i][3] || 310000, mode));
  assert.deepEqual([r(0, "prorata").amt, r(0, "prorata").why], [Math.round(310000 * 12 / 31 / 1000) * 1000, "prorata"], "pro-rata 12/31 hari");
  assert.deepEqual([r(1, "separuh").amt, r(1, "separuh").why], [0, "baru"], "separuh: masuk setelah pertengahan → gratis");
  assert.deepEqual([r(2, "separuh").amt, r(2, "separuh").why], [310000, ""], "separuh: masuk sebelum pertengahan → penuh");
  for (const mode of ["separuh", "prorata"]) {
    assert.deepEqual([r(3, mode).amt, r(3, mode).why], [0, "baru"], mode + ": belum masuk");
    assert.deepEqual([r(4, mode).amt, r(4, mode).why], [310000, ""], mode + ": masuk tanggal 1 = penuh");
    for (const [nm, st, m, parts] of BARU)
      assert.deepEqual(plain(c.iuranBulan([], st, m, parts || 310000, mode)), plain(sv.iuranBulan([], st, m, parts || 310000, mode)), mode + ": " + nm);
  }
  assert.equal(c.noFee({ unit: "A", masuk: "2027-01-05" }, "2026-12"), "baru");
});

test("tarif naik: bulan lama tetap tarif lama (riwayat tarif unit), klien = server", async () => {
  const c = client(), sv = await server();
  const u = { name: "Terazza", fee: 350000, feeHist: [{ dari: "0000-00", fee: 300000 }, { dari: "2027-01", fee: 350000 }] };
  for (const [m, f] of [["2026-11", 300000], ["2026-12", 300000], ["2027-01", 350000], ["2027-06", 350000], ["", 350000]]) {
    assert.equal(c.feeAt(u, m), f, "klien " + m);
    assert.equal(sv.feeAt(u, m), f, "server " + m);
  }
  assert.equal(sv.feeOf({ unit: "Terazza" }, [u], "2026-12"), 300000);
  assert.equal(sv.feeOf({ unit: "Terazza" }, [u], "2027-02"), 350000);
  assert.equal(c.feeAt({ fee: 250000 }, "2026-12"), 250000, "tanpa riwayat: tarif sekarang");
});

test("lunas: nominal yang disimpan saat dicentang dipakai (tarif naik tidak mengubah bulan lama), per unit", () => {
  const st = { id: "ed", unit: "Terazza", unit2: ["Chevalier PIK 2"] };
  const P = [{ id: "2026-11", ids: { ed: true }, amt: { ed: { Terazza: 300000, "Chevalier PIK 2": 250000 } } }, { id: "2026-12", ids: { ed: true } }];
  const c = client({}, [], 999999, { P, feeParts: () => [{ u: "Terazza", fee: 350000 }, { u: "Chevalier PIK 2", fee: 260000 }] });
  assert.equal(c.paidAmt(st, "2026-11"), 550000, "catatan lama");
  assert.equal(c.paidAmt(st, "2026-11", "chevalier pik 2"), 250000, "bagian satu unit");
  assert.equal(c.paidAmt(st, "2026-12"), 610000, "tanpa catatan: dihitung dari tarif sekarang");
  assert.deepEqual(plain(c.paidSnap(st, "2026-12")), { Terazza: 350000, "Chevalier PIK 2": 260000 });
  assert.equal(c.dueOf(st, "2026-12", "Terazza"), 350000);
  assert.equal(c.dueOf(st, "2026-12", "Utama"), 0, "unit lain");
});

test("server: nominal lunas digabung per murid (centang lain tidak tertimpa), hapus saat batal lunas", opt, async () => {
  const { call, login, dbRow } = await world();
  const G = await login("garuda", "pin-garuda-1", "1.1.1.1");
  const patch = (body) => call("PATCH", "/api/docs/payments/2026-12?merge=ids", { headers: G, body });
  assert.equal((await patch({ month: "2026-12", ids: { a: true }, amt: { a: { Terazza: 300000 } } })).status, 200);
  await patch({ month: "2026-12", ids: { b: true }, amt: { b: { Terazza: 300000, "Chevalier PIK 2": 250000 } } });
  await patch({ month: "2026-12", ids: { c: true } });
  let d = dbRow("payments", "garuda@2026-12") || dbRow("payments", "2026-12");
  assert.deepEqual(d.amt, { a: { Terazza: 300000 }, b: { Terazza: 300000, "Chevalier PIK 2": 250000 } });
  await patch({ month: "2026-12", ids: { a: false }, amt: { a: null } });
  d = dbRow("payments", "garuda@2026-12") || dbRow("payments", "2026-12");
  assert.deepEqual([d.ids, d.amt], [{ a: false, b: true, c: true }, { b: { Terazza: 300000, "Chevalier PIK 2": 250000 } }]);
});

test("chatbot admin: tunggakan tidak hilang setelah murid naik sabuk (sejak = tanggal sabuk)", async () => {
  const chat = await import(pathToFileURL(path.join(__dirname, "..", "functions", "api", "chat.js")).href);
  const raw = { data: { students: [{ id: "a", n: "Andi", unit: "A", daftar: "2026-09-01", sejak: "2026-12-01" }], attendance: [],
    payments: [{ id: "2026-10", ids: {} }, { id: "2026-11", ids: {} }, { id: "2026-12", ids: {} }], pengumuman: [], settings: [] } };
  assert.deepEqual(chat.clubFacts("admin", raw, "2026-12-03").list[0].owed, ["2026-10", "2026-11", "2026-12"]);
});
