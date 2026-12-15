// Dojang HQ — Laporan murid versi cetak (A4), per unit. Dibuka dari menu Laporan murid, dimuat hanya saat tombolnya ditekan.
// File ini: pilihan, angka, dan layar pratinjau. Tata letak halamannya ada di js/pdf.js.
// Iuran sengaja tidak dicetak: laporan ini dibagikan ke murid / orang tua dan bisa dibuat pelatih.
// isi: "semua" (rekap + semua murid) | "murid" | "rekap" | "id:<murid>"; per: jumlah bulan terakhir, 0 = dari-sampai dipilih sendiri
let ctk = null;

const CTK_CSS = `
#cetak{position:fixed;inset:0;z-index:2147483600;overflow:auto;-webkit-overflow-scrolling:touch;background:#e7eaf3;color:#14182b;color-scheme:light}
#cetak *{box-sizing:border-box}
#cetak .ck-bar{background:#fff;border-bottom:1px solid #dcdfe8;padding:calc(12px + env(safe-area-inset-top,0px)) 16px 12px}
#cetak .ck-in,#cetak .ck-act{max-width:794px;margin:0 auto;display:flex;flex-wrap:wrap;gap:10px;align-items:end}
#cetak .ck-in>div{flex:1 1 150px;min-width:0}
#cetak .ck-in>.ck-w{flex:2 1 240px}
#cetak .ck-in label{display:block;font-size:13px;font-weight:600;color:#4a5068;margin:0 0 4px}
#cetak .ck-in select,#cetak .ck-in input{width:100%;height:44px;margin:0;padding:0 10px;border:1px solid #c9cede;border-radius:10px;background:#fff;color:#14182b;font-size:16px}
#cetak .ck-act{margin-top:12px;align-items:center}
#cetak .ck-act button{min-height:44px;padding:0 18px;border-radius:10px;border:1px solid #1d3fa6;background:#1d3fa6;color:#fff;font-size:15px;font-weight:700;cursor:pointer}
#cetak .ck-act button:disabled{opacity:.5}
#cetak .ck-act button.gh{background:#fff;color:#1d3fa6}
#cetak .ck-info{max-width:794px;margin:10px auto 0;font-size:13px;line-height:1.45;color:#4a5068}
#cetak .ck-pages{max-width:818px;margin:0 auto;padding:14px 12px 40px}
#cetak .ck-pages svg{display:block;width:100%;height:auto;margin:0 0 14px;background:#fff;box-shadow:0 2px 10px rgba(14,20,48,.14)}
@media print{
@page{size:A4;margin:0}
html,body{background:#fff!important;margin:0!important;padding:0!important;height:auto!important;min-height:0!important;overflow:visible!important;display:block!important}
body>*:not(#cetak),#cetak .ck-bar{display:none!important}
#cetak{position:static;overflow:visible;background:#fff}
#cetak .ck-pages{max-width:none;padding:0}
#cetak .ck-pages svg{width:210mm;height:296.8mm;margin:0;box-shadow:none;break-after:page}
#cetak .ck-pages svg:last-child{break-after:auto}
#cetak *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}`;

// daftar bulan "YYYY-MM" dari a sampai b (paling banyak 24 bulan terakhir)
const ctkRange = (a, b) => {
  if (a > b) [a, b] = [b, a];
  const out = [];
  for (let m = b; m >= a && out.length < 24; m = prevMonth(m)) out.unshift(m);
  return out;
};
const ctkMonths = () => {
  const now = ymd().slice(0, 7);
  if (!ctk.per) return ctkRange(ctk.dari, ctk.sampai);
  let a = now;
  for (let i = 1; i < ctk.per; i++) a = prevMonth(a);
  return ctkRange(a, now);
};
const ctkUnits = () => getUnits().filter((u) => S.some((s) => inU(s, u)));
const ctkList = (u) => S.filter((s) => inU(s, u)).sort((a, b) => a._n.localeCompare(b._n, "id"));

