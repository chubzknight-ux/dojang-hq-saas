// Angka ?v= di setiap rujukan /js/*.js dan /css/*.css = 8 huruf awal SHA-256 isi berkasnya.
// Jadi HP langsung memakai versi baru setiap kali berkas berubah, tanpa perlu ingat menaikkan angka secara manual.
//   node tools/versi.mjs          perbarui semua rujukan
//   node tools/versi.mjs --cek    hanya periksa (dipakai tests/versi.test.js); keluar dengan kode 1 bila ada yang usang
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const REF = /(\/(?:js|css)\/[\w.-]+\.(?:js|css))\?v=([\w]+)/g;

// Berkas yang boleh memuat rujukan: halaman HTML di akar dan semua js/*.js
export const sources = () => [
  ...fs.readdirSync(ROOT).filter((f) => f.endsWith(".html")),
  ...fs.readdirSync(path.join(ROOT, "js")).filter((f) => f.endsWith(".js")).map((f) => "js/" + f),
];
const hash = (rel) => crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, rel))).digest("hex").slice(0, 8);

// Satu putaran: perbarui rujukan di semua berkas. Diulang sampai tidak ada perubahan, karena mengubah ?v= di satu berkas
// (mis. index-part.js) mengubah hash berkas itu sendiri, yang dirujuk berkas lain (index.html).
export function run({ write }) {
  const stale = [], missing = [];
  for (let round = 0; round < 10; round++) {
    let changed = false;
    for (const rel of sources()) {
      const file = path.join(ROOT, rel), txt = fs.readFileSync(file, "utf8");
      const out = txt.replace(REF, (all, ref, v) => {
        const target = ref.slice(1);
        if (!fs.existsSync(path.join(ROOT, target))) { missing.push(rel + " → " + ref); return all; }
        const h = hash(target);
        if (h === v) return all;
        stale.push(rel + " → " + ref + " (v=" + v + ", seharusnya " + h + ")");
        return ref + "?v=" + h;
      });
      if (out !== txt && write) { fs.writeFileSync(file, out); changed = true; }
    }
    if (!changed || !write) break;
  }
  return { stale: [...new Set(stale)], missing: [...new Set(missing)] };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cek = process.argv.includes("--cek");
  const r = run({ write: !cek });
  if (r.missing.length) console.error("Rujukan ke berkas yang tidak ada:\n  " + r.missing.join("\n  "));
  if (cek) {
    if (r.stale.length) console.error("Versi usang (jalankan: node tools/versi.mjs):\n  " + r.stale.join("\n  "));
    process.exit(r.stale.length || r.missing.length ? 1 : 0);
  }
  console.log(r.stale.length ? "Diperbarui:\n  " + r.stale.join("\n  ") : "Semua versi sudah sesuai.");
  process.exit(r.missing.length ? 1 : 0);
}
