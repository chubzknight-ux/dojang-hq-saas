// Test libur latihan: pengumuman bertanda libur membuat tanggal libur tidak dihitung sebagai sesi (kehadiran tidak turun),
// bulan bebas iuran tidak ditagih, dan jadwal "kelas berikutnya" melompati libur. Jalankan: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { HAS_SQLITE, world } = require("./_harness.js");
const html = require("./_src.js").appSource();

const opt = { skip: HAS_SQLITE ? false : "butuh Node 22.5+ (node:sqlite)" };
const block = (a, b) => {
  const i = html.indexOf(a), j = html.indexOf(b, i);
  assert.ok(i >= 0 && j > i, "blok " + a + " ditemukan");
  return html.slice(i, j).replace(/^[^\n]*\n/, ""); // tanpa baris penanda
};
// helper klien (app-core.js + attCalc di app-admin.js) dijalankan apa adanya di sandbox
function client() {
  const code = block("==LIBUR-START==", "==LIBUR-END==") + "\n" +
    block("==CLSNEXT-START==", "==CLSNEXT-END==") + "\n" + block("==ATTCALC-START==", "==ATTCALC-END==") +
    "\n;({ liburOn, bebasIuran, monthsIn, liburSkipFor, clsNext, attCalc, unitSesi, cutiMonth, inCuti, liburAktif, setSkip: (f) => (LIBUR_SKIP = f) })";
  const ctx = vm.createContext({ T: (a) => a, isEN: () => false, fmtTgl: (x) => x, esc: (x) => String(x) });
  return vm.runInContext(code, ctx);
}
const libA = { id: "l1", libur: true, liburDari: "2026-11-28", liburSampai: "2026-11-30", unit: "A", bebasIuran: ["2026-11"] };

test("klien: bulan dalam rentang libur dan libur per unit", () => {
  const c = client();
  assert.deepEqual(JSON.parse(JSON.stringify(c.monthsIn("2026-12-20", "2027-01-31"))), [{ m: "2026-12", full: false }, { m: "2027-01", full: true }]);
  assert.ok(c.liburOn([libA], ["A"], "2026-11-29"));
  assert.equal(c.liburOn([libA], ["B"], "2026-11-29"), null, "libur unit A tidak berlaku untuk unit B");
  assert.equal(c.liburOn([libA], [], "2026-11-29"), null, "tampilan semua unit: hanya libur semua unit");
  assert.ok(c.liburOn([{ ...libA, unit: "" }], ["B"], "2026-11-29"), "libur semua unit berlaku untuk unit mana pun");
  assert.equal(c.liburOn([{ ...libA, libur: false }], ["A"], "2026-11-29"), null, "pengumuman biasa bukan libur");
  assert.equal(c.bebasIuran([libA], "A", "2026-11"), true);
  assert.equal(c.bebasIuran([libA], "B", "2026-11"), false);
  assert.equal(c.bebasIuran([libA], "A", "2026-12"), false);
});

test("klien: kehadiran dihitung per unit sendiri dan tanpa hari libur", () => {
  const c = client();
  const L = [{ id: "a", unit: "A" }, { id: "b", unit: "B" }, { id: "c", unit: "A" }, { id: "d", unit: "A", daftar: "2026-11-10" }];
  const A = [
    { id: "2026-11-02", ids: { a: true, b: true, c: true } },
    { id: "2026-11-09", ids: { a: true } },
    { id: "2026-11-16", ids: { b: true, d: true } }, // d hadir: sesi unit A juga
    { id: "2026-11-23", ids: { b: true } },          // hanya unit B latihan: bukan sesi unit A
    { id: "2026-11-29", ids: { c: true } }           // libur unit A, c tetap datang
  ];
  const r = c.attCalc(L, A, [libA]);
  assert.deepEqual({ ...r.get("a") }, { h: 2, n: 3, pct: 67 }, "a: sesi A = 02, 09, 16 (29 libur, 23 unit B)");
  assert.deepEqual({ ...r.get("c") }, { h: 2, n: 4, pct: 50 }, "c: hari libur yang ia hadiri tetap dihitung hadir");
  assert.deepEqual({ ...r.get("b") }, { h: 3, n: 3, pct: 100 });
  assert.deepEqual({ ...r.get("d") }, { h: 1, n: 1, pct: 100 }, "d: sesi sebelum mulai berlatih tidak dihitung");
  // tanpa libur, tanggal 29 jadi sesi unit A dan a dianggap tidak hadir
  assert.equal(c.attCalc(L, A, []).get("a").n, 4);
  // per bulan
  assert.equal(c.attCalc(L, A, [libA], "2026-12").get("a").n, 0);
});

