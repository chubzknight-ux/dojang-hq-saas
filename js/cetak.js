// Dojang HQ — Laporan murid versi cetak (A4), per unit. Dibuka dari menu Laporan murid, dimuat hanya saat tombolnya ditekan.
// Kepala laporan memakai nama UNIT (bukan nama dojang). Satu murid = satu halaman, ditambah rekap unit bila dicentang.
// Iuran sengaja tidak dicetak: laporan ini dibagikan ke murid / orang tua dan bisa dibuat pelatih.
let ctk = null; // pilihan di layar cetak: { unit, sid: "" = semua murid unit, ym: bulan terakhir, n: jumlah bulan, rekap }

const CTK_CSS = `
#cetak{position:fixed;inset:0;z-index:2147483600;overflow:auto;-webkit-overflow-scrolling:touch;background:#e7eaf3;color:#14182b;color-scheme:light;--ln:#dcdfe8;-webkit-text-size-adjust:none;text-size-adjust:none}
#cetak *{box-sizing:border-box;animation:none!important;transition:none!important}
#cetak .ck-bar{position:sticky;top:0;left:0;z-index:2;background:#fff;border-bottom:1px solid #dcdfe8;padding:calc(12px + env(safe-area-inset-top,0px)) 16px 12px}
#cetak .ck-in{max-width:980px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;align-items:end}
#cetak .ck-in label{display:block;font-size:13px;font-weight:600;color:#4a5068;margin:0 0 4px}
#cetak .ck-in select,#cetak .ck-in input[type=month]{width:100%;height:44px;margin:0;padding:0 10px;border:1px solid #c9cede;border-radius:10px;background:#fff;color:#14182b;font-size:16px}
#cetak .ck-in .ck-rk{display:flex;align-items:center;gap:8px;min-height:44px;margin:0;font-size:14px;color:#14182b}
#cetak .ck-in .ck-rk input{width:20px;height:20px;margin:0;flex:none}
#cetak .ck-act{max-width:980px;margin:10px auto 0;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
#cetak .ck-act span{font-size:13px;color:#4a5068}
#cetak .ck-act button{min-height:44px;padding:0 18px;border-radius:10px;border:1px solid #1d3fa6;background:#1d3fa6;color:#fff;font-size:15px;font-weight:700;cursor:pointer}
#cetak .ck-act button.gh{background:#fff;color:#1d3fa6}
#cetak .ck-pages{overflow:hidden;margin:0 auto}
#cetak .ck-sc{width:818px;padding:16px 12px 40px;transform-origin:0 0}
#cetak .pg{background:#fff;color:#14182b;font-size:11pt;line-height:1.45;text-align:left}
#cetak .pg h1,#cetak .pg h2,#cetak .pg p{margin:0;color:#14182b}
#cetak .hd{display:flex;align-items:center;gap:14px;padding-bottom:10px;border-bottom:2.5pt solid #13247c}
#cetak .hd img{width:54px;height:54px;object-fit:contain;flex:none}
#cetak .hd h1{font-size:20pt;line-height:1.15;font-weight:800;color:#13247c;overflow-wrap:anywhere}
#cetak .hd p{font-size:11pt;color:#4a5068}
#cetak .hd .pr{margin-left:auto;text-align:right;font-size:9.5pt;color:#4a5068;flex:none;max-width:45%}
#cetak .hd .pr b{display:block;font-size:12pt;color:#14182b}
#cetak .pg .nm{font-size:20pt;font-weight:800;margin:18px 0 6px;line-height:1.2;overflow-wrap:anywhere}
#cetak .id{display:flex;flex-wrap:wrap;gap:3px 22px}
#cetak .id span{color:#4a5068}
#cetak .id b{color:#14182b;font-weight:600}
#cetak .bl{display:inline-block;width:26px;height:9px;border:1px solid #6b7280;border-radius:2px;margin-right:6px;vertical-align:middle}
#cetak .two{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:20px}
#cetak h2{font-size:12pt;font-weight:700;padding-bottom:4px;border-bottom:1px solid #c9cede}
#cetak .st{margin-top:13px}
#cetak .st .ln{display:flex;justify-content:space-between;gap:10px;align-items:baseline}
#cetak .st .ln b{font-size:12pt;white-space:nowrap}
#cetak .mt{height:8px;border:1px solid #c9cede;border-radius:5px;overflow:hidden;margin-top:3px}
#cetak .mt i{display:block;height:100%}
#cetak .sub{font-size:9pt;color:#4a5068}
#cetak .rd{text-align:center;margin-top:16px}
#cetak .rd svg{width:100%;height:auto;max-width:310px!important}
#cetak .nt{margin-top:22px}
#cetak .nt .it{margin-top:8px;white-space:pre-line;overflow-wrap:anywhere}
#cetak .nt .it .sub{display:block}
#cetak .sg{display:grid;grid-template-columns:1fr 1fr;gap:60px;margin-top:34px;break-inside:avoid;text-align:center}
#cetak .sg div{padding-top:80px;border-bottom:1px solid #14182b;position:relative}
#cetak .sg div span{position:absolute;top:0;left:0;right:0}
#cetak table.rk{width:calc(100% - 2px);margin-left:1px;table-layout:fixed;border-collapse:collapse;margin-top:14px;font-size:9.5pt}
#cetak .pg .fn{margin-top:8px}
#cetak .rk th,#cetak .rk td{border:1px solid #c9cede;padding:5px 3px;overflow-wrap:anywhere;text-align:center;vertical-align:middle;position:static;background:none;color:#14182b;white-space:normal}
#cetak .rk th{font-weight:700;font-size:7.5pt;letter-spacing:0;text-transform:none;border-bottom:1.5pt solid #13247c}
#cetak .rk th:nth-child(2),#cetak .rk td:nth-child(2),#cetak .rk th:nth-child(3),#cetak .rk td:nth-child(3){text-align:left}
#cetak .rk tr{break-inside:avoid}
#cetak .rk thead{display:table-header-group}
@media screen and (max-width:640px){#cetak .ck-bar{position:static}}
@media screen{#cetak .pg{width:794px;min-height:1123px;padding:45px;margin:0 auto 18px;box-shadow:0 4px 18px rgba(14,20,48,.16)}}
@media print{
@page{size:A4;margin:12mm}
html,body{background:#fff!important;margin:0!important;padding:0!important;height:auto!important;min-height:0!important;overflow:visible!important;display:block!important}
body>*:not(#cetak){display:none!important}
#cetak{position:static;overflow:visible;background:#fff}
#cetak .ck-bar{display:none}
#cetak .ck-pages{width:auto!important;height:auto!important;overflow:visible}
#cetak .ck-sc{width:auto;padding:0;transform:none!important}
#cetak .pg{break-after:page}
#cetak .pg:last-child{break-after:auto}
#cetak,#cetak *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}`;

