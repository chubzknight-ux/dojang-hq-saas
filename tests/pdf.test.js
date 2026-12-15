// Pembuat PDF (js/pdf.js, blok ==PDF==): daftar objek (xref) tepat, teks aman, pemenggalan baris benar.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const src = fs.readFileSync(path.join(__dirname, "..", "js", "pdf.js"), "utf8");
const pdfNew = new Function(src.split("// ==PDF-START==")[1].split("// ==PDF-END==")[0] + "; return pdfNew;")();
const raw = async (d) => Buffer.from(await d.blob().arrayBuffer()).toString("latin1");

test("xref menunjuk tepat ke tiap objek, juga dengan gambar", async () => {
  const d = pdfNew({ title: "Laporan – 김", canvasText: () => ({ w: 2, data: new Uint8Array([255, 216, 1]), pw: 10, ph: 5 }) });
  d.page();
  d.text(10, 20, "Ani (A) \\ – 4,5 🥋", 12);
  d.page();
  d.text(10, 20, "김민준", 12);
  d.text(10, 40, "김민준", 12);
  const s = await raw(d), x = +s.match(/startxref\n(\d+)/)[1];
  assert.ok(s.slice(x).startsWith("xref\n"));
  const off = [...s.slice(x).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => +m[1]);
  assert.equal(off.length, 5 + 1 + 4, "gambar yang sama hanya disimpan sekali");
  off.forEach((o, i) => assert.ok(s.slice(o).startsWith(i + 1 + " 0 obj\n"), "objek " + (i + 1)));
  for (const m of s.matchAll(/\/Length (\d+) >>\nstream\n/g)) assert.ok(s.slice(m.index + m[0].length + +m[1]).startsWith("\nendstream"));
  assert.ok(s.includes("(Ani \\(A\\) \\\\ \x96 4,5) Tj"));
});

test("gambar yang sama tetap ada di PDF kedua", async () => {
  const g = { data: new Uint8Array([255, 216]), pw: 1, ph: 1 };
  for (let i = 0; i < 2; i++) {
    const d = pdfNew();
    d.page();
    d.image(g, 0, 0, 10, 10);
    assert.match(await raw(d), /\/XObject << \/I0 6 0 R >>/);
  }
});

test("pratinjau SVG: jumlah halaman sama, teks & warna aman", () => {
  const d = pdfNew();
  d.page();
  d.text(10, 20, '<b>"A"&', 10, { c: '"><script>' });
  d.page();
  const v = d.svg();
  assert.equal(v.length, d.count);
  assert.ok(v[0].includes("&lt;b&gt;&quot;A&quot;&amp;</text>") && v[0].includes('fill="#999999"') && !v[0].includes("<script"));
});

test("pemenggalan baris tidak melebihi lebar dan tidak menghilangkan huruf", () => {
  const d = pdfNew(), t = "Tendangan semakin tinggi Supercalifragilisticexpialidocious\nbaris dua";
  const l = d.wrap(t, 60, 10, false);
  assert.ok(l.every((z) => d.width(z, 10, false) <= 60));
  assert.equal(l.join("").replace(/\s/g, ""), t.replace(/\s/g, ""));
  assert.deepEqual(d.wrap("", 60, 10), []);
});
test("tanpa lookbehind regex (Safari lama menolak seluruh file)", () => assert.doesNotMatch(src, /\(\?<[!=]/));