// Angka per murid untuk periode yang dipilih, dengan hitungan kehadiran yang sama seperti di aplikasi (attCalc)
function ctkData(list, months) {
  const att = new Map(list.map((s) => [s.id, { h: 0, n: 0 }]));
  months.forEach((m) => {
    const r = attCalc(S, A, Um, m);
    list.forEach((s) => {
      const x = r.get(s.id),
        a = att.get(s.id);
      if (x) ((a.h += x.h), (a.n += x.n));
    });
  });
  const dt = (e) => String(e.date || e.id || "").slice(0, 10),
    end = months[months.length - 1],
    evs = E.filter((e) => !isParentCoachEvalDoc(e) && e.ev && dt(e).slice(0, 7) <= end).sort((a, b) => dt(b).localeCompare(dt(a)));
  return new Map(
    list.map((s) => {
      const mine = evs.filter((e) => e.ev[s.id]),
        inP = mine.filter((e) => months.includes(dt(e).slice(0, 7))),
        // satu angka per aspek: rata-rata semua penilaian sampai bulan laporan (bukan per sesi / per periode)
        avg = SK_EVAL_FIELDS.map((f) => {
          const v = mine.map((e) => readEvalFieldScore(e.ev[s.id], f)).filter((x) => x !== null);
          return v.length ? v.reduce((p, c) => p + c, 0) / v.length : null;
        }),
        have = avg.filter((x) => x !== null),
        toNotes = (l) => l
          .map((e) => {
            const v = e.ev[s.id];
            let t = String(v.n || "");
            if (v.an && typeof v.an === "object") {
              const o = v.an.src === "cloud" ? { good: [v.an.txt], grow: v.an.tips || [] } : anaDeviceText(v.an);
              t = [...o.good, ...o.grow].filter(Boolean).join("\n");
            }
            return { d: dt(e), c: e.coach || "", t: t.replace(/\*\*/g, "").trim() };
          })
          .filter((x) => x.t),
        nP = toNotes(inP),
        notes = nP.length ? nP : toNotes(mine).slice(0, 1);
      return [s.id, { ...att.get(s.id), avg, all: have.length ? have.reduce((p, c) => p + c, 0) / have.length : null, notes, baru: inP.some((e) => SK_EVAL_FIELDS.some((f) => readEvalFieldScore(e.ev[s.id], f) !== null)) }];
    }),
  );
}

const ctkNum = (v) => (v === null ? "–" : v.toFixed(1).replace(".", isEN() ? "." : ","));
const ctkPeriod = (ms) => {
  const a = fmtBulan(ms[0]),
    b = fmtBulan(ms[ms.length - 1]);
  if (ms.length === 1) return a;
  return (ms[0].slice(0, 4) === ms[ms.length - 1].slice(0, 4) ? a.replace(/\s*\d{4}$/, "") : a) + " – " + b;
};