const ctkMonths = (end, n) => {
  const [y, m] = end.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(y, m - 1 - (n - 1 - i), 1);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  });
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
      return [s.id, { ...att.get(s.id), avg, all: have.length ? have.reduce((p, c) => p + c, 0) / have.length : null, notes }];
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
const ctkHead = (u, title, ms) => {
  const lu = getLogoUri();
  return `<div class="hd">${lu ? `<img src="${esc(lu)}" alt="">` : ""}<div><h1>${esc(u)}</h1><p>${title}</p></div><div class="pr">${T("Periode", "Period")}<b>${esc(ctkPeriod(ms))}</b></div></div>`;
};
const ctkMeter = (pct, c) => `<div class="mt"><i style="width:${Math.max(0, Math.min(100, pct))}%;background:${c}"></i></div>`;

function ctkPage(s, d, u, ms) {
  const raw = __rawStudents.find((x) => x && x.id === s.id) || {},
    idn = [
      [T("Sabuk", "Belt"), `<i class="bl" style="background:${s.c}"></i>${esc(getBL()[s.bi][0])}`],
      [T("Usia", "Age"), s.a ? esc(s.a) + T(" tahun", " years") : ""],
      [T("Kelas", "Class"), esc(s.kls)],
      [T("Orang tua / wali", "Parent / guardian"), esc(s._ortu)],
    ].filter((x) => x[1]),
    pct = d.n ? Math.round((d.h / d.n) * 100) : 0,
    max = s.bi >= 10,
    notes = [...(String(raw.note || "").trim() ? [{ d: "", c: "", t: String(raw.note).trim() }] : []), ...d.notes.slice(0, 3)],
    // belum pernah dinilai = semua 50 (angka bawaan): grafiknya tidak dicetak supaya tidak dikira nilai sungguhan
    svg = Object.values(s.sk).some((v) => v !== 50)
      ? (radar(s.sk).match(/<svg[\s\S]*<\/svg>/) || [""])[0]
          .replace(/ filter="[^"]*"/g, "")
          .replace(/<text[^>]*>⭐<\/text>/g, "")
          .replace('viewBox="-25 -5 270 235"', 'viewBox="-15 5 250 185"')
      : "";
  return `<article class="pg">${ctkHead(u, T("Laporan Perkembangan Murid", "Student Progress Report"), ms)}
<p class="nm">${esc(s._n)}</p><div class="id">${idn.map(([k, v]) => `<div><span>${k}:</span> <b>${v}</b></div>`).join("")}</div>
<div class="two"><section><h2>${T("Kehadiran & kenaikan sabuk", "Attendance & belt progress")}</h2>
<div class="st"><div class="ln"><span>${T("Hadir latihan", "Sessions attended")}</span><b>${d.n ? `${d.h} ${T("dari", "of")} ${d.n}` : "–"}</b></div>${ctkMeter(pct, "#1d3fa6")}<div class="sub">${d.n ? pct + "%" : T("Belum ada sesi latihan di periode ini", "No training sessions in this period")}</div></div>
${max ? "" : `<div class="st"><div class="ln"><span>${T("Progres ke ", "Progress to ")}${esc(isEN() ? s.nx + " belt" : s.nx === "dan" ? "dan" : "sabuk " + s.nx)}</span><b>${s.pct}%</b></div>${ctkMeter(s.pct, "#c8102e")}<div class="sub">${s.siap ? "⭐ " + T("Siap mengikuti ujian kenaikan sabuk", "Ready for the belt test") : T("Posisi saat laporan dicetak", "As of the print date")}</div></div>`}
${svg ? `<div class="rd">${svg}<div class="sub">${T("Grafik kemampuan keseluruhan", "Overall skill chart")}</div></div>` : ""}</section>
<section><h2>${T("Nilai rata-rata", "Average scores")}</h2>${
    d.all === null
      ? `<p class="st">${T("Belum pernah dinilai.", "Not evaluated yet.")}</p>`
      : SK_EVAL_FIELDS.map((f, i) => {
          const v = d.avg[i];
          return `<div class="st"><div class="ln"><span>${esc(isEN() ? f.en : f.id)}</span><b>${ctkNum(v)}${v === null ? "" : " / 5"}</b></div>${ctkMeter((v || 0) * 20, skStyle(f.skill, i)[0])}<div class="sub">${v === null ? T("Belum dinilai", "Not evaluated") : skRank(v * 20)}</div></div>`;
        }).join("") + `<div class="st"><div class="ln"><b>${T("Rata-rata keseluruhan", "Overall average")}</b><b>${ctkNum(d.all)} / 5</b></div><div class="sub">${T("Dari semua penilaian sampai ", "From all evaluations up to ")}${esc(fmtBulan(ms[ms.length - 1]))}</div></div>`
  }</section></div>
<section class="nt"><h2>${T("Catatan pelatih", "Coach's notes")}</h2>${
    notes.length
      ? notes.map((n) => `<div class="it">${n.d ? `<span class="sub">${esc(fmtTgl(n.d))}${n.c ? " · " + esc(n.c) : ""}</span>` : ""}${esc(n.t)}</div>`).join("")
      : `<div class="it" style="height:64px"></div>`
  }</section>
<div class="sg"><div><span>${T("Pelatih", "Coach")}</span></div><div><span>${T("Orang tua / wali", "Parent / guardian")}</span></div></div></article>`;
}

