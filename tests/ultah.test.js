// Kartu "Ulang tahun 7 hari ke depan" di Dashboard: siapa yang muncul, kapan, dan usia berapa.
// Kode diambil langsung dari js/app-core.js (blok ==ULTAH==). Jalankan: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const src = require("./_src.js").appSource();
const i = src.indexOf("// ==ULTAH-START=="), j = src.indexOf("// ==ULTAH-END==", i);
assert.ok(i >= 0 && j > i, "blok ULTAH tidak ditemukan");
const ctx = vm.createContext({});
vm.runInContext(src.slice(i, j) + "\nthis.ultahList = ultahList;", ctx);
const U = (list, today, days) => JSON.parse(JSON.stringify(ctx.ultahList(list, today, days)));
const m = (n, lahir) => ({ _n: n, lahir });

test("hari ini, besok, dan batas 7 hari", () => {
  const r = U([m("Andi", "2015-12-15"), m("Budi", "2014-12-16"), m("Cici", "2016-12-22"), m("Dodi", "2016-12-23"), m("Eka", "2016-12-14")], "2026-12-15");
  assert.deepEqual(r.map((x) => [x.s._n, x.dalam, x.usia, x.tgl]), [
    ["Andi", 0, 11, "2026-12-15"],
    ["Budi", 1, 12, "2026-12-16"],
    ["Cici", 7, 10, "2026-12-22"],
  ]);
});

test("melewati pergantian tahun", () => {
  const r = U([m("Fani", "2017-01-02"), m("Gita", "2017-12-31")], "2026-12-28");
  assert.deepEqual(r.map((x) => [x.s._n, x.tgl, x.usia]), [["Gita", "2026-12-31", 9], ["Fani", "2027-01-02", 10]]);
});

test("lahir 29 Februari: 28 Februari di tahun biasa, 29 Februari di tahun kabisat", () => {
  assert.equal(U([m("Hana", "2016-02-29")], "2027-02-25")[0].tgl, "2027-02-28");
  assert.equal(U([m("Hana", "2016-02-29")], "2028-02-25")[0].tgl, "2028-02-29");
});

test("tanggal lahir kosong, rusak, atau di masa depan diabaikan; urut nama bila sama hari", () => {
  const r = U([m("Zaki", "2015-12-15"), m("Ani", "2015-12-15"), m("Kosong", ""), m("Rusak", "15-12-2015"), m("Bulan13", "2015-13-01"), m("Belum lahir", "2027-12-15"), { _n: "Tanpa" }, null], "2026-12-15");
  assert.deepEqual(r.map((x) => x.s._n), ["Ani", "Zaki"]);
  assert.deepEqual(U([], "bukan-tanggal"), []);
});
