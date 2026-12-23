// Test perbaikan putaran 3: nilai murid unit lain tidak hilang saat pelatih yang dibatasi unitnya menyimpan lembarnya,
// dan PIN teks lama klub tidak tersisa setelah Super Admin memberi PIN baru. Jalankan: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const { HAS_SQLITE, world } = require("./_harness.js");
const opt = { skip: HAS_SQLITE ? false : "butuh Node 22.5+ (node:sqlite)" };

test("penilaian: pelatih yang dibatasi unitnya tidak menghapus nilai murid unit lain (kedua jalur simpan)", opt, async () => {
  const w = await world();
  const G = await w.login("garuda", "pin-garuda-1");
  await w.call("PUT", "/api/docs/students/a1", { headers: G, body: { n: "Ani", unit: "A" } });
  await w.call("PUT", "/api/docs/students/b1", { headers: G, body: { n: "Beni", unit: "B" } });
  const akun = (units) => w.call("POST", "/api/staff", { headers: G, body: { action: "save", username: "pel-a", name: "Pelatih A", password: "rahasia123", perm: { absen: true, nilai: true }, units } });
  await akun(["A"]);
  const id = "2026-12-01__pelatih-a", isi = (ev) => ({ date: "2026-12-01", coach: "Pelatih A", updatedAt: "2026-12-01 10:00", ev });
  // lembar lama (sebelum unitnya dibatasi) memuat murid dari dua unit
  const lama = () => w.call("PUT", "/api/docs/evaluations/" + id, { headers: G, body: isi({ a1: { kekuatan: 2 }, b1: { kekuatan: 5, n: "bagus" } }) });
  const lg = await w.call("POST", "/api/staff", { body: { action: "login", club: "garuda", username: "pel-a", password: "rahasia123" } });
  const H = { "X-Dojang-Token": lg.body.token };
  for (const [jalur, kirim] of [
    ["staff", (ev) => w.call("POST", "/api/staff", { headers: H, body: { action: "write", coll: "evaluations", id, data: isi(ev) } })],
    ["coach", (ev) => w.call("POST", "/api/coach", { headers: H, body: { action: "save_eval", id, data: isi(ev) } })],
  ]) {
    assert.equal((await lama()).status, 200);
    assert.equal((await kirim({ a1: { kekuatan: 4 } })).status, 200, jalur);
    const ev = w.dbRow("evaluations", "garuda@" + id).ev;
    assert.equal(ev.a1.kekuatan, 4, jalur + ": nilai baru tersimpan");
    assert.deepEqual(ev.b1, { kekuatan: 5, n: "bagus" }, jalur + ": nilai murid unit lain tetap ada");
    // murid unit lain tetap tidak bisa diubah pelatih ini
    await kirim({ a1: { kekuatan: 3 }, b1: { kekuatan: 1 } });
    assert.equal(w.dbRow("evaluations", "garuda@" + id).ev.b1.kekuatan, 5, jalur);
    // murid dalam unitnya yang dikosongkan memang terhapus
    await kirim({});
    assert.ok(!("a1" in w.dbRow("evaluations", "garuda@" + id).ev), jalur);
  }
});

test("klub: PIN baru lewat PATCH menghapus PIN teks lama; kolom lain tetap", opt, async () => {
  const w = await world();
  const S = await w.login("superadmin", "super-test-2026-abc");
  w.put("clubs", "lama", { name: "Lama", adminUser: "lama", adminPin: "pin-teks-lama", plan: "Elite", expiresAt: "2099-01-01", status: "suspended" });
  // perpanjang masa aktif saja: PIN lama dan status tidak berubah
  assert.equal((await w.call("PATCH", "/api/docs/clubs/lama", { headers: S, body: { expiresAt: "2099-02-01" } })).status, 200);
  let c = w.dbRow("clubs", "lama");
  assert.deepEqual([c.adminPin, c.plan, c.status, c.expiresAt], ["pin-teks-lama", "Elite", "suspended", "2099-02-01"]);
  assert.equal((await w.call("PATCH", "/api/docs/clubs/lama", { headers: S, body: { adminPin: "pin-baru-99" } })).status, 200);
  c = w.dbRow("clubs", "lama");
  assert.ok(c.adminPinHash && !("adminPin" in c));
  assert.equal(c.plan, "Elite");
});