function ctkRekap(list, data, u, ms) {
  return `<article class="pg">${ctkHead(u, T("Rekap Laporan Murid", "Student Report Summary") + " · " + list.length + " " + T("murid", "students"), ms)}
<table class="rk"><colgroup>${[4, 21, 9, 8.5, 8.8, 8.8, 8.8, 8.8, 8.8, 7, 6.5].map((w) => `<col style="width:${w}%">`).join("")}</colgroup><thead><tr><th>${T("No", "#")}</th><th>${T("Nama", "Name")}</th><th>${T("Sabuk", "Belt")}</th><th>${T("Hadir", "Attended")}</th>${SK_EVAL_FIELDS.map((f) => `<th>${esc(isEN() ? f.shortEn : f.shortId)}</th>`).join("")}<th>${T("Rata-rata", "Average")}</th><th>${T("Prog. sabuk", "Belt prog.")}</th></tr></thead><tbody>${list
    .map((s, i) => {
      const d = data.get(s.id);
      return `<tr><td>${i + 1}</td><td>${esc(s._n)}${s.kls ? `<div class="sub">${esc(s.kls)}</div>` : ""}</td><td>${esc(getBL()[s.bi][0])}</td><td>${d.n ? d.h + "/" + d.n : "–"}</td>${d.avg.map((v) => `<td>${ctkNum(v)}</td>`).join("")}<td><b>${ctkNum(d.all)}</b></td><td>${s.bi >= 10 ? "–" : s.pct + "%"}</td></tr>`;
    })
    .join("")}</tbody></table>${
    `<p class="sub fn">${T("Nilai = rata-rata semua penilaian sampai ", "Scores = average of all evaluations up to ")}${esc(fmtBulan(ms[ms.length - 1]))}${T(", skala 1–5. Hadir dihitung untuk periode di atas.", ", scale 1–5. Attendance covers the period above.")}</p>`
  }</article>`;
}

