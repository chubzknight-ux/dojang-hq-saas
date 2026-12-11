// Halaman bayar langganan (/api/billing?club=KODE): siapa pun yang tahu kode klub hanya melihat paket & cara bayar.
// Masa aktif, jumlah murid, tagihan menunggu, dan riwayat bayar hanya untuk admin klub itu / Super Admin.
// Klub yang masa aktifnya habis: login dengan PIN benar memberi payToken yang hanya berlaku di halaman bayar.
const test = require("node:test");
const assert = require("node:assert/strict");
const { HAS_SQLITE, world } = require("./_harness.js");
const opt = { skip: HAS_SQLITE ? false : "butuh Node 22.5+ (node:sqlite)" };

test("billing tanpa login: tanpa masa aktif, jumlah murid, tagihan, riwayat", opt, async () => {
  const w = await world();
  w.put("students", "kid-m", { n: "Kid", clubId: "macan" });
  w.put("invoices", "INV-macan-lama", { clubId: "macan", status: "paid", plan: "pro", months: 3, amount: 300000, paidAt: Date.now() });
  const r = await w.call("GET", "/api/billing?club=macan");
  assert.equal(r.status, 200);
  assert.equal(r.body.full, false);
  assert.equal(r.body.club.name, "Macan");
  for (const k of ["expiresAt", "status", "headCoach"]) assert.ok(!(k in r.body.club), k);
  assert.ok(!r.body.usage && !r.body.limits && !r.body.pending);
  assert.deepEqual(r.body.history, []);
  // token admin klub LAIN tidak membuka detail
  const G = await w.login("garuda", "pin-garuda-1");
  assert.equal((await w.call("GET", "/api/billing?club=macan", { headers: G })).body.full, false);
});

test("billing: admin klub sendiri & Super Admin melihat detail", opt, async () => {
  const w = await world();
  w.put("invoices", "INV-macan-lama", { clubId: "macan", status: "paid", plan: "pro", months: 3, amount: 300000, paidAt: Date.now() });
  const M = await w.login("macan", "pin-macan-2");
  const r = await w.call("GET", "/api/billing?club=macan", { headers: M });
  assert.equal(r.body.full, true);
  assert.equal(r.body.club.expiresAt, "2099-01-01");
  assert.ok(r.body.usage);
  assert.equal(r.body.history.length, 1);
  const S = await w.login("superadmin", "super-test-2026-abc");
  assert.equal((await w.call("GET", "/api/billing?club=macan", { headers: S })).body.full, true);
});

test("klub kedaluwarsa: PIN benar → payToken hanya untuk halaman bayar", opt, async () => {
  const w = await world();
  w.put("clubs", "macan", { ...w.dbRow("clubs", "macan"), expiresAt: "2020-01-01" });
  const bad = await w.call("POST", "/api/login", { body: { user: "macan", pin: "salah-pin-x" }, ip: "4.4.4.1" });
  assert.equal(bad.status, 403);
  assert.ok(!bad.body.payToken);
  const r = await w.call("POST", "/api/login", { body: { user: "macan", pin: "pin-macan-2" }, ip: "4.4.4.2" });
  assert.equal(r.status, 402);
  assert.equal(r.body.payClub, "macan");
  assert.ok(r.body.payToken && !r.body.token);
  const P = { "X-Dojang-Admin-Token": r.body.payToken };
  const b = await w.call("GET", "/api/billing?club=macan", { headers: P });
  assert.equal(b.body.full, true);
  assert.equal(b.body.club.expiresAt, "2020-01-01");
  assert.equal((await w.call("GET", "/api/billing?club=garuda", { headers: P })).body.full, false);
  // di tempat lain token ini tetap ditolak sampai langganan diperpanjang
  assert.equal((await w.call("GET", "/api/all", { headers: P })).status, 402);
  assert.equal((await w.call("PUT", "/api/docs/students/x1", { headers: P, body: { n: "X" } })).status, 402);
});
