// Halaman depan: /home (Indonesia) dan /en (Inggris) harus tetap sejalan. Bila mengubah satu, ubah juga yang lain.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const all = (s, re) => [...s.matchAll(re)].map(m => m[1]);
// kerangka halaman: urutan tag + id + gambar (tanpa teks), supaya bagian yang ditambah di satu bahasa ketahuan
const skeleton = s => s.replace(/<(script|style)[\s\S]*?<\/\1>/g, "")
  .match(/<(?:section|div|ul|li|details|img|a|h[1-3])\b[^>]*>/g)
  .map(t => t.replace(/\s(?:alt|title|lang|hreflang|data-setlang|aria-label)="[^"]*"/g, "").replace(/href="[^"]*"/g, "href"));

test("/home dan /en: bahasa benar, kerangka, gambar, dan id sama", () => {
  const id = read("home.html"), en = read("en.html");
  assert.match(id, /<html lang="id">/);
  assert.match(en, /<html lang="en">/);
  assert.deepEqual(skeleton(en), skeleton(id));
  assert.deepEqual(all(en, /src="([^"]+)"/g), all(id, /src="([^"]+)"/g));
  assert.deepEqual(all(en, /\sid="([^"]+)"/g), all(id, /\sid="([^"]+)"/g));
  // saling menautkan + tombol ganti bahasa
  assert.match(id, /hreflang="en" href="\/en"/);
  assert.match(en, /hreflang="id" href="\/home"/);
  assert.match(id, /class="lang-sw" href="\/en"/);
  assert.match(en, /class="lang-sw" href="\/home"/);
  // halaman Inggris tidak menyisakan kalimat Indonesia yang umum
  const txt = en.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ");
  assert.doesNotMatch(txt, /\b(dan|untuk|yang|murid|pelatih|orang tua|iuran|Masuk|Daftarkan)\b/);
});

test("alamat lama /beranda dialihkan ke /home", () => {
  const r = read("_redirects");
  assert.match(r, /^\/beranda\s+\/home\s+301$/m);
  assert.match(r, /^\/beranda\.html\s+\/home\s+301$/m);
  assert.ok(!fs.existsSync(path.join(root, "beranda.html")));
  assert.match(read("js/index-boot.js"), /location\.replace\(.*"\/home"\)/);
});
