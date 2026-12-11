// Keamanan browser (CSP): semua skrip harus dari file .js, tanpa skrip inline di HTML dan tanpa atribut onclick/onload dsb.
// Header CSP (_headers) tidak mengizinkan 'unsafe-inline' untuk skrip, jadi skrip inline akan DIBLOKIR browser.
// Bila tes ini gagal: pindahkan kode <script>...</script> ke file di js/ dan pakai addEventListener / data-atribut.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.join(__dirname, "..");

test("CSP: skrip inline tidak diizinkan", () => {
  const h = fs.readFileSync(path.join(ROOT, "_headers"), "utf8");
  const csp = (h.match(/Content-Security-Policy:\s*(.+)/) || [])[1] || "";
  const scriptSrc = (csp.match(/script-src ([^;]+)/) || [])[1] || "";
  assert.ok(scriptSrc, "script-src tidak ada di CSP");
  assert.doesNotMatch(scriptSrc, /'unsafe-inline'|'unsafe-eval'/);
  assert.match(csp, /script-src-attr 'none'/);
});

test("HTML: tidak ada <script> inline atau atribut on...=", () => {
  for (const f of fs.readdirSync(ROOT).filter(f => f.endsWith(".html"))) {
    const s = fs.readFileSync(path.join(ROOT, f), "utf8");
    for (const m of s.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
      assert.ok(/\bsrc\s*=/.test(m[1] || "") && !m[2].trim(), f + ": skrip inline: " + m[0].slice(0, 80));
    }
    assert.doesNotMatch(s, /<[a-z][^>]*\son[a-z]+\s*=/i, f + ": ada atribut on...= (pakai addEventListener)");
  }
});

test("JS: HTML yang dibuat lewat kode tidak memakai onclick= dsb", () => {
  for (const f of fs.readdirSync(path.join(ROOT, "js")).filter(f => f.endsWith(".js"))) {
    const s = fs.readFileSync(path.join(ROOT, "js", f), "utf8");
    assert.doesNotMatch(s, /<[a-z][^<>]*\son(click|load|error|change|input|submit|key[a-z]+|mouse[a-z]+|touch[a-z]+|focus|blur)\s*=\s*["'\\]/i, "js/" + f);
  }
});
