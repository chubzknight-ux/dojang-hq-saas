// Dojang HQ — Tampilan pelatih lama tanpa login (/?pelatih=1 / ?coach). Dimuat setelah app-core.js.
document.body.classList.add("standalone-portal");
let cData = { students: [], evaluations: [], classes: [], coaches: [], units: [] };
let activeCoach = localStorage.getItem("portal_coach_name") || "";
let cDate = ymd(),
  cStatus = "",
  cTimer = null;
let cSearch = "",
  cBelt = "all",
  cUnit = "all";
function allCoachUnits() {
  const m = new Map();
  DEFAULT_UNITS.forEach((u) => m.set(slug(u), u));
  (cData.units || []).forEach((u) => {
    if (u.name) m.set(slug(u.name), u.name);
  });
  (cData.students || []).forEach((s) => {
    if (s.unit) m.set(slug(s.unit), s.unit);
  });
  (cData.classes || []).forEach((c) => {
    if (c.unit) m.set(slug(c.unit), c.unit);
  });
  if (!m.size) m.set("utama", "Utama");
  return [...m.values()];
}
function allKnownCoaches() {
  const m = new Map();
  [HEAD()].forEach((n) => m.set(slug(n), n));
  (cData.classes || []).forEach((c) =>
    String(c.p || "")
      .split(",")
      .forEach((p) => {
        const t = p.trim();
        if (t) m.set(slug(t), t);
      }),
  );
  (cData.coaches || []).forEach((c) => {
    if (c.name) m.set(slug(c.name), c.name);
  });
  (cData.evaluations || [])
    .filter((x) => !isParentCoachEvalDoc(x) && x.coach !== AI_COACH)
    .forEach((e) => {
      if (e.coach) m.set(slug(e.coach), e.coach);
    });
  const arch = new Set((cData.coaches || []).filter((c) => c.arsip).flatMap((c) => [c.id, slug(c.name || c.id)]));
  return [...m.values()].filter((n) => !arch.has(slug(n)));
}
function getCoachEval(date, coach) {
  const s = slug(coach);
  return (cData.evaluations || [])
    .filter((x) => !isParentCoachEvalDoc(x))
    .find((x) => {
      const d = x.date || String(x.id || "").slice(0, 10);
      if (d !== date) return false;
      if (!x.coach && x.id === date) return true;
      return slug(x.coach || "") === s;
    });
}
async function registerAndSelectCoach(name) {
  const clean = String(name || "").trim();
  if (!clean) return toast(T("Isi nama pelatih dulu", "Enter coach name first"));
  activeCoach = clean;
  localStorage.setItem("portal_coach_name", clean);
  cStatus = "";
  renderCoachPortal();
  await fetch("/api/coach", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "register_coach", id: slug(clean), name: clean }),
  }).catch(() => {});
  loadCoachData();
}
async function saveCoachEval(silent) {
  if (!activeCoach) return;
  const existing = getCoachEval(cDate, activeCoach);
  const docId = existing ? existing.id : cDate + "__" + slug(activeCoach);
  const ev = { ...((existing && existing.ev) || {}) };
  (cData.students || [])
    .filter((st) => !st.cuti)
    .forEach((st) => {
      if (!document.querySelector('[data-cev="' + st.id + '"],[data-cen="' + st.id + '"]')) return;
      const r = {};
      document.querySelectorAll('[data-cev="' + st.id + '"]').forEach((el) => {
        if (el.value) r[el.dataset.k] = +el.value;
      });
      const note = ((document.querySelector('[data-cen="' + st.id + '"]') || {}).value || "").trim();
      if (Object.keys(r).length || note) ev[st.id] = { ...r, n: note };
      else delete ev[st.id];
    });
  const updatedAt = ymd() + " " + hm();
  const payload = { date: cDate, coach: activeCoach, updatedAt, ev };
  cStatus = T("Menyimpan otomatis...", "Auto-saving...");
  const stEl = document.getElementById("cSaveSt");
  if (stEl) stEl.textContent = cStatus;
  try {
    const res = await fetch("/api/coach", {
      method: "POST",
      headers: { "content-type": "application/json", "X-Dojang-Token": localStorage.getItem("dojang_token") || "" },
      body: JSON.stringify({ action: "save_eval", id: docId, data: payload }),
    });
    if (res.status === 401) {
      localStorage.removeItem("dojang_token");
      location.reload();
      return;
    }
    if (!res.ok) throw new Error(res.status);
    const idx = cData.evaluations.findIndex((x) => x.id === docId);
    if (idx >= 0) cData.evaluations[idx] = { id: docId, ...payload };
    else cData.evaluations.push({ id: docId, ...payload });
    cStatus = T("✓ Tersimpan otomatis (", "✓ Auto-saved (") + hm() + ")";
    const stEl2 = document.getElementById("cSaveSt");
    if (stEl2) stEl2.textContent = cStatus;
    if (!silent) toast(T("Penilaian tersimpan!", "Evaluation saved!"));
  } catch (err) {
    cStatus = T("Gagal menyimpan", "Failed to save");
    const stEl3 = document.getElementById("cSaveSt");
    if (stEl3) stEl3.textContent = cStatus;
    if (!silent) toast(T("Gagal menyimpan ke server", "Failed to save to server"));
  }
}
function queueCoachAutoSave() {
  cStatus = T("Mengetik...", "Typing...");
  const stEl = document.getElementById("cSaveSt");
  if (stEl) stEl.textContent = cStatus;
  clearTimeout(cTimer);
  cTimer = setTimeout(() => saveCoachEval(true), 650);
}
function applyCoachFilterDOM() {
  const rows = document.querySelectorAll("[data-crow]");
  const q = cSearch.trim().toLowerCase();
  let vis = 0;
  rows.forEach((row) => {
    const name = row.dataset.name || "";
    const bi = +row.dataset.bi || 0;
    const u = row.dataset.unit || "Utama";
    const ok = (!q || name.includes(q)) && matchBeltCat(bi, cBelt) && (cUnit === "all" || u === cUnit);
    row.style.display = ok ? "flex" : "none";
    if (ok) vis++;
  });
  const cnt = document.getElementById("cFilterCnt");
  if (cnt)
    cnt.textContent = isEN()
      ? `Showing ${vis} of ${rows.length} active students`
      : `Menampilkan ${vis} dari ${rows.length} murid aktif`;
  document
    .querySelectorAll("[data-cbelt]")
    .forEach((btn) => btn.setAttribute("aria-pressed", btn.dataset.cbelt === cBelt));
  document
    .querySelectorAll("[data-cunit]")
    .forEach((btn) => btn.setAttribute("aria-pressed", btn.dataset.cunit === cUnit));
}
function renderCoachPortal() {
  if (!localStorage.getItem("dojang_token")) {
    renderCoachLogin();
    return;
  }
  if (cPerm === null) return;
  if (!cPerm.nilai) {
    const lu0 = getLogoUri();
    $("#app").innerHTML =
      `${langBarHtml()}<div class="sec" style="max-width:460px;margin:30px auto;text-align:center">${lu0 ? `<img src="${esc(lu0)}" class="pin-logo" alt="">` : ""}<h2>${esc(activeCoach)}</h2><p class="mu">${T("Akun Anda belum diberi izin mengisi penilaian. Hubungi admin.", "Your account has no permission to fill evaluations yet. Please contact the admin.")}</p><button class="btn ghost" data-ca="switchCoach">${T("Keluar", "Sign out")}</button></div>`;
    return;
  }
  const known = allKnownCoaches(),
    BL = getBL(),
    BELT_CATS = getBeltCats(),
    lu = getLogoUri();
  if (!activeCoach) {
    $("#app").innerHTML =
      `${langBarHtml()}<div class="hero"><div class="hl"><img class="hero-logo" src="${esc(lu)}" style="${lu ? "" : "display:none"}" alt="${CNE()}"><div><span>${T("Portal Penilaian Pelatih", "Coach Evaluation Portal")} · ${CNE()}</span><h1>${T("Selamat Bertugas, Sabeum", "Welcome on Duty, Sabeum")}</h1><p>${T("Pilih nama Anda di bawah ini, atau daftarkan nama pelatih baru (cukup 1x saja).", "Select your name below, or register a new coach name (one-time setup).")}</p></div></div><div class="hr"><span>${T("Mode Akses", "Access Mode")}</span><b>${T("Khusus<br>Penilaian", "Evaluation<br>Only")}</b><small>${T("Auto-save aktif", "Auto-save enabled")}</small></div></div><div class="sec"><h2>${T("1. Pilih Nama Pelatih Terdaftar", "1. Select Registered Coach")}</h2><div class="chips" style="margin-top:12px">${known.map((n) => `<button class="chip" data-ca="choose" data-name="${esc(n)}">🥋 ${esc(n)}</button>`).join("")}</div><hr style="border:0;border-top:1px solid var(--ln);margin:20px 0"><h2>${T("2. Atau Daftar Pelatih Baru (Tersimpan Otomatis)", "2. Or Register a New Coach (Saved Automatically)")}</h2><p class="mu" style="margin:0 0 10px">${T("Jika nama Anda belum ada di atas, ketik nama lengkap pelatih di bawah ini agar tersimpan untuk sesi berikutnya.", "If your name is not listed above, enter your full coach name below so it is saved for future sessions.")}</p><div style="display:flex;gap:10px;flex-wrap:wrap;max-width:460px"><input id="newCoachInp" type="text" placeholder="${T("Contoh: Sabeum Budi / Master Andi", "Example: Sabeum Budi / Master Andi")}" style="flex:1"><button class="btn" data-ca="register">${T("Simpan & Mulai Menilai", "Save & Start Evaluating")}</button></div></div>`;
    return;
  }
  const existing = getCoachEval(cDate, activeCoach);
  const ev = (existing && existing.ev) || {};
  const sortedStudents = (cData.students || [])
    .filter((s) => !s.cuti)
    .sort((a, b) => String(a.n || "").localeCompare(String(b.n || ""), "id"));
  const units = allCoachUnits();
  const myLogs = (cData.evaluations || [])
    .filter((x) => !isParentCoachEvalDoc(x) && slug(x.coach || "") === slug(activeCoach))
    .sort((a, b) =>
      String(b.updatedAt || b.date || b.id || "").localeCompare(String(a.updatedAt || a.date || a.id || "")),
    );
  const _cMap = new Map(sortedStudents.map((z) => [z.id, z]));
  const filterBar = `<div class="filter-box"><div class="filter-chips" style="margin-bottom:10px"><button class="chip" data-cunit="all" aria-pressed="${cUnit === "all"}">${T("Semua Dojang", "All Dojangs")}</button>${units.map((u) => `<button class="chip" data-cunit="${esc(u)}" aria-pressed="${cUnit === u}">🥋 ${esc(u)}</button>`).join("")}</div><div class="filter-top"><input id="cSearchInp" type="search" placeholder="🔍 ${T("Cari nama murid...", "Search student name...")}" value="${esc(cSearch)}" style="flex:1">${cSearch || cBelt !== "all" || cUnit !== "all" ? `<button class="btn ghost" data-ca="resetFilter" style="padding:7px 12px">Reset</button>` : ""}</div><div class="filter-chips">${BELT_CATS.map(([k, lbl, col]) => `<button class="chip" data-cbelt="${k}" aria-pressed="${cBelt === k}">${k !== "all" ? `<span class="dot" style="background:${col};margin-right:2px"></span>` : ""}${lbl}</button>`).join("")}</div><div id="cFilterCnt" class="mu" style="font-size:12px;margin-top:8px">${isEN() ? `Showing ${sortedStudents.length} of ${sortedStudents.length} active students` : `Menampilkan ${sortedStudents.length} dari ${sortedStudents.length} murid aktif`}</div></div>`;
  $("#app").innerHTML =
    `${langBarHtml()}<div class="hero"><div class="hl"><img class="hero-logo" src="${esc(lu)}" style="${lu ? "" : "display:none"}" alt="${CNE()}"><div><span>${T("Portal Penilaian Pelatih", "Coach Evaluation Portal")} · ${CNE()}</span><h1>${esc(activeCoach)}</h1><p>${T("Nilai 5 aspek (Poomsae, Kyorugi, Kekuatan, Kelenturan, Disiplin) otomatis tersimpan & menyinkronkan Grafik Keterampilan murid.", "5-aspect ratings (Poomsae, Kyorugi, Strength, Flexibility, Discipline) auto-save & sync directly to Student Skill Charts.")}</p></div></div><div class="hr"><span>${T("Sesi Latihan", "Training Session")}</span><b>${esc(cDate)}</b><small><button class="btn" style="background:rgba(255,255,255,.2);box-shadow:none;padding:6px 12px;margin-top:6px" data-ca="switchCoach">${T("Keluar", "Sign out")}</button></small></div></div><div class="top"><div><h2>${T("Lembar Penilaian Murid Aktif", "Active Student Evaluation Sheet")}</h2><span class="mu">${T("Skala nilai 1 (Kurang) sampai 5 (Sangat Baik)", "Rating scale 1 (Needs Work) to 5 (Excellent)")}</span></div><div style="display:flex;gap:12px;flex-wrap:wrap"><div><label>${T("Tanggal Latihan", "Training Date")}</label><input id="cDateInp" type="date" value="${cDate}"></div><span id="cSaveSt" class="pill">${esc(cStatus || (existing ? T("Tersimpan di server", "Saved on server") : T("Siap diisi (auto-save)", "Ready (auto-save)")))}</span></div></div><div class="sec">${
      sortedStudents.length
        ? filterBar +
          sortedStudents
            .map((st) => {
              /* prettier-ignore */ const rawBi=st.v==2?(st.bi||0):([0,1,3,5,7,10][st.bi||0]??0);
              const bi = Math.max(0, Math.min(10, Number(rawBi) || 0));
              const bName = BL[bi][0],
                bCol = BL[bi][1];
              const uName = st.unit || "Utama";
              const x = ev[st.id] || {};
              return `<div class="row" data-crow="1" data-name="${esc(String(st.n || "").toLowerCase())}" data-bi="${bi}" data-unit="${esc(uName)}" style="flex-wrap:wrap"><span style="flex:1 1 200px"><span class="dot" style="background:${bCol}"></span><b>${esc(st.n)}</b> <span class="pill">${esc(uName)}</span> <span class="mu">${T("Sabuk", "Belt")} ${esc(bName.toLowerCase())}</span></span><span class="ev">${SK_EVAL_FIELDS.map(
                (fDef) => {
                  const curVal = readEvalFieldScore(x, fDef);
                  return `<label>${isEN() ? fDef.en : fDef.id}<select data-cev="${st.id}" data-k="${fDef.key}"><option value="">–</option>${[1, 2, 3, 4, 5].map((n) => `<option ${curVal == n ? "selected" : ""}>${n}</option>`).join("")}</select></label>`;
                },
              ).join(
                "",
              )}</span><input data-cen="${st.id}" type="text" placeholder="${T("Catatan singkat (**tebal** = penting) dari", "Short note (**bold** = key point) from")} ${esc(activeCoach)}" value="${esc(x.n || "")}" style="flex:1 1 100%;margin-top:6px"></div>`;
            })
            .join("") +
          `<p style="margin-top:16px"><button class="btn" data-ca="saveNow">${T("Simpan Sekarang", "Save Now")}</button></p>`
        : `<p class="mu">${T("Belum ada data murid aktif.", "No active student data.")}</p>`
    }</div><div class="sec"><h2>📜 ${T("Log Riwayat Penilaian Anda", "Your Evaluation History Log")} (${myLogs.length} ${T("sesi", "sessions")})</h2>${
      myLogs.length
        ? myLogs
            .slice(0, cLogLimit)
            .map((item) => {
              const dStr = item.date || String(item.id || "").slice(0, 10);
              const entries = Object.entries(item.ev || {});
              const _o = cLogOpen.has(item.id);
              const summary = !_o
                ? ""
                : entries
                    .map(([sid, val]) => {
                      const st = _cMap.get(sid);
                      return `<div class="ev-item"><div class="ev-name"><b>${esc(st ? st.n : T("Murid", "Student"))}</b></div><div>${formatEvalEntryScores(val)}</div>${fmtEvalNote(val)}</div>`;
                    })
                    .join("");
              return `<div class="row" style="flex-wrap:wrap"><div style="flex:1 1 250px"><b>${esc(dStr)}</b> <span class="pill">${entries.length} ${T("murid dinilai", "students evaluated")}</span>${item.updatedAt ? `<span class="mu" style="font-size:12px;margin-left:6px">update ${esc(item.updatedAt)}</span>` : ""}${entries.length ? `<div style="margin-top:6px"><button class="btn ghost" data-ca="cLogToggle" data-id="${esc(item.id)}" style="padding:4px 10px;font-size:12.5px">${_o ? "▲ " + T("Sembunyikan rincian", "Hide details") : "▼ " + T("Lihat rincian", "Show details")}</button></div>` : `<div class="mu" style="font-size:12.5px">${T("Belum ada rincian nilai", "No score details yet")}</div>`}${_o ? `<div class="ev-list">${summary}</div>` : ""}</div><button class="btn ghost" data-ca="openDate" data-date="${esc(dStr)}">${T("Buka / Edit", "Open / Edit")}</button></div>`;
            })
            .join("") +
          (myLogs.length > cLogLimit
            ? `<p style="margin-top:12px"><button class="btn ghost" data-ca="cLogMore">${T("Tampilkan lebih banyak", "Show more")} (${myLogs.length - cLogLimit} ${T("sesi lagi", "more sessions")})</button></p>`
            : "")
        : `<p class="mu">${T("Belum ada riwayat penilaian dari", "No evaluation history yet from")} ${esc(activeCoach)}.</p>`
    }</div>`;
  applyCoachFilterDOM();
}
let cPerm = null,
  cLoginErr = "",
  cLogOpen = new Set(),
  cLogLimit = 15;
