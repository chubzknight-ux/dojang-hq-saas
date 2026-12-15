// Dojang HQ — Profil & ulasan publik pelatih (/?profil_pelatih=<id>). Dimuat setelah app-core.js.
document.body.classList.add("standalone-portal");
let pubData = null,
  selectedCoachId = coachProfileId,
  evalSubmittedMsg = "";
function renderPublicCoachProfile() {
  if (!pubData) return;
  const lu = getLogoUri();
  const list = mergeCoachListFromPublic(pubData);
  const c = list.find((x) => x.id === selectedCoachId || slug(x.name) === slug(selectedCoachId)) || list[0];
  if (!c) {
    $("#app").innerHTML =
      `${langBarHtml()}<div class="sec"><h2>${T("Profil Pelatih Tidak Ditemukan", "Coach Profile Not Found")}</h2><p class="mu">${T("Pastikan tautan Profil Pelatih yang Anda buka sudah benar dari " + CNE() + ".", "Please make sure you opened the correct Coach Profile link from " + CNE() + ".")}</p></div>`;
    return;
  }
  selectedCoachId = c.id;
  const cName = c.name || c.id;
  const agg = calcPublicCoachAggregate(c, pubData.evaluations || []);
  const dispSk = {
    Mengajar: agg.sk.Mengajar || 80,
    Teknik: agg.sk.Teknik || 80,
    Komunikasi: agg.sk.Komunikasi || 80,
    Disiplin: agg.sk.Disiplin || 80,
    Ketepatan: agg.sk.Ketepatan || 80,
  };
  const cClasses = (pubData.classes || []).filter((cl) =>
    String(cl.p || "")
      .toLowerCase()
      .includes(cName.toLowerCase()),
  );
  const waNum = wan(c.wa);
  const waGreet = isEN()
    ? "Hello " + cName + ", I am a parent of a student at " + CN() + "."
    : "Halo " + cName + ", saya orang tua murid di " + CN() + ".";
  const coachSwitchBar =
    list.length > 1
      ? `<div class="chips" style="margin-bottom:14px">${list.map((item) => `<button class="chip" aria-pressed="${item.id === c.id}" data-pickpubcoach="${esc(item.id)}">🥋 ${esc(item.name)} (${esc(item.dan || "DAN")})</button>`).join("")}</div>`
      : "";
  const reviewListHtml = agg.pReviews.length
    ? agg.pReviews
        .slice(0, 12)
        .map((rv) => {
          const rObj = rv.ratings || {};
          const vals = [rObj.m, rObj.t, rObj.k, rObj.d, rObj.w].map(Number).filter((v) => v >= 1 && v <= 5);
          const avgRv = vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : "5.0";
          return `<div class="row" style="flex-wrap:wrap;align-items:flex-start"><div style="flex:1 1 240px"><b>${esc(rv.parentName || T("Orang Tua Murid", "Student Parent"))}</b>${rv.studentName ? ` <span class="mu">(${T("Wali dari", "Parent of")} ${esc(rv.studentName)})</span>` : ""} · <span class="pill ok">★ ${avgRv}/5</span><br><span class="mu" style="font-size:13.5px">${esc(rv.comment || T("Memberikan penilaian positif tanpa catatan tambahan.", "Submitted a positive rating without additional notes."))}</span></div><span class="mu" style="font-size:12px">${esc(rv.date || "")}</span></div>`;
        })
        .join("")
    : `<p class="mu">${T("Belum ada ulasan dari orang tua untuk pelatih ini. Jadilah orang tua pertama yang memberikan evaluasi di atas!", "No parent reviews yet for this coach. Be the first parent to submit an evaluation above!")}</p>`;
  $("#app").innerHTML =
    `${langBarHtml()}<div class="hero"><div class="hl"><img class="hero-logo" src="${esc(lu)}" style="${lu ? "" : "display:none"}" alt="${CNE()}"><div><span>${T("Profil & Evaluasi Pelatih", "Coach Profile & Parent Evaluation")} · ${CNE()}</span><h1>${esc(cName)}</h1><p>${c.dan ? esc(c.dan) + " · " : ""}${c.gender ? esc(genderLabel(c.gender)) + " · " : ""}${esc(c.unit || T("Semua Unit", "All Units"))}</p></div></div><div class="hr"><span>${T("Tingkatan Sabuk", "Belt Rank")}</span><b>${esc(c.dan || "DAN Kukkiwon")}</b><small>${c.wa ? esc(c.wa) : "" + CNE() + ""}</small></div></div>${coachSwitchBar}<div class="kpis"><div class="kpi"><strong>${agg.totalEvalCount ? agg.pct + "%" : "–"}</strong>${T("Skor evaluasi mengajar", "Teaching evaluation score")}</div><div class="kpi"><strong>${agg.totalEvalCount ? agg.avg5 + "/5" : "–"}</strong>${T("Rata-rata penilaian", "Average rating")}</div><div class="kpi"><strong>${agg.parentCount}</strong>${T("Evaluasi orang tua", "Parent evaluations")}</div><div class="kpi"><strong>${esc(c.dan || "Black Belt")}</strong>${T("Tingkatan DAN", "Current DAN rank")}</div></div>${renderParentCoachReviewForm(c, "", "", evalSubmittedMsg)}<div class="grid"><div class="sec"><h2>${T("Identitas & Kualifikasi Pelatih", "Coach Identity & Qualifications")}</h2><div class="row"><span class="mu">${T("Nama Lengkap", "Full Name")}</span><b>${esc(cName)}</b></div><div class="row"><span class="mu">${T("Gender", "Gender")}</span><b>${c.gender ? esc(genderLabel(c.gender)) : "–"}</b></div><div class="row"><span class="mu">${T("Tingkatan DAN", "Current DAN Rank")}</span><span class="pill dan">🥋 ${esc(c.dan || "DAN Kukkiwon")}</span></div><div class="row"><span class="mu">${T("No. Telepon / WA", "Phone / WhatsApp")}</span><span>${c.wa ? `<b>${esc(c.wa)}</b> <a class="btn ghost" style="margin-left:8px;padding:4px 10px;font-size:13px" target="_blank" rel="noopener" href="https://wa.me/${waNum}?text=${encodeURIComponent(waGreet)}">Chat WA</a>` : pubData && pubData.waHidden ? `<span class="mu" style="font-size:13px">${T("Tampil setelah Anda membuka Portal Orang Tua (mengetik nama anak) di HP ini", "Shown after you open the Parent Portal (type your child's name) on this phone")}</span>` : "–"}</span></div><div class="row"><span class="mu">${T("Unit Mengajar", "Teaching Unit")}</span><b>${esc(c.unit || T("Semua Unit", "All Units"))}</b></div>${c.bio ? `<h3 style="margin:16px 0 4px">${T("Profil & Spesialisasi", "Profile & Specialization")}</h3><p style="margin:0 0 12px">${esc(c.bio)}</p>` : ""}${agg.lastNote ? `<h3 style="margin:16px 0 4px">${T("Catatan Evaluasi Terakhir", "Latest Evaluation Note")}</h3><p style="margin:0">${esc(agg.lastNote)}</p>` : ""}</div><div class="sec"><h2>${T("Grafik Evaluasi Cara Mengajar", "Teaching Evaluation Radar")}</h2>${radar(dispSk)}${Object.entries(
      dispSk,
    )
      .map(
        ([k, v]) =>
          `<div class="sk"><span>${skLabel(k)}</span><div class="meter"><i style="width:${agg.totalEvalCount ? v : 0}%"></i></div><b>${agg.totalEvalCount ? v + "%" : "–"}</b></div>`,
      )
      .join(
        "",
      )}</div></div><div class="sec" style="margin-top:20px"><h2>💬 ${T("Ulasan & Masukan Orang Tua Murid", "Parent Reviews & Feedback")} (${agg.parentCount})</h2>${reviewListHtml}</div>${cClasses.length ? `<div class="sec" style="margin-top:20px"><h2>${T("Jadwal Kelas yang Diampu", "Assigned Class Schedule")}</h2>${cClasses.map((cl) => `<div class="row"><span><b>${esc(cl.h)}, ${esc(cl.j)}</b> <span class="pill">${esc(cl.unit || "Utama")}</span></span><span class="mu">${esc(cl.l)}</span></div>`).join("")}</div>` : ""}`;
}
document.addEventListener("click", async (e) => {
  const lb = e.target.closest("[data-setlang]");
  if (lb) {
    lang = lb.dataset.setlang;
    localStorage.setItem("dojang_lang", lang);
    document.documentElement.lang = lang;
    renderPublicCoachProfile();
    return;
  }
  const pc = e.target.closest("[data-pickpubcoach]");
  if (pc) {
    selectedCoachId = pc.dataset.pickpubcoach;
    evalSubmittedMsg = "";
    renderPublicCoachProfile();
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
    renderPublicCoachProfile();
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
    const ptoks = parentTokens();
    if (!ptoks)
      return toast(
        T(
          "Ulasan hanya untuk orang tua murid: buka Portal Orang Tua dan ketik nama anak dulu di HP ini.",
          "Reviews are for parents only: open the Parent Portal and type your child's name on this phone first.",
        ),
      );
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
        headers: { "content-type": "application/json", "X-Portal-Token": ptoks },
        body: JSON.stringify({ action: "save_eval", clubId: CLUB_ID, data: payload }),
      });
      const rd = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(rd.error || res.status);
      const rid = rd.id || docId;
      if (pubData && Array.isArray(pubData.evaluations)) {
        const idx = pubData.evaluations.findIndex((x) => x._rid === rid);
        if (idx >= 0) pubData.evaluations[idx] = { _rid: rid, ...payload };
        else pubData.evaluations.push({ _rid: rid, ...payload });
      }
      window.__parentCoachDraft = { m: 5, t: 5, k: 5, d: 5, w: 5, parentName: pName, studentName: sName, comment: "" };
      evalSubmittedMsg =
        T("Terima kasih! Evaluasi dan masukan Anda untuk ", "Thank you! Your evaluation and feedback for ") +
        cname +
        T(" telah tercatat.", " has been recorded.");
      renderPublicCoachProfile();
      toast(T("✓ Evaluasi berhasil dikirim!", "✓ Evaluation submitted!"));
    } catch (err) {
      toast(
        err && err.message && !/^\d+$/.test(err.message)
          ? err.message
          : T("Gagal mengirim evaluasi", "Failed to submit evaluation"),
      );
    }
  }
});
$("#app").innerHTML =
  `<div class="sec"><h2>${T("Memuat Profil & Form Evaluasi Pelatih...", "Loading Coach Profile & Evaluation Form...")}</h2><p class="mu">${T("Mohon tunggu sebentar.", "Please wait a moment.")}</p></div>`;
fetch("/api/coach?club=" + encodeURIComponent(CLUB_ID), {
  cache: "no-store",
  headers: parentTokens() ? { "X-Portal-Token": parentTokens() } : {},
})
  .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
  .then((data) => {
    pubData = data;
    if (data.club) setClubCtx(data.club);
    renderPublicCoachProfile();
  })
  .catch(() => {
    $("#app").innerHTML =
      `${langBarHtml()}<div class="sec"><h2>${T("Gagal Memuat Data Pelatih", "Failed to Load Coach Data")}</h2></div>`;
  });
