// Setiap rujukan /js/*.js dan /css/*.css?v=... harus memakai hash isi berkas terbaru, supaya HP pengguna tidak
// terjebak memakai kode lama dari cache. Bila gagal: jalankan `node tools/versi.mjs` lalu commit hasilnya.
const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

test("angka ?v= di HTML dan js/*.js sesuai isi berkas (jalankan: node tools/versi.mjs)", async () => {
  const { run } = await import(pathToFileURL(path.join(__dirname, "..", "tools", "versi.mjs")).href);
  const r = run({ write: false });
  assert.deepStrictEqual(r.missing, [], "rujukan ke berkas yang tidak ada");
  assert.deepStrictEqual(r.stale, [], "versi usang");
});

test("index.html tidak lagi memuat <style> sendiri (semua gaya di css/app.css)", () => {
  const html = require("node:fs").readFileSync(path.join(__dirname, "..", "index.html"), "utf8").replace(/<noscript>[\s\S]*?<\/noscript>/g, "");
  assert.ok(!/<style/i.test(html));
});