document.addEventListener(
  "click",
  (e) => {
    const b = e.target.closest('[data-ca="cLogToggle"],[data-ca="cLogMore"]');
    if (!b) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (b.dataset.ca === "cLogMore") cLogLimit += 15;
    else {
      const id = b.dataset.id;
      if (cLogOpen.has(id)) cLogOpen.delete(id);
      else cLogOpen.add(id);
    }
    renderCoachPortal();
  },
  true,
);
function renderCoachLogin() {
  const lu = getLogoUri();
  $("#app").innerHTML =
    `${langBarHtml()}<div class="sec" style="max-width:420px;margin:30px auto"><div style="text-align:center">${lu ? `<img src="${esc(lu)}" class="pin-logo" alt="${CNE()}">` : ""}<h2>${T("Portal Penilaian Pelatih", "Coach Evaluation Portal")}</h2><p class="mu">${T("Masuk dengan akun pelatih dari admin", "Sign in with the coach account from the admin")}</p></div><input id="cClub" type="text" autocapitalize="none" autocorrect="off" spellcheck="false" value="${esc(CLUB_ID)}" placeholder="${T("Kode dojang", "Dojang code")}" style="margin-bottom:10px;font-size:17px"><input id="cUser" type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="${T("Nama pengguna", "Username")}" style="margin-bottom:10px;font-size:17px"><input id="cPass" type="password" autocomplete="current-password" placeholder="${T("Kata sandi", "Password")}" style="margin-bottom:12px;font-size:17px">${cLoginErr ? `<p style="color:#C8102E;font-size:13px;margin:0 0 10px">${esc(cLoginErr)}</p>` : ""}<button class="btn" id="cLoginBtn" style="width:100%;box-sizing:border-box;text-align:center">${T("Masuk", "Sign in")}</button><p style="text-align:center;margin:14px 0 0"><a href="/?daftar=1&club=${encodeURIComponent(CLUB_ID)}">${T("Belum punya akun? Daftar sebagai pelatih", "No account yet? Register as a coach")}</a></p></div>`;
}
async function cDoLogin() {
  const u = (document.getElementById("cUser")?.value || "").trim().toLowerCase(),
    p = document.getElementById("cPass")?.value || "";
  const cl = (document.getElementById("cClub")?.value || CLUB_ID)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  if (!u || !p || !cl) return;
  try {
    const r = await fetch("/api/staff", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "login", club: cl, username: u, password: p }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.token) {
      cLoginErr = d.error || T("Nama pengguna atau kata sandi salah.", "Wrong username or password.");
      renderCoachLogin();
      return;
    }
    CLUB_ID = cl;
    localStorage.setItem("dojang_club", cl);
    localStorage.setItem("dojang_token", d.token);
    localStorage.removeItem("dojang_pin");
    localStorage.removeItem("dojang_atok");
    cLoginErr = "";
    if (d.mustChange) {
      location.href = "/";
      return;
    }
    loadCoachData();
  } catch (e) {
    cLoginErr = T("Gagal menghubungi server", "Failed to reach server");
    renderCoachLogin();
  }
}
document.addEventListener("click", (e) => {
  if (e.target.closest("#cLoginBtn")) cDoLogin();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.target.id === "cUser" || e.target.id === "cPass")) cDoLogin();
});
async function loadCoachData() {
  const tk = localStorage.getItem("dojang_token") || "";
  if (!tk) {
    if (!document.getElementById("cLoginBtn")) renderCoachLogin();
    return;
  }
  try {
    const hd = { "X-Dojang-Token": tk };
    if (window.__cetag) hd["If-None-Match"] = window.__cetag;
    const r = await fetch("/api/coach", { cache: "no-store", headers: hd });
    if (r.status === 304) return;
    if (r.status === 401) {
      localStorage.removeItem("dojang_token");
      cLoginErr = T(
        "Sesi berakhir atau akun dinonaktifkan. Silakan masuk lagi.",
        "Session ended or account disabled. Please sign in again.",
      );
      renderCoachLogin();
      return;
    }
    if (!r.ok) throw new Error(r.status);
    cData = await r.json();
    window.__cetag = r.headers.get("ETag") || "";
    if (cData.club) setClubCtx(cData.club);
    window.__cLoaded = 1;
    if (cData.user && cData.user.mustChange) {
      location.href = "/";
      return;
    }
    activeCoach = (cData.user && cData.user.name) || "";
    cPerm = (cData.user && cData.user.perm) || {};
    if (!document.activeElement?.closest?.("#app input,#app select")) renderCoachPortal();
  } catch (e) {
    toast(T("Gagal memuat data pelatih", "Failed to load coach data"));
  }
}
document.addEventListener("click", (e) => {
  const lb = e.target.closest("[data-setlang]");
  if (lb) {
    lang = lb.dataset.setlang;
    localStorage.setItem("dojang_lang", lang);
    document.documentElement.lang = lang;
    renderCoachPortal();
    return;
  }
  const cu = e.target.closest("[data-cunit]");
  if (cu) {
    cUnit = cu.dataset.cunit;
    renderCoachPortal();
    return;
  }
  const cb = e.target.closest("[data-cbelt]");
  if (cb) {
    cBelt = cb.dataset.cbelt;
    renderCoachPortal();
    return;
  }
  const b = e.target.closest("[data-ca]");
  if (!b) return;
  const act = b.dataset.ca;
  if (act === "choose") registerAndSelectCoach(b.dataset.name);
  else if (act === "register") registerAndSelectCoach(($("#newCoachInp") || {}).value);
  else if (act === "switchCoach") {
    localStorage.removeItem("portal_coach_name");
    localStorage.removeItem("dojang_token");
    location.reload();
  } else if (act === "resetFilter") {
    cSearch = "";
    cBelt = "all";
    cUnit = "all";
    renderCoachPortal();
  } else if (act === "saveNow") saveCoachEval(false);
  else if (act === "openDate") {
    cDate = b.dataset.date || cDate;
    cStatus = "";
    renderCoachPortal();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
});
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.id === "cDateInp") {
    cDate = t.value || cDate;
    cStatus = "";
    renderCoachPortal();
    return;
  }
  if (t.dataset.cev) queueCoachAutoSave();
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "cSearchInp") {
    cSearch = t.value;
    applyCoachFilterDOM();
    return;
  }
  if (t.dataset.cen) queueCoachAutoSave();
});
$("#app").innerHTML =
  `<div class="sec"><h2>${T("Memuat Portal Pelatih...", "Loading Coach Portal...")}</h2><p class="mu">${T("Mohon tunggu sebentar.", "Please wait a moment.")}</p></div>`;
loadCoachData();
let __t2 = 0;
setInterval(() => {
  if (document.hidden) return;
  if (++__t2 % __idleEvery(3, 8) === 0) loadCoachData();
}, 30000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) loadCoachData();
});