function ctkRender() {
  const box = document.getElementById("cetak");
  if (!box || !ctk) return;
  const units = ctkUnits();
  if (!units.includes(ctk.unit)) ctk.unit = units[0] || "";
  const all = ctkList(ctk.unit),
    one = ctk.isi.startsWith("id:") ? all.find((s) => "id:" + s.id === ctk.isi) : null;
  if (!one && ctk.isi.startsWith("id:")) ctk.isi = "semua";
  // satu unit: murid cuti dilewati, tetapi tetap bisa dipilih satu per satu
  const list = one ? [one] : all.filter((s) => !s.cuti),
    ms = ctkMonths(),
    data = ctkData(list, ms),
    now = ymd().slice(0, 7),
    title = [T("Laporan", "Report"), one ? one._n : "", ctk.unit, ctkPeriod(ms)].filter(Boolean).join(" ").replace(/[\\/:*?"<>|]/g, " "),
    opt = (v, t, on) => `<option value="${esc(v)}"${on ? " selected" : ""}>${esc(t)}</option>`,
    sel = (id, label, opts, c = "") => `<div class="${c}"><label for="${id}">${label}</label><select id="${id}">${opts}</select></div>`,
    bln = (id, label, v) => `<div><label for="${id}">${label}</label><input id="${id}" type="month" value="${esc(v)}" max="${now}"></div>`,
    skip = one ? 0 : all.length - list.length,
    lama = list.filter((s) => data.get(s.id).all !== null && !data.get(s.id).baru).length,
    belum = list.filter((s) => data.get(s.id).all === null).length;
  ctk.doc = laporanPdf({ list, data, unit: ctk.unit, ms, rekap: !one && ctk.isi !== "murid" && list.length, murid: ctk.isi !== "rekap" }, title);
  ctk.nama = title;
  const off = ctk.doc.count ? "" : " disabled";
  box.querySelector(".ck-bar").innerHTML = `<div class="ck-in">
${units.length > 1 ? sel("ckUnit", T("Unit", "Unit"), units.map((u) => opt(u, u, u === ctk.unit)).join("")) : ""}
${sel("ckIsi", T("Yang dicetak", "What to print"), [["semua", T("Semua murid + rekap", "All students + summary")], ["murid", T("Semua murid", "All students")], ["rekap", T("Rekap unit saja", "Unit summary only")]].map(([v, t]) => opt(v, t, v === ctk.isi)).join("") + `<optgroup label="${T("Satu murid", "One student")}">${all.map((s) => opt("id:" + s.id, s._n + (s.cuti ? T(" (cuti)", " (on leave)") : ""), s === one)).join("")}</optgroup>`, "ck-w")}
${sel("ckPer", T("Periode", "Period"), [[1, T("Bulan ini", "This month")], [3, T("3 bulan terakhir", "Last 3 months")], [6, T("6 bulan terakhir", "Last 6 months")], [12, T("12 bulan terakhir", "Last 12 months")], [0, T("Pilih bulan sendiri", "Choose months")]].map(([v, t]) => opt(String(v), t, v === ctk.per)).join(""))}
${ctk.per ? "" : bln("ckDari", T("Dari", "From"), ctk.dari) + bln("ckSampai", T("Sampai", "To"), ctk.sampai)}</div>
<div class="ck-act"><button type="button" data-ck="pdf"${off}>${CTK_IOS ? T("Cetak / simpan PDF", "Print / save PDF") : T("Simpan PDF", "Save PDF")}</button>${CTK_IOS ? "" : `<button type="button" class="gh" data-ck="print"${off}>${T("Cetak", "Print")}</button>`}<button type="button" class="gh" data-ck="close">${T("Tutup", "Close")}</button></div>
<p class="ck-info">${[
    ctk.doc.count + T(" halaman", ctk.doc.count === 1 ? " page" : " pages"),
    skip ? skip + T(" murid cuti dilewati", " on leave skipped") : "",
    belum ? belum + T(" murid belum pernah dinilai", " never evaluated") : "",
    lama ? lama + T(" murid tanpa penilaian baru di periode ini", " without new evaluations in this period") : "",
  ].filter(Boolean).join(" · ")}</p>`;
  box.querySelector(".ck-pages").innerHTML = ctk.doc.svg().join("") || `<p style="text-align:center">${T("Tidak ada murid aktif di unit ini.", "No active students in this unit.")}</p>`;
  document.title = title; // menjadi nama file bila dicetak ke PDF dari browser
}
// iPhone / iPad (iPad mengaku sebagai Mac): window.print() tidak jalan di aplikasi Home Screen, jadi hanya jalur PDF yang ditampilkan
const CTK_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
async function ctkPdf() {
  let f;
  try {
    const nama = ctk.nama.normalize("NFKD").replace(/[^A-Za-z0-9 ._-]+/g, " ").replace(/\s+/g, " ").trim() || "Laporan";
    f = new File([ctk.doc.blob()], nama + ".pdf", { type: "application/pdf" });
  } catch (x) {
    console.warn("pdf", x);
    return toast(T("Gagal membuat PDF. Coba lagi.", "Failed to create the PDF. Please try again."));
  }
  // menu Bagikan harus dibuka langsung dari ketukan, jadi tidak ada yang ditunggu sebelum baris ini
  if (CTK_IOS && navigator.canShare && navigator.canShare({ files: [f] })) {
    try {
      return await navigator.share({ files: [f] });
    } catch (x) {
      if (x && x.name === "AbortError") return; // ditutup pengguna
      console.warn("share", x);
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(f);
  a.download = f.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  toast(T("PDF disimpan di folder unduhan", "PDF saved to downloads"));
}
function ctkClose() {
  const box = document.getElementById("cetak");
  if (!box) return;
  document.title = ctk.judul;
  ctk = null;
  box.remove();
  document.getElementById("cetakCss").remove();
  const b = document.querySelector('[data-a="cetakLap"]');
  if (b) b.focus();
}
// sid terisi = langsung laporan murid itu; kosong = satu unit
function bukaCetak(sid) {
  if (document.getElementById("cetak")) return;
  const units = ctkUnits(),
    s = S.find((x) => x.id === (sid || selId)),
    pas = (v) => units.find((u) => slug(u) === slug(v));
  if (!units.length) return toast(T("Belum ada murid.", "No students yet."));
  const now = ymd().slice(0, 7);
  ctk = { unit: (sid && s && pas(s.unit)) || (curUnit !== "all" && pas(curUnit)) || (s && pas(s.unit)) || units[0], isi: sid && s ? "id:" + s.id : "semua", per: 3, dari: prevMonth(prevMonth(now)), sampai: now, judul: document.title };
  const st = document.createElement("style");
  st.id = "cetakCss"; // hanya terpasang selama layar cetak terbuka, supaya cetak biasa dari layar lain tidak terpengaruh
  st.textContent = CTK_CSS;
  document.head.appendChild(st);
  const box = document.createElement("div");
  box.id = "cetak";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", T("Cetak laporan murid", "Print student reports"));
  box.innerHTML = '<div class="ck-bar"></div><div class="ck-pages"></div>';
  document.body.appendChild(box);
  siapkanLogoPdf(ctkRender); // logo selesai dimuat: gambar ulang
  ctkRender();
  box.querySelector("select").focus();
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ck]");
    if (!b) return;
    if (b.dataset.ck === "close") ctkClose();
    else if (b.dataset.ck === "print") window.print();
    else ctkPdf();
  });
  box.addEventListener("change", (e) => {
    const t = e.target;
    e.stopPropagation();
    const ok = /^\d{4}-\d{2}$/.test(t.value) && t.value <= ymd().slice(0, 7);
    if (t.id === "ckUnit") ctk.unit = t.value;
    else if (t.id === "ckIsi") ctk.isi = t.value;
    else if (t.id === "ckPer") ctk.per = +t.value;
    else if (t.id === "ckDari" && ok) ctk.dari = t.value;
    else if (t.id === "ckSampai" && ok) ctk.sampai = t.value;
    ctkRender();
    const f = document.getElementById(t.id);
    if (f) f.focus();
  });
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && ctk) ctkClose();
});
