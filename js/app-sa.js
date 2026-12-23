// Dojang HQ — layar khusus Super Admin: Kelola Dojang Klien, Update App, Pembayaran klien.
// Dimuat oleh app-admin.js (loadSa) hanya saat Super Admin membuka salah satu layar ini, jadi admin klub dan pelatih
// tidak ikut mengunduhnya. Berkas ini mengganti V.sa, V.upd, dan V.pay sementara dari app-admin.js dengan aslinya.
let edClub = null, // klub yang sedang diisi di formulir ({isEdit}), atau null
  pendingClubLogo = "",
  cfDelClub = null;
// Paket yang bisa dipilih = daftar di menu Pembayaran Klien. Paket klub yang sudah tidak ada di daftar tetap ditampilkan,
// supaya menyimpan perubahan lain (mis. nomor WA) tidak diam-diam mengganti paketnya.
function planOpts(now) {
  const plans = (billSt.data && billSt.data.settings.plans) || [{ name: "Basic" }, { name: "Pro" }],
    key = String(now || "").trim().toLowerCase(),
    hit = plans.find((p) => p.name.toLowerCase() === key || p.id === key);
  return (
    (now && !hit ? `<option value="${esc(now)}" selected>${esc(now)}</option>` : "") +
    plans
      .map((p) => `<option value="${esc(p.name)}" ${p === hit ? "selected" : ""}>${esc(p.name)}${p.note ? " (" + esc(p.note) + ")" : ""}</option>`)
      .join("")
  );
}
V.sa = function () {
  if (__role !== "superadmin" || __club) return V.dash();
  const today = ymd();
  const totActiveClubs = __saClubs.filter(
    (c) => c.status !== "suspended" && (!c.expiresAt || c.expiresAt >= today),
  ).length;
  const totStudents = __saClubs.reduce((a, c) => a + (__saCounts[c.id] || 0), 0);
  const f = edClub;
  const prevLogo = pendingClubLogo;
  const formHtml = f
    ? `<div class="sec" style="border-top:4px solid #F2B600"><h2>${f.isEdit ? T("Ubah Data Dojang Klien: ", "Edit Client Dojang: ") + esc(f.name) : T("Tambah Dojang Klien Baru", "Add New Client Dojang")}</h2><div class="f"><div><label>${T("Nama Dojang / Klub", "Dojang / Club Name")}</label><input id="sc_name" type="text" placeholder="Contoh: Garuda Taekwondo Club" value="${esc(f.name || "")}"></div><div><label>${T("ID Unik (Slug)", "Unique Slug ID")}</label><input id="sc_id" type="text" placeholder="garuda" value="${esc(f.id || "")}" ${f.isEdit ? "readonly" : ""}></div><div><label>${T("Username Login Admin", "Admin Login Username")}</label><input id="sc_user" type="text" placeholder="garuda" value="${esc(f.adminUser || "")}"></div><div><label>${T("PIN Login Admin", "Admin Login PIN")}</label><input id="sc_pin" type="text" autocomplete="off" placeholder="${f.isEdit ? T("Kosongkan jika PIN tidak diganti", "Leave blank to keep current PIN") : "123456"}" value=""></div><div><label>${T("Nama Kepala Pelatih", "Head Coach Name")}</label><input id="sc_hc" type="text" placeholder="Sabeum Budi" value="${esc(f.headCoach || "")}"></div><div><label>${T("WhatsApp Pemilik Dojang", "Owner WhatsApp")}</label><input id="sc_wa" type="tel" placeholder="0812..." value="${esc(f.ownerWa || "")}"></div><div><label>${T("Paket Langganan", "Subscription Plan")}</label><select id="sc_plan">${planOpts(f.plan)}</select></div><div><label>${T("Masa Aktif Sampai (Tanggal)", "Expires At (Date)")}</label><input id="sc_exp" type="date" value="${esc(f.isEdit ? f.expiresAt || "" : addDays(today, 30))}"></div><div><label>${T("Status Akun", "Account Status")}</label><select id="sc_status"><option value="active" ${(f.status || "active") === "active" ? "selected" : ""}>Aktif</option><option value="suspended" ${f.status === "suspended" ? "selected" : ""}>Suspended (Nonaktif)</option></select></div></div><div style="margin-top:14px"><label>${T("Logo Dojang Klien (PNG / JPG - opsional)", "Client Dojang Logo (PNG / JPG - optional)")}</label><input id="scLogoInp" type="file" accept="image/*">${prevLogo ? `<div style="margin-top:8px;display:flex;align-items:center;gap:12px"><img src="${esc(prevLogo)}" style="width:58px;height:58px;border-radius:50%;object-fit:contain;border:1px solid var(--ln);background:#fff;padding:3px"><button type="button" class="btn ghost dn" style="padding:5px 10px;font-size:12px" data-a="clearClubLogo">${T("Hapus Logo", "Remove Logo")}</button></div>` : ""}</div><p style="margin-top:16px"><button class="btn" data-a="saveClub">💾 ${T("Simpan Dojang Klien", "Save Client Dojang")}</button> <button class="btn ghost" data-a="cancelClub">${T("Batal", "Cancel")}</button></p></div>`
    : "";
  const clubRows = __saClubs.length
    ? __saClubs
        .map((c) => {
          const cnt = __saCounts[c.id] || 0;
          const isExp = c.expiresAt && c.expiresAt < today;
          const isSusp = c.status === "suspended";
          const badge = isSusp
            ? `<span class="pill warn">${T("Ditangguhkan", "Suspended")}</span>`
            : isExp
              ? `<span class="pill warn">${T("Kedaluwarsa", "Expired")} (${esc(c.expiresAt)})</span>`
              : `<span class="pill ok" style="white-space:nowrap">${T("Aktif s/d", "Active until")} ${esc(c.expiresAt || "∞")}</span>`;
          const waTagih = `Halo ${c.headCoach || "Sabeum"}, mengingatkan masa aktif langganan aplikasi *Dojang HQ* untuk *${c.name}* (${c.plan || "Basic"}) berakhir pada *${c.expiresAt || "-"}*. Perpanjang mudah (QRIS / Virtual Account / e-wallet / transfer) lewat tautan ini: ${location.origin}/?bayar=1&club=${c.id}\n\nAgar akses admin & portal orang tua tetap aktif. Terima kasih! 🙏`;
          return `<div class="row" style="flex-wrap:wrap;gap:12px"><div style="display:flex;align-items:center;gap:12px;flex:1 1 280px">${c.logo ? `<img src="${esc(safeImg(c.logo))}" style="width:46px;height:46px;border-radius:50%;object-fit:contain;border:1px solid var(--ln);background:#fff;padding:3px;flex:none">` : ""}<div style="min-width:0"><b>${c.logo ? "" : "🥋 "}${esc(c.name || c.id)}</b> <span class="pill">${esc(c.plan || "Basic")}</span> ${badge}<br><span class="mu" style="font-size:13px">${T("User", "User")}: <code>${esc(c.adminUser || c.id)}</code> · ${T("Pelatih", "Coach")}: ${esc(c.headCoach || "-")} · <b>${cnt} ${T("murid aktif", "active students")}</b></span></div></div><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn" style="padding:7px 12px;font-size:13px" data-a="enterClub" data-id="${esc(c.id)}">🚪 ${T("Masuk ke Dojang", "Open Dojang")}</button><button class="btn ghost" style="padding:7px 11px;font-size:13px" data-a="extendClub" data-id="${esc(c.id)}" data-days="30">${T("+1 Bln", "+1 Mo")}</button><button class="btn ghost" style="padding:7px 11px;font-size:13px" data-a="extendClub" data-id="${esc(c.id)}" data-days="365">${T("+1 Thn", "+1 Yr")}</button>${c.ownerWa ? `<a class="btn ghost" style="padding:7px 11px;font-size:13px" target="_blank" rel="noopener" href="https://wa.me/${wan(c.ownerWa)}?text=${encodeURIComponent(waTagih)}">📲 ${T("Tagih WA", "Remind via WA")}</a>` : ""}<button class="btn ghost" style="padding:7px 11px;font-size:13px" data-a="editClub" data-id="${esc(c.id)}">${T("Ubah", "Edit")}</button><button class="btn ghost dn" style="padding:7px 11px;font-size:13px" data-a="delClub" data-id="${esc(c.id)}">${cfDelClub === c.id ? T("Yakin hapus?", "Confirm?") : T("Hapus", "Delete")}</button></div></div>`;
        })
        .join("")
    : `<p class="mu">${T("Belum ada dojang klien terdaftar. Klik tombol + Tambah Dojang Klien di atas untuk membuat akun dojang pertama.", "No client dojangs registered yet. Click + Add Client Dojang above to create your first dojang account.")}</p>`;
  return `${langBarHtml()}<div class="hero" style="background:linear-gradient(105deg,#0E1430 0 65%,#1D3FA6 65% 100%)"><div class="hl"><div><span>👑 SaaS Control Center · Dojang HQ</span><h1>Panel Super Admin</h1><p>${T("Kelola seluruh dojang klien, akun Username + PIN, masa aktif langganan & update aplikasi terpusat.", "Manage all client dojangs, Username + PIN credentials, subscription expiry & centralized app updates.")}</p></div></div><div class="hr"><span>${T("Total Klien", "Total Clients")}</span><b>${__saClubs.length} Dojang</b><small>${totActiveClubs} ${T("aktif", "active")} · ${totStudents} ${T("total murid", "total students")}</small></div></div><div class="kpis"><div class="kpi"><strong>${__saClubs.length}</strong>${T("Total Dojang Klien", "Total Client Dojangs")}</div><div class="kpi"><strong>${totActiveClubs}</strong>${T("Langganan Aktif", "Active Subscriptions")}</div><div class="kpi"><strong>${totStudents}</strong>${T("Total Murid Platform", "Total Platform Students")}</div></div><div class="top"><h2>🏢 ${T("Daftar Dojang Klien", "Client Dojangs List")}</h2><button class="btn" data-a="newClub">+ ${T("Tambah Dojang Klien", "Add Client Dojang")}</button></div>${formHtml}<div class="sec">${clubRows}</div>${healthHtml()}`;
};
// Kesehatan sistem (Super Admin): pengaturan Cloudflare yang kurang / salah, dari /api/health (tanpa nilai rahasia)
const healthState = { at: 0, busy: false, data: null, err: "" };
function healthLoad() {
  if (healthState.busy) return;
  healthState.busy = true;
  healthState.at = Date.now();
  fetch("/api/health", { headers: __hdr(), cache: "no-store" })
    .then((r) => r.json())
    .then((d) => {
      healthState.data = d;
      healthState.err = d && d.checks ? "" : T("Tidak bisa membaca pemeriksaan.", "Could not read the checks.");
    })
    .catch(() => {
      healthState.err = T("Server tidak bisa dihubungi.", "Server unreachable.");
    })
    .finally(() => {
      healthState.busy = false;
      if (cur === "sa") drawKeep();
    });
}
function healthHtml() {
  if (!healthState.at || Date.now() - healthState.at > 10 * 60e3) setTimeout(healthLoad, 0);
  const d = healthState.data,
    checks = (d && d.checks) || [];
  const bad = checks.filter((c) => !c.ok && c.wajib).length;
  const rows = checks
    .map(
      (c) =>
        `<div class="row"><span>${c.ok ? "✅" : c.wajib ? "❌" : "⚠️"} <b>${esc(c.id)}</b> <span class="mu">${esc(c.pesan)}</span></span></div>`,
    )
    .join("");
  return `<div class="sec" id="healthCard"><div class="top" style="margin:0 0 8px"><h2 style="margin:0">🩺 ${T("Kesehatan sistem", "System health")}${checks.length ? (bad ? ` <span class="pill warn">${bad} ${T("perlu diperbaiki", "need fixing")}</span>` : ` <span class="pill ok">${T("Siap", "Ready")}</span>`) : ""}</h2><button class="btn ghost" data-a="healthReload" ${healthState.busy ? "disabled" : ""}>${healthState.busy ? "⏳" : "↻"} ${T("Periksa lagi", "Check again")}</button></div>${healthState.err ? `<p style="color:var(--rd)">${esc(healthState.err)}</p>` : ""}${rows || (healthState.err ? "" : `<p class="mu">${T("Memeriksa...", "Checking...")}</p>`)}<p class="mu" style="margin:10px 0 0;font-size:13px">${T("Untuk pemantau uptime (mis. UptimeRobot), pantau alamat /api/health: balasan 200 berarti aplikasi & database jalan.", "For uptime monitors (e.g. UptimeRobot), watch /api/health: a 200 reply means the app & database are up.")}</p></div>`;
}
// Simpan ke data klub. Penolakan izin / batas (401, 402, 403, 429) sudah diberi tahu oleh __send; galat lain ditampilkan di sini.
async function saSave(job) {
  try {
    await job();
    return true;
  } catch (e) {
    if (!e.status) toast(T("Gagal menyimpan: ", "Failed to save: ") + (e.message || e));
    return false;
  }
}
const clubRef = (id) => db.collection("clubs").doc(id);
const SA_ACT = {
  healthReload: healthLoad,
  newClub() {
    edClub = { isEdit: false };
    pendingClubLogo = "";
    cfDelClub = null;
    if (!billSt.data) billLoad();
    draw();
  },
  editClub(b) {
    const c = __saClubs.find((x) => x.id === b.dataset.id);
    if (!c) return;
    edClub = { ...c, isEdit: true };
    pendingClubLogo = c.logo || "";
    if (!billSt.data) billLoad();
    draw();
    window.scrollTo({ top: 0, behavior: "smooth" });
  },
  cancelClub() {
    edClub = null;
    pendingClubLogo = "";
    draw();
  },
  clearClubLogo() {
    pendingClubLogo = "";
    drawKeep();
  },
  async saveClub(b) {
    const v = (id) => (document.getElementById(id)?.value || "").trim(),
      edit = edClub && edClub.isEdit,
      nm = v("sc_name"),
      cid = edit ? edClub.id : v("sc_id") || nm ? slug(v("sc_id") || nm) : "",
      user = v("sc_user").toLowerCase() || cid,
      pin = v("sc_pin");
    if (!nm || !cid || (!pin && !edit))
      return toast(T("Nama dojang, Slug ID, dan PIN wajib diisi", "Dojang name, Slug ID, and PIN are required"));
    if (pin && pin.length < 6)
      return toast(T("PIN admin minimal 6 karakter (disarankan 8+, campuran huruf dan angka)", "Admin PIN must be at least 6 characters (8+ with letters and numbers recommended)"));
    // ID yang sudah dipakai tidak boleh ditimpa: nama, PIN, dan masa aktif klub lama akan hilang
    if (!edit && __saClubs.some((c) => c.id === cid))
      return toast(T("ID " + cid + " sudah dipakai dojang lain. Pakai ID lain.", "ID " + cid + " is already used by another dojang. Choose another."));
    const dup = __saClubs.find((c) => c.id !== cid && String(c.adminUser || c.id).trim().toLowerCase() === user);
    if (dup)
      return toast(T("Username " + user + " sudah dipakai ", "Username " + user + " is already used by ") + (dup.name || dup.id));
    const data = {
      name: nm,
      adminUser: user,
      ...(pin ? { adminPin: pin } : {}),
      headCoach: v("sc_hc") || "Kepala Pelatih",
      ownerWa: v("sc_wa"),
      plan: v("sc_plan") || "Basic",
      expiresAt: v("sc_exp"),
      status: v("sc_status") || "active",
      logo: pendingClubLogo,
      updatedAt: new Date().toISOString(),
    };
    b.disabled = true;
    const ok = await saSave(() => (edit ? clubRef(cid).update(data) : clubRef(cid).set(data)));
    if (!ok) return (b.disabled = false);
    edClub = null;
    pendingClubLogo = "";
    draw();
    toast(T("✓ Dojang klien tersimpan!", "✓ Client dojang saved!"));
  },
  async extendClub(b) {
    const c = __saClubs.find((x) => x.id === b.dataset.id);
    if (!c) return;
    const days = +b.dataset.days || 30,
      expiresAt = addDays(c.expiresAt && c.expiresAt > ymd() ? c.expiresAt : ymd(), days);
    b.disabled = true;
    // hanya masa aktif: klub yang ditangguhkan tetap ditangguhkan, sama seperti saat pembayaran dikonfirmasi
    if (await saSave(() => clubRef(c.id).update({ expiresAt })))
      toast(T("✓ Aktif sampai ", "✓ Active until ") + expiresAt + (c.status === "suspended" ? billSuspNote({ suspended: true }) : ""));
    b.disabled = false;
  },
  async delClub(b) {
    const id = b.dataset.id;
    if (cfDelClub !== id) {
      cfDelClub = id;
      return drawKeep();
    }
    cfDelClub = null;
    if (edClub && edClub.id === id) edClub = null;
    if (await saSave(() => clubRef(id).delete())) toast(T("Dojang klien dihapus", "Client dojang deleted"));
    drawKeep();
  },
  async ghRun() {
    const tok = document.getElementById("ghTok").value.trim(),
      raw = document.getElementById("ghPkg").value.trim(),
      title = document.getElementById("ghTitle").value.trim() || "Update Dojang HQ SaaS (" + ymd() + ")",
      resBox = document.getElementById("ghRes");
    if (!tok || !raw)
      return toast(T("Isi Token GitHub & kode HTML update dulu", "Enter GitHub Token & update HTML code first"));
    const clean = raw
      .replace(new RegExp("^" + BT3 + "[a-zA-Z0-9_-]*\\s*\\n?", "i"), "")
      .replace(new RegExp("\\n?\\s*" + BT3 + "$"), "")
      .trim();
    if (!/^<(!doctype\s+html|html[\s>])/i.test(clean))
      return toast(T("Kode harus berupa HTML lengkap (diawali <!DOCTYPE html>)", "The code must be full HTML (starting with <!DOCTYPE html>)"));
    // cegah salinan lama menimpa versi yang sedang jalan
    const vNew = +((clean.match(/id="appVer"[^>]*>v(\d+)</) || [])[1] || 0),
      vCur = +((document.getElementById("appVer")?.textContent || "").replace(/\D/g, "") || 0);
    if (
      vCur &&
      vNew < vCur &&
      !confirm(
        T(
          "Kode yang ditempel " + (vNew ? "versi v" + vNew : "tidak punya nomor versi") + ", lebih lama dari versi yang sedang jalan (v" + vCur + "). Perubahan terbaru bisa hilang. Tetap kirim sebagai PR?",
          "The pasted code is " + (vNew ? "version v" + vNew : "unversioned") + ", older than the running version (v" + vCur + "). Recent changes may be lost. Send as a PR anyway?",
        ),
      )
    )
      return;
    resBox.innerHTML = `<span class="pill">${T("Membuat Pull Request di GitHub...", "Creating a Pull Request on GitHub...")}</span>`;
    try {
      const r = await fetch("/api/deploy", {
        method: "POST",
        headers: __hdr({ "content-type": "application/json" }),
        body: JSON.stringify({ token: tok, title, files: [{ path: "index.html", content: clean }] }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "HTTP " + r.status);
      resBox.innerHTML = `<div class="note">✓ ${T("Pull Request dibuat. Periksa perubahannya di GitHub, lalu merge supaya semua klien mendapat update.", "Pull Request created. Review it on GitHub, then merge so all clients get the update.")}${d.prUrl ? ` <a href="${esc(d.prUrl)}" target="_blank" rel="noopener">${T("Buka PR", "Open PR")} ↗</a>` : ""}</div>`;
      toast(T("✓ Pull Request dibuat", "✓ Pull Request created"));
    } catch (err) {
      resBox.innerHTML = `<span class="pill warn">Error: ${esc(err.message)}</span>`;
    }
  },
};
document.addEventListener(
  "click",
  (e) => {
    const b = e.target.closest && e.target.closest("[data-a]"),
      fn = b && Object.hasOwn(SA_ACT, b.dataset.a) && SA_ACT[b.dataset.a];
    if (!fn || __role !== "superadmin" || __club) return;
    e.stopImmediatePropagation();
    fn(b);
  },
  true,
);
// Baca file gambar, kecilkan sampai sisi terpanjang max px, lalu kirim kanvasnya ke done
function readImage(file, max, done, bg) {
  const fr = new FileReader(),
    im = new Image(),
    bad = () => toast(T("Gambar tidak bisa dibaca", "Cannot read image"));
  im.onerror = fr.onerror = bad;
  im.onload = () => {
    const k = Math.min(1, max / Math.max(im.width, im.height)),
      cv = document.createElement("canvas"),
      cx = cv.getContext("2d");
    cv.width = Math.max(1, Math.round(im.width * k));
    cv.height = Math.max(1, Math.round(im.height * k));
    if (bg) {
      cx.fillStyle = bg;
      cx.fillRect(0, 0, cv.width, cv.height);
    }
    cx.drawImage(im, 0, 0, cv.width, cv.height);
    done(cv);
  };
  fr.onload = () => (im.src = fr.result);
  fr.readAsDataURL(file);
}
document.addEventListener("change", (e) => {
  const t = e.target,
    f = t && t.files && t.files[0];
  if (!f) return;
  if (t.id === "scLogoInp")
    readImage(f, 240, (cv) => {
      pendingClubLogo = cv.toDataURL("image/png");
      drawKeep();
    });
  else if (t.id === "bl_qris")
    readImage(
      f,
      700,
      (cv) => {
        let u = cv.toDataURL("image/png");
        if (u.length > 580000) u = cv.toDataURL("image/jpeg", 0.9);
        if (u.length > 580000) return toast(T("Gambar terlalu besar", "Image too large"));
        billCollect();
        billSt.draft.qrisImage = u;
        draw();
      },
      "#fff",
    );
});
V.upd = function () {
  if (__role !== "superadmin" || __club) return V.dash();
  return `${langBarHtml()}<div class="top"><div><h1>🚀 ${T("Update Aplikasi SaaS (Terpusat)", "Centralized SaaS App Update")}</h1><span class="mu">${T("Sekali update ke main, seluruh dojang klien otomatis mendapat versi terbaru.", "Once updated to main, all client dojangs automatically receive the latest version.")}</span></div></div><div class="sec"><div class="f" style="margin-bottom:10px"><div><label>GitHub Personal Access Token</label><input id="ghTok" type="password" placeholder="github_pat_..." value="" autocomplete="off"><span class="mu" style="font-size:12px">${T("Token tidak disimpan di perangkat. Pakai token khusus repo ini dengan masa berlaku pendek.", "The token is not stored on this device. Use a token limited to this repo with a short expiry.")}</span></div><div><label>${T("Judul Commit (opsional)", "Commit Title (optional)")}</label><input id="ghTitle" type="text"></div></div><label>${T("Tempel Kode HTML Update", "Paste Update HTML Code")}</label><textarea id="ghPkg" rows="8" placeholder="<!DOCTYPE html>..."></textarea><div id="ghRes" style="margin-top:10px"></div><p style="margin-top:12px"><button class="btn" data-a="ghRun" data-mode="pr">🔀 ${T("Kirim sebagai Pull Request (cek dulu sebelum merge)", "Send as Pull Request (review before merging)")}</button></p><p class="mu" style="margin:6px 0 0;font-size:12.5px">${T("Update tidak lagi langsung menimpa main: kode yang ditempel bisa berasal dari salinan lama dan menghapus perubahan terbaru. Periksa PR-nya di GitHub, lalu merge.", "Updates no longer overwrite main directly: pasted code may come from an older copy and erase recent changes. Review the PR on GitHub, then merge.")}</p></div>`;
};
V.lgn = function () {
  const cid = (__club && __club.id) || CLUB_ID;
  setTimeout(() => {
    const m = document.getElementById("payMount");
    if (m) payUi(m, cid);
  }, 0);
  return `${langBarHtml()}<div class="top"><div><h1>💳 ${T("Langganan & Pembayaran", "Subscription & Payment")}</h1><span class="mu">${T("Perpanjang langganan Dojang HQ dengan QRIS, Virtual Account, e-wallet, atau transfer.", "Renew your Dojang HQ subscription with QRIS, Virtual Account, e-wallet or bank transfer.")}</span></div></div><div id="payMount"></div>`;
};
let billSt = {
  data: null,
  draft: null,
  busy: false,
  cf: "",
  rec: { club: "", months: 1, amount: "", note: "" },
  err: "",
};
async function billLoad() {
  if (billSt.loading) return;
  billSt.loading = true;
  try {
    const r = await fetch("/api/billing?list=1", { cache: "no-store", headers: __hdr() });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "HTTP " + r.status);
    billSt.data = d;
    billSt.err = "";
    if (!billSt.draft) billSt.draft = JSON.parse(JSON.stringify(d.settings));
  } catch (e) {
    billSt.err = e.message;
  }
  billSt.loading = false;
  billSt.at = Date.now();
  if (cur === "pay") billCollect(); // isian yang belum disimpan tidak hilang saat daftar tagihan dimuat ulang
  if (cur === "pay" || (cur === "sa" && edClub)) drawKeep();
}
async function billPost(b) {
  const r = await fetch("/api/billing", {
    method: "POST",
    headers: __hdr({ "content-type": "application/json" }),
    body: JSON.stringify(b),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "HTTP " + r.status);
  return d;
}
function billCollect() {
  const D = billSt.draft;
  if (!D || !document.getElementById("bl_wa")) return;
  D.plans = [...document.querySelectorAll("[data-plrow]")].map((r) => ({
    id: r.dataset.plid || "",
    name: r.querySelector("[data-f=name]").value,
    price: Number(r.querySelector("[data-f=price]").value) || 0,
    note: r.querySelector("[data-f=note]").value,
    maxStudents: Number(r.querySelector("[data-f=maxs]").value) || 0,
    maxUnits: Number(r.querySelector("[data-f=maxu]").value) || 0,
    ai: !!r.querySelector("[data-f=ai]").checked,
  }));
  D.discounts = {
    "3": +document.getElementById("bl_d3").value || 0,
    "6": +document.getElementById("bl_d6").value || 0,
    "12": +document.getElementById("bl_d12").value || 0,
  };
  D.bank = {
    bank: document.getElementById("bl_bank").value,
    number: document.getElementById("bl_no").value,
    holder: document.getElementById("bl_an").value,
  };
  D.contactWa = document.getElementById("bl_wa").value;
  billSt.rec = {
    club: document.getElementById("bl_rc").value,
    months: document.getElementById("bl_rm").value,
    amount: document.getElementById("bl_ra").value,
    note: document.getElementById("bl_rn").value,
  };
}
// klub yang ditangguhkan tetap ditangguhkan setelah bayar: Super Admin mengaktifkannya sendiri di daftar klien
const billSuspNote = (r) =>
  r && r.suspended
    ? T(". Klub masih DITANGGUHKAN: aktifkan di menu Kelola Dojang Klien bila sudah boleh dipakai.", ". Club is still SUSPENDED: re-enable it under Clients if it may be used again.")
    : "";
V.pay = function () {
  if (__role !== "superadmin" || __club) return V.dash();
  if (Date.now() - (billSt.at || 0) > 4000) billLoad();
  const d = billSt.data,
    D = billSt.draft;
  if (!d || !D)
    return `${langBarHtml()}<div class="top"><div><h1>💰 ${T("Pembayaran Klien", "Client Payments")}</h1></div></div><div class="sec"><p class="mu">${billSt.err ? esc(billSt.err) : T("Memuat…", "Loading…")}</p></div>`;
  const stPill = (s) =>
    s === "paid"
      ? `<span class="pill ok">${T("Lunas", "Paid")}</span>`
      : s === "pending"
        ? `<span class="pill leave">${T("Menunggu", "Pending")}</span>`
        : `<span class="pill warn">${s === "expired" ? T("Kedaluwarsa", "Expired") : T("Ditolak", "Rejected")}</span>`;
  const cname = (id) => {
    const c = __saClubs.find((x) => x.id === id);
    return c ? c.name || c.id : id;
  };
  const inv =
    d.invoices
      .map(
        (i) =>
          `<div class="row" style="flex-wrap:wrap;gap:10px;align-items:center"><div style="flex:1 1 240px"><b>${esc(cname(i.clubId))}</b> ${stPill(i.status)} ${i.claimed && i.status === "pending" ? `<span class="pill warn">${T("Klien bilang sudah transfer", "Client says paid")}</span>` : ""}<br><span class="mu" style="font-size:13px">${esc(i.planName || i.plan || "")} · ${esc(i.months)} ${T("bln", "mo")} · <b>${rp(i.total || i.amount)}</b> · ${i.recorded ? T("Dicatat", "Recorded") : T("Transfer manual", "Manual")} · ${esc(new Date((i.createdAt || 0) + 7 * 3600e3).toISOString().slice(0, 16).replace("T", " "))}${i.payer ? " · " + esc(i.payer) : ""}${i.claimNote ? " · “" + esc(i.claimNote) + "”" : ""}</span></div>${i.status === "pending" && i.method === "manual" ? `<div style="display:flex;gap:6px"><button class="btn" style="padding:7px 12px;font-size:13px" data-bill="confirm" data-id="${esc(i.id)}">${billSt.cf === "c:" + i.id ? T("Yakin sudah masuk?", "Sure it arrived?") : "✅ " + T("Konfirmasi", "Confirm")}</button><button class="btn ghost dn" style="padding:7px 12px;font-size:13px" data-bill="reject" data-id="${esc(i.id)}">${billSt.cf === "r:" + i.id ? T("Yakin tolak?", "Sure, reject?") : T("Tolak", "Reject")}</button></div>` : ""}</div>`,
      )
      .join("") || `<p class="mu">${T("Belum ada tagihan.", "No invoices yet.")}</p>`;
  const planRows = D.plans
    .map(
      (p, i) =>
        `<div class="row" data-plrow data-plid="${esc(p.id || "")}" style="flex-wrap:wrap;gap:8px"><input data-f="name" type="text" placeholder="${T("Nama paket", "Plan name")}" value="${esc(p.name || "")}" style="flex:1 1 120px"><input data-f="price" type="number" min="0" step="1000" placeholder="${T("Harga/bulan (Rp)", "Price/month (Rp)")}" value="${p.price || ""}" style="flex:1 1 130px"><input data-f="note" type="text" placeholder="${T("Keterangan (mis. s/d 100 murid)", "Note (e.g. up to 100 students)")}" value="${esc(p.note || "")}" style="flex:2 1 180px"><input data-f="maxs" type="number" min="0" aria-label="${T("Maks murid aktif (0 = tanpa batas)", "Max active students (0 = unlimited)")}" placeholder="${T("Maks murid (0=∞)", "Max students (0=∞)")}" value="${p.maxStudents || 0}" style="flex:1 1 110px"><input data-f="maxu" type="number" min="0" aria-label="${T("Maks unit (0 = tanpa batas)", "Max units (0 = unlimited)")}" placeholder="${T("Maks unit (0=∞)", "Max units (0=∞)")}" value="${p.maxUnits || 0}" style="flex:1 1 100px"><label style="display:flex;align-items:center;gap:5px;flex:0 0 auto"><input data-f="ai" type="checkbox" ${p.ai ? "checked" : ""} style="width:auto"> 🎥 AI</label><button class="btn ghost dn" data-bill="delplan" data-i="${i}" aria-label="${T("Hapus paket", "Remove plan")}">✕</button></div>`,
    )
    .join("");
  const pending = d.invoices.filter((i) => i.status === "pending" && i.method === "manual" && i.claimed).length;
  return `${langBarHtml()}<div class="top"><div><h1>💰 ${T("Pembayaran Klien", "Client Payments")}</h1><span class="mu">${T("Atur paket & harga, cara bayar, dan konfirmasi pembayaran dari dojang klien.", "Set plans & prices, payment methods, and confirm client payments.")}</span></div></div>
  ${billSt.err ? `<div class="sec" style="color:var(--rd);font-weight:600">${esc(billSt.err)}</div>` : ""}
  <div class="sec"><h2>📦 ${T("Paket & harga", "Plans & pricing")}</h2>${planRows || `<p class="mu">${T("Belum ada paket. Klien baru bisa membayar setelah minimal satu paket diisi.", "No plans yet. Clients can pay once at least one plan is added.")}</p>`}
    <div style="margin:8px 0"><button class="btn ghost" data-bill="addplan">+ ${T("Tambah paket", "Add plan")}</button></div>
    <label style="margin-top:10px">${T("Diskon durasi (%)", "Duration discount (%)")}</label><div class="row" style="gap:8px;flex-wrap:wrap"><span>3 ${T("bln", "mo")}</span><input id="bl_d3" type="number" min="0" max="90" value="${D.discounts["3"] || 0}" style="width:80px"><span>6 ${T("bln", "mo")}</span><input id="bl_d6" type="number" min="0" max="90" value="${D.discounts["6"] || 0}" style="width:80px"><span>12 ${T("bln", "mo")}</span><input id="bl_d12" type="number" min="0" max="90" value="${D.discounts["12"] || 0}" style="width:80px"></div></div>
  <div class="sec"><h2>🏦 ${T("Rekening & QRIS untuk pembayaran", "Account & QRIS for payments")}</h2><p class="mu" style="margin:0 0 8px;font-size:13.5px">${T("Wajib diisi agar klien bisa membayar. Tiap tagihan diberi 3 angka unik (mis. Rp 450.123) supaya mudah dicocokkan di mutasi rekening, lalu Anda menekan Konfirmasi.", "Required for clients to pay. Each invoice gets 3 unique digits (e.g. Rp 450,123) to ease matching in your statement; then you press Confirm.")}</p>
    <div class="f"><div><label>${T("Bank", "Bank")}</label><input id="bl_bank" type="text" placeholder="BCA" value="${esc(D.bank.bank)}"></div><div><label>${T("No. rekening", "Account no.")}</label><input id="bl_no" type="text" inputmode="numeric" value="${esc(D.bank.number)}"></div><div><label>${T("Atas nama", "Account holder")}</label><input id="bl_an" type="text" value="${esc(D.bank.holder)}"></div><div><label>${T("WhatsApp penerima bukti (628…)", "WhatsApp for proofs (628…)")}</label><input id="bl_wa" type="text" inputmode="numeric" placeholder="62812…" value="${esc(D.contactWa)}"></div></div>
    <div style="margin-top:10px"><label>${T("Gambar QRIS (opsional)", "QRIS image (optional)")}</label><input type="file" id="bl_qris" accept="image/png,image/jpeg,image/webp">${D.qrisImage ? `<div style="margin-top:8px"><img src="${esc(safeImg(D.qrisImage))}" alt="QRIS" style="max-width:160px;border:1px solid var(--ln);border-radius:8px;background:#fff"> <button class="btn ghost dn" data-bill="delqris">${T("Hapus", "Remove")}</button></div>` : ""}</div></div>
  <div class="sec"><button class="btn" data-bill="save" ${billSt.busy ? "disabled" : ""}>💾 ${T("Simpan pengaturan pembayaran", "Save payment settings")}</button></div>
  <div class="sec"><h2>🧾 ${T("Tagihan", "Invoices")} ${pending ? `<span class="pill warn">${pending} ${T("perlu dicek", "to review")}</span>` : ""}</h2>${inv}</div>
  <div class="sec"><h2>✍️ ${T("Catat pembayaran di luar sistem", "Record an offline payment")}</h2><div class="f"><div><label>${T("Dojang", "Dojang")}</label><select id="bl_rc"><option value="">—</option>${__saClubs.map((c) => `<option value="${esc(c.id)}" ${billSt.rec.club === c.id ? "selected" : ""}>${esc(c.name || c.id)}</option>`).join("")}</select></div><div><label>${T("Perpanjang (bulan)", "Extend (months)")}</label><input id="bl_rm" type="number" min="1" max="36" value="${esc(billSt.rec.months)}"></div><div><label>${T("Nominal diterima (Rp)", "Amount received (Rp)")}</label><input id="bl_ra" type="number" min="0" step="1000" value="${esc(billSt.rec.amount)}"></div><div><label>${T("Catatan", "Note")}</label><input id="bl_rn" type="text" placeholder="tunai" value="${esc(billSt.rec.note)}"></div></div><div style="margin-top:10px"><button class="btn" data-bill="record" ${billSt.busy ? "disabled" : ""}>${T("Catat & perpanjang", "Record & extend")}</button></div></div>`;
};
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-bill]");
  if (!b || __role !== "superadmin") return;
  const a = b.dataset.bill,
    id = b.dataset.id;
  if (a === "copy") {
    try {
      await navigator.clipboard.writeText(b.dataset.t);
      toast(T("Disalin", "Copied"));
    } catch (x) {
      toast(b.dataset.t);
    }
    return;
  }
  // satu aksi pada satu waktu: klik ganda di "Catat & perpanjang" dulu memperpanjang klub dua kali
  if (billSt.busy) return;
  billCollect();
  const D = billSt.draft;
  if (a === "addplan" || a === "delplan" || a === "delqris") {
    if (a === "addplan") D.plans.push({ id: "", name: "", price: 0, note: "", maxStudents: 0, maxUnits: 0, ai: false });
    else if (a === "delplan") D.plans.splice(+b.dataset.i, 1);
    else D.qrisImage = "";
    return draw();
  }
  if (a === "confirm" || a === "reject") {
    const k = (a === "confirm" ? "c:" : "r:") + id;
    if (billSt.cf !== k) {
      billSt.cf = k;
      return draw();
    }
    billSt.cf = "";
  }
  if (a === "record" && !billSt.rec.club) return toast(T("Pilih dojang dulu", "Pick a dojang first"));
  billSt.busy = true;
  draw();
  try {
    if (a === "save") {
      const r = await billPost({ action: "settings", settings: D });
      billSt.draft = JSON.parse(JSON.stringify(r.settings));
      toast(T("✓ Pengaturan pembayaran tersimpan", "✓ Payment settings saved"));
    } else if (a === "confirm") {
      const r = await billPost({ action: "confirm", invoice: id });
      toast(T("✓ Lunas. Aktif sampai ", "✓ Paid. Active until ") + (r.expiresAt || "") + billSuspNote(r));
    } else if (a === "reject") {
      await billPost({ action: "reject", invoice: id });
      toast(T("Tagihan ditolak", "Invoice rejected"));
    } else if (a === "record") {
      const { club, months, amount, note } = billSt.rec;
      const r = await billPost({ action: "record", club, months: +months, amount, note });
      billSt.rec = { club: "", months: 1, amount: "", note: "" };
      toast(T("✓ Tercatat. Aktif sampai ", "✓ Recorded. Active until ") + (r.expiresAt || "") + billSuspNote(r));
    }
  } catch (err) {
    toast((err && err.message) || String(err));
  }
  billSt.busy = false;
  if (cur === "pay") draw();
  await billLoad();
  if (a === "confirm" || a === "record") __pullQ().catch(() => {}); // masa aktif baru ikut tampil di daftar klien
});
