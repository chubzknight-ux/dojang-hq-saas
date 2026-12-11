// Dojang HQ — Portal Orang Tua (/?portal=<id murid>). Dimuat setelah app-core.js hanya untuk tautan portal.
document.body.classList.add("standalone-portal");
const ymNow = ymd().slice(0, 7);
let portalData = null,
  pubCoachBundle = null,
  portalCoachId = "",
  portalEvalDoneMsg = "";
// Token portal per murid (hasil verifikasi nama anak), disimpan di perangkat ini
const PT_KEY = "dojang_portal_tok";
const ptMap = () => {
  try {
    return JSON.parse(localStorage.getItem(PT_KEY) || "{}") || {};
  } catch (e) {
    return {};
  }
};
const ptFor = (id) => ptMap()[String(id || "").toLowerCase()] || "";
const ptSave = (ids, tok) => {
  const m = ptMap();
  (ids || []).forEach((x) => {
    m[String(x).toLowerCase()] = tok;
  });
  try {
    localStorage.setItem(PT_KEY, JSON.stringify(m));
  } catch (e) {}
};
const ptDrop = (id) => {
  const m = ptMap();
  delete m[String(id || "").toLowerCase()];
  try {
    localStorage.setItem(PT_KEY, JSON.stringify(m));
  } catch (e) {}
};
// chatbot Tanya Dojang (js/tanya.js): orang tua yang sudah verifikasi nama anak bisa bertanya tentang data anaknya
window.__chatCtx = () => {
  const t = ptFor(portalId);
  return t
    ? { role: "ortu", headers: { "X-Portal-Token": t }, portal: portalId, scope: portalId }
    : { role: "tamu", headers: {} };
};
function renderPortalVerify(errMsg) {
  const lu = getLogoUri(),
    keep = (document.getElementById("pvName") || {}).value || "",
    keepWa = (document.getElementById("pvWa") || {}).value || "";
  $("#app").innerHTML =
    `${langBarHtml()}<div class="sec" style="max-width:440px;margin:24px auto 0"><div style="text-align:center"><img class="hero-logo" src="${esc(lu)}" style="${lu ? "" : "display:none"};margin:0 auto 10px" alt=""></div><h2 style="text-align:center;margin-bottom:6px">${T("Portal Orang Tua", "Parent Portal")}</h2><p class="mu" style="text-align:center;margin:0 0 16px">${T("Demi keamanan data anak, ketik <b>nama anak Anda</b> dan <b>4 angka terakhir nomor WA</b> Anda yang terdaftar di dojang. Cukup sekali di HP ini.", "To keep your child's data safe, type <b>your child's name</b> and the <b>last 4 digits of your WhatsApp number</b> registered at the dojang. Only once on this phone.")}</p><form id="pvForm" novalidate><label for="pvName">${T("Nama anak", "Child's name")}</label><input id="pvName" type="text" autocomplete="off" autocapitalize="words" maxlength="120" placeholder="${T("Contoh: Budi atau Budi Santoso", "e.g. Budi or Budi Santoso")}" value="${esc(keep)}" style="font-size:16px;margin-bottom:8px"><label for="pvWa">${T("4 angka terakhir nomor WA orang tua", "Last 4 digits of parent's WhatsApp")}</label><input id="pvWa" type="text" inputmode="numeric" autocomplete="off" maxlength="4" pattern="[0-9]*" placeholder="${T("Contoh: 7788", "e.g. 7788")}" value="${esc(keepWa)}" style="font-size:16px;margin-bottom:4px;letter-spacing:3px"><p class="mu" style="font-size:12px;margin:0 0 8px">${T("Kosongkan bila dojang belum mencatat nomor WA Anda.", "Leave empty if the dojang has no WhatsApp number on file for you.")}</p><p id="pvErr" style="color:var(--rd);font-size:13.5px;margin:0 0 10px;${errMsg ? "" : "display:none"}">${esc(errMsg || "")}</p><button class="btn" type="submit" id="pvBtn" style="width:100%;box-sizing:border-box;text-align:center">${T("Buka Portal", "Open Portal")}</button></form><p class="mu" style="font-size:12.5px;margin:14px 0 0">${T("Punya lebih dari satu anak di dojang ini? Nama salah satu anak sudah cukup.", "More than one child at this dojang? One child's name is enough.")}</p></div>`;
  const f = document.getElementById("pvForm");
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const nm = document.getElementById("pvName").value.trim(),
      btn = document.getElementById("pvBtn"),
      er = document.getElementById("pvErr");
    if (!nm) {
      er.textContent = T("Isi nama anak dulu.", "Enter the child's name first.");
      er.style.display = "block";
      return;
    }
    btn.disabled = true;
    try {
      const r = await fetch("/api/portal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "verify", id: portalId, name: nm, wa: (document.getElementById("pvWa") || {}).value || "" }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.token) {
        er.textContent = d.error || T("Gagal memeriksa nama. Coba lagi.", "Could not check the name. Try again.");
        er.style.display = "block";
        return;
      }
      ptSave(d.ids && d.ids.length ? d.ids : [portalId], d.token);
      await loadParentPortal(true);
    } catch (e) {
      er.textContent = T("Gagal menghubungi server", "Failed to reach server");
      er.style.display = "block";
    } finally {
      const b = document.getElementById("pvBtn");
      if (b) b.disabled = false;
    }
  };
  if (!keep)
    setTimeout(() => {
      const i = document.getElementById("pvName");
      if (i) i.focus();
    }, 0);
}
function isStudentPaidForMonth(payList, targetYm, idCandidates) {
  const validIds = [...new Set(idCandidates.filter(Boolean).map((x) => String(x).trim()))];
  const payCur = (Array.isArray(payList) ? payList : []).find(
    (x) => x && (x.id === targetYm || x.month === targetYm || String(x.id || "").startsWith(targetYm)),
  );
  if (!payCur) return false;
  if (payCur.lunas === true) return true;
  if (!payCur.ids || typeof payCur.ids !== "object") return false;
  return validIds.some((k) => !!payCur.ids[k]);
}
function renderParentPortal() {
  if (!portalData) return;
  const data = portalData,
    BL = getBL(),
    lu = getLogoUri();
  const d = data.student || data;
  if (!d || (!d.n && !d.id && !data.id)) throw new Error("Data murid tidak lengkap");
  const sid = String(d.id || data.id || portalId).trim();
  const attList = Array.isArray(data.attendance) ? data.attendance : [];
  const evList = Array.isArray(data.evaluations) ? data.evaluations : [];
  const payList = Array.isArray(data.payments) ? data.payments : [];
  const clsList = Array.isArray(data.classes) ? data.classes : [];
  const sUnit = d.unit || "Utama",
    sUnits = [sUnit, ...(Array.isArray(d.unit2) ? d.unit2 : []).filter(Boolean)],
    sUnitsLbl = sUnits.join(" + ");
  // Iuran bulan ini dari server: tarif khusus / tarif unit, sudah dipotong cuti / libur sesuai aturan klub (separuh bulan / pro-rata)
  const iu = data.iuran && Number.isFinite(Number(data.iuran.full)) ? data.iuran : null;
  const sFee = iu ? Number(iu.full) : d.fee !== undefined && d.fee !== null && d.fee !== "" && Number(d.fee) >= 0 ? Number(d.fee) : RP;
  const dueNow = iu ? Number(iu.amt) || 0 : sFee,
    prTxt = (x) => T("pro-rata " + (x.days - x.off) + "/" + x.days + " hari", "pro-rated " + (x.days - x.off) + "/" + x.days + " days"),
    // anak ikut 2 unit: iuran per unit, potongan disebut per unit (mis. "Chevalier PIK 2 libur")
    iuParts = iu && Array.isArray(iu.parts) && iu.parts.length > 1 ? iu.parts : null,
    proNow =
      iu && iu.why === "prorata"
        ? iuParts
          ? iuParts
              .filter((p) => p.why)
              .map((p) => p.u + " " + (p.why === "libur" ? T("libur", "on break") : p.why === "cuti" ? T("cuti", "on leave") : prTxt(p)))
              .join(", ")
          : prTxt(iu)
        : "";
  const rawBi = d.v == 2 ? d.bi || 0 : ([0, 1, 3, 5, 7, 10][d.bi || 0] ?? 0);
  const bi = Math.max(0, Math.min(10, Number(rawBi) || 0));
  const beltName = BL[bi][0],
    beltColor = BL[bi][1];
  const nextBelt = bi < 10 ? BL[bi + 1][0].toLowerCase() : "dan";
  const sk = computeStudentSkills(d.sk, evList);
  const since = d.sejak || "0000-00-00";
  const sesSince = attList.filter((x) => String(x.id || "") >= since);
  const attRate = sesSince.length ? sesSince.filter((x) => x.hadir).length / sesSince.length : 0;
  const evSince = evList.filter((x) => String(x.date || x.id || "") >= since);
  const r = [];
  evSince.forEach((x) => getAllEvalScoresFromEntry(x).forEach((val) => r.push(val)));
  const scRate = r.length ? r.reduce((p, c) => p + c, 0) / r.length / 5 : 0;
  const pct = sesSince.length || r.length ? Math.round((scRate * 0.7 + attRate * 0.3) * 100) : Number(d.pct) || 0;
  const attTotal = attList.length ? Math.round((attList.filter((x) => x.hadir).length / attList.length) * 100) : 0;
  const isLunas = isStudentPaidForMonth(payList, ymNow, [sid, d.id, data.id, portalId]),
    // bulan ini libur latihan dan dibebaskan dari iuran (diatur admin lewat pengumuman libur)
    isLiburFee = !isLunas && payList.some((x) => x && (x.id === ymNow || x.month === ymNow) && x.libur),
    // bulan ini (hampir) seluruhnya cuti, jadi tidak ditagih walau sekarang sudah aktif lagi
    // murid baru yang belum mulai latihan bulan ini juga tidak ditagih (aturan iuran klub)
    isBaruFee = !isLunas && !isLiburFee && payList.some((x) => x && (x.id === ymNow || x.month === ymNow) && x.baru),
    isCutiFee = !isLunas && !isLiburFee && (isBaruFee || payList.some((x) => x && (x.id === ymNow || x.month === ymNow) && x.cuti));
  const recentAtt = [...attList].sort((a, b) => (String(a.id || "") < String(b.id || "") ? 1 : -1)).slice(0, 8);
  const recentEv = [...evList].sort((a, b) => (String(a.date || a.id || "") < String(b.date || b.id || "") ? 1 : -1));
  const avField = (fDef) => {
    const v = recentEv.map((x) => readEvalFieldScore(x, fDef)).filter((n) => n !== null);
    return v.length ? (v.reduce((p, c) => p + c, 0) / v.length).toFixed(1) : "–";
  };
  const unitClasses = clsList.filter((c) => sUnits.some((u) => slug(u) === slug(c.unit || "Utama")));
  const tcList = Array.isArray(data.tc) ? data.tc : [];
  const pTcHtml = tcList.length
    ? `<h3 style="margin:16px 0 4px">🏅 ${T("Latihan TC", "TC training")}</h3>` +
      tcList
        .map(
          (t) =>
            `<div class="row" style="flex-wrap:wrap"><span><b>${esc(t.nama || "TC")}</b><br><span class="mu">${[
              [t.mulai, t.sampai]
                .filter(Boolean)
                .map((x) => esc(fmtTgl(x)))
                .join(" – "),
              [t.h, t.j].filter(Boolean).map(esc).join(", "),
              esc(t.l || ""),
              esc(t.p || ""),
            ]
              .filter(Boolean)
              .join(
                " · ",
              )}</span>${t.ket ? `<br><span class="mu">📝 ${esc(t.ket)}</span>` : ""}</span><span><b>${+t.hadir || 0}</b>/${+t.sesi || 0} ${T("sesi", "sessions")}</span></div>`,
        )
        .join("")
    : "";
  LIBUR_SKIP = liburSkipFor(data.libur);
  const nc = sortNextCls(unitClasses)[0];
  const waKonfirm = isEN()
    ? "Hello " +
      HEAD() +
      ", I am the parent/guardian of " +
      d.n +
      " (Unit " +
      sUnit +
      ") confirming monthly tuition for " +
      ymNow +
      " (" +
      rp(dueNow) +
      (proNow ? ", " + proNow : "") +
      ") at " +
      CN() +
      "."
    : "Halo " +
      HEAD() +
      ", saya orang tua/wali dari " +
      d.n +
      " (Unit " +
      sUnit +
      ") ingin konfirmasi iuran bulan " +
      ymNow +
      " (" +
      rp(dueNow) +
      (proNow ? ", " + proNow : "") +
      ") di " +
      CN() +
      ".";
  const cutiBanner = d.keluar && d.keluar !== "false"
    ? `<div class="note" style="border-left-color:#C0392B"><b>${T("Status Murid: Sudah Berhenti", "Student Status: Left the Club")}</b>${isYmd(d.keluarTgl) ? " (" + T("sejak", "since") + " " + esc(fmtTgl(d.keluarTgl)) + ")" : ""} · ${T("Tidak ada iuran baru. Hubungi admin dojang bila masih ada iuran bulan sebelumnya yang belum diselesaikan.", "No new fees. Contact the dojang admin if fees from earlier months are still outstanding.")}</div>`
    : d.cuti
    ? `<div class="note" style="border-left-color:#F2B600"><b>${T("Status Murid: Sedang Cuti", "Student Status: On Leave")}</b>${d.cutiKet ? " · " + esc(d.cutiKet) : ""}${d.cutiTgl ? " (" + T("sejak", "since") + " " + esc(d.cutiTgl) + (isYmd(d.cutiSampai) ? " " + T("s/d", "until") + " " + esc(fmtTgl(d.cutiSampai)) : "") + ")" : ""}</div>`
    : "";
  const sibs = Array.isArray(data.siblings) ? data.siblings : [];
  const sibBar = sibs.length
    ? `<div class="note" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px"><span><b>👨‍👩‍👧‍👦 ${T("Portal Saudara Kandung:", "Siblings Portal:")}</b> ${T("Lihat perkembangan ananda lainnya", "View progress of other siblings")}</span><div class="chips" style="margin:0"><span class="chip" aria-pressed="true">🥋 ${esc(d.n)}</span>${sibs.map((sb) => `<a class="chip" style="text-decoration:none;color:inherit" href="/?portal=${encodeURIComponent(sb.id)}">🥋 ${esc(sb.n)}</a>`).join("")}</div></div>`
    : "";
  let coachEvalSection = "";
  if (pubCoachBundle) {
    const allCoaches = mergeCoachListFromPublic(pubCoachBundle);
    if (allCoaches.length) {
      const selC = allCoaches.find((c) => c.id === portalCoachId) || allCoaches[0];
      portalCoachId = selC.id;
      const agg = calcPublicCoachAggregate(selC, pubCoachBundle.evaluations || []);
      const dispSk = {
        Mengajar: agg.sk.Mengajar || 80,
        Teknik: agg.sk.Teknik || 80,
        Komunikasi: agg.sk.Komunikasi || 80,
        Disiplin: agg.sk.Disiplin || 80,
        Ketepatan: agg.sk.Ketepatan || 80,
      };
      if (!window.__parentCoachDraft)
        window.__parentCoachDraft = {
          m: 5,
          t: 5,
          k: 5,
          d: 5,
          w: 5,
          parentName: d.ortu || "",
          studentName: d.n || "",
          comment: "",
        };
      coachEvalSection = `<div class="sec" style="margin-top:20px"><div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:12px;margin-bottom:14px"><div><h2>🎖️ ${T("Profil & Evaluasi Pelatih oleh Orang Tua", "Coach Profile & Parent Evaluation")}</h2><span class="mu">${T("Lihat profil & tingkatan DAN pelatih, serta berikan evaluasi cara mengajar untuk kemajuan dojang", "View coach profile & DAN rank, and submit teaching evaluations to support dojang quality")}</span></div><div style="min-width:220px"><label>${T("Pilih Pelatih", "Select Coach")}</label><select id="portalCoachSel">${allCoaches.map((c) => `<option value="${esc(c.id)}" ${c.id === selC.id ? "selected" : ""}>${esc(c.name)} (${esc(c.dan || "DAN")})</option>`).join("")}</select></div></div><div class="grid" style="box-shadow:none;margin-bottom:16px"><div><h3 style="font-size:22px">${esc(selC.name)} <span class="pill dan">${esc(selC.dan || "DAN 1 Kukkiwon")}</span></h3><p class="mu" style="margin:4px 0 12px">${selC.gender ? esc(genderLabel(selC.gender)) + " · " : ""}${selC.wa ? "📱 " + esc(selC.wa) + " · " : ""}${esc(selC.unit || T("Semua Unit", "All Units"))}</p><b>${T("Skor Evaluasi Mengajar", "Teaching Evaluation Score")}: ${agg.totalEvalCount ? agg.avg5 + "/5 (" + agg.pct + "%)" : T("Belum ada skor", "No scores yet")}</b><div class="meter"><i style="width:${agg.pct}%"></i></div>${selC.bio ? `<p class="mu" style="margin:6px 0">${esc(selC.bio)}</p>` : ""}<a class="btn ghost" style="margin-top:8px" href="/?profil_pelatih=${encodeURIComponent(selC.id)}&club=${encodeURIComponent(CLUB_ID)}">🔗 ${T("Buka Halaman Khusus Evaluasi Pelatih", "Open Dedicated Coach Evaluation Page")}</a></div><div>${radar(dispSk)}${Object.entries(
        dispSk,
      )
        .map(
          ([k, v]) =>
            `<div class="sk"><span>${skLabel(k)}</span><div class="meter"><i style="width:${agg.totalEvalCount ? v : 0}%"></i></div><b>${agg.totalEvalCount ? v + "%" : "–"}</b></div>`,
        )
        .join("")}</div></div>${renderParentCoachReviewForm(selC, d.ortu || "", d.n || "", portalEvalDoneMsg)}</div>`;
    }
  }
  $("#app").innerHTML =
    `${langBarHtml()}<div class="hero"><div class="hl"><img class="hero-logo" src="${esc(lu)}" style="${lu ? "" : "display:none"}" alt="${CNE()}"><div><span>${T("Portal Orang Tua", "Parent Portal")} · ${CNE()} · Unit ${esc(sUnit)}</span><h1>${esc(d.n)}</h1><p>${d.gender ? esc(genderLabel(d.gender)) + " · " : ""}${d.a ? d.a + " " + T("tahun", "years old") + " · " : ""}Unit ${esc(sUnitsLbl)}${d.kls ? " · 🏫 " + T("Kelas ", "Grade ") + esc(d.kls) : ""}${d.cuti ? " · " + T("Sedang Cuti", "On Leave") : ""}</p></div></div><div class="hr"><span>${T("Jadwal kelas", "Class schedule")} (${esc(sUnitsLbl)})</span><b>${nc ? clsWhen(nc) + "<br>" + esc(nc.j) : T("Hubungi<br>Pelatih", "Contact<br>Coach")}</b><small>${nc ? esc(nc.l) + " · " + esc(nc.p) : "" + CNE() + " " + esc(sUnit)}</small></div></div>${sibBar}${cutiBanner}${umBanner(Array.isArray(data.announcements) ? data.announcements : [])}<a href="/champion?id=${encodeURIComponent(sid)}" style="display:flex;align-items:center;gap:14px;margin:14px 0;padding:14px 16px;border-radius:18px;background:linear-gradient(135deg,#ff7a2f,#ec4899);color:#fff;text-decoration:none;box-shadow:0 4px 14px rgba(236,72,153,.3)"><span style="font-size:38px;line-height:1">🏆</span><span style="flex:1"><b style="font-size:17px;display:block">Champion · ${T("Latihan PR di rumah", "Home practice")}</b><span style="font-size:13px;opacity:.95">${T("Latihan di depan kamera HP, AI cek gerakannya, otomatis absen PR", "Train in front of the phone camera, AI checks the form, homework auto-recorded")}</span></span><span style="font-size:22px">›</span></a><a href="/jurus?id=${encodeURIComponent(sid)}" style="display:flex;align-items:center;gap:14px;margin:14px 0;padding:14px 16px;border-radius:18px;background:linear-gradient(135deg,#1d4ed8,#0E1430);color:#fff;text-decoration:none;box-shadow:0 4px 14px rgba(29,78,216,.3)"><span style="font-size:38px;line-height:1">🥋</span><span style="flex:1"><b style="font-size:17px;display:block">Tebak Jurus · ${T("Kuis istilah taekwondo", "Taekwondo terms quiz")}</b><span style="font-size:13px;opacity:.95">${T("15 soal sesuai geup, lengkap dengan peringkat dojang", "15 questions by belt level, with a club leaderboard")}</span></span><span style="font-size:22px">›</span></a><div class="kpis"><div class="kpi"><strong>${pct}%</strong>${T("Progres ke sabuk", "Progress to")} ${nextBelt}${T("", " belt")}</div><div class="kpi"><strong>${attTotal}%</strong>${T("Kehadiran total", "Total attendance")}</div><div class="kpi"><strong>${d.cuti ? T("Cuti", "On Leave") : isLunas ? T("Lunas", "Paid") : isLiburFee ? T("Libur", "Break") : isCutiFee ? T("Bebas", "No fee") : T("Belum", "Unpaid")}</strong>${T("Status iuran", "Tuition status")} ${ymNow}</div><div class="kpi"><strong>${d.cuti ? T("Cuti", "On Leave") : d.siap ? T("Siap", "Ready") : T("Proses", "In Progress")}</strong>${T("Status ujian sabuk", "Belt test status")}</div></div><div class="grid"><div class="sec"><h2>${T("Perkembangan & Catatan Pelatih", "Progress & Coach Notes")}</h2><div class="belt-medal"><span class="bm-disc" role="img" aria-label="${T("Sabuk", "Belt")} ${esc(beltName)}" style="background:${beltColor}"></span><div><b class="bm-name">${T("Sabuk", "Belt")} ${esc(beltName)}</b><span class="mu">Unit ${esc(sUnit)} ${d.sejak ? "(" + T("sejak", "since") + " " + esc(d.sejak) + ")" : ""}</span></div></div><b>${T("Progres menuju sabuk", "Progress toward")} ${nextBelt}${T("", " belt")}: ${pct}%</b><div class="meter"><i style="width:${pct}%"></i></div><b>${T("Kehadiran latihan", "Training attendance")}: ${attTotal}%</b><div class="meter"><i style="width:${attTotal}%"></i></div>${beltHistHtml(d)}${pTcHtml}<h3 style="margin:16px 0 4px">${T("Catatan " + HEAD() + "", "" + HEAD() + "'s Notes")}</h3><p style="margin:0 0 16px">${esc(d.note || T("Terus semangat berlatih dan jaga kedisiplinan di rumah maupun dojang!", "Keep up the great training and maintain discipline at home and in the dojang!"))}</p><div class="row" style="border-top:1px solid var(--ln);margin-top:12px"><span><b>${T("Status Iuran", "Tuition Status")} (${ymNow})</b><br><span class="mu">${iuParts ? iuParts.map((p) => esc(p.u) + " " + rp(p.full)).join(" + ") + " = " : ""}${rp(sFee)} / ${T("bulan", "month")}${proNow && !isLunas && !d.cuti ? ` · ${T("bulan ini", "this month")} <b>${rp(dueNow)}</b> (${esc(proNow)})` : ""}</span></span><span>${d.cuti ? `<span class="pill leave">${T("Sedang Cuti", "On Leave")}</span>` : isLunas ? `<span class="pill ok">✓ ${T("Sudah Lunas", "Paid")}</span>` : isLiburFee ? `<span class="pill leave">🏖️ ${T("Libur, tidak ada iuran", "Break, no fee")}</span>` : isCutiFee ? `<span class="pill leave">${isBaruFee ? "🆕 " + T("Belum mulai latihan, tidak ada iuran", "Not started yet, no fee") : "💤 " + T("Cuti, tidak ada iuran", "On leave, no fee")}</span>` : `<span class="pill warn">${T("Belum Lunas", "Unpaid")}</span> <a class="btn" style="margin-left:8px" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(waKonfirm)}">${T("Konfirmasi via WA", "Confirm via WA")}</a>`}</span></div></div><div class="sec"><h2>${T("Grafik Keterampilan", "Skill Chart")}</h2>${recentEv.length ? `<p class="mu" style="font-size:12.5px;margin:-4px 0 8px">${T("Tersinkron langsung dari Penilaian Kelas (Poomsae, Kyorugi, Kekuatan, Kelenturan & Disiplin)", "Synced directly from Class Evaluations (Poomsae, Kyorugi, Strength, Flexibility & Discipline)")}</p>` : ""}${radar(sk)}${Object.entries(
      sk,
    )
      .map(
        ([k, v]) =>
          `<div class="sk"><span>${skLabel(k)}</span><div class="meter"><i style="width:${v}%"></i></div><b>${v}</b></div>`,
      )
      .join(
        "",
      )}</div></div><div class="grid" style="margin-top:20px"><div class="sec"><h2>${T("Penilaian Kelas", "Class Evaluations")} (${recentEv.length} ${T("catatan", "records")})</h2><div class="kpis" style="margin-bottom:14px;grid-template-columns:repeat(auto-fit,minmax(95px,1fr))">${SK_EVAL_FIELDS.map((fDef) => `<div class="kpi"><strong>${avField(fDef)}</strong>${isEN() ? fDef.en : fDef.id}</div>`).join("")}</div>${
      recentEv.length
        ? recentEv
            .slice(0, 8)
            .map(
              (x) =>
                `<div class="row" style="flex-wrap:wrap"><span><b>${esc(x.date || x.id)}</b> · <span class="pill">${esc(x.coach || T("Pelatih", "Coach"))}</span><br>${fmtEvalNote(x) || `<span class="mu">${T("Latihan reguler", "Regular training")}</span>`}</span><span class="mu" style="font-size:12.5px">${formatEvalEntryScores(x)}</span></div>`,
            )
            .join("")
        : `<p class="mu">${T("Belum ada catatan penilaian sesi.", "No session evaluation records yet.")}</p>`
    }</div><div class="sec"><h2>${T("Riwayat Kehadiran Terakhir", "Recent Attendance History")}</h2>${recentAtt.length ? recentAtt.map((x) => `<div class="row"><span>${T("Tanggal", "Date")} ${x.id}</span><span>${x.hadir ? `<span class="pill ok">${T("Hadir", "Present")}</span>` : `<span class="pill warn">${T("Tidak Hadir", "Absent")}</span>`}</span></div>`).join("") : `<p class="mu">${T("Belum ada data kehadiran.", "No attendance records yet.")}</p>`}</div></div>${coachEvalSection}`;
}
document.addEventListener("click", async (e) => {
  const lb = e.target.closest("[data-setlang]");
  if (lb) {
    lang = lb.dataset.setlang;
    localStorage.setItem("dojang_lang", lang);
    document.documentElement.lang = lang;
    if (portalData) renderParentPortal();
    else renderPortalVerify();
    return;
  }
  const sb = e.target.closest("[data-pstar]");
  if (sb) {
    if (!window.__parentCoachDraft)
      window.__parentCoachDraft = { m: 5, t: 5, k: 5, d: 5, w: 5, parentName: "", studentName: "", comment: "" };
    window.__parentCoachDraft.parentName = document.getElementById("pe_parent")?.value || "";
    window.__parentCoachDraft.studentName = document.getElementById("pe_student")?.value || "";
    window.__parentCoachDraft.comment = document.getElementById("pe_comment")?.value || "";
    window.__parentCoachDraft[sb.dataset.pstar] = +sb.dataset.val;
    renderParentPortal();
    return;
  }
  const pa = e.target.closest("[data-pa='submitParentCoachEval']");
  if (pa) {
    const cid = pa.dataset.cid,
      cname = pa.dataset.cname;
    const dft = window.__parentCoachDraft || { m: 5, t: 5, k: 5, d: 5, w: 5 };
    const pName = (document.getElementById("pe_parent")?.value || "").trim() || T("Orang Tua Murid", "Student Parent");
    const sName = (document.getElementById("pe_student")?.value || "").trim();
    const comment = (document.getElementById("pe_comment")?.value || "").trim();
    const docId = "";
    const payload = {
      type: "coach_eval",
      coach: "",
      targetCoachId: cid,
      targetCoachName: cname,
      parentName: pName,
      studentName: sName,
      date: ymd(),
      updatedAt: ymd() + " " + hm(),
      ratings: { m: +dft.m || 5, t: +dft.t || 5, k: +dft.k || 5, d: +dft.d || 5, w: +dft.w || 5 },
      comment,
    };
    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "save_eval", clubId: CLUB_ID, key: reviewKey(portalId), data: payload }),
      });
      const rd = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(rd.error || res.status);
      const rid = rd.id || docId;
      if (pubCoachBundle && Array.isArray(pubCoachBundle.evaluations)) {
        const idx = pubCoachBundle.evaluations.findIndex((x) => x._rid === rid);
        if (idx >= 0) pubCoachBundle.evaluations[idx] = { _rid: rid, ...payload };
        else pubCoachBundle.evaluations.push({ _rid: rid, ...payload });
      }
      portalEvalDoneMsg =
        T("Terima kasih! Evaluasi Anda untuk ", "Thank you! Your evaluation for ") +
        cname +
        T(" telah tersimpan.", " has been saved.");
      renderParentPortal();
      toast(T("✓ Evaluasi pelatih terkirim!", "✓ Coach evaluation submitted!"));
    } catch (err) {
      toast(
        err && err.message && !/^\d+$/.test(err.message)
          ? err.message
          : T("Gagal mengirim evaluasi", "Failed to submit evaluation"),
      );
    }
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "portalCoachSel") {
    portalCoachId = e.target.value;
    portalEvalDoneMsg = "";
    renderParentPortal();
  }
});
async function loadParentPortal(isInitial) {
  let pRes = null,
    pStatus = 0;
  try {
    const ptok = ptFor(portalId),
      atk = (() => {
        try {
          return localStorage.getItem("dojang_atok") || "";
        } catch (e) {
          return "";
        }
      })();
    const hd = ptok ? { "X-Portal-Token": ptok } : atk ? { "X-Dojang-Admin-Token": atk } : {};
    const r = await fetch("/api/portal?id=" + encodeURIComponent(portalId), { cache: "no-store", headers: hd });
    pStatus = r.status;
    if (r.ok) pRes = await r.json();
    else if (r.status === 401 || (r.status === 403 && !ptok)) {
      if (ptok) ptDrop(portalId); // token kedaluwarsa / tidak berlaku lagi
      portalData = null;
      if (CLUB_ID)
        fetch("/api/coach?club=" + encodeURIComponent(CLUB_ID), { cache: "no-store" })
          .then((x) => (x.ok ? x.json() : null))
          .then((d) => {
            if (d && d.club) {
              setClubCtx(d.club);
              if (!document.getElementById("pvName")?.value) renderPortalVerify();
            }
          })
          .catch(() => {});
      if (!document.getElementById("pvForm")) renderPortalVerify();
      return;
    }
  } catch (e) {}
  const cBundle = await fetch("/api/coach?club=" + encodeURIComponent((pRes && pRes.club && pRes.club.id) || CLUB_ID), {
    cache: "no-store",
    headers: ptFor(portalId) ? { "X-Portal-Token": ptFor(portalId) } : {},
  })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  if (pRes && pRes.club) setClubCtx(pRes.club);
  else if (cBundle && cBundle.club) setClubCtx(cBundle.club);
  if (cBundle) {
    pubCoachBundle = cBundle;
  }
  if (cBundle && Array.isArray(cBundle.students)) {
    const targetLow = portalId.toLowerCase();
    const targetSlug = slug(portalId);
    const matched =
      cBundle.students.find((s) => String(s.id || "") === portalId) ||
      cBundle.students.find((s) => String(s.id || "").toLowerCase() === targetLow) ||
      cBundle.students.find((s) => slug(s.n || "") === targetSlug);
    if (matched) {
      if ((!pRes || !Array.isArray(pRes.payments) || !pRes.payments.length) && matched.id && matched.id !== portalId) {
        try {
          const r2 = await fetch("/api/portal?id=" + encodeURIComponent(matched.id), { cache: "no-store" });
          if (r2.ok) pRes = await r2.json();
        } catch (e) {}
      }
      if (pRes && pRes.student && !pRes.student.id) pRes.student.id = matched.id;
      if (!pRes) {
        const sid = matched.id;
        const mappedEvs = (cBundle.evaluations || [])
          .filter((x) => !isParentCoachEvalDoc(x) && x.ev && x.ev[sid])
          .map((x) => ({
            id: x.id,
            date: x.date || String(x.id || "").slice(0, 10),
            coach: x.coach || "",
            ...x.ev[sid],
          }));
        pRes = {
          id: sid,
          student: matched,
          attendance: [],
          evaluations: mappedEvs,
          payments: Array.isArray(cBundle.payments) ? cBundle.payments : [],
          classes: cBundle.classes || [],
          siblings: [],
        };
      }
    }
  }
  if (pRes && pRes.student && !pRes.student.id) pRes.student.id = pRes.id || portalId;
  if (!pRes) {
    if (isInitial) {
      $("#app").innerHTML =
        `${langBarHtml()}<div class="sec"><h2>${T("Data Murid Tidak Ditemukan", "Student Data Not Found")}</h2><p class="mu">${T("Pastikan tautan Portal Orang Tua yang Anda buka sudah benar dari " + HEAD() + ". Jika data murid baru saja diimpor ulang, minta tautan terbaru dari menu Murid / Laporan Murid.", "Please make sure you opened the correct Parent Portal link from " + HEAD() + ". If student data was recently re-imported, request the updated link from the Students / Student Report menu.")}</p><p class="mu" style="font-size:13px">ID: <code>${esc(portalId)}</code>${pStatus ? " (HTTP " + pStatus + ")" : ""}</p><p style="margin-top:14px"><button class="btn" data-reload="1">🔄 ${T("Coba Muat Ulang", "Retry")}</button></p></div>`;
    }
    return;
  }
  portalData = pRes;
  if (!document.activeElement?.closest?.("#app input,#app textarea,#app select")) {
    try {
      renderParentPortal();
    } catch (err) {
      if (isInitial)
        $("#app").innerHTML =
          `${langBarHtml()}<div class="sec"><h2>${T("Terjadi Kendala Menampilkan Portal", "Error Displaying Portal")}</h2><p class="mu">${esc(err.message || "Render error")}</p><p style="margin-top:14px"><button class="btn" data-reload="1">🔄 ${T("Muat Ulang Halaman", "Reload Page")}</button></p></div>`;
    }
  }
}
$("#app").innerHTML =
  `<div class="sec"><h2>${T("Memuat Portal Orang Tua...", "Loading Parent Portal...")}</h2><p class="mu">${T("Mohon tunggu sebentar.", "Please wait a moment.")}</p></div>`;
loadParentPortal(true);
let __t3 = 0;
setInterval(() => {
  if (document.hidden) return;
  if (++__t3 % __idleEvery(2, 5) === 0) loadParentPortal(false);
}, 60000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) loadParentPortal(false);
});