test("klien: kelas berikutnya melompati hari libur", () => {
  const c = client();
  const cls = { h: "Senin", j: "16.00-17.30", unit: "A" };
  const now = new Date(2026, 11, 7, 10, 0); // Senin 7 Des 2026 pukul 10.00
  assert.equal(c.clsNext(cls, now).mins, 360);
  c.setSkip(c.liburSkipFor([{ libur: true, liburDari: "2026-12-07", liburSampai: "2026-12-13", unit: "A" }]));
  assert.equal(c.clsNext(cls, now).mins, 7 * 1440 + 360, "Senin depan");
  assert.equal(c.clsNext({ ...cls, unit: "B" }, now).mins, 360, "unit lain tidak libur");
  c.setSkip(c.liburSkipFor([]));
  assert.equal(c.clsNext(cls, now).mins, 360);
});

// Kasus nyata: Edbert & Ethan di Terazza + Chevalier. Latihan di Terazza saat Chevalier libur bukan sesi Chevalier.
test("murid 2 unit: laporan satu unit hanya menghitung sesi unit itu (klien & server sama)", async () => {
  const c = client(), sv = await import(pathToFileURL(path.join(__dirname, "..", "functions", "api", "_libur.js")).href);
  const L = [{ id: "ed", unit: "Terazza", unit2: ["Chevalier PIK 2"] }, { id: "t", unit: "Terazza" }, { id: "ch", unit: "Chevalier PIK 2" }];
  const A = [
    { id: "2026-11-03", ids: { ed: true, t: true } },  // Selasa, Terazza saja
    { id: "2026-11-05", ids: { ed: true, ch: true } }, // Kamis, Chevalier saja
    { id: "2026-11-12", ids: { ch: true } },           // Kamis, Edbert tidak datang
    { id: "2026-11-19", ids: { ed: true } },           // Kamis, hanya Edbert: ikut jadwal = Chevalier
    { id: "2026-12-01", ids: { ed: true, t: true } },  // Chevalier libur
    { id: "2026-12-03", ids: { ed: true } }            // Kamis, jadwal Chevalier tetapi libur: unit utama
  ];
  const lib = [{ libur: true, liburDari: "2026-12-01", liburSampai: "2026-12-31", unit: "Chevalier PIK 2" }];
  const jad = [{ unit: "Terazza", h: "Selasa", j: "16.00" }, { unit: "Chevalier PIK 2", h: "Kamis", j: "15.00" }];
  const f = (m, unit) => c.attCalc(L, A, lib, m, { all: L, jad, unit });
  const cv = f("", "chevalier pik 2"), tz = f("", "Terazza"), semua = f("");
  assert.deepEqual({ ...cv.get("ed") }, { h: 2, n: 3, pct: 67 });
  assert.deepEqual({ ...cv.get("ch") }, { h: 2, n: 3, pct: 67 }, "sesi Terazza tidak membuat murid Chevalier dianggap bolos");
  assert.deepEqual({ ...f("2026-12", "Chevalier PIK 2").get("ed") }, { h: 0, n: 0, pct: 0 }, "Chevalier libur: sama dengan murid lain");
  assert.deepEqual({ ...tz.get("ed") }, { h: 3, n: 3, pct: 100 });
  assert.deepEqual({ ...semua.get("ed") }, { h: 5, n: 6, pct: 83 }, "tanpa unit: gabungan kedua unit");
  for (const st of L) {
    const r = sv.attSessions(L, A, lib, st, jad);
    assert.deepEqual([r.filter((x) => x.hadir).length, r.length], [semua.get(st.id).h, semua.get(st.id).n], st.id);
  }
  // daftar murid yang tampil (mis. hanya Chevalier) tidak mengubah sesi selama all = semua murid
  assert.deepEqual({ ...c.attCalc([L[0]], A, lib, "", { all: L, jad, unit: "Chevalier PIK 2" }).get("ed") }, { h: 2, n: 3, pct: 67 });
});

