// Uji berbasis sifat (property test) untuk hitungan iuran: ribuan skenario klub acak (murid 1-3 unit, tarif per unit, cuti, riwayat cuti,
// murid baru, libur per unit / semua unit, dua aturan iuran). Hitungan di aplikasi (js/app-core.js, di-vm) harus SAMA dengan server
// (functions/api/_libur.js), dan aturan akal sehat berlaku di semua skenario. Pengacak berbenih tetap, jadi bila gagal bisa diulang.
// Jalankan: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const src = require("./_src.js").appSource();

const block = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return src.slice(i, j).replace(/^[^\n]*\n/, ""); };
const client = vm.runInContext(block("==LIBUR-START==", "==LIBUR-END==") + "\n;({ iuranBulan, liburAktif, cutiRanges })", vm.createContext({ fmtTgl: (x) => x }));
const plain = (x) => JSON.parse(JSON.stringify(x));

// pengacak berbenih (mulberry32)
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (r, a) => a[Math.floor(r() * a.length)];
const MONTHS = ["2026-08", "2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02"];
const dayIn = (r, m) => m + "-" + String(1 + Math.floor(r() * 28)).padStart(2, "0");
const ymd = (m, d) => m + "-" + String(d).padStart(2, "0");
const range = (r) => { const m1 = pick(r, MONTHS), m2 = pick(r, MONTHS), a = dayIn(r, m1), b = dayIn(r, m2); return a <= b ? [a, b] : [b, a]; };

function scenario(seed) {
  const r = rng(seed), U = ["A", "B", "C"];
  const units = [...new Set([pick(r, U), ...(r() < 0.4 ? [pick(r, U)] : []), ...(r() < 0.15 ? [pick(r, U)] : [])])];
  const st = { id: "s" + seed, unit: units[0], unit2: units.slice(1) };
  if (r() < 0.35) st.masuk = dayIn(r, pick(r, MONTHS));
  if (r() < 0.4) { const [a, b] = range(r); st.cutiHist = [{ dari: a, sampai: b }]; }
  if (r() < 0.25) { st.cuti = true; st.cutiTgl = dayIn(r, pick(r, MONTHS)); }
  const parts = units.map((u) => ({ u, fee: pick(r, [0, 200000, 250000, 300000, 350000]) }));
  const list = [];
  for (let i = Math.floor(r() * 4); i > 0; i--) {
    const [a, b] = range(r);
    const touched = MONTHS.filter((m) => m + "-31" >= a && m + "-01" <= b);
    list.push({ libur: true, liburDari: a, liburSampai: b, unit: pick(r, ["", "", ...U]), bebasIuran: touched.filter(() => r() < 0.7) });
  }
  return { st, parts, list, mode: pick(r, ["separuh", "prorata"]) };
}

let server;
test.before(async () => { server = await import(pathToFileURL(path.join(__dirname, "..", "functions", "api", "_libur.js")).href); });

const N = 3000;
test(`${N} skenario acak: hitungan aplikasi == server, dan aturan akal sehat berlaku`, () => {
  for (let seed = 1; seed <= N; seed++) {
    const { st, parts, list, mode } = scenario(seed);
    for (const m of MONTHS) {
      const arg = parts.length > 1 ? parts : parts;
      const c = plain(client.iuranBulan(list, st, m, arg, mode)), s = plain(server.iuranBulan(list, st, m, arg, mode));
      const tag = `seed ${seed} ${m} ${mode} ${JSON.stringify({ st, parts, list })}`;
      assert.deepEqual(c, s, "aplikasi != server: " + tag);
      const full = parts.reduce((t, p) => t + p.fee, 0);
      assert.equal(c.full, full, "tarif penuh = jumlah tarif unit: " + tag);
      assert.ok(c.amt >= 0 && c.amt <= c.full, "0 <= tagihan <= tarif penuh: " + tag);
      if (c.parts) assert.equal(c.parts.reduce((t, p) => t + p.amt, 0), c.amt, "jumlah per unit = total: " + tag);
      if (["libur", "cuti", "baru"].includes(c.why)) assert.equal(c.amt, 0, "bebas penuh = Rp0: " + tag);
      if (!c.why) assert.equal(c.amt, c.full, "tanpa alasan = tarif penuh: " + tag);
      if (c.why === "prorata") assert.ok(c.amt < c.full || c.full === 0, "prorata memotong: " + tag);
      // murid belum mulai (bulan sebelum bulan masuk) tidak pernah ditagih
      if (st.masuk && m < st.masuk.slice(0, 7)) assert.equal(c.amt, 0, "sebelum masuk tidak ditagih: " + tag);
      // menambah cuti / libur tidak pernah menaikkan tagihan
      const more = { ...st, cutiHist: [...(st.cutiHist || []), { dari: ymd(m, 1), sampai: ymd(m, 28) }] };
      assert.ok(plain(client.iuranBulan(list, more, m, arg, mode)).amt <= c.amt, "tambah cuti menaikkan tagihan: " + tag);
      const lib = [...list, { libur: true, liburDari: ymd(m, 1), liburSampai: ymd(m, 28), unit: "", bebasIuran: [m] }];
      assert.ok(plain(client.iuranBulan(lib, st, m, arg, mode)).amt <= c.amt, "tambah libur menaikkan tagihan: " + tag);
      // tarif Rp0 di sebuah unit tidak pernah membuat tagihan unit itu > 0
      (c.parts || []).forEach((p) => { if (!p.full) assert.equal(p.amt, 0, "unit gratis tetap gratis: " + tag); });
    }
  }
});

test("murid 2 unit: libur satu unit tidak membebaskan unit lain (semua skenario acak)", () => {
  for (let seed = 1; seed <= 1500; seed++) {
    const { st, parts, list, mode } = scenario(seed + 50000);
    if (parts.length < 2 || st.cutiHist || st.cuti || st.masuk) continue;
    for (const m of MONTHS) {
      const r = plain(client.iuranBulan(list, st, m, parts, mode));
      const free = (u) => plain(client.iuranBulan(list, st, m, [{ u, fee: 100000 }], mode)).amt === 0;
      // bila sebuah unit tidak libur sama sekali di bulan itu, bagiannya harus tetap tagihan penuh
      parts.forEach((p) => {
        const hit = list.some((l) => Array.isArray(l.bebasIuran) && l.bebasIuran.includes(m) && (!l.unit || l.unit.toLowerCase() === p.u.toLowerCase()));
        if (!hit && p.fee) assert.equal(r.parts.find((x) => x.u === p.u).amt, p.fee, `seed ${seed + 50000} ${m} unit ${p.u} tidak libur tapi dipotong`);
      });
      void free;
    }
  }
});

test("libur aktif: tanggal belum mulai tidak pernah dianggap libur (semua skenario acak)", () => {
  for (let seed = 1; seed <= 1500; seed++) {
    const r = rng(seed + 90000), { list } = scenario(seed + 90000), today = ymd(pick(r, MONTHS), 1 + Math.floor(r() * 28));
    const hit = client.liburAktif(list, ["A"], today);
    if (hit) assert.ok(hit.liburDari <= today && hit.liburSampai >= today, `seed ${seed + 90000}: libur ${hit.liburDari}..${hit.liburSampai} dianggap aktif di ${today}`);
  }
});