function ctkRender() {
  const box = document.getElementById("cetak");
  if (!box || !ctk) return;
  const units = ctkUnits();
  if (!units.includes(ctk.unit)) ctk.unit = units[0] || "";
  const all = ctkList(ctk.unit);
  if (ctk.sid && !all.some((s) => s.id === ctk.sid)) ctk.sid = "";
  // cetak semua: murid cuti dilewati, tetapi tetap bisa dipilih satu per satu
  const list = ctk.sid ? all.filter((s) => s.id === ctk.sid) : all.filter((s) => !s.cuti),
    skip = ctk.sid ? 0 : all.length - list.length,
    ms = ctkMonths(ctk.ym, ctk.n),
    data = ctkData(list, ms),
    opt = (v, t, on) => `<option value="${esc(v)}"${on ? " selected" : ""}>${esc(t)}</option>`;
  ctk.out = { list, data, unit: ctk.unit, ms, rekap: ctk.rekap && !ctk.sid };
  box.querySelector(".ck-bar").innerHTML = `<div class="ck-in">
<div><label for="ckUnit">${T("Unit", "Unit")}</label><select id="ckUnit">${units.map((u) => opt(u, u, u === ctk.unit)).join("")}</select></div>
<div><label for="ckSid">${T("Murid", "Student")}</label><select id="ckSid">${opt("", T("Semua murid unit ini", "All students in this unit"), !ctk.sid)}${all.map((s) => opt(s.id, s._n + (s.cuti ? T(" (cuti)", " (on leave)") : ""), s.id === ctk.sid)).join("")}</select></div>
<div><label for="ckN">${T("Periode", "Period")}</label><select id="ckN">${[1, 3, 6, 12].map((n) => opt(n, n + T(" bulan", n > 1 ? " months" : " month"), n === ctk.n)).join("")}</select></div>
<div><label for="ckYm">${T("Sampai bulan", "Up to month")}</label><input id="ckYm" type="month" value="${esc(ctk.ym)}" max="${ymd().slice(0, 7)}"></div>
${ctk.sid ? "" : `<label class="ck-rk"><input id="ckRk" type="checkbox"${ctk.rekap ? " checked" : ""}>${T("Sertakan rekap unit", "Include unit summary")}</label>`}</div>
<div class="ck-act"><button type="button" data-ck="pdf"${list.length ? "" : " disabled"}>${CTK_IOS ? T("Cetak / simpan PDF", "Print / save PDF") : T("Simpan PDF", "Save PDF")}</button>${CTK_IOS ? "" : `<button type="button" class="gh" data-ck="print"${list.length ? "" : " disabled"}>${T("Cetak", "Print")}</button>`}<button type="button" class="gh" data-ck="close">${T("Tutup", "Close")}</button><span>${list.length} ${T("murid", list.length === 1 ? "student" : "students")}${skip ? ", " + skip + T(" murid cuti dilewati", " on leave skipped") : ""}</span></div>`;
  box.querySelector(".ck-sc").innerHTML = list.length
    ? (ctk.rekap && !ctk.sid ? ctkRekap(list, data, ctk.unit, ms) : "") + list.map((s) => ctkPage(s, data.get(s.id), ctk.unit, ms)).join("")
    : `<p style="text-align:center">${T("Tidak ada murid aktif di unit ini.", "No active students in this unit.")}</p>`;
  // judul halaman menjadi nama file saat disimpan sebagai PDF
  document.title = [T("Laporan", "Report"), ctk.unit, ...(ctk.sid ? [list[0]._n] : []), ctkPeriod(ms)].join(" ").replace(/[\\/:*?"<>|]/g, " ");
  ctkFit();
}
// iPhone / iPad (iPad mengaku sebagai Mac): window.print() tidak jalan di aplikasi Home Screen, jadi hanya jalur PDF yang ditampilkan
const CTK_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
async function ctkPdf() {
  let f;
  try {
    f = laporanPdf(ctk.out, document.title);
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
function ctkFit() {
  const sc = document.querySelector("#cetak .ck-sc");
  if (!sc) return;
  const k = Math.min(1, document.documentElement.clientWidth / 818);
  sc.style.transform = k < 1 ? `scale(${k})` : "none";
  sc.parentNode.style.width = Math.floor(818 * k) + "px";
  sc.parentNode.style.height = Math.ceil(sc.offsetHeight * k) + "px";
}
function ctkClose() {
  const box = document.getElementById("cetak");
  if (!box) return;
  document.title = ctk.title;
  ctk = null;
  box.remove();
  document.getElementById("cetakCss").remove();
  const b = document.querySelector('[data-a="cetakLap"]');
  if (b) b.focus();
}
function bukaCetak(sid) {
  if (document.getElementById("cetak")) return;
  const units = ctkUnits(),
    s = S.find((x) => x.id === sid);
  if (!units.length) return toast(T("Belum ada murid.", "No students yet."));
  const now = ymd().slice(0, 7);
  ctk = { unit: units.find((u) => curUnit !== "all" && slug(u) === slug(curUnit)) || units.find((u) => s && slug(u) === slug(s.unit)) || units[0], sid: "", ym: ym > now ? now : ym, n: 3, rekap: true, title: document.title };
  const st = document.createElement("style");
  st.id = "cetakCss"; // hanya terpasang selama layar cetak terbuka, supaya cetak biasa dari layar lain tidak terpengaruh
  st.textContent = CTK_CSS;
  document.head.appendChild(st);
  const box = document.createElement("div");
  box.id = "cetak";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", T("Cetak laporan murid", "Print student reports"));
  box.innerHTML = '<div class="ck-bar"></div><div class="ck-pages"><div class="ck-sc"></div></div>';
  document.body.appendChild(box);
  siapkanLogoPdf();
  ctkRender();
  box.querySelector("#ckUnit").focus();
  if (document.fonts) document.fonts.ready.then(ctkFit); // tinggi halaman berubah setelah huruf termuat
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
    if (t.id === "ckUnit") ((ctk.unit = t.value), (ctk.sid = ""));
    else if (t.id === "ckSid") ctk.sid = t.value;
    else if (t.id === "ckN") ctk.n = +t.value || 1;
    else if (t.id === "ckYm") ctk.ym = /^\d{4}-\d{2}$/.test(t.value) && t.value <= ymd().slice(0, 7) ? t.value : ymd().slice(0, 7);
    else if (t.id === "ckRk") ctk.rekap = t.checked;
    ctkRender();
    const f = document.getElementById(t.id);
    if (f) f.focus();
  });
}
window.addEventListener("resize", ctkFit);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && ctk) ctkClose();
});
