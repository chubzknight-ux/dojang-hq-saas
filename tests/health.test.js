// /api/health: publik hanya status database; Super Admin melihat pemeriksaan pengaturan tanpa nilai rahasia.
const test = require("node:test");
const assert = require("node:assert/strict");
const { HAS_SQLITE, world } = require("./_harness.js");

test("publik: 200 + db true, tanpa daftar pengaturan", { skip: !HAS_SQLITE }, async () => {
  const w = await world();
  const r = await w.call("GET", "/api/health");
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.equal(r.body.db, true);
  assert.equal(r.body.checks, undefined);
});

test("database tidak terpasang / rusak: 503", async () => {
  const mod = await import("../functions/api/health.js");
  const call = async (env) => {
    const res = await mod.onRequestGet({ env, request: new Request("http://x/api/health") });
    return { status: res.status, body: await res.json() };
  };
  assert.equal((await call({})).status, 503);
  const broken = { DB: { prepare: () => ({ bind() { return this; }, first: async () => { throw new Error("D1 down"); } }) } };
  const r = await call(broken);
  assert.equal(r.status, 503);
  assert.equal(r.body.db, false);
});

test("admin klub tidak melihat pengaturan; Super Admin melihat, tanpa nilai rahasia", { skip: !HAS_SQLITE }, async () => {
  const w = await world({ GEMINI_API_KEY: "kunci-rahasia-gemini-xyz" });
  const club = await w.login("garuda", "pin-garuda-1");
  assert.equal((await w.call("GET", "/api/health", { headers: club })).body.checks, undefined);
  const sa = await w.login("superadmin", "super-test-2026-abc");
  const r = await w.call("GET", "/api/health", { headers: sa });
  assert.equal(r.status, 200);
  const ids = r.body.checks.map((c) => c.id);
  assert.deepEqual(ids, ["DB", "TOKEN_SECRET", "SUPERADMIN_PIN", "DISABLE_LEGACY_AUTH", "AI_VIDEO", "AI_CHAT"]);
  assert.equal(r.body.ok, true, "semua pengaturan wajib terisi di dunia contoh");
  for (const secret of [w.env.TOKEN_SECRET, w.env.SUPERADMIN_PIN, "kunci-rahasia-gemini-xyz"]) assert.ok(!r.text.includes(secret), "nilai rahasia bocor");
});

test("pengaturan wajib kosong / pendek terdeteksi", async () => {
  const { configChecks } = await import("../functions/api/health.js");
  const by = (env) => Object.fromEntries(configChecks(env).map((c) => [c.id, c.ok]));
  assert.deepEqual(by({}), { DB: false, TOKEN_SECRET: false, SUPERADMIN_PIN: false, DISABLE_LEGACY_AUTH: false, AI_VIDEO: false, AI_CHAT: false });
  const ok = by({ DB: {}, TOKEN_SECRET: "x".repeat(32), SUPERADMIN_PIN: "y".repeat(12), DISABLE_LEGACY_AUTH: "1", AI: {} });
  assert.deepEqual(ok, { DB: true, TOKEN_SECRET: true, SUPERADMIN_PIN: true, DISABLE_LEGACY_AUTH: true, AI_VIDEO: true, AI_CHAT: true });
  assert.equal(by({ TOKEN_SECRET: "pendek" }).TOKEN_SECRET, false);
});
