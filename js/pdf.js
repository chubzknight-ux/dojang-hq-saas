// Dojang HQ — tata letak laporan murid. Digambar sekali, hasilnya dua: halaman SVG untuk pratinjau / cetak dan file PDF.
// Jadi yang terlihat di layar sama persis dengan yang tercetak. PDF dibuat sendiri karena di iPhone aplikasi Home Screen
// tidak menjalankan window.print(). Isi dan angkanya dari ctkData() di js/cetak.js.
// Bagian 1: kanvas PDF + SVG (murni, diuji di tests/pdf.test.js). Bagian 2: tata letak laporan.

// ==PDF-START==
const pdfNew = (() => {
  // lebar huruf Helvetica & Helvetica-Bold (per 1000), kode 32-255
  const W = ["278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584 761 556 0 222 556 333 1000 556 556 333 1000 667 333 1000 0 611 0 0 222 222 333 333 350 556 1000 333 1000 500 333 944 0 500 667 278 333 556 556 556 556 260 556 333 737 370 556 584 333 737 333 400 584 333 333 333 556 537 278 333 333 365 556 834 834 834 611 667 667 667 667 667 667 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 500 556 556 556 556 278 278 278 278 556 556 556 556 556 556 556 584 611 556 556 556 556 500 556 500", "278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584 761 556 0 278 556 500 1000 556 556 333 1000 667 333 1000 0 611 0 0 278 278 500 500 350 556 1000 333 1000 556 333 944 0 500 667 278 333 556 556 556 556 280 556 333 737 370 556 584 333 737 333 400 584 333 333 333 611 556 278 333 333 365 556 834 834 834 611 722 722 722 722 722 722 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 556 556 556 556 556 278 278 278 278 611 611 611 611 611 611 611 584 611 611 611 611 611 556 611 556"].map((s) => s.split(" ").map(Number));
  const HI = "€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ";
  // teks -> byte WinAnsi; null bila ada huruf di luar itu (mis. Mandarin / Korea)
  const enc = (s) => {
    let o = "";
    for (const ch of s) {
      const c = ch.codePointAt(0);
      if ((c >= 32 && c < 127) || (c >= 160 && c < 256)) o += ch;
      else {
        const i = HI.indexOf(ch);
        if (i < 0 || (c >= 128 && c < 160)) return null;
        o += String.fromCharCode(128 + i);
      }
    }
    return o;
  };
  // emoji tidak ada di huruf PDF standar: dibuang supaya sisanya tetap rapi
  const clean = (s) =>
    String(s == null ? "" : s)
      .normalize("NFC")
      .replace(/ ?[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{E0020}-\u{E007F}‍️⃣]/gu, "")
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f​‎‏﻿]/g, "")
      .replace(/[\t  -  ]/g, " ");
  const N = (v) => String(Math.round(v * 100) / 100);
  const rgb = (h) => {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(h || "").trim());
    const x = m ? (m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1]) : "999999";
    return [0, 2, 4].map((i) => N(parseInt(x.slice(i, i + 2), 16) / 255)).join(" ");
  };
  const hex = (h) => (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(h || "").trim()) ? String(h).trim() : "#999999");
  const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const bytes = (s) => {
    const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  };
  // canvasText(teks, tebal, warna) -> { w, data, pw, ph }: gambar JPEG untuk huruf di luar WinAnsi, w = lebar pada ukuran 1
  return ({ title = "", canvasText = null } = {}) => {
    const H = 841.89,
      pages = [],
      views = [],
      images = [],
      cache = new Map();
    let out = null,
      view = null;
    const pic = (s, b, c) => {
      const k = (b ? "b" : "n") + c + s;
      if (!cache.has(k)) {
        const g = canvasText ? canvasText(s, b, c) : null;
        if (g) g.i = images.push(g) - 1;
        cache.set(k, g);
      }
      return cache.get(k);
    };
    const width = (s, size, b) => {
      const e = enc(s);
      if (e === null) {
        const g = pic(s, b, "#14182b");
        return g ? g.w * size : s.length * size * 0.6;
      }
      let t = 0;
      for (let i = 0; i < e.length; i++) t += W[b ? 1 : 0][e.charCodeAt(i) - 32];
      return (t * size) / 1000;
    };
    const d = {
      H,
      W: 595.28,
      clean,
      width,
      page() {
        pages.push((out = []));
        views.push((view = []));
      },
      text(x, y, s, size, { b = false, c = "#14182b", al = "l" } = {}) {
        s = clean(s).trim();
        if (!s) return;
        const w = width(s, size, b),
          e = enc(s);
        if (al === "r") x -= w;
        if (al === "c") x -= w / 2;
        // textLength: lebar huruf di layar disamakan dengan lebar di PDF
        view.push(`<text x="${N(x)}" y="${N(y)}" font-size="${N(size)}"${b ? ' font-weight="700"' : ""} fill="${hex(c)}" textLength="${N(w)}" lengthAdjust="spacingAndGlyphs">${xml(s)}</text>`);
        if (e === null) {
          const g = pic(s, b, c);
          if (g) out.push(`q ${N(g.w * size)} 0 0 ${N(1.4 * size)} ${N(x)} ${N(H - y - 0.4 * size)} cm /I${g.i} Do Q`);
          return;
        }
        out.push(`BT /F${b ? 2 : 1} ${N(size)} Tf ${rgb(c)} rg ${N(x)} ${N(H - y)} Td (${e.replace(/[\\()]/g, "\\$&")}) Tj ET`);
      },
      // pecah jadi baris selebar maks; kata yang lebih lebar dari kolom dipotong per huruf
      wrap(s, max, size, b) {
        const lines = [];
        clean(s).split("\n").forEach((p) => {
          let cur = "";
          p.split(/ +/).filter(Boolean).forEach((word) => {
            const t = cur ? cur + " " + word : word;
            if (width(t, size, b) <= max) return void (cur = t);
            if (cur) lines.push(cur);
            cur = "";
            for (const ch of word) {
              if (cur && width(cur + ch, size, b) > max) {
                lines.push(cur);
                cur = "";
              }
              cur += ch;
            }
          });
          lines.push(cur);
        });
        while (lines.length && !lines[lines.length - 1]) lines.pop();
        return lines;
      },
      line(x1, y1, x2, y2, c = "#c9cede", w = 0.75) {
        view.push(`<path d="M${N(x1)} ${N(y1)}L${N(x2)} ${N(y2)}" stroke="${hex(c)}" stroke-width="${N(w)}"/>`);
        out.push(`${rgb(c)} RG ${N(w)} w ${N(x1)} ${N(H - y1)} m ${N(x2)} ${N(H - y2)} l S`);
      },
      rect(x, y, w, h, { f = "", s = "", lw = 0.75 } = {}) {
        if (w <= 0) return;
        view.push(`<rect x="${N(x)}" y="${N(y)}" width="${N(w)}" height="${N(h)}" fill="${f ? hex(f) : "none"}"${s ? ` stroke="${hex(s)}" stroke-width="${N(lw)}"` : ""}/>`);
        out.push(`${f ? rgb(f) + " rg " : ""}${s ? rgb(s) + " RG " + N(lw) + " w " : ""}${N(x)} ${N(H - y - h)} ${N(w)} ${N(h)} re ${f && s ? "B" : f ? "f" : "S"}`);
      },
      poly(pts, { f = "", s = "", lw = 1, dash = "" } = {}) {
        view.push(`<polygon points="${pts.map(([x, y]) => N(x) + "," + N(y)).join(" ")}" fill="${f ? hex(f) : "none"}" stroke="${s ? hex(s) : "none"}" stroke-width="${N(lw)}" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`);
        out.push(
          `q 1 j ${dash ? "[" + dash + "] 0 d " : ""}${f ? rgb(f) + " rg " : ""}${s ? rgb(s) + " RG " + N(lw) + " w " : ""}${pts.map(([x, y], i) => `${N(x)} ${N(H - y)} ${i ? "l" : "m"}`).join(" ")} ${f && s ? "b" : f ? "f" : "s"} Q`,
        );
      },
      dot(x, y, r, f) {
        const k = 0.5523 * r,
          Y = H - y,
          p = (...a) => a.map(N).join(" ");
        view.push(`<circle cx="${N(x)}" cy="${N(y)}" r="${N(r)}" fill="${hex(f)}" stroke="#ffffff"/>`);
        out.push(
          `${rgb(f)} rg 1 1 1 RG 1 w ${p(x + r, Y)} m ${p(x + r, Y + k, x + k, Y + r, x, Y + r)} c ${p(x - k, Y + r, x - r, Y + k, x - r, Y)} c ${p(x - r, Y - k, x - k, Y - r, x, Y - r)} c ${p(x + k, Y - r, x + r, Y - k, x + r, Y)} c b`,
        );
      },
      // g: { data: Uint8Array JPEG, pw, ph, url: gambar yang sama untuk pratinjau }
      image(g, x, y, w, h) {
        if (g.url) view.push(`<image href="${xml(g.url)}" x="${N(x)}" y="${N(y)}" width="${N(w)}" height="${N(h)}"/>`);
        let i = images.indexOf(g); // logo yang sama dipakai di beberapa PDF, jadi nomornya dicari per file
        if (i < 0) i = images.push(g) - 1;
        out.push(`q ${N(w)} 0 0 ${N(h)} ${N(x)} ${N(H - y - h)} cm /I${i} Do Q`);
      },
      get count() {
        return pages.length;
      },
      svg: () => views.map((v) => `<svg viewBox="0 0 595.28 841.89" xmlns="http://www.w3.org/2000/svg" font-family="Helvetica,Arial,sans-serif">${v.join("")}</svg>`),
      blob() {
        const parts = [],
          at = [];
        let off = 0;
        const put = (p) => {
          const u = typeof p === "string" ? bytes(p) : p;
          parts.push(u);
          off += u.length;
        };
        const obj = (n, head, stream) => {
          at[n] = off;
          put(`${n} 0 obj\n${head}\n`);
          if (stream !== undefined) {
            put("stream\n");
            put(stream);
            put("\nendstream\n");
          }
          put("endobj\n");
        };
        const im = (i) => 6 + i,
          pg = (i) => 6 + images.length + i * 2,
          total = 6 + images.length + pages.length * 2;
        put("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
        obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
        obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => pg(i) + " 0 R").join(" ")}] >>`);
        obj(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
        obj(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
        let hex = "FEFF";
        for (let i = 0; i < title.length; i++) hex += title.charCodeAt(i).toString(16).padStart(4, "0").toUpperCase();
        obj(5, `<< /Title <${hex}> /Producer (Dojang HQ) >>`);
        images.forEach((g, i) => obj(im(i), `<< /Type /XObject /Subtype /Image /Width ${g.pw} /Height ${g.ph} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${g.data.length} >>`, g.data));
        const res = `<< /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${images.map((_, i) => `/I${i} ${im(i)} 0 R`).join(" ")} >> >>`;
        pages.forEach((p, i) => {
          const s = bytes(p.join("\n"));
          obj(pg(i), `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources ${res} /Contents ${pg(i) + 1} 0 R >>`);
          obj(pg(i) + 1, `<< /Length ${s.length} >>`, s);
        });
        const x = off;
        put(`xref\n0 ${total}\n0000000000 65535 f \n${at.slice(1).map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${total} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${x}\n%%EOF\n`);
        return new Blob(parts, { type: "application/pdf" });
      },
    };
    return d;
  };
})();
// ==PDF-END==

const pdfJpeg = (cv) => {
  const url = cv.toDataURL("image/jpeg", 0.92),
    b = atob(url.split(",")[1]),
    u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return { data: u, pw: cv.width, ph: cv.height, url };
};
// huruf di luar Latin (nama Mandarin / Korea) digambar dengan huruf bawaan HP
function pdfCanvasText(s, b, c) {
  const px = 48,
    cv = document.createElement("canvas"),
    g = cv.getContext("2d"),
    font = `${b ? "bold " : ""}${px}px Helvetica, Arial, sans-serif`;
  g.font = font;
  cv.width = Math.min(4000, Math.max(1, Math.ceil(g.measureText(s).width)));
  cv.height = Math.round(px * 1.4);
  g.fillStyle = "#fff";
  g.fillRect(0, 0, cv.width, cv.height);
  g.font = font;
  g.fillStyle = c;
  g.fillText(s, 0, px);
  return { ...pdfJpeg(cv), w: cv.width / px };
}
// logo disiapkan saat layar cetak dibuka, supaya saat tombol ditekan PDF langsung jadi (menu Bagikan iPhone menolak bila menunggu lama)
let pdfLogo = null,
  pdfLogoSrc = null;
function siapkanLogoPdf(selesai) {
  const src = getLogoUri() || "";
  if (src === pdfLogoSrc) return;
  pdfLogoSrc = src;
  pdfLogo = null;
  if (!src) return;
  const im = new Image();
  im.onload = () => {
    try {
      const w = im.naturalWidth || 240,
        h = im.naturalHeight || 240,
        k = 240 / Math.max(w, h),
        cv = document.createElement("canvas");
      cv.width = cv.height = 240;
      const g = cv.getContext("2d");
      g.fillStyle = "#fff";
      g.fillRect(0, 0, 240, 240);
      g.drawImage(im, (240 - w * k) / 2, (240 - h * k) / 2, w * k, h * k);
      if (src !== pdfLogoSrc) return;
      pdfLogo = pdfJpeg(cv);
      selesai();
    } catch (e) {
      console.warn("logo pdf", e); // laporan tetap dibuat tanpa logo
    }
  };
  im.src = src;
}

const PDF_M = 34,
  PDF_G = "#4a5068",
  PDF_N = "#13247c";
// kepala halaman; mengembalikan posisi y berikutnya
function pdfHead(d, u, title, ms) {
  const R = d.W - PDF_M,
    per = ctkPeriod(ms),
    x = PDF_M + (pdfLogo ? 52 : 0),
    lines = d.wrap(u, R - x - Math.max(d.width(d.clean(per), 12, true), 60) - 18, 20, true);
  d.page();
  if (pdfLogo) d.image(pdfLogo, PDF_M, PDF_M, 42, 42);
  let y = PDF_M + 18;
  lines.forEach((l, i) => d.text(x, y + i * 22, l, 20, { b: true, c: PDF_N }));
  d.text(R, PDF_M + 12, T("Periode", "Period"), 9.5, { c: PDF_G, al: "r" });
  d.text(R, PDF_M + 27, per, 12, { b: true, al: "r" });
  y += (lines.length - 1) * 22 + 16;
  d.text(x, y, title, 11, { c: PDF_G });
  y = Math.max(y + 10, PDF_M + 50);
  d.line(PDF_M, y, R, y, PDF_N, 2);
  return y;
}
// warna sabuk di aplikasi: "#hex" atau gradasi "90deg,#a 0 38%,#b 38% 62%,#a 62%" untuk sabuk strip
function pdfSabuk(d, x, y, w, h, css) {
  const st = [...String(css).matchAll(/(#[0-9a-f]{6}|#[0-9a-f]{3})(?:\s+(\d+)%?)?(?:\s+(\d+)%)?/gi)];
  st.forEach((m) => {
    const a = +(m[2] || 0) / 100,
      b = +(m[3] || 100) / 100;
    d.rect(x + w * a, y, w * (b - a), h, { f: m[1] });
  });
  d.rect(x, y, w, h, { s: "#6b7280", lw: 0.6 });
}
function pdfRadar(d, s, cx, cy, r) {
  const ks = Object.keys(s.sk).length >= 3 ? Object.keys(s.sk) : SK,
    val = (k) => Math.max(0, Math.min(100, Number.isFinite(Number(s.sk[k])) ? Number(s.sk[k]) : 50)),
    pt = (i, v) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / ks.length;
      return [cx + (Math.cos(a) * r * v) / 100, cy + (Math.sin(a) * r * v) / 100];
    },
    ring = (v) => ks.map((_, i) => pt(i, v));
  d.poly(ks.map((k, i) => pt(i, val(k))), { f: "#cdb8fb", s: "#8b5cf6", lw: 2 });
  [20, 40, 60, 80].forEach((v) => d.poly(ring(v), { s: "#dcdfe8", lw: 0.6 }));
  ks.forEach((_, i) => d.line(cx, cy, ...pt(i, 100), "#dcdfe8", 0.6));
  d.poly(ring(100), { s: "#f5c842", lw: 1.5, dash: "3 2.5" });
  ks.forEach((k, i) => {
    const c = skStyle(k, i)[0],
      [x, y] = pt(i, 100),
      dx = x - cx;
    d.dot(...pt(i, val(k)), 3.6, c);
    d.text(x + (dx > 5 ? 7 : dx < -5 ? -7 : 0), y > cy + r * 0.5 ? y + 13 : dx > -5 && dx < 5 ? y - 8 : y + 2, skLabel(k), 9, { b: true, c, al: y > cy + r * 0.5 || Math.abs(dx) <= 5 ? "c" : dx > 0 ? "l" : "r" });
  });
}
function pdfMurid(d, s, v, u, ms) {
  const L = PDF_M,
    R = d.W - PDF_M,
    title = T("Laporan Perkembangan Murid", "Student Progress Report"),
    BOT = d.H - PDF_M,
    raw = __rawStudents.find((x) => x && x.id === s.id) || {};
  let y = pdfHead(d, u, title, ms) + 32;
  d.wrap(s._n, R - L, 20, true).forEach((l) => {
    d.text(L, y, l, 20, { b: true });
    y += 23;
  });
  // identitas
  let x = L;
  [
    [T("Sabuk", "Belt"), getBL()[s.bi][0], s.c],
    [T("Usia", "Age"), s.a ? s.a + T(" tahun", " years") : ""],
    [T("Kelas", "Class"), s.kls],
    [T("Orang tua / wali", "Parent / guardian"), s._ortu],
  ].forEach(([k, t, c]) => {
    t = d.clean(t).trim();
    if (!t) return;
    const w1 = d.width(k + ": ", 10.5, false),
      w = w1 + (c ? 25 : 0) + d.width(t, 10.5, true);
    if (x > L && x + w > R) ((x = L), (y += 15));
    d.text(x, y, k + ":", 10.5, { c: PDF_G });
    if (c) pdfSabuk(d, x + w1, y - 7, 20, 7, c);
    d.text(x + w1 + (c ? 25 : 0), y, t, 10.5, { b: true });
    x += w + 17;
  });
  y += 30;
  const cw = (R - L - 24) / 2,
    X2 = L + cw + 24,
    h2 = (hx, hy, t, w) => {
      d.text(hx, hy, t, 12, { b: true });
      d.line(hx, hy + 6, hx + w, hy + 6);
    },
    stat = (sx, sy, t, val, pct, c, sub) => {
      d.text(sx, sy, t, 10.5);
      d.text(sx + cw, sy, val, 12, { b: true, al: "r" });
      d.rect(sx, sy + 5, cw, 6, { s: "#c9cede", lw: 0.6 });
      d.rect(sx, sy + 5, (cw * Math.max(0, Math.min(100, pct))) / 100, 6, { f: c });
      d.text(sx, sy + 21, sub, 8.5, { c: PDF_G });
      return sy + 40;
    };
  // kolom kiri: kehadiran, progres sabuk, grafik
  const pct = v.n ? Math.round((v.h / v.n) * 100) : 0;
  h2(L, y, T("Kehadiran & kenaikan sabuk", "Attendance & belt progress"), cw);
  h2(X2, y, T("Nilai rata-rata", "Average scores"), cw);
  let a = stat(L, y + 26, T("Hadir latihan", "Sessions attended"), v.n ? v.h + T(" dari ", " of ") + v.n : "–", pct, "#1d3fa6", v.n ? pct + "%" + (s.unit2.length ? T(" · sesi unit ", " · sessions at ") + u : "") : T("Belum ada sesi latihan unit ini di periode ini", "No sessions for this unit in this period"));
  if (s.bi < 10)
    a = stat(L, a, T("Progres ke ", "Progress to ") + (isEN() ? s.nx + " belt" : s.nx === "dan" ? "dan" : "sabuk " + s.nx), s.pct + "%", s.pct, "#c8102e", s.siap ? T("Siap mengikuti ujian kenaikan sabuk", "Ready for the belt test") : T("Posisi saat laporan dicetak", "As of the print date"));
  if (Object.values(s.sk).some((z) => z !== 50)) {
    pdfRadar(d, s, L + cw / 2, a + 76, 66);
    a += 170;
    d.text(L + cw / 2, a, T("Grafik kemampuan keseluruhan", "Overall skill chart"), 8.5, { c: PDF_G, al: "c" });
  }
  // kolom kanan: nilai
  let b = y + 26;
  if (v.all === null) d.text(X2, b, T("Belum pernah dinilai.", "Not evaluated yet."), 10.5);
  else {
    SK_EVAL_FIELDS.forEach((f, i) => {
      const z = v.avg[i];
      b = stat(X2, b, isEN() ? f.en : f.id, ctkNum(z) + (z === null ? "" : " / 5"), (z || 0) * 20, skStyle(f.skill, i)[0], z === null ? T("Belum dinilai", "Not evaluated") : skRank(z * 20));
    });
    d.text(X2, b, T("Rata-rata keseluruhan", "Overall average"), 10.5, { b: true });
    d.text(X2 + cw, b, ctkNum(v.all) + " / 5", 12, { b: true, al: "r" });
    d.text(X2, b + 13, T("Dari semua penilaian sampai ", "From all evaluations up to ") + fmtBulan(ms[ms.length - 1]), 8.5, { c: PDF_G });
    b += 13;
  }
  // catatan: lanjut ke halaman berikutnya bila panjang
  y = Math.max(a, b) + 34;
  h2(L, y, T("Catatan pelatih", "Coach's notes"), R - L);
  y += 23;
  const need = (h) => {
      if (y + h <= BOT) return;
      y = pdfHead(d, u, title + " · " + s._n, ms) + 26;
    },
    notes = [...(String(raw.note || "").trim() ? [{ d: "", c: "", t: String(raw.note).trim() }] : []), ...v.notes.slice(0, 3)];
  notes.forEach((n) => {
    if (n.d) {
      need(28);
      d.text(L, y, fmtTgl(n.d) + (n.c ? " · " + n.c : ""), 8.5, { c: PDF_G });
      y += 13;
    }
    d.wrap(n.t, R - L, 10.5, false).forEach((l) => {
      need(4);
      d.text(L, y, l, 10.5);
      y += 14.5;
    });
    y += 6;
  });
  // belum ada catatan: garis kosong untuk ditulis tangan
  if (!notes.length)
    for (let i = 0; i < 3; i++) {
      d.line(L, y + 8, R, y + 8, "#dcdfe8", 0.6);
      y += 22;
    }
  y += 18;
  need(66);
  const sw = (R - L - 50) / 2;
  [[L, T("Pelatih", "Coach")], [R - sw, T("Orang tua / wali", "Parent / guardian")]].forEach(([sx, t]) => {
    d.text(sx + sw / 2, y, t, 10.5, { al: "c" });
    d.line(sx, y + 60, sx + sw, y + 60, "#14182b", 0.75);
  });
}
function pdfRekap(d, list, data, u, ms) {
  const L = PDF_M,
    R = d.W - PDF_M,
    title = T("Rekap Laporan Murid", "Student Report Summary") + " · " + list.length + " " + T("murid", "students"),
    ws = [4, 21, 9, 8.5, 8.8, 8.8, 8.8, 8.8, 8.8, 7, 6.5].map((w) => (w * (R - L)) / 100),
    heads = [T("No", "#"), T("Nama", "Name"), T("Sabuk", "Belt"), T("Hadir", "Attended"), ...SK_EVAL_FIELDS.map((f) => (isEN() ? f.shortEn : f.shortId)), T("Rata-rata", "Average"), T("Prog. sabuk", "Belt prog.")];
  let y;
  // sel: [{ t, s: ukuran, b, c }] per baris teks
  const row = (cells, bold) => {
    const h = Math.max(...cells.map((c) => c.reduce((q, l) => q + l.s * 1.3, 0))) + 9;
    let x = L;
    cells.forEach((c, i) => {
      d.rect(x, y, ws[i], h, { s: "#c9cede", lw: 0.6 });
      let ty = y + (h - c.reduce((q, l) => q + l.s * 1.3, 0)) / 2;
      c.forEach((l) => {
        const left = i === 1 || i === 2;
        d.text(left ? x + 4 : x + ws[i] / 2, ty + l.s, l.t, l.s, { b: l.b || bold, c: l.c, al: left ? "l" : "c" });
        ty += l.s * 1.3;
      });
      x += ws[i];
    });
    y += h;
    return h;
  };
  const cell = (t, i, s, o = {}) => d.wrap(t, ws[i] - (i === 1 || i === 2 ? 7 : 2), s, o.b).map((l) => ({ t: l, s, ...o }));
  const start = () => {
    y = pdfHead(d, u, title, ms) + 14;
    row(heads.map((t, i) => cell(t, i, 7.5, { b: true })), true);
    d.line(L, y, R, y, PDF_N, 1.2);
  };
  start();
  list.forEach((s, i) => {
    const v = data.get(s.id),
      c = [
        cell(String(i + 1), 0, 9),
        [...cell(s._n, 1, 9), ...(s.kls ? cell(s.kls, 1, 8, { c: PDF_G }) : [])],
        cell(getBL()[s.bi][0], 2, 9),
        cell(v.n ? v.h + "/" + v.n : "–", 3, 9),
        ...v.avg.map((z, k) => cell(ctkNum(z), 4 + k, 9)),
        cell(ctkNum(v.all), 9, 9, { b: true }),
        cell(s.bi >= 10 ? "–" : s.pct + "%", 10, 9),
      ];
    if (y + Math.max(...c.map((q) => q.reduce((p, l) => p + l.s * 1.3, 0))) + 9 > d.H - PDF_M - 22) start();
    row(c);
  });
  d.text(L, y + 15, T("Nilai = rata-rata semua penilaian sampai ", "Scores = average of all evaluations up to ") + fmtBulan(ms[ms.length - 1]) + T(", skala 1–5. Hadir dihitung untuk periode di atas.", ", scale 1–5. Attendance covers the period above."), 8.5, { c: PDF_G });
}
// isi: { list, data, unit, ms, rekap: halaman rekap unit, murid: halaman per murid }
function laporanPdf({ list, data, unit, ms, rekap, murid }, title) {
  const d = pdfNew({ title, canvasText: pdfCanvasText });
  if (rekap) pdfRekap(d, list, data, unit, ms);
  if (murid) list.forEach((s) => pdfMurid(d, s, data.get(s.id), unit, ms));
  return d;
}
