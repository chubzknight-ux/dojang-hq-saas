// Pembuat file Excel (js/excel.js, blok ==XLSX==): strukturnya sah, isi tidak merusak XML, dan teks tidak pernah jadi rumus.
// Jalankan: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("node:zlib");
const fs = require("node:fs");
const path = require("node:path");
const src = fs.readFileSync(path.join(__dirname, "..", "js", "excel.js"), "utf8");
const block = src.split("// ==XLSX-START==")[1].split("// ==XLSX-END==")[0];
const make = (env = "") => new Function(env + block + "; return xlsxBuild;")();

// baca ZIP lewat daftar pusat (central directory), cara yang sama dengan Excel
function unzip(buf) {
  const e = buf.length - 22, out = {};
  assert.equal(buf.readUInt32LE(e), 0x06054b50);
  let p = buf.readUInt32LE(e + 16);
  for (let i = 0; i < buf.readUInt16LE(e + 10); i++) {
    assert.equal(buf.readUInt32LE(p), 0x02014b50);
    const m = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), cs = buf.readUInt32LE(p + 20), us = buf.readUInt32LE(p + 24), nl = buf.readUInt16LE(p + 28), off = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nl);
    assert.equal(buf.readUInt32LE(off), 0x04034b50);
    const st = off + 30 + buf.readUInt16LE(off + 26), raw = buf.subarray(st, st + cs), data = m === 8 ? zlib.inflateRawSync(raw) : raw;
    assert.equal(data.length, us);
    assert.equal(zlib.crc32(data), crc, name);
    out[name] = data.toString("utf8");
    p += 46 + nl;
  }
  assert.equal(p, e);
  return out;
}
const sheets = () => [
  { name: "Murid", freeze: 1, cols: [{ h: "Nama" }, { h: "Lahir", t: "date" }, { h: "Tarif", t: "num" }, { h: "Link", t: "link" }], rows: [['A & B <x> "q" \u0007\ud800 🥋', "2016-02-29", 300000, "https://x.test/?portal=a&b=1"], ["=1+1", "kemarin", 0, ""], ["0812", "", "", ""]] },
  { name: "murid", cols: [{ h: "X" }], rows: [] },
];

for (const [label, env] of [["dipadatkan", ""], ["browser lama tanpa CompressionStream", "const CompressionStream = undefined;"]])
  test("file .xlsx sah: " + label, async () => {
    const f = unzip(Buffer.from(await (await make(env)(sheets())).arrayBuffer()));
    const s = f["xl/worksheets/sheet1.xml"];
    assert.ok(s.includes("A &amp; B &lt;x&gt; &quot;q&quot;  🥋"));
    assert.ok(s.includes('<c r="B2" s="2"><v>42429</v></c>'), "29 Feb 2016 = 42429");
    assert.ok(s.includes('<c r="C3" s="3"><v>0</v></c>'), "tarif 0 tetap tertulis");
    assert.ok(s.includes(">=1+1<") && !s.includes("<f>"), "teks berawalan = bukan rumus");
    assert.ok(s.includes(">0812<"), "nol di depan nomor WA tidak hilang");
    assert.ok(f["xl/worksheets/_rels/sheet1.xml.rels"].includes("portal=a&amp;b=1"));
    assert.ok(/sheet name="Murid".*sheet name="murid 2"/.test(f["xl/workbook.xml"]), "nama lembar tidak boleh kembar");
  });

test("tanpa lookbehind regex (Safari lama menolak seluruh file)", () => assert.doesNotMatch(src, /\(\?<[!=]/));