test("murid 2 unit: centang yang mencatat unit dipakai apa adanya", () => {
  const c = client();
  const L = [{ id: "ed", unit: "Terazza", unit2: ["Chevalier PIK 2"], daftar: "2026-01-01" }, { id: "t", unit: "Terazza" }, { id: "ch", unit: "Chevalier PIK 2" }];
  const A = [
    { id: "2026-11-03", ids: { ed: "chevalier pik 2", t: true, ch: true } }, // dua unit latihan di hari yang sama
    { id: "2026-11-05", ids: { ed: "terazza|chevalier pik 2", t: true, ch: true } },
    { id: "2026-11-10", ids: { ed: "terazza", ch: false } },                 // centang dibatalkan bukan bukti sesi
    { id: "2026-11-12", ids: { ed: "unit lama" , ch: true } }                // nama unit tidak dikenal: diperlakukan seperti centang lama
  ];
  const f = (unit) => { const r = c.attCalc(L, A, [], "", { all: L, unit }).get("ed"); return [r.h, r.n]; };
  assert.deepEqual(f("Terazza"), [2, 3]);
  assert.deepEqual(f("Chevalier PIK 2"), [3, 3]);
  assert.deepEqual(f(""), [4, 4]);
});

test("unit tambahan yang baru diikuti: sesi unit itu sebelumnya tidak dihitung bolos", () => {
  const c = client();
  const L = [{ id: "ed", unit: "Terazza", unit2: ["Chevalier PIK 2"], daftar: "2026-01-01" }, { id: "ch", unit: "Chevalier PIK 2", daftar: "2026-01-01" }];
  const A = ["2026-09-03", "2026-10-01"].map((id) => ({ id, ids: { ch: true } })).concat([{ id: "2026-11-05", ids: { ed: "chevalier pik 2", ch: true } }, { id: "2026-11-12", ids: { ch: true } }]);
  const r = c.attCalc(L, A, [], "", { all: L, unit: "Chevalier PIK 2" });
  assert.deepEqual({ ...r.get("ed") }, { h: 1, n: 2, pct: 50 });
  assert.equal(r.get("ch").n, 4);
});

test("acak 400x: admin dan portal menghitung kehadiran yang sama, dan laporan unit tidak pernah melebihi sesi unitnya", async () => {
  const c = client(), sv = await import(pathToFileURL(path.join(__dirname, "..", "functions", "api", "_libur.js")).href);
  let seed = 7;
  // mulberry32: bit rendahnya ikut acak (LCG biasa kehilangan presisi di JavaScript dan rnd(2) selalu 0)
  const rnd = (n) => { let x = (seed = (seed + 0x6d2b79f5) | 0); x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) % n; };
  let adaHadir = 0, duaUnit = 0;
  const U = ["Terazza", "Chevalier PIK 2", "Utama"], H = ["Senin & Rabu", "Selasa", "Kamis, Sabtu", ""];
  for (let z = 0; z < 400; z++) {
    const L = Array.from({ length: 6 }, (_, i) => ({ id: "s" + i, unit: U[rnd(3)], unit2: rnd(2) ? [U[rnd(3)]] : [], daftar: rnd(3) ? "" : "2026-11-0" + (1 + rnd(9)) }));
    const jad = U.map((unit) => ({ unit, h: H[rnd(4)] })), lib = rnd(2) ? [{ libur: true, liburDari: "2026-11-10", liburSampai: "2026-11-15", unit: rnd(3) ? U[rnd(3)] : "" }] : [];
    const A = Array.from({ length: 10 }, (_, i) => ({ id: "2026-11-" + String(i * 2 + 1).padStart(2, "0"), ids: Object.fromEntries(L.filter(() => rnd(2)).map((s) => [s.id, [true, false, true, s.unit.toLowerCase(), (s.unit2[0] || s.unit).toLowerCase()][rnd(5)]])) }));
    const o = { all: L, jad }, semua = c.attCalc(L, A, lib, "", o), ses = c.unitSesi(L, A, lib, jad), ss = sv.unitSesi(L, A, lib, jad);
    for (const a of A) assert.deepEqual([...ses.get(a.id)].sort(), [...ss.get(a.id)].sort());
    for (const s of L) {
      const r = sv.attSessions(L, A, lib, s, jad), m = semua.get(s.id);
      adaHadir += m.h; duaUnit += s.unit2.some((x) => x !== s.unit) && m.h ? 1 : 0;
      assert.deepEqual([r.filter((x) => x.hadir).length, r.length], [m.h, m.n], "putaran " + z + " " + s.id);
      for (const u of U) {
        const k = u.toLowerCase(), q = c.attCalc([s], A, lib, "", { ...o, unit: u }).get(s.id), n = A.filter((a) => ses.get(a.id).has(k)).length;
        assert.ok(q.h <= q.n && q.n <= n && q.h <= m.h, "putaran " + z);
        if ([s.unit, ...s.unit2].every((x) => x === u)) assert.deepEqual([q.h, q.n], [m.h, m.n], "murid satu unit: laporan unit = total");
      }
    }
  }
  assert.ok(adaHadir > 5000 && duaUnit > 300, "data acaknya benar-benar berisi: " + adaHadir + " / " + duaUnit);
});

test("server: sesi kehadiran portal tanpa libur dan tanpa latihan unit lain", async () => {
  const L = await import(pathToFileURL(path.join(__dirname, "..", "functions", "api", "_libur.js")).href);
  const students = [{ id: "a", unit: "A" }, { id: "b", unit: "B" }];
  const att = [
    { id: "2026-11-02", ids: { a: true, b: true } },
    { id: "2026-11-09", ids: { b: true } },
    { id: "2026-11-16", ids: { b: true } },
    { id: "2026-11-23", ids: { A_lain: true } }
  ];
  students.push({ id: "A_lain", unit: "A" });
  att.push({ id: "2026-11-29", ids: { A_lain: true } });
  const s = L.attSessions(students, att, [libA], students[0]);
  assert.deepEqual(s, [{ id: "2026-11-02", hadir: true }, { id: "2026-11-23", hadir: false }]);
});

test("portal: libur tidak menurunkan kehadiran, bulan libur tidak ditagih, jadwal libur dikirim", opt, async () => {
  const { call, login } = await world();
  const G = await login("garuda", "pin-garuda-1", "1.1.1.1");
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const plus = (n) => new Date(Date.parse(today + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  const put = async (coll, id, body) => assert.equal((await call("PUT", "/api/docs/" + coll + "/" + id, { headers: G, body })).status, 200, coll + "/" + id);
  await put("students", "s-a", { n: "Andi", unit: "A", daftar: "2026-10-01" });
  await put("students", "s-b", { n: "Bima", unit: "B" });
  await put("students", "s-c", { n: "Caca", unit: "A" });
  await put("attendance", "2026-11-02", { ids: { "s-a": true, "s-c": true } });
  await put("attendance", "2026-11-16", { ids: { "s-b": true } });   // latihan unit B saja
  await put("attendance", "2026-11-29", { ids: { "s-c": true } });   // libur unit A, Caca tetap datang
  await put("payments", "2026-10", { ids: { "s-a": true } });
  await put("pengumuman", "lib1", { judul: "Libur", mulai: "2026-11-20", sampai: "2026-11-30", ...libA });
  await put("pengumuman", "lib2", { judul: "Libur Natal", unit: "", mulai: today, sampai: plus(10), libur: true, liburDari: plus(5), liburSampai: plus(10), bebasIuran: [] });
  const r = await call("GET", "/api/portal?id=s-a", { headers: G });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.attendance, [{ id: "2026-11-02", hadir: true }], "hanya sesi unit A, tanpa libur");
  const nov = r.body.payments.find((p) => p.month === "2026-11");
  assert.deepEqual(nov, { id: "2026-11", month: "2026-11", lunas: false, amt: 0, libur: true });
  assert.equal(r.body.payments.find((p) => p.month === "2026-10").lunas, true);
  assert.deepEqual(r.body.libur.map((x) => x.liburDari), [plus(5)], "libur yang belum selesai untuk jadwal");
  const ann = r.body.announcements.find((x) => x.judul === "Libur Natal");
  assert.equal(ann.libur, true);
  // murid unit B: bulan libur unit A tetap ditagih
  const rb = await call("GET", "/api/portal?id=s-b", { headers: G });
  assert.equal((rb.body.payments.find((p) => p.month === "2026-11") || {}).libur, undefined);
});

test("chatbot admin: bulan bebas iuran tidak dihitung tunggakan, hari libur bukan sesi", async () => {
  const chat = await import(pathToFileURL(path.join(__dirname, "..", "functions", "api", "chat.js")).href);
  const today = "2026-12-03";
  const raw = {
    data: {
      students: [{ id: "a", n: "Andi", unit: "A", daftar: "2026-10-01" }, { id: "b", n: "Bima", unit: "B", daftar: "2026-10-01" }],
      attendance: [{ id: "2026-11-20", ids: { a: true, b: true } }, { id: "2026-11-29", ids: { a: true } }],
      payments: [{ id: "2026-11", ids: {} }, { id: "2026-12", ids: {} }],
      pengumuman: [libA]
    }
  };
  const F = chat.clubFacts("admin", raw, today);
  const a = F.list.find((x) => x.id === "a"), b = F.list.find((x) => x.id === "b");
  assert.deepEqual(a.owed, ["2026-12"], "November libur unit A: tidak ditagih");
  assert.deepEqual(b.owed.sort(), ["2026-11", "2026-12"]);
  assert.equal(F.unitSes.get("A"), 1, "tanggal libur tidak dihitung sesi unit A");
});

test("pelatih: data libur ikut terkirim (juga libur yang sudah lewat) untuk hitung kehadiran", opt, async () => {
  const { call, login } = await world();
  const G = await login("garuda", "pin-garuda-1", "1.1.1.1");
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const minus = (n) => new Date(Date.parse(today + "T00:00:00Z") - n * 864e5).toISOString().slice(0, 10);
  await call("PUT", "/api/docs/pengumuman/old", { headers: G, body: { judul: "Libur lalu", mulai: minus(30), sampai: minus(20), libur: true, liburDari: minus(25), liburSampai: minus(20) } });
  await call("PUT", "/api/docs/pengumuman/info", { headers: G, body: { judul: "Info lama", mulai: minus(30), sampai: minus(20) } });
  await call("POST", "/api/staff", { headers: G, body: { action: "save", username: "pel-x", name: "Pelatih X", password: "rahasia123", perm: { absen: true } } });
  const lg = await call("POST", "/api/staff", { body: { action: "login", club: "garuda", username: "pel-x", password: "rahasia123" }, ip: "3.3.3.4" });
  const r = await call("GET", "/api/staff", { headers: { "X-Dojang-Token": lg.body.token } });
  assert.equal(r.status, 200);
  const p = r.body.pengumuman || (r.body.data || {}).pengumuman;
  assert.ok(Array.isArray(p));
  const old = p.find((x) => x.id === "old" || x.judul === "Libur lalu");
  assert.ok(old && old.libur && old.liburDari === minus(25), "libur lalu terkirim dengan tanggalnya");
  assert.ok(!p.some((x) => x.judul === "Info lama"), "pengumuman biasa yang sudah lewat tetap tidak dikirim");
});

test("pelatih satu unit: menerima unit tempat murid 2 unit latihan, dan centangnya menyimpan unit", opt, async () => {
  const { call, login } = await world();
  const G = await login("garuda", "pin-garuda-1", "1.1.1.1");
  const put = (c, id, body) => call("PUT", "/api/docs/" + c + "/" + id, { headers: G, body });
  await put("units", "terazza", { name: "Terazza" });
  await put("units", "chev", { name: "Chevalier PIK 2" });
  await put("students", "ed2", { n: "Edbert", unit: "Terazza", unit2: ["Chevalier PIK 2"] });
  await put("students", "tz2", { n: "Murid Terazza", unit: "Terazza" });
  await put("attendance", "2026-12-08", { date: "2026-12-08", ids: { ed2: true, tz2: true } });
  const sv = await call("POST", "/api/staff", { headers: G, body: { action: "save", username: "pel-ch", name: "Pelatih Ch", password: "rahasia123", perm: { absen: true }, units: ["Chevalier PIK 2"] } });
  assert.equal(sv.status, 200, JSON.stringify(sv.body));
  const lg = await call("POST", "/api/staff", { body: { action: "login", club: "garuda", username: "pel-ch", password: "rahasia123" }, ip: "3.3.3.9" });
  const H = { "X-Dojang-Token": lg.body.token };
  const get = async () => { const b = (await call("GET", "/api/staff", { headers: H })).body; return (b.attendance || b.data.attendance).find((x) => x.id === "2026-12-08"); };
  assert.deepEqual((await get()).ids, { ed2: "terazza" }, "centang lama diisi unitnya, murid unit lain tidak dikirim");
  const w = await call("POST", "/api/staff", { headers: H, body: { action: "write", coll: "attendance", id: "2026-12-08", patch: true, data: { date: "2026-12-08", ids: { ed2: "terazza|chevalier pik 2" } } } });
  assert.equal(w.status, 200, JSON.stringify(w.body));
  assert.deepEqual((await get()).ids, { ed2: "terazza|chevalier pik 2" });
});

test("klien: masa cuti (riwayat & sekarang) tidak dihitung bolos dan tidak ditagih", () => {
  const c = client();
  const s = { id: "a", unit: "A", cutiHist: [{ dari: "2026-11-05", sampai: "2026-11-30" }] };
  assert.equal(c.cutiMonth(s, "2026-11"), true, "26 dari 30 hari cuti");
  assert.equal(c.cutiMonth(s, "2026-12"), false);
  assert.equal(c.cutiMonth({ id: "b", cutiHist: [{ dari: "2026-11-25", sampai: "2026-12-02" }] }, "2026-11"), false, "cuti 6 hari: tetap ditagih");
  assert.equal(c.cutiMonth({ id: "b", cuti: true, cutiTgl: "2026-12-10" }, "2026-12"), true, "cuti berjalan sejak 10 Des");
  assert.equal(c.inCuti({ id: "b", cutiHist: [{ dari: "bad", sampai: "2026-12-02" }] }, "2026-11-30"), false, "data rusak diabaikan");
  const A = [
    { id: "2026-11-02", ids: { a: true, x: true } },
    { id: "2026-11-09", ids: { x: true } }, // a cuti: tidak dihitung
    { id: "2026-12-07", ids: { x: true } }
  ];
  const r = c.attCalc([s, { id: "x", unit: "A" }], A, []);
  assert.deepEqual({ ...r.get("a") }, { h: 1, n: 2, pct: 50 }, "sesi: 02 Nov (hadir) dan 07 Des (bolos)");
});

test("server: murid cuti diaktifkan lagi tercatat riwayat cutinya; bulan cuti tidak ditagih", opt, async () => {
  const { call, login, dbRow } = await world();
  const G = await login("garuda", "pin-garuda-1", "1.1.1.1");
  const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const minus = (n) => new Date(Date.parse(today + "T00:00:00Z") - n * 864e5).toISOString().slice(0, 10);
  await call("PUT", "/api/docs/students/s1", { headers: G, body: { n: "Andi", unit: "A", cuti: true, cutiTgl: minus(40) } });
  assert.equal((await call("PATCH", "/api/docs/students/s1", { headers: G, body: { cuti: false, cutiTgl: "", cutiKet: "" } })).status, 200);
  assert.deepEqual(dbRow("students", "s1").cutiHist, [{ dari: minus(40), sampai: minus(1) }]);
  // cuti lagi lalu aktif lagi lewat PUT (form lengkap): riwayat lama tetap, yang baru ditambahkan
  await call("PATCH", "/api/docs/students/s1", { headers: G, body: { cuti: true, cutiTgl: minus(5) } });
  await call("PUT", "/api/docs/students/s1", { headers: G, body: { n: "Andi", unit: "A", cuti: false } });
  assert.deepEqual(dbRow("students", "s1").cutiHist, [{ dari: minus(40), sampai: minus(1) }, { dari: minus(5), sampai: minus(1) }]);
  // cuti dan aktif di hari yang sama: tidak ada periode
  await call("PUT", "/api/docs/students/s2", { headers: G, body: { n: "Bima", cuti: true, cutiTgl: today } });
  await call("PATCH", "/api/docs/students/s2", { headers: G, body: { cuti: false } });
  assert.equal(dbRow("students", "s2").cutiHist, undefined);

  const chat = await import(pathToFileURL(path.join(__dirname, "..", "functions", "api", "chat.js")).href);
  const raw = { data: { students: [{ id: "a", n: "A", unit: "A", daftar: "2026-09-01", cutiHist: [{ dari: "2026-10-03", sampai: "2026-11-30" }] }], attendance: [], payments: [{ id: "2026-10", ids: {} }, { id: "2026-11", ids: {} }, { id: "2026-12", ids: {} }], pengumuman: [] } };
  assert.deepEqual(chat.clubFacts("admin", raw, "2026-12-03").list[0].owed, ["2026-12"], "Okt & Nov cuti: tidak ditagih");
});

test("klien: tanda libur di daftar murid (sedang berjalan / sudah diumumkan, per unit)", () => {
  const c = client();
  const L = [
    { id: "a", libur: true, unit: "Chevalier", mulai: "2026-12-01", liburDari: "2026-12-05", liburSampai: "2026-12-20" },
    { id: "b", libur: true, unit: "", mulai: "2026-12-15", liburDari: "2026-12-24", liburSampai: "2026-12-26" },
    { id: "x", libur: true, unit: "Chevalier", mulai: "2026-11-01", liburDari: "2026-11-05", liburSampai: "2026-11-06" },
  ];
  assert.equal(c.liburAktif(L, ["chevalier "], "2026-12-03"), null, "belum mulai: murid belum ditandai libur");
  assert.equal(c.liburAktif(L, ["chevalier "], "2026-12-03", true).id, "a", "catatan 'akan libur': sudah diumumkan, belum mulai");
  assert.equal(c.liburAktif(L, ["Chevalier"], "2026-12-05").id, "a", "hari pertama libur");
  assert.equal(c.liburAktif(L, ["Chevalier"], "2026-12-10").id, "a", "sedang libur");
  assert.equal(c.liburAktif(L, ["Utama"], "2026-12-10"), null, "unit lain tidak ditandai");
  assert.equal(c.liburAktif(L, ["Utama"], "2026-12-16"), null, "libur semua unit diumumkan, belum mulai");
  assert.equal(c.liburAktif(L, ["Utama"], "2026-12-16", true).id, "b");
  assert.equal(c.liburAktif(L, ["Utama"], "2026-12-27"), null, "libur sudah selesai");
  // murid 2 unit (mis. Terazza + Chevalier): masih latihan di unit yang tidak libur → tidak ditandai libur
  assert.equal(c.liburAktif(L, ["Utama", "Chevalier"], "2026-12-18"), null, "Chevalier libur, Utama tetap latihan");
  assert.equal(c.liburAktif(L, ["Chevalier", "Utama"], "2026-12-25").id, "b", "libur semua unit: ditandai");
  const L2 = [L[0], { id: "t", libur: true, unit: "Terazza", mulai: "2026-12-01", liburDari: "2026-12-08", liburSampai: "2026-12-31" }];
  const both = c.liburAktif(L2, ["Terazza", "Chevalier"], "2026-12-10");
  assert.deepEqual([both.id, both.liburDari, both.liburSampai], ["a", "2026-12-08", "2026-12-20"], "kedua unit libur: irisan tanggalnya");
  const L3 = [L[0], { ...L2[1], liburDari: "2026-12-21", liburSampai: "2026-12-31" }];
  assert.equal(c.liburAktif(L3, ["Terazza", "Chevalier"], "2026-12-10"), null, "libur kedua unit tidak bersamaan");
});
