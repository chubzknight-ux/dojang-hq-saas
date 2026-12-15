// Dojang HQ — Aplikasi admin klub, pelatih (login), dan Super Admin. Dimuat setelah app-core.js.
// Satu file supaya urutan eksekusi saat halaman dimuat sama persis dengan versi satu file sebelumnya.
let __pin = localStorage.getItem("dojang_pin") || "";
let __tok = localStorage.getItem("dojang_token") || "";
// Token GitHub dari versi lama pernah disimpan di perangkat: hapus (sekarang hanya diketik saat dipakai)
try { localStorage.removeItem("dojang_gh_tok"); } catch (e) {}
let __atok = localStorage.getItem("dojang_atok") || "";
let __user = localStorage.getItem("dojang_user") || "";
let __targetClub = localStorage.getItem("dojang_target_club") || "";
let __role = "",
  __club = null,
  __saClubs = [],
  __saCounts = {};
let edClub = null,
  pendingClubLogo = "",
  cfDelClub = null;
// chatbot Tanya Dojang (js/tanya.js): pakai login yang sedang aktif; di layar masuk hanya panduan cara pakai
// scope: siapa & klub mana, supaya riwayat chat tidak terbawa saat ganti akun atau Super Admin pindah klub
const __tokUser = (t) => {
  try {
    const b = String(t || "").split(".")[0].replace(/-/g, "+").replace(/_/g, "/");
    return String(JSON.parse(decodeURIComponent(escape(atob(b)))).u || "");
  } catch (e) {
    return "";
  }
};
window.__chatCtx = () => {
  const g = document.getElementById("pinGate");
  if (g && g.style.display === "flex") return { role: "tamu", headers: {} };
  if (ROLE === "pelatih" && __tok)
    return { role: "pelatih", headers: { "X-Dojang-Token": __tok }, scope: CLUB_ID + ":" + __tokUser(__tok) };
  if (__atok || __pin) {
    const sa = __role === "superadmin" && !__club;
    return {
      role: sa ? "superadmin" : "admin",
      headers: __hdr(),
      scope: (sa ? "" : (__club && __club.id) || __targetClub || CLUB_ID) + ":" + __user,
    };
  }
  return { role: "tamu", headers: {} };
};
const __hdr = (extra = {}) => ({
  ...(__atok ? { "X-Dojang-Admin-Token": __atok } : { "X-Dojang-User": __user, "X-Dojang-Pin": __pin }),
  ...(__targetClub ? { "X-Target-Club": __targetClub } : {}),
  ...extra,
});
// Tukar username+PIN dengan token. Setelah itu PIN tidak disimpan di perangkat dan tidak dikirim lagi.
async function __adminLogin() {
  const u = __user,
    p = __pin;
  __pin = "";
  localStorage.removeItem("dojang_pin");
  let r,
    d = {};
  try {
    r = await fetch("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ user: u, pin: p }),
    });
    d = await r.json().catch(() => ({}));
  } catch (e) {
    throw e;
  }
  window.__payClub = d.payClub || "";
  // klub tidak aktif tapi PIN benar: token khusus halaman bayar (disimpan hanya selama tab ini terbuka)
  try { if (d.payToken) sessionStorage.setItem("dojang_paytok", d.payToken); else sessionStorage.removeItem("dojang_paytok"); } catch (e) {}
  if (!r.ok || !d.token) {
    gateErr = d.error || T("Gagal masuk.", "Sign-in failed.");
    showPin(true);
    return false;
  }
  __atok = d.token;
  localStorage.setItem("dojang_atok", d.token);
  window.__etagA = "";
  return true;
}
let __cache = {},
  __subs = [],
  __rawStudents = [];
// ID dokumen baru acak dari generator kriptografi. ID murid ikut menjadi tautan Portal Orang Tua, jadi harus sulit ditebak.
const __rid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => "abcdefghijkmnopqrstuvwxyz23456789"[b % 33]).join("");
const __snap = (n) => {
  const rows = Array.isArray(__cache[n]) ? __cache[n] : [];
  return {
    docs: rows.map((r) => ({
      id: r.id,
      data: () => {
        const { id, ...d } = r;
        return d;
      },
    })),
    size: rows.length,
    empty: !rows.length,
  };
};
if (params.has("daftar")) {
  __pin = "";
  __user = "";
  __tok = "";
  __atok = "";
  __targetClub = "";
  ROLE = "owner";
}
let gateMode =
  ROLE === "pelatih" ? "coach" : params.has("daftar") ? "register" : localStorage.getItem("dojang_gate") || "admin";
function syncPinTexts() {
  const co = gateMode === "coach",
    rg = gateMode === "register",
    ad = !co && !rg,
    g = (id) => document.getElementById(id);
  const sub = g("pinSub"),
    inp = g("pinInp"),
    usr = g("usrInp"),
    club = g("clubInp"),
    nm = g("regName"),
    err = g("pinErr"),
    btn = g("pinBtn"),
    rt = g("regToggle");
  if (sub)
    sub.textContent = rg
      ? T("Daftar akun pelatih baru", "Register a new coach account")
      : co
        ? T("Masuk Pelatih", "Coach Sign In")
        : T("Masuk Kepala Pelatih / Admin", "Head Coach / Admin Sign In");
  if (club) {
    club.style.display = co || rg ? "block" : "none";
    club.placeholder = T("Kode dojang (tanya pelatih utama)", "Dojang code (ask the head coach)");
    if (!club.value && CLUB_ID) club.value = CLUB_ID;
  }
  if (nm) {
    nm.style.display = rg ? "block" : "none";
    nm.placeholder = T("Nama lengkap (mis. Sabeum Andi)", "Full name (e.g. Coach Andi)");
  }
  if (usr) {
    usr.style.display = "block";
    usr.placeholder = T("Nama pengguna", "Username");
  }
  if (inp) {
    inp.placeholder = ad
      ? T("PIN / kata sandi admin...", "Admin PIN / passphrase...")
      : T("Kata sandi...", "Password...");
    inp.setAttribute("inputmode", "text");
    inp.style.letterSpacing = "0";
  }
  if (err) {
    err.textContent =
      gateErr ||
      (ad ? T("Username atau PIN salah.", "Wrong username or PIN.") : T("Data masuk salah.", "Wrong sign-in details."));
    if (window.__payClub && gateErr) {
      const pa = document.createElement("a");
      pa.href = "/?bayar=1&club=" + encodeURIComponent(window.__payClub);
      pa.textContent = "👉 " + T("Bayar / perpanjang sekarang", "Pay / renew now");
      pa.style.cssText = "display:block;margin-top:8px;font-weight:700;color:inherit;text-decoration:underline";
      err.appendChild(pa);
    }
  }
  if (btn)
    btn.textContent = rg
      ? T("Kirim pendaftaran", "Submit registration")
      : T("Masuk ke Dojang HQ", "Sign in to Dojang HQ");
  if (rt) {
    rt.style.display = ad ? "none" : "block";
    rt.textContent = rg
      ? T("Sudah punya akun? Masuk", "Have an account? Sign in")
      : T("Belum punya akun? Daftar sebagai pelatih", "No account yet? Register as a coach");
  }
  document.querySelectorAll("#gateTabs [data-gate]").forEach((b) => {
    const on = b.dataset.gate === "admin" ? ad : !ad;
    b.className = on ? "btn" : "btn ghost";
    b.textContent =
      b.dataset.gate === "admin" ? T("Kepala Pelatih / Admin", "Head Coach / Admin") : T("Pelatih", "Coach");
  });
  document
    .querySelectorAll("#pinGate [data-setlang]")
    .forEach((b) => b.setAttribute("aria-pressed", b.dataset.setlang === lang));
}
syncPinTexts();
function showPin(err) {
  syncPinTexts();
  applyLogoAll();
  const g = document.getElementById("pinGate"),
    e = document.getElementById("pinErr");
  if (g) g.style.display = "flex";
  if (e) e.style.display = err ? "block" : "none";
}
function hidePin() {
  const g = document.getElementById("pinGate");
  if (g) g.style.display = "none";
}
// Kunci otomatis admin: sesi (token) dihapus dari perangkat bila 12 jam tidak dipakai.
// (waktu aktivitas terakhir disimpan di perangkat, jadi tetap berlaku walau tab ditutup)
const __LOCK_MS = 12 * 3600e3,
  __ACT_KEY = "dojang_last_act";
let __actSaved = 0;
const __actSave = () => {
  const n = Date.now();
  if (n - __actSaved < 60000) return;
  __actSaved = n;
  try {
    localStorage.setItem(__ACT_KEY, String(n));
  } catch (e) {}
};
["pointerdown", "keydown", "touchstart", "scroll"].forEach((ev) =>
  addEventListener(ev, __actSave, { passive: true, capture: true }),
);
function __autoLock() {
  if (ROLE !== "owner" || !(__atok || __pin)) return false;
  let la = 0;
  try {
    la = +localStorage.getItem(__ACT_KEY) || 0;
  } catch (e) {}
  if (!la) {
    __actSave();
    return false;
  }
  if (Date.now() - la < __LOCK_MS) return false;
  try {
    localStorage.removeItem("dojang_pin");
    localStorage.removeItem("dojang_atok");
  } catch (e) {}
  __pin = "";
  __atok = "";
  window.__etagA = "";
  gateErr = T(
    "Terkunci otomatis karena 12 jam tidak dipakai. Masukkan PIN lagi.",
    "Locked automatically after 12 hours of inactivity. Enter the PIN again.",
  );
  showPin(true);
  return true;
}
async function __pull() {
  if (ROLE === "pelatih") {
    if (!__tok) {
      showPin(false);
      return;
    }
    const hd = { "X-Dojang-Token": __tok };
    if (window.__etag) hd["If-None-Match"] = window.__etag;
    const r = await fetch("/api/staff", { cache: "no-store", headers: hd });
    if (r.status === 304) return;
    if (r.status === 401 || r.status === 403) {
      localStorage.removeItem("dojang_token");
      __tok = "";
      window.__etag = "";
      gateErr = T(
        "Sesi berakhir atau akun dinonaktifkan. Silakan masuk lagi.",
        "Session ended or account disabled. Please sign in again.",
      );
      showPin(true);
      return;
    }
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    window.__etag = r.headers.get("ETag") || "";
    hidePin();
    gateErr = "";
    if (d.club) {
      __club = d.club;
      setClubCtx(d.club);
    }
    WHO = (d.user && d.user.name) || "";
    PERM = Object.assign({}, (d.user && d.user.perm) || {}, { units: (d.user && d.user.units) || [] });
    window.__mustPw = !!(d.user && d.user.mustChange);
    __cache = d;
  } else {
    if (__autoLock()) return;
    if (!__atok && (!__user || !__pin)) {
      showPin(false);
      return;
    }
    if (!__atok && !(await __adminLogin())) return;
    const hA = __hdr();
    if (window.__etagA) hA["If-None-Match"] = window.__etagA;
    const r = await fetch("/api/all", { cache: "no-store", headers: hA });
    if (r.status === 304) return;
    const body = await r.json().catch(() => ({}));
    if (r.status === 401 || r.status === 403 || r.status === 402 || r.status === 429) {
      window.__etagA = "";
      if (r.status === 401 || r.status === 403) {
        localStorage.removeItem("dojang_pin");
        localStorage.removeItem("dojang_atok");
        __pin = "";
        __atok = "";
      }
      window.__payClub = body.payClub || "";
      gateErr = body.error || "";
      showPin(true);
      return;
    }
    if (!r.ok) throw new Error(r.status);
    hidePin();
    gateErr = "";
    __role = body.role || "club";
    if (__role === "superadmin" && !body.club) {
      __club = null;
      __saClubs = body.clubs || [];
      __saCounts = body.counts || {};
      __cache = {};
      window.__CLUB_NAME = "";
      window.__HEAD = "";
      window.__LOGO_DATA__ = "";
      if (cur !== "sa" && cur !== "upd" && cur !== "pay" && cur !== "pan" && cur !== "tlg") cur = "sa";
    } else {
      __club = body.club || { id: "default", name: "Dojang HQ", headCoach: "Kepala Pelatih", logo: "" };
      __cache = body.data || {};
      if (cur === "sa" || cur === "upd" || cur === "pay") cur = "dash";
      const lg = (__cache.settings || []).find((x) => x.id === "logo");
      setClubCtx(__club, lg && typeof lg.data === "string" && lg.data ? lg.data : __club.logo || "");
    }
    window.__etagA = r.headers.get("ETag") || "";
  }
  if (ROLE === "owner" && __club && !window.__stfInit) {
    window.__stfInit = 1;
    staffLoad();
  }
  const _nk = ROLE + "|" + WHO + "|" + __role + "|" + ((__club && __club.id) || "");
  if (window.__navFor !== _nk) {
    window.__navFor = _nk;
    buildNav();
  }
  __qOverlay();
  ST = T("Tersambung ke database ", "Connected to ") + CN();
  __subs.forEach((f) => f());
  if (__qMine().length) setTimeout(() => __qFlush(), 0);
}
let __pp = null,
  __pAgain = false;
function __pullQ() {
  if (__pp) {
    __pAgain = true;
    return __pp;
  }
  __pp = (async () => {
    try {
      do {
        __pAgain = false;
        await __pull();
      } while (__pAgain);
    } finally {
      __pp = null;
    }
  })();
  return __pp;
}
// q = mode senyap untuk simpan massal: tanpa toast batas paket dan tanpa tarik data tiap baris (ditarik sekali di akhir)
async function __send(m, n, id, body, q) {
  if (ROLE !== "owner") {
    const okw = m === "PUT" && ((n === "attendance" && PERM.absen) || (n === "evaluations" && PERM.nilai));
    if (!okw) {
      toast(T("Akun pelatih tidak punya izin untuk ini.", "This coach account has no permission for this."));
      throw new Error("readonly");
    }
    let payload = body,
      patch = false;
    if (n === "attendance") {
      const old = ((__cache.attendance || []).find((x) => x.id === id) || {}).ids || {},
        nw = (body && body.ids) || {},
        diff = {};
      new Set([...Object.keys(old), ...Object.keys(nw)]).forEach((k) => {
        if (!!old[k] !== !!nw[k]) diff[k] = !!nw[k];
      });
      if (!Object.keys(diff).length) return;
      payload = { ids: diff };
      patch = true;
    }
    const rr = await fetch("/api/staff", {
      method: "POST",
      headers: { "content-type": "application/json", "X-Dojang-Token": __tok },
      body: JSON.stringify({ action: "write", coll: n, id, data: payload, patch }),
    });
    const dd = await rr.json().catch(() => ({}));
    if (rr.status === 401) {
      localStorage.removeItem("dojang_token");
      __tok = "";
      gateErr = T("Sesi berakhir. Silakan masuk lagi.", "Session ended. Please sign in again.");
      showPin(true);
      throw new Error("unauthorized");
    }
    if (!rr.ok) {
      toast(dd.error || T("Gagal menyimpan", "Failed to save"));
      throw new Error(dd.error || rr.status);
    }
    await __pullQ().catch(() => {});
    return;
  }
  const r = await fetch("/api/docs/" + n + "/" + id, {
    method: m,
    headers: __hdr({ "content-type": "application/json" }),
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401 || r.status === 403 || r.status === 402 || r.status === 429) {
    const dd = await r.json().catch(() => ({}));
    if (r.status === 401) {
      localStorage.removeItem("dojang_atok");
      __atok = "";
    }
    // batas paket (murid/unit) bukan masalah login: cukup beri tahu, jangan kembali ke layar masuk
    if (!dd.upgrade && /PIN|Username|percobaan|langganan|dinonaktifkan|Sesi/i.test(dd.error || "")) {
      gateErr = dd.error || "";
      showPin(true);
    } else if (!q) toast(dd.error || T("Tidak diizinkan", "Not allowed"));
    const er = new Error(dd.error || "forbidden");
    er.upgrade = !!dd.upgrade;
    er.status = r.status;
    throw er;
  }
  if (!r.ok) {
    const dd = await r.json().catch(() => ({}));
    throw new Error(dd.error || r.status);
  }
  if (!q) await __pullQ().catch(() => {});
}
function __ref(n, id) {
  return {
    id,
    set: (d) => __send("PUT", n, id, d),
    update: (d, q) => __send("PATCH", n, id, d, q),
    delete: () => __send("DELETE", n, id),
    get: async () => {
      const r = (__cache[n] || []).find((x) => x.id === id);
      return {
        id,
        exists: !!r,
        data: () => {
          if (!r) return undefined;
          const { id: _, ...d } = r;
          return d;
        },
      };
    },
  };
}
function __col(n) {
  return {
    doc: (id) => __ref(n, id || __rid()),
    add: async (d) => {
      const r = __ref(n, __rid());
      await r.set(d);
      return r;
    },
    get: async () => {
      await __pullQ().catch(() => {});
      return __snap(n);
    },
    onSnapshot(next) {
      const f = () => next(__snap(n));
      __subs.push(f);
      f();
      return () => {
        __subs = __subs.filter((x) => x !== f);
      };
    },
  };
}
const __db = {
  collection: (n) => __col(n),
  doc: (p) => {
    const s = p.split("/");
    return __ref(s[0], s[1]);
  },
};
window.claude = {
  use: async (n) =>
    n === "db"
      ? __db
      : n === "user"
        ? { isOwner: async () => ROLE === "owner", can: async () => ROLE === "owner" }
        : null,
};
// ===== Absensi & iuran: hanya kirim centang yang berubah; kalau tidak ada sinyal, simpan dulu di HP =====
// Server menggabungkan centang (tidak menimpa centang pelatih/admin lain). Antrian dikirim otomatis saat online lagi.
const __QKEY = "dojang_pending_v1";
const __qGet = () => {
  try {
    const q = JSON.parse(localStorage.getItem(__QKEY) || "[]");
    return Array.isArray(q) ? q : [];
  } catch (e) {
    return [];
  }
};
const __qSet = (q) => {
  try {
    localStorage.setItem(__QKEY, JSON.stringify(q));
  } catch (e) {}
};
const __qClub = () => String((__club && __club.id) || (ROLE === "owner" ? "" : CLUB_ID) || "");
const __qMine = () => __qGet().filter((x) => x && x.role === ROLE && (x.club || "") === __qClub());
function __qAdd(coll, id, meta, diff) {
  const q = __qGet(),
    k = ROLE + "|" + __qClub() + "|" + coll + "|" + id,
    it = q.find((x) => x.k === k);
  if (it) {
    Object.assign(it.diff, diff);
    const amt = meta && meta.amt && it.meta.amt ? { ...it.meta.amt, ...meta.amt } : null;
    Object.assign(it.meta, meta);
    if (amt) it.meta.amt = amt;
    it.v = (it.v || 0) + 1;
    it.t = Date.now();
  } else
    q.push({ k, role: ROLE, club: __qClub(), coll, id, meta: { ...meta }, diff: { ...diff }, v: 1, t: Date.now() });
  __qSet(q);
  __qUi();
}
const __qDrop = (k, v) => __qSet(__qGet().filter((x) => !(x.k === k && x.v === v)));
function __qUi() {
  const n = __qMine().reduce((a, x) => a + Object.keys(x.diff || {}).length, 0);
  let el = document.getElementById("qPill");
  if (!n) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement("button");
    el.id = "qPill";
    el.type = "button";
    el.setAttribute("role", "status");
    el.style.cssText =
      "position:fixed;top:calc(env(safe-area-inset-top,0px) + 8px);left:50%;transform:translateX(-50%);z-index:9500;max-width:calc(100vw - 32px);background:#FFF4D6;color:#6B4700;border:1px solid #E5B400;border-radius:999px;padding:7px 14px;font-weight:600;font-size:13px;line-height:1.3;font-family:inherit;box-shadow:0 4px 14px rgba(0,0,0,.18);cursor:pointer;text-align:center";
    el.onclick = () => __qFlush(true);
    document.body.appendChild(el);
  }
  el.textContent =
    "⏳ " +
    n +
    " " +
    T(
      "perubahan absensi/iuran belum terkirim. Dikirim otomatis saat ada sinyal (ketuk untuk coba).",
      "attendance/tuition changes not sent yet. Sent automatically when online (tap to retry).",
    );
}
// kirim satu perubahan; error.net = tidak ada sinyal / server sementara bermasalah (boleh diantrikan)
async function __sendIds(coll, id, meta, diff) {
  let r;
  const body = { ...meta, ids: diff };
  try {
    if (ROLE === "owner")
      r = await fetch("/api/docs/" + coll + "/" + encodeURIComponent(id) + "?merge=ids", {
        method: "PATCH",
        headers: __hdr({ "content-type": "application/json" }),
        body: JSON.stringify(body),
      });
    else
      r = await fetch("/api/staff", {
        method: "POST",
        headers: { "content-type": "application/json", "X-Dojang-Token": __tok },
        body: JSON.stringify({ action: "write", coll, id, data: body, patch: true }),
      });
  } catch (e) {
    const er = new Error(T("tidak ada sinyal", "no connection"));
    er.net = true;
    throw er;
  }
  if (r.ok) return;
  const d = await r.json().catch(() => ({}));
  const er = new Error(d.error || "HTTP " + r.status);
  if (r.status >= 500 || r.status === 429)
    er.net = true; // server sibuk: coba lagi nanti
  else if (ROLE === "owner" && (r.status === 403 || r.status === 401)) {
    if (r.status === 401) {
      __atok = "";
      try {
        localStorage.removeItem("dojang_atok");
      } catch (e) {}
    }
    er.net = true;
    er.auth = true;
  } // perlu masuk lagi; perubahan tetap disimpan
  else if (ROLE !== "owner" && r.status === 401) {
    er.net = true;
    er.auth = true;
  }
  throw er;
}
function __qOverlay() {
  for (const it of __qMine()) {
    const arr = (__cache[it.coll] = Array.isArray(__cache[it.coll]) ? __cache[it.coll] : []);
    let d = arr.find((x) => x.id === it.id);
    if (!d) {
      d = { id: it.id, ...it.meta, ids: {} };
      arr.push(d);
    }
    d.ids = { ...(d.ids || {}), ...it.diff };
  }
}
let __flushing = false;
async function __qFlush(manual) {
  if (__flushing) return;
  const q = __qMine();
  __qUi();
  if (!q.length) return;
  if (ROLE === "owner" ? !(__atok || __pin) : !__tok) return;
  __flushing = true;
  let sent = 0,
    stop = null;
  try {
    for (const it of q) {
      try {
        await __sendIds(it.coll, it.id, it.meta, it.diff);
        __qDrop(it.k, it.v);
        sent++;
      } catch (e) {
        if (e.net) {
          stop = e;
          break;
        }
        __qDrop(it.k, it.v);
        toast("⚠️ " + T("Perubahan ditolak server: ", "Change rejected by server: ") + e.message);
      }
    }
  } finally {
    __flushing = false;
  }
  __qUi();
  if (stop && stop.auth) showPin(true);
  else if (stop && manual) toast(T("Masih belum bisa terkirim: ", "Still cannot send: ") + stop.message);
  if (sent) {
    toast("✓ " + T("Perubahan yang tertunda sudah terkirim", "Pending changes have been sent"));
    window.__etagA = "";
    window.__etag = "";
    __pull().catch(() => {});
  }
}
// dipakai layar Absensi & Iuran. Hasil: "ok" | "queued"; melempar error bila ditolak (centang harus dikembalikan)
async function __mergeIds(coll, id, meta, diff) {
  if (__qMine().some((x) => x.coll === coll && x.id === id)) {
    __qAdd(coll, id, meta, diff);
    __qFlush();
    return "queued";
  } // jaga urutan perubahan
  try {
    await __sendIds(coll, id, meta, diff);
  } catch (e) {
    if (!e.net) throw e;
    __qAdd(coll, id, meta, diff);
    if (e.auth) showPin(true);
    return "queued";
  }
  __pull().catch(() => {});
  return "ok";
}
window.__mergeIds = __mergeIds;
addEventListener("online", () => __qFlush());
setTimeout(__qUi, 0);
document.getElementById("pinBtn").onclick = async () => {
  const val = document.getElementById("pinInp").value.trim();
  const u = (document.getElementById("usrInp").value || "").trim().toLowerCase();
  const cl = (document.getElementById("clubInp")?.value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  const netErr = () => toast(T("Gagal menghubungi server", "Failed to reach server"));
  if (gateMode === "register") {
    const nm = (document.getElementById("regName")?.value || "").trim();
    if (!cl || !nm || !u || !val) return toast(T("Lengkapi semua kolom", "Fill in all fields"));
    try {
      const r = await fetch("/api/staff", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "register", club: cl, name: nm, username: u, password: val }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        gateErr = d.error || T("Pendaftaran gagal", "Registration failed");
        showPin(true);
        return;
      }
      CLUB_ID = cl;
      localStorage.setItem("dojang_club", cl);
      gateMode = "coach";
      gateErr = "";
      document.getElementById("pinInp").value = "";
      syncPinTexts();
      showPin(false);
      toast(
        T(
          "✓ Pendaftaran terkirim. Tunggu persetujuan pelatih utama, lalu masuk.",
          "✓ Registration sent. Wait for the head coach's approval, then sign in.",
        ),
      );
    } catch (e) {
      netErr();
    }
    return;
  }
  if (gateMode === "coach") {
    if (!cl || !u || !val)
      return toast(T("Isi kode dojang, nama pengguna, dan kata sandi", "Enter dojang code, username and password"));
    try {
      const r = await fetch("/api/staff", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "login", club: cl, username: u, password: val }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.token) {
        gateErr =
          d.error ||
          (r.status === 404
            ? T(
                "Fitur akun pelatih belum terpasang di server (file staff.js).",
                "Coach account feature is not installed on the server (staff.js).",
              )
            : T("Kode dojang, nama pengguna, atau kata sandi salah.", "Wrong dojang code, username or password."));
        showPin(true);
        return;
      }
      gateErr = "";
      CLUB_ID = cl;
      localStorage.setItem("dojang_club", cl);
      localStorage.setItem("dojang_token", d.token);
      localStorage.removeItem("dojang_pin");
      localStorage.removeItem("dojang_atok");
      __pin = "";
      __atok = "";
      __tok = d.token;
      ROLE = "pelatih";
      window.__etag = "";
      document.getElementById("pinInp").value = "";
      __pull().catch(netErr);
    } catch (e) {
      netErr();
    }
    return;
  }
  if (!u || !val) return toast(T("Isi Username dan PIN terlebih dahulu", "Enter Username and PIN first"));
  gateErr = "";
  ROLE = "owner";
  __user = u;
  __pin = val;
  __targetClub = "";
  window.__etagA = "";
  __atok = "";
  localStorage.removeItem("dojang_atok");
  localStorage.setItem("dojang_user", u);
  localStorage.removeItem("dojang_pin");
  localStorage.removeItem("dojang_token");
  localStorage.removeItem("dojang_target_club");
  __tok = "";
  __pull().catch(netErr);
};
document.addEventListener("click", (e) => {
  if (e.target.closest("#regToggle")) {
    gateMode = gateMode === "register" ? "coach" : "register";
    gateErr = "";
    const er = document.getElementById("pinErr");
    if (er) er.style.display = "none";
    syncPinTexts();
    return;
  }
  const g = e.target.closest("#gateTabs [data-gate]");
  if (!g) return;
  gateMode = g.dataset.gate;
  localStorage.setItem("dojang_gate", gateMode);
  gateErr = "";
  const er = document.getElementById("pinErr");
  if (er) er.style.display = "none";
  syncPinTexts();
});
document.getElementById("usrInp").onkeydown = (e) => {
  if (e.key === "Enter") document.getElementById("pinInp").focus();
};
document.getElementById("clubInp").onkeydown = (e) => {
  if (e.key === "Enter") document.getElementById("usrInp").focus();
};
document.getElementById("pinInp").onkeydown = (e) => {
  if (e.key === "Enter") document.getElementById("pinBtn").click();
};
__pull().catch(() => {});
let __t1 = 0;
setInterval(() => {
  if (document.hidden) return;
  if (++__t1 % __idleEvery(3, 8) === 0) __pullQ().catch(() => {});
}, 30000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) __pullQ().catch(() => {});
});
// Konteks untuk kalimat Analisa Video: nama depan, sabuk, usia, dan hasil video sebelumnya (tanggal lebih awal)
function anaCtx(st, date, mode) {
  const out = {
    nm: String(st._n || st.n || "")
      .trim()
      .split(/\s+/)[0]
      .slice(0, 30),
    bi: Number.isFinite(Number(st.bi)) ? Number(st.bi) : null,
    age: Number(st.a) || null,
  };
  let best = null;
  (E || []).forEach((e) => {
    const d = String((e && e.date) || String((e && e.id) || "").slice(0, 10));
    if (!(d < date)) return;
    const v = e.ev && e.ev[st.id],
      a = v && v.an;
    if (!a || a.src !== "device") return;
    const same = a.m === mode ? 1 : 0;
    if (!best || same > best.same || (same === best.same && d > best.d)) best = { d, same, a };
  });
  if (best) {
    const a = best.a;
    out.prev = {
      d: best.d,
      m: a.m || "",
      kh: a.kh != null ? a.kh : null,
      knee: a.knee != null ? a.knee : null,
      guard: a.guard != null ? a.guard : null,
      kpm: a.kpm != null ? a.kpm : null,
      kicks: a.kicks != null ? a.kicks : null,
    };
  }
  return out;
}
const S = [];
// Murid berhenti (keluar dari klub): disimpan sebagai cuti + keluar, tidak tampil di daftar / absen / kuota paket,
// tapi riwayat iuran, tunggakan sebelum berhenti, dan pemasukan rekap tetap dihitung.
const KS = [];
const isKeluar = (d) => !!(d && d.keluar && d.keluar !== "false");
const stuById = (id) => S.find((x) => x.id === id) || KS.find((x) => x.id === id);
let UList = [],
  curUnit = localStorage.getItem("dojang_unit") || "all";
let pendingLogoUri = "",
  dataLogoPending = "",
  anaState = { stu: "", mode: "poomsae", engine: "device", file: null, res: null, busy: false, msg: "", err: "" };
const getUnits = () => {
  const m = new Map();
  DEFAULT_UNITS.forEach((u) => m.set(slug(u), u));
  UList.forEach((u) => {
    if (u.name) m.set(slug(u.name), u.name);
  });
  S.forEach((s) => {
    if (s.unit) m.set(slug(s.unit), s.unit);
    (s.unit2 || []).forEach((u) => {
      if (u && !m.has(slug(u))) m.set(slug(u), u);
    });
  });
  J.forEach((c) => {
    if (c.unit) m.set(slug(c.unit), c.unit);
  });
  if (!m.size) m.set("utama", "Utama");
  const all = [...m.values()];
  const pu =
    ROLE !== "owner" && PERM.units && PERM.units.length ? PERM.units.map((x) => String(x).trim().toLowerCase()) : null;
  return pu ? all.filter((u) => pu.includes(String(u).trim().toLowerCase())) : all;
};
// m (opsional, "YYYY-MM"): tarif yang berlaku di bulan itu (riwayat tarif unit, lihat feeAt di app-core.js)
const unitFee = (uName, m) => {
  const clean = String(uName || "Utama").trim();
  const doc = UList.find((u) => slug(u.name || u.id) === slug(clean));
  const f = doc && feeAt(doc, m);
  return f > 0 ? f : RP;
};
// Ubah tarif unit mulai bulan `dari`: bulan sebelumnya tetap memakai tarif lama
const unitFeePatch = (uName, fee, dari) => {
  const doc = unitDoc(uName),
    old = doc && Array.isArray(doc.feeHist) && doc.feeHist.length ? doc.feeHist : doc && Number(doc.fee) > 0 ? [{ dari: "0000-00", fee: Number(doc.fee) }] : [];
  const feeHist = [...old.filter((x) => x && String(x.dari) < dari), { dari, fee }];
  return { fee: dari <= ymd().slice(0, 7) ? fee : unitFee(uName), feeHist };
};
const hasCustomFee = (s) => s && s.fee !== undefined && s.fee !== null && s.fee !== "" && Number(s.fee) >= 0;
// Rincian tarif per unit (sama dengan feeParts di functions/api/_libur.js): murid 2 unit membayar iuran tiap unit.
// Unit utama = tarif khusus murid (fee) atau tarif unitnya; unit tambahan = feeU[slug unit] (0 = gratis di unit itu) atau tarif unitnya.
const okFeeV = (v) => v !== undefined && v !== null && v !== "" && Number(v) >= 0;
const feeParts = (s, m) => {
  const h = String((s && s.unit) || "Utama"),
    fu = s && s.feeU && typeof s.feeU === "object" ? s.feeU : {},
    seen = new Set([slug(h)]),
    out = [{ u: h, fee: hasCustomFee(s) ? Number(s.fee) : unitFee(h, m) }];
  (Array.isArray(s && s.unit2) ? s.unit2 : []).forEach((u) => {
    if (!u || seen.has(slug(u))) return;
    seen.add(slug(u));
    out.push({ u: String(u), fee: okFeeV(fu[slug(u)]) ? Number(fu[slug(u)]) : unitFee(u, m) });
  });
  return out;
};
// Tarif bulanan total murid (semua unitnya)
const studentFee = (s) => feeParts(s).reduce((t, p) => t + p.fee, 0);
// Murid bisa ikut latihan di lebih dari satu unit: unit = unit utama (iuran, portal, ringkasan), unit2 = unit tambahan (absensi & penilaian)
const unitsOf = (s) => {
  const h = String((s && s.unit) || "Utama");
  const ex = Array.isArray(s && s.unit2) ? s.unit2 : [];
  return [h, ...ex.filter((u) => u && slug(u) !== slug(h))];
};
const inU = (s, u) => unitsOf(s).some((x) => slug(x) === slug(u));
const unitDoc = (u) => UList.find((x) => slug(x.name || x.id) === slug(u)) || null;
// data unit lama dipertahankan saat tarif disimpan (mis. tanda unit sekolah)
const unitKeep = (u) => {
  const d = unitDoc(u);
  if (!d) return {};
  const { id: _i, clubId: _c, ...rest } = d;
  return rest;
};
// Unit sekolah: murid punya isian kelas di sekolah (mis. 5A)
const isSekolahU = (u) => !!(unitDoc(u) || {}).sekolah;
const hasSekolah = () => UList.some((u) => u && u.sekolah);
const klsMaxOf = (u) => {
  const n = +(unitDoc(u) || {}).klsMax;
  return n >= 1 && n <= 12 ? Math.round(n) : 6;
};
const klsSort = (a, b) => String(a).localeCompare(String(b), "id", { numeric: true, sensitivity: "base" });
// ==KELAS-START==
const KLS_LULUS = "Lulus",
  ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
// "4A" → "5A", "Kelas 4" → "Kelas 5", "IV-B" → "V-B"; kelas tertinggi → "Lulus"; null = tidak dikenali
const klsNext = (k, max) => {
  const s = String(k || "").trim();
  if (!s) return null;
  // pakai penanda kelas yang paling depan: angka ("5A", "10-2") atau romawi kapital ("XI IPA 1", "IV-B")
  const d = s.match(/\d+/),
    r = s.match(/(^|[^A-Za-z])(XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I)(?![A-Za-z])/),
    di = d ? d.index : Infinity,
    ri = r ? r.index + r[1].length : Infinity;
  if (di === Infinity && ri === Infinity) return null;
  if (di < ri) {
    const n = +d[0];
    if (n >= max) return KLS_LULUS;
    return s.slice(0, di) + (n + 1) + s.slice(di + d[0].length);
  }
  const g = ROMAN.indexOf(r[2]) + 1;
  if (g >= max) return KLS_LULUS;
  return s.slice(0, ri) + ROMAN[g] + s.slice(ri + r[2].length);
};
// ==KELAS-END==
const klsPill = (s) =>
  s && s.kls ? ` <span class="pill" title="${T("Kelas di sekolah", "School grade")}">🏫 ${esc(s.kls)}</span>` : "";
// label unit di daftar yang sudah disaring per unit: tampil bila unit utamanya beda
const uTag = (s) =>
  (curUnit === "all"
    ? ` <span class="pill">${esc(s.unit)}</span>`
    : slug(s.unit) !== slug(curUnit)
      ? ` <span class="pill" title="${T("Unit utama. Murid ini ikut latihan juga di unit ini.", "Home unit. This student also trains in this unit.")}">↔ ${esc(s.unit)}</span>`
      : "") + klsPill(s);
// Tanda libur di baris murid: murid unit yang sedang libur tetap aktif (tidak perlu dicutikan),
// tanda ini menunjukkan liburnya sudah ditangani (kehadiran tidak turun, jadwal melompati libur, iuran sesuai pengumuman).
// Hanya muncul pada hari-hari libur itu sendiri; sebelum tanggal libur mulai murid tetap latihan seperti biasa.
const liburPill = (s) => {
  const t = ymd(),
    u = liburAktif(Um, unitsOf(s), t);
  if (!u) return "";
  // unit asal libur ikut ditulis, supaya pengumuman yang salah unit langsung kelihatan
  const lbl =
    T("Libur s/d", "Break until") +
    " " +
    fmtTgl(u.liburSampai) +
    " · " +
    (u.unit && unitsOf(s).length < 2 ? u.unit : u.unit ? T("semua unitnya", "all its units") : T("semua unit", "all units"));
  return ` <span class="pill leave" title="${esc(T("Dari pengumuman libur" + (u.unit ? " unit " + u.unit : " semua unit") + ". Murid tetap aktif, tidak perlu dicutikan: kehadiran tidak turun dan jadwal melompati hari libur.", "From a break announcement" + (u.unit ? " for unit " + u.unit : " for all units") + ". The student stays active, no need for leave: attendance does not drop and the schedule skips break days."))}">🏖️ ${esc(lbl)}</span>`;
};
// Catatan di atas daftar murid: unit mana yang sedang / akan libur dan berapa murid aktifnya
const liburNoteMur = (act) => {
  const t = ymd(),
    seen = new Map();
  act.forEach((s) => {
    const u = liburAktif(Um, unitsOf(s), t, true);
    if (!u) return;
    const k = u.id || u.liburDari + "|" + u.unit;
    if (!seen.has(k)) seen.set(k, { u, n: 0 });
    seen.get(k).n++;
  });
  if (!seen.size) return "";
  return `<div class="note" role="note" style="margin:10px 0 0">${[...seen.values()]
    .map(
      ({ u, n }) =>
        u.liburDari <= t
          ? `🏖️ <b>${esc(u.unit ? T("Unit " + u.unit, u.unit + " unit") : T("Semua unit", "All units"))}</b> ${esc(T("libur s/d " + fmtTgl(u.liburSampai), "on break until " + fmtTgl(u.liburSampai)))}: ${n} ${T("murid tetap aktif, tidak perlu dicutikan.", "students stay active, no need to put them on leave.")}`
          : `🗓️ <b>${esc(u.unit ? T("Unit " + u.unit, u.unit + " unit") : T("Semua unit", "All units"))}</b> ${esc(T("akan libur " + fmtRange(u.liburDari, u.liburSampai), "will be on break " + fmtRange(u.liburDari, u.liburSampai)))}: ${n} ${T("murid tetap latihan seperti biasa sampai tanggal itu.", "students keep training as usual until then.")}`,
    )
    .join("<br>")}<br><span class="mu" style="font-size:12.5px">${T("Selama libur kehadiran tidak turun dan jadwal melompati hari libur. Iuran mengikuti centang di pengumuman. Untuk cuti per anak (alasan pribadi), pakai Cutikan beberapa murid.", "During the break attendance does not drop and the schedule skips break days. Tuition follows the ticks in the announcement. For individual leave (personal reasons), use Put several on leave.")}</span></div>`;
};
const unitPills = (s) =>
  `<span class="pill">${esc(s.unit)}</span>` +
  (s.unit2 || [])
    .map(
      (u) =>
        ` <span class="pill" title="${T("Ikut latihan juga di unit ini", "Also trains in this unit")}">+ ${esc(u)}</span>`,
    )
    .join("") +
  klsPill(s);
let cfNaik = null;
const unitSekHtml = (u) => {
  const on = isSekolahU(u),
    mx = klsMaxOf(u),
    L = S.filter((s) => slug(s.unit) === slug(u) && s.kls && klsNext(s.kls, mx)),
    und = S.filter((s) => slug(s.unit) === slug(u) && s.klsUndo && s.kls === s.klsUndo.to);
  return `<div style="flex-basis:100%;display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:8px"><label class="mu" style="font-size:13px;display:flex;align-items:center;gap:6px;margin:0">${T("Tipe unit", "Unit type")} <select data-utype="${esc(u)}" style="padding:6px 8px"><option value="biasa" ${on ? "" : "selected"}>🥋 ${T("Dojang biasa", "Regular dojang")}</option><option value="sekolah" ${on ? "selected" : ""}>🏫 ${T("Unit sekolah (isi kelas murid)", "School unit (record student grade)")}</option></select></label>${on ? `<label class="mu" style="font-size:13px;display:flex;align-items:center;gap:6px;margin:0">${T("Kelas tertinggi", "Highest grade")} <input type="number" min="1" max="12" data-ukmax="${esc(u)}" value="${mx}" style="width:70px;padding:6px 8px"></label><button class="btn ghost" data-a="naikKls" data-unit="${esc(u)}" ${L.length ? "" : "disabled"} title="${T("Semua murid unit ini naik satu kelas. Murid di kelas tertinggi menjadi Lulus.", "All students of this unit move up one grade. Students in the highest grade become Graduated.")}">${cfNaik === u ? T("Yakin? ", "Sure? ") + L.length + T(" murid naik kelas", " students move up") : "⬆️ " + T("Naik kelas", "Move up a grade") + " (" + L.length + ")"}</button>${cfNaik === u ? `<button class="btn ghost" data-a="batalNaik">${T("Batal", "Cancel")}</button>` : ""}${und.length ? `<button class="btn ghost" data-a="undoKls" data-unit="${esc(u)}">↩ ${T("Batalkan naik kelas", "Undo grade move")} (${und.length})</button>` : ""}` : ""}</div>`;
};
function ensureUnit(name, fee) {
  const clean = String(name || "").trim();
  if (!clean) return "Utama";
  const existing = getUnits().find((u) => slug(u) === slug(clean));
  const target = existing || clean;
  const numFee = Number(fee);
  if (!existing || numFee > 0) {
    const nextFee = numFee > 0 ? numFee : unitFee(target);
    if (db)
      db.collection("units")
        .doc(slug(target))
        .set({ ...unitKeep(target), name: target, ...(existing ? unitFeePatch(target, nextFee, ymd().slice(0, 7)) : { fee: nextFee }), updatedAt: new Date().toISOString() })
        .catch(() => {});
  }
  return target;
}
const unitS = () => (curUnit === "all" ? S : S.filter((s) => inU(s, curUnit)));
const homeS = () => (curUnit === "all" ? S : S.filter((s) => (s.unit || "Utama") === curUnit));
const activeS = () => unitS().filter((s) => !s.cuti);
const unitKS = () => (curUnit === "all" ? KS : KS.filter((s) => inU(s, curUnit)));
const unitJ = () => (curUnit === "all" ? J : J.filter((c) => (c.unit || "Utama") === curUnit));
const unitLabel = () => (curUnit === "all" ? T("Semua Unit Dojang", "All Dojang Units") : "Unit " + curUnit);
const familyKey = (s) => {
  const w = wan(s.wa);
  if (w.length >= 9) return "wa:" + w;
  const o = String(s._ortu || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  if (o.length >= 3) return "ortu:" + o;
  return "id:" + s.id;
};
const getSiblings = (s, pool = S) => {
  const fk = familyKey(s);
  if (fk.startsWith("id:")) return [];
  return pool.filter((x) => x.id !== s.id && !x.cuti && familyKey(x) === fk);
};
const b64ToUtf8 = (b64) =>
  new TextDecoder().decode(Uint8Array.from(atob(String(b64 || "").replace(/\s+/g, "")), (c) => c.charCodeAt(0)));
function parseUpdatePayload(raw, customTitle) {
  let clean = String(raw || "").trim();
  if (!clean) throw new Error(T("Kotak kode update masih kosong", "Update code box is empty"));
  clean = clean
    .replace(new RegExp("^" + BT3 + "[a-zA-Z0-9_-]*\\s*\\n?", "i"), "")
    .replace(new RegExp("\\n?\\s*" + BT3 + "$"), "")
    .trim();
  const defTitle = (customTitle || "").trim() || "Update Dojang HQ (" + ymd() + " " + hm() + ")";
  if (/^<!doctype\s+html/i.test(clean) || /^<html[\s>]/i.test(clean)) {
    const mTitle = clean.match(/^<!--\s*title:\s*(.+?)\s*-->/i);
    return {
      modeLabel: T("HTML Langsung → index.html", "Direct HTML → index.html"),
      title: (customTitle || "").trim() || (mTitle ? mTitle[1].trim() : defTitle),
      files: [{ path: "index.html", content: clean }],
    };
  }
  if (/^===FILE:\s*[^\n=]+===/m.test(clean)) {
    const parts = clean.split(/^===FILE:\s*([^\n=]+)===\s*\n?/m);
    const files = [];
    for (let i = 1; i < parts.length; i += 2) {
      const p = (parts[i] || "").trim();
      const c = (parts[i + 1] || "").replace(/\n$/, "");
      if (p) files.push({ path: p, content: c });
    }
    if (!files.length)
      throw new Error(T("Tidak ada file valid di blok ===FILE:===", "No valid files found in ===FILE:=== block"));
    return {
      modeLabel: T("Paket Multi-File", "Multi-File Package") + " (" + files.length + " file)",
      title: defTitle,
      files,
    };
  }
  const noTrail = clean.replace(/,\s*([}\]])/g, "$1");
  const pkg = JSON.parse(noTrail);
  if (!pkg || !Array.isArray(pkg.files) || !pkg.files.length)
    throw new Error(T("JSON valid tapi daftar 'files' kosong", "Valid JSON but 'files' list is empty"));
  const files = pkg.files.map((f) => {
    if (!f || !f.path)
      throw new Error(T("Setiap item di 'files' wajib punya 'path'", "Each item in 'files' must have 'path'"));
    const content = f.content_b64 ? b64ToUtf8(f.content_b64) : String(f.content ?? "");
    return { path: f.path, content };
  });
  const hasB64 = pkg.files.some((f) => !!f.content_b64);
  return {
    modeLabel:
      (hasB64 ? T("JSON Anti-Error (Base64)", "Error-Proof JSON (Base64)") : T("JSON Standar", "Standard JSON")) +
      " (" +
      files.length +
      " file)",
    title: (customTitle || "").trim() || pkg.title || defTitle,
    files,
  };
}
const FT = [];
let cur = "dash",
  selId = "",
  ig = false,
  Q = [{ t: "Latihan Selasa: dasar tendangan dollyo chagi", p: "Instagram + Situs", d: "Terbit" }];
const V = {
  dash() {
    return "";
  },
  lap() {
    const list = unitS();
    const s = list.find((x) => x.id === selId) || list[0];
    if (!s)
      return `${need()}<div class="top"><h1>${T("Laporan performa murid", "Student Performance Report")}</h1></div><div class="sec"><p class="mu">${T("Belum ada murid di unit ini.", "No students in this unit yet.")}</p></div>`;
    selId = s.id;
    // sesi unit murid itu sendiri bulan ini (bukan semua tanggal absensi klub)
    const mAtt = attOf(S, ym),
      mNum = (id) => mAtt.get(id) || { h: 0, n: 0 },
      mHadir = mNum(s.id).h;
    const mAvgField = (fDef, sid = s.id) => {
      const evs = E.filter(
        (x) => !isParentCoachEvalDoc(x) && String(x.date || x.id || "").startsWith(ym) && x.ev && x.ev[sid],
      );
      const v = evs.map((x) => readEvalFieldScore(x.ev[sid], fDef)).filter((n) => n !== null);
      return v.length ? (v.reduce((p, c) => p + c, 0) / v.length).toFixed(1) + "/5" : "–";
    };
    const sEvCount = E.filter((x) => !isParentCoachEvalDoc(x) && x.ev && x.ev[s.id]).length;
    const payIds = (P.find((x) => x.id == ym) || {}).ids || {};
    const isPaidNow = !!payIds[s.id],
      isBebasNow = !isPaidNow && !s.cuti && !!noFee(s, ym);
    const portalUrl = location.origin + "/?portal=" + encodeURIComponent(s.id);
    const sapaOrtu = isEN()
      ? s._ortu
        ? "Hello " + s._ortu + ", "
        : "Hello Parent/Guardian of " + s._n + ", "
      : s._ortu
        ? "Halo " + s._ortu + ", "
        : "Halo Orang Tua/Wali dari " + s._n + ", ";
    const skSummary5 = SK_EVAL_FIELDS.map((f) => `${isEN() ? f.en : f.id} ${mAvgField(f)}`).join(", ");
    const wa = isEN()
      ? sapaOrtu +
        "here is the progress summary for " +
        s._n +
        " at " +
        CN() +
        " Unit " +
        s.unit +
        " (Month " +
        ym +
        "):" +
        NL +
        "• Current belt: " +
        s.b +
        " (progress to " +
        s.nx +
        ": " +
        s.pct +
        "%)" +
        NL +
        "• Attendance in " +
        ym +
        ": " +
        mHadir +
        " of " +
        mNum(s.id).n +
        " sessions (Overall: " +
        s.att +
        "%)" +
        NL +
        "• Monthly average scores: " +
        skSummary5 +
        NL +
        "• Tuition (" +
        ym +
        "): " +
        (s.cuti ? "On Leave" : isPaidNow ? "Paid" : isBebasNow ? ({ libur: "No fee (training break)", baru: "No fee (not started yet)" }[noFee(s, ym)] || "No fee (on leave)") : "Unpaid") +
        NL +
        "• Coach's Note: " +
        s._note +
        NL +
        NL +
        "Track full reports, class schedules, tuition status & submit coach evaluations on the Parent Portal:" +
        NL +
        portalUrl
      : sapaOrtu +
        "berikut ringkasan perkembangan ananda " +
        s._n +
        " di " +
        CN() +
        " Unit " +
        s.unit +
        " (Bulan " +
        ym +
        "):" +
        NL +
        "• Sabuk saat ini: " +
        s.b +
        " (progres ke " +
        s.nx +
        ": " +
        s.pct +
        "%)" +
        NL +
        "• Kehadiran bulan " +
        ym +
        ": " +
        mHadir +
        " dari " +
        mNum(s.id).n +
        " sesi (Total keseluruhan: " +
        s.att +
        "%)" +
        NL +
        "• Rata-rata nilai bulan ini: " +
        skSummary5 +
        NL +
        "• Status Iuran (" +
        ym +
        "): " +
        (s.cuti ? "Cuti" : isPaidNow ? "Lunas" : isBebasNow ? ({ libur: "Libur, tidak ada iuran", baru: "Belum mulai latihan, tidak ada iuran" }[noFee(s, ym)] || "Cuti, tidak ada iuran") : "Belum Lunas") +
        NL +
        "• Catatan Sabeum: " +
        s._note +
        NL +
        NL +
        "Pantau laporan lengkap, jadwal, status iuran & isi evaluasi pelatih di Portal Orang Tua:" +
        NL +
        portalUrl;
    const fk = familyKey(s);
    const famAll = fk.startsWith("id:") ? [s] : S.filter((x) => !x.cuti && familyKey(x) === fk);
    let waFam = "";
    if (famAll.length > 1) {
      const detailSibs = famAll
        .map((ch, idx) => {
          const { h: chHadir, n: chSesi } = mNum(ch.id);
          const chPaid = !!payIds[ch.id];
          const chSk5 = SK_EVAL_FIELDS.map((f) => `${isEN() ? f.en : f.id} ${mAvgField(f, ch.id)}`).join(", ");
          const chUrl = location.origin + "/?portal=" + encodeURIComponent(ch.id);
          return isEN()
            ? `${idx + 1}. *${ch._n}* (${ch.unit})${NL}• Belt: ${ch.b} (progress to ${ch.nx}: ${ch.pct}%)${NL}• Attendance ${ym}: ${chHadir}/${chSesi} sessions (Total: ${ch.att}%)${NL}• Average scores: ${chSk5}${NL}• Tuition ${ym}: ${chPaid ? "Paid" : "Unpaid"}${NL}• Coach's Note: ${ch._note}${NL}• Parent Portal: ${chUrl}`
            : `${idx + 1}. *${ch._n}* (${ch.unit})${NL}• Sabuk: ${ch.b} (progres ke ${ch.nx}: ${ch.pct}%)${NL}• Kehadiran ${ym}: ${chHadir}/${chSesi} sesi (Total: ${ch.att}%)${NL}• Nilai rata-rata: ${chSk5}${NL}• Status Iuran ${ym}: ${chPaid ? "Lunas" : "Belum Lunas"}${NL}• Catatan Sabeum: ${ch._note}${NL}• Portal Orang Tua: ${chUrl}`;
        })
        .join(NL + NL);
      waFam = isEN()
        ? sapaOrtu +
          "here is the progress summary for your children at " +
          CN() +
          " (Month " +
          ym +
          "):" +
          NL +
          NL +
          detailSibs +
          NL +
          NL +
          "Thank you, best regards! 🙏"
        : sapaOrtu +
          "berikut ringkasan perkembangan ananda di " +
          CN() +
          " (Bulan " +
          ym +
          "):" +
          NL +
          NL +
          detailSibs +
          NL +
          NL +
          "Terima kasih, salam sehat! 🙏";
    }
    const waTarget = famAll.map((x) => wan(x.wa)).find(Boolean) || wan(s.wa);
    const sibBanner =
      famAll.length > 1
        ? `<div class="note" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px"><span><b>👨‍👩‍👧‍👦 ${T("Saudara Terdeteksi", "Siblings Detected")} (${famAll.length} ${T("bersaudara", "siblings")}):</b> ${T("Beralih cepat antar-saudara", "Quick switch between siblings")}</span><div class="chips" style="margin:0">${famAll.map((ch) => `<button class="chip" aria-pressed="${ch.id === s.id}" data-a="pickLapSib" data-id="${ch.id}">🥋 ${esc(ch._n)} (${esc(ch.unit)})</button>`).join("")}</div></div>`
        : "";
    return `${need()}<div class="top"><h1>${T("Laporan performa murid", "Student Performance Report")}</h1><button class="btn" data-a="cetakLap">🖨️ ${T("Cetak per unit", "Print by unit")}</button></div><div style="margin-bottom:16px"><label>${T("Pilih Murid (Aktif & Cuti)", "Select Student (Active & On Leave)")}</label><select id="lapSelMurid" aria-label="${T("Pilih Murid", "Select Student")}">${list.map((x) => `<option value="${x.id}" ${x.id === s.id ? "selected" : ""}>${esc(x._n)} (${esc(x.unit)}) ${x.cuti ? T("[Cuti]", "[On Leave]") : ""}</option>`).join("")}</select></div>${sibBanner}<div class="grid"><div class="sec"><h2>${s.n} <span class="pill">${esc(s.unit)}</span> ${famAll.length > 1 ? `<span class="pill ok">${T("Saudara", "Siblings")} (${famAll.length})</span>` : ""} ${s.cuti ? `<span class="pill leave">${T("Sedang Cuti", "On Leave")}</span>` : ROLE !== "owner" ? "" : isPaidNow ? `<span class="pill ok">✓ ${T("Iuran Lunas", "Tuition Paid")} (${ym})</span>` : isBebasNow ? `<span class="pill leave">${bebasTxt(noFee(s, ym))} (${ym})</span>` : `<span class="pill warn">${T("Iuran Belum Lunas", "Tuition Unpaid")} (${ym})</span>`}</h2><p class="mu" style="margin:0 0 14px">${s.ortu ? T("Wali: ", "Guardian: ") + esc(s.ortu) + " · " : ""}${s.gender ? esc(genderLabel(s.gender)) + " · " : ""}${s.a} ${T("tahun", "yrs")} · <span class="dot" style="background:${s.c}"></span>${s.b}${ROLE !== "owner" ? "" : ` · ${T("Iuran", "Tuition")} ${rp(studentFee(s))}/${T("bln", "mo")}${hasCustomFee(s) ? T(" (tarif khusus)", " (custom rate)") : ""}`}${s.cuti && s.cutiKet ? " · " + esc(s.cutiKet) : ""}</p><b>${T("Progres menuju sabuk", "Progress to")} ${s.nx}${T("", " belt")}: ${s.pct}%</b><div class="meter"><i style="width:${s.pct}%"></i></div><b>${T("Kehadiran total", "Total attendance")}: ${s.att}%</b><div class="meter"><i style="width:${s.att}%"></i></div>${beltHistHtml(s)}${tcLapHtml(s)}<h3 style="margin:16px 0 4px">${T("Catatan pelatih", "Coach's notes")}</h3><p style="margin:0 0 16px">${s.note}</p><div style="display:flex;gap:10px;flex-wrap:wrap">${famAll.length > 1 ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${waTarget}?text=${encodeURIComponent(waFam + NL + NL + T("(Saat pertama dibuka, ketik nama salah satu anak untuk masuk portal.)", "(When opening it the first time, type one of your children's names to enter the portal.)"))}">${T("Kirim WA", "Send WA")} (${famAll.length} ${T("saudara", "siblings")}) + ${T("Link Portal", "Portal Link")}</a><a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/${waTarget}?text=${encodeURIComponent(wa + NL + NL + T("(Saat pertama dibuka, ketik nama anak untuk masuk portal.)", "(When opening it the first time, type your child's name to enter the portal.)"))}">WA ${esc(s._n)} ${T("Saja", "Only")}</a>` : `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${waTarget}?text=${encodeURIComponent(wa + NL + NL + T("(Saat pertama dibuka, ketik nama anak untuk masuk portal.)", "(When opening it the first time, type your child's name to enter the portal.)"))}">${T("Kirim WA + Link Portal", "Send WA + Portal Link")}</a>`}<button class="btn ghost" data-a="cetakLap" data-id="${s.id}">${T("PDF laporan murid ini", "PDF of this report")}</button> <button class="btn ghost" data-a="copyPortal" data-id="${s.id}">${T("Salin Link Portal Orang Tua", "Copy Parent Portal Link")}</button></div></div><div class="sec"><h2>${T("Grafik Keterampilan", "Skill Chart")}</h2>${sEvCount ? `<p class="mu" style="font-size:12.5px;margin:-4px 0 8px">${T("Otomatis disinkronkan dari", "Auto-synced from")} ${sEvCount} ${T("Penilaian Kelas (Poomsae, Kyorugi, Kekuatan, Kelenturan & Disiplin)", "Class Evaluations (Poomsae, Kyorugi, Strength, Flexibility & Discipline)")}</p>` : ""}${radar(s.sk)}${Object.entries(
      s.sk,
    )
      .map(
        ([k, v]) =>
          `<div class="sk"><span>${skLabel(k)}</span><div class="meter"><i style="width:${v}%"></i></div><b>${v}</b></div>`,
      )
      .join("")}</div></div>`;
  },
  kon() {
    return `${langBarHtml()}<div class="top"><h1>${T("Konten & Instagram", "Content & Instagram")}</h1><span class="pill">${ig ? T("Terhubung", "Connected") : T("Belum terhubung", "Not connected")}</span></div><div class="note"><b>${T("Syarat integrasi:", "Integration requirement:")}</b> ${T("akun Instagram harus bertipe Professional (Business atau Creator). Akun pribadi tidak bisa tampil di situs atau diposting dari situs sejak API lama dimatikan pada Desember 2024. Perpindahan tipe akun gratis dan dilakukan di pengaturan Instagram.", "Instagram account must be Professional (Business or Creator). Personal accounts cannot be displayed or published from external sites since the legacy API was deprecated in December 2024. Switching account types is free in Instagram settings.")}</div><div class="grid"><div class="sec"><h2>${T("Buat unggahan", "Create post")}</h2><button class="btn ${ig ? "ghost" : ""}" id="cig" style="margin-bottom:14px">${ig ? T("Putuskan Instagram", "Disconnect Instagram") : T("Hubungkan Instagram", "Connect Instagram")}</button><textarea id="cap" rows="6" maxlength="2200" placeholder="${T("Tulis keterangan. Contoh: Latihan Selasa bersama " + HEAD() + ". Kelas percobaan gratis untuk usia 6 tahun ke atas.", "Write a caption. Example: Tuesday training with " + HEAD() + ". Free trial class for ages 6 and up.")}"></textarea><div class="mu" style="font-size:13px;margin:4px 0 10px"><span id="cnt">0</span>/2200 ${T("karakter", "characters")}</div><input type="file" accept="image/*,video/*" aria-label="${T("Pilih foto atau video", "Select photo or video")}" style="margin-bottom:10px"><label class="tg"><input type="checkbox" id="p1" ${ig ? "checked" : "disabled"}> ${T("Posting ke Instagram", "Post to Instagram")}</label><label class="tg"><input type="checkbox" id="p2" checked> ${T("Tampilkan di landing page", "Show on landing page")}</label><label style="display:block;margin:10px 0 4px">${T("Jadwal terbit", "Publish schedule")}</label><input type="datetime-local" id="dt"><p style="margin:14px 0 0"><button class="btn" id="pub">${T("Terbitkan", "Publish")}</button></p></div><div class="sec"><h2>${T("Pratinjau", "Preview")}</h2><div class="pv" id="pv">${T("Keterangan akan tampil di sini.", "Caption will appear here.")}</div><h2 style="margin-top:22px">${T("Riwayat", "History")}</h2>${Q.map((x) => `<div class="row"><span>${esc(x.t)}<br><span class="mu">${esc(x.p)}</span></span><span class="pill">${esc(x.d)}</span></div>`).join("")}</div></div>`;
  },
  fit() {
    return `${langBarHtml()}<div class="top"><div><h1>${T("Fitur yang dibutuhkan", "Planned Features")}</h1><span class="mu">${T("Urutan prioritas untuk dojang dengan murid anak-anak dan anggaran terbatas", "Priority roadmap for a youth-focused dojang on a lean budget")}</span></div></div>${FT.map((g) => `<div class="sec"><h2>${g[0]}</h2>${g[1].map((f) => `<details><summary>${f[0]}</summary><p>${f[1]}</p></details>`).join("")}</div>`).join("")}`;
  },
};
function buildNav() {
  if (__role === "superadmin" && !__club) {
    document.querySelector("nav").innerHTML =
      `<div class="brand"><div>Dojang HQ<small>👑 Super Admin</small></div></div><button data-v="sa">${ikon("sa")}<span>${T("Kelola Dojang Klien", "Client Dojangs")}</span></button><button data-v="pay">${ikon("pay")}<span>${T("Pembayaran", "Payments")}</span></button><button data-v="pan">${ikon("pan")}<span>${T("Panduan", "Guide")}</span></button><button data-v="upd">${ikon("upd")}<span>${T("Update App (Semua Klien)", "Update App (All Clients)")}</span></button><button data-v="tlg">${ikon("tlg")}<span>${T("Log Teknis & Penyetelan", "Tech Log & Tuning")}</span></button><button id="logoutBtn" style="margin-top:auto;opacity:.8">${ikon("lock")}<span>${T("Keluar", "Sign Out")}</span></button>`;
    const mb = document.getElementById("mbar");
    if (mb)
      mb.innerHTML = `<button type="button" data-v="sa"><span aria-hidden="true">${ikon("sa", 22)}</span><small>${T("Klien", "Clients")}</small></button><button type="button" data-v="pay"><span aria-hidden="true">${ikon("pay", 22)}</span><small>${T("Bayar", "Pay")}</small></button><button type="button" data-v="upd"><span aria-hidden="true">${ikon("upd", 22)}</span><small>Update</small></button><button type="button" id="mMore" aria-controls="mainNav"><span aria-hidden="true">${ikon("menu", 22)}</span><small>${T("Lainnya", "More")}</small></button>`;
    document.getElementById("logoutBtn").onclick = () => {
      localStorage.removeItem("dojang_pin");
      localStorage.removeItem("dojang_atok");
      localStorage.removeItem("dojang_token");
      localStorage.removeItem("dojang_target_club");
      __pin = "";
      __atok = "";
      __tok = "";
      __targetClub = "";
      location.reload();
    };
    FT.length = 0;
    return;
  }
  const lu = getLogoUri();
  const NV = [
    ["dash", T("Dashboard", "Dashboard")],
    ["mur", T("Murid", "Students")],
    ["pel", T("Pelatih", "Coaches")],
    ["abs", T("Absensi", "Attendance")],
    ["tc", T("Latihan TC", "TC Training")],
    ["pen", T("Penilaian", "Evaluations")],
    ["ana", T("Analisa Video", "Video Analysis")],
    ["iur", T("Iuran", "Tuition")],
    ["uji", T("Ujian sabuk", "Belt Test")],
    ["lap", T("Laporan murid", "Student Report")],
    ["rkp", T("Ringkasan bulanan", "Monthly Summary")],
    ["jad", T("Jadwal & Unit", "Schedule & Units")],
    ["umum", T("Pengumuman", "Announcements")],
    ["pan", T("Panduan", "Guide")],
    ["lgn", T("Langganan", "Subscription")],
    ["dat", T("Data", "Data & Backup")],
  ];
  document.querySelector("nav").innerHTML =
    `<div class="brand"><div class="brand-wrap"><img id="navLogoImg" class="brand-logo" src="${esc(lu)}" style="${lu ? "" : "display:none"}" alt="${CNE()}"><div>Dojang HQ<small>${CNE()}</small></div></div></div>` +
    `<div class="unit-sw"><label>${T("Pilih Unit Dojang", "Select Dojang Unit")}</label><select id="unitSel" aria-label="${T("Pilih Unit Dojang", "Select Dojang Unit")}"></select></div>` +
    (() => {
      const nvm = new Map(NV),
        ok = (k) => k === "champ" || k === "jurus" || (nvm.has(k) && (ROLE === "owner" || STAFF_VIEWS.includes(k)));
      const NG = [
        ["daily", T("Harian", "Daily"), ["dash", "abs", "tc", "pen", "mur"]],
        ["prog", T("Progres murid", "Student progress"), ["lap", "uji", "ana", "champ", "jurus"]],
        ["fin", T("Keuangan", "Finance"), ["iur", "rkp"]],
        ["club", T("Klub", "Club"), ["jad", "pel", "umum"]],
        ["sys", T("Sistem", "System"), ["dat", "lgn", "pan"]],
      ];
      return NG.map(([gk, gl, ks]) => {
        const its = ks.filter(ok);
        return its.length
          ? `<div class="nav-grp nav-grp-${gk}" aria-hidden="true">${gl}</div>` +
              its
                .map((k) =>
                  k === "jurus"
                    ? `<button type="button" data-jurus="1">${ikon("jurus")}<span>Tebak Jurus</span></button>`
                    : k === "champ"
                    ? `<button type="button" data-champ="1">${ikon("champ")}<span>Champion (PR)</span></button>`
                    : `<button data-v="${k}">${ikon(k)}<span>${nvm.get(k)}</span></button>`,
                )
                .join("")
          : "";
      }).join("");
    })() +
    (ROLE === "owner"
      ? ""
      : `<div style="padding:10px 14px;font-size:12.5px;color:#cfd6ff;opacity:.85">👤 ${esc(WHO)} · ${T("Pelatih", "Coach")}</div><button id="pwBtn" style="opacity:.75">${ikon("key")}<span>${T("Ganti kata sandi", "Change password")}</span></button>`) +
    `<button id="logoutBtn" style="margin-top:auto;opacity:.75">${ikon("lock")}<span>${T("Kunci / Keluar", "Lock / Sign Out")}</span></button>`;
  document.getElementById("unitSel").onchange = (e) => {
    curUnit = e.target.value;
    localStorage.setItem("dojang_unit", curUnit);
    selId = "";
    draw();
  };
  {
    const mb = document.getElementById("mbar");
    if (mb) {
      const MB = [
        ["dash", ikon("dash", 22), T("Dashboard", "Dashboard")],
        ["abs", ikon("abs", 22), T("Absensi", "Attendance")],
        ["pen", ikon("pen", 22), T("Penilaian", "Evaluate")],
        ["mur", ikon("mur", 22), T("Murid", "Students")],
      ];
      mb.innerHTML =
        MB.map(
          (x) =>
            `<button type="button" data-v="${x[0]}" aria-label="${x[2]}"><span aria-hidden="true">${x[1]}</span><small>${x[2]}</small></button>`,
        ).join("") +
        `<button type="button" id="mMore" aria-expanded="${document.body.classList.contains("msheet")}" aria-controls="mainNav"><span aria-hidden="true">${ikon("menu", 22)}</span><small>${T("Lainnya", "More")}</small></button>`;
    }
  }
  document.getElementById("logoutBtn").onclick = () => {
    localStorage.removeItem("dojang_pin");
    localStorage.removeItem("dojang_atok");
    localStorage.removeItem("dojang_token");
    localStorage.removeItem("dojang_target_club");
    __pin = "";
    __atok = "";
    __tok = "";
    __targetClub = "";
    location.reload();
  };
  FT.length = 0;
  FT.push([
    T("Belum dibuat di versi ini", "Not yet built in this version"),
    [
      [
        T("Posting ke Instagram sungguhan", "Direct Instagram publishing"),
        T(
          "Butuh akun Instagram Professional dan aplikasi Meta (Graph API). Tab Konten masih contoh tampilan.",
          "Requires an Instagram Professional account and Meta Graph API app. The Content tab is currently a preview.",
        ),
      ],
      [
        T("Formulir pendaftaran publik", "Public registration form"),
        T(
          "Halaman terpisah di landing page agar orang tua mendaftar sendiri. Sementara, catat calon murid di menu Murid.",
          "A standalone landing page form for parents to self-register. For now, record leads in the Students menu.",
        ),
      ],
      [
        T("Kejuaraan dan stok perlengkapan", "Tournaments and gear inventory"),
        T("Bisa ditambah setelah fitur inti dipakai rutin.", "Can be added once core workflows are used regularly."),
      ],
    ],
  ]);
}
function syncUnitSelect() {
  const selEl = document.getElementById("unitSel");
  if (!selEl) return;
  const units = getUnits();
  if (curUnit !== "all" && !units.includes(curUnit)) curUnit = "all";
  const _one = ROLE !== "owner" && PERM.units && PERM.units.length > 0 && units.length === 1;
  if (_one) curUnit = units[0];
  selEl.innerHTML =
    (_one
      ? ""
      : `<option value="all" ${curUnit === "all" ? "selected" : ""}>🌐 ${T("Semua Dojang", "All Dojangs")} (${units.length})</option>`) +
    units.map((u) => `<option value="${esc(u)}" ${curUnit === u ? "selected" : ""}>🥋 ${esc(u)}</option>`).join("");
}
V.sa = function () {
  if (__role !== "superadmin" || __club) return V.dash();
  const today = ymd();
  const totActiveClubs = __saClubs.filter(
    (c) => c.status !== "suspended" && (!c.expiresAt || c.expiresAt >= today),
  ).length;
  const totStudents = __saClubs.reduce((a, c) => a + (__saCounts[c.id] || 0), 0);
  const f = edClub;
  const prevLogo = pendingClubLogo || (f && f.logo) || "";
  const formHtml = f
    ? `<div class="sec" style="border-top:4px solid #F2B600"><h2>${f.isEdit ? T("Ubah Data Dojang Klien: ", "Edit Client Dojang: ") + esc(f.name) : T("Tambah Dojang Klien Baru", "Add New Client Dojang")}</h2><div class="f"><div><label>${T("Nama Dojang / Klub", "Dojang / Club Name")}</label><input id="sc_name" type="text" placeholder="Contoh: Garuda Taekwondo Club" value="${esc(f.name || "")}"></div><div><label>${T("ID Unik (Slug)", "Unique Slug ID")}</label><input id="sc_id" type="text" placeholder="garuda" value="${esc(f.id || "")}" ${f.isEdit ? "readonly" : ""}></div><div><label>${T("Username Login Admin", "Admin Login Username")}</label><input id="sc_user" type="text" placeholder="garuda" value="${esc(f.adminUser || "")}"></div><div><label>${T("PIN Login Admin", "Admin Login PIN")}</label><input id="sc_pin" type="text" autocomplete="off" placeholder="${f.isEdit ? T("Kosongkan jika PIN tidak diganti", "Leave blank to keep current PIN") : "123456"}" value=""></div><div><label>${T("Nama Kepala Pelatih", "Head Coach Name")}</label><input id="sc_hc" type="text" placeholder="Sabeum Budi" value="${esc(f.headCoach || "")}"></div><div><label>${T("WhatsApp Pemilik Dojang", "Owner WhatsApp")}</label><input id="sc_wa" type="tel" placeholder="0812..." value="${esc(f.ownerWa || "")}"></div><div><label>${T("Paket Langganan", "Subscription Plan")}</label><select id="sc_plan"><option value="Basic" ${(f.plan || "Basic") === "Basic" ? "selected" : ""}>Basic (Maks 60 murid)</option><option value="Pro" ${f.plan === "Pro" ? "selected" : ""}>Pro (Unlimited murid & multi-unit)</option></select></div><div><label>${T("Masa Aktif Sampai (Tanggal)", "Expires At (Date)")}</label><input id="sc_exp" type="date" value="${esc(f.expiresAt || addDays(today, 30))}"></div><div><label>${T("Status Akun", "Account Status")}</label><select id="sc_status"><option value="active" ${(f.status || "active") === "active" ? "selected" : ""}>Aktif</option><option value="suspended" ${f.status === "suspended" ? "selected" : ""}>Suspended (Nonaktif)</option></select></div></div><div style="margin-top:14px"><label>${T("Logo Dojang Klien (PNG / JPG - opsional)", "Client Dojang Logo (PNG / JPG - optional)")}</label><input id="scLogoInp" type="file" accept="image/*">${prevLogo ? `<div style="margin-top:8px;display:flex;align-items:center;gap:12px"><img src="${esc(prevLogo)}" style="width:58px;height:58px;border-radius:50%;object-fit:contain;border:1px solid var(--ln);background:#fff;padding:3px"><button type="button" class="btn ghost dn" style="padding:5px 10px;font-size:12px" data-a="clearClubLogo">${T("Hapus Logo", "Remove Logo")}</button></div>` : ""}</div><p style="margin-top:16px"><button class="btn" data-a="saveClub">💾 ${T("Simpan Dojang Klien", "Save Client Dojang")}</button> <button class="btn ghost" data-a="cancelClub">${T("Batal", "Cancel")}</button></p></div>`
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
  return `${langBarHtml()}<div class="hero" style="background:linear-gradient(105deg,#0E1430 0 65%,#1D3FA6 65% 100%)"><div class="hl"><div><span>👑 SaaS Control Center · Dojang HQ</span><h1>Panel Super Admin</h1><p>${T("Kelola seluruh dojang klien, akun Username + PIN, masa aktif langganan & update aplikasi terpusat.", "Manage all client dojangs, Username + PIN credentials, subscription expiry & centralized app updates.")}</p></div></div><div class="hr"><span>${T("Total Klien", "Total Clients")}</span><b>${__saClubs.length} Dojang</b><small>${totActiveClubs} ${T("aktif", "active")} · ${totStudents} ${T("total murid", "total students")}</small></div></div><div class="kpis"><div class="kpi"><strong>${__saClubs.length}</strong>${T("Total Dojang Klien", "Total Client Dojangs")}</div><div class="kpi"><strong>${totActiveClubs}</strong>${T("Langganan Aktif", "Active Subscriptions")}</div><div class="kpi"><strong>${totStudents}</strong>${T("Total Murid Platform", "Total Platform Students")}</div></div><div class="top"><h2>🏢 ${T("Daftar Dojang Klien", "Client Dojangs List")}</h2><button class="btn" data-a="newClub">+ ${T("Tambah Dojang Klien", "Add Client Dojang")}</button></div>${formHtml}<div class="sec">${clubRows}</div>`;
};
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
  if (cur === "pay") draw();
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
}
V.pay = function () {
  if (__role !== "superadmin" || __club) return V.dash();
  if (!billSt.at || Date.now() - billSt.at > 4000) {
    billSt.at = Date.now();
    billLoad();
  }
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
          `<div class="row" style="flex-wrap:wrap;gap:10px;align-items:center"><div style="flex:1 1 240px"><b>${esc(cname(i.clubId))}</b> ${stPill(i.status)} ${i.claimed && i.status === "pending" ? `<span class="pill warn">${T("Klien bilang sudah transfer", "Client says paid")}</span>` : ""}<br><span class="mu" style="font-size:13px">${esc(i.planName || i.plan || "")} · ${esc(i.months)} ${T("bln", "mo")} · <b>${rp(i.total || i.amount)}</b> · ${i.recorded ? T("Dicatat", "Recorded") : T("Transfer manual", "Manual")} · ${esc(new Date((i.createdAt || 0) + 7 * 3600e3).toISOString().slice(0, 16).replace("T", " "))}${i.payer ? " · " + esc(i.payer) : ""}${i.claimNote ? " · “" + esc(i.claimNote) + "”" : ""}</span></div>${i.status === "pending" && i.method === "manual" ? `<div style="display:flex;gap:6px"><button class="btn" style="padding:7px 12px;font-size:13px" data-bill="confirm" data-id="${esc(i.id)}">${billSt.cf === "c:" + i.id ? T("Yakin sudah masuk?", "Sure it arrived?") : "✅ " + T("Konfirmasi", "Confirm")}</button><button class="btn ghost dn" style="padding:7px 12px;font-size:13px" data-bill="reject" data-id="${esc(i.id)}">${T("Tolak", "Reject")}</button></div>` : ""}</div>`,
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
  <div class="sec"><h2>✍️ ${T("Catat pembayaran di luar sistem", "Record an offline payment")}</h2><div class="f"><div><label>${T("Dojang", "Dojang")}</label><select id="bl_rc"><option value="">—</option>${__saClubs.map((c) => `<option value="${esc(c.id)}" ${billSt.rec.club === c.id ? "selected" : ""}>${esc(c.name || c.id)}</option>`).join("")}</select></div><div><label>${T("Perpanjang (bulan)", "Extend (months)")}</label><input id="bl_rm" type="number" min="1" max="36" value="${billSt.rec.months}"></div><div><label>${T("Nominal diterima (Rp)", "Amount received (Rp)")}</label><input id="bl_ra" type="number" min="0" step="1000" value="${esc(billSt.rec.amount)}"></div><div><label>${T("Catatan", "Note")}</label><input id="bl_rn" type="text" placeholder="tunai" value="${esc(billSt.rec.note)}"></div></div><div style="margin-top:10px"><button class="btn" data-bill="record">${T("Catat & perpanjang", "Record & extend")}</button></div></div>`;
};
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-bill]");
  if (!b || __role !== "superadmin") return;
  const a = b.dataset.bill;
  try {
    if (a === "copy") {
      try {
        await navigator.clipboard.writeText(b.dataset.t);
        toast(T("Disalin", "Copied"));
      } catch (x) {
        toast(b.dataset.t);
      }
      return;
    }
    billCollect();
    const D = billSt.draft;
    if (a === "addplan") {
      D.plans.push({ id: "", name: "", price: 0, note: "", maxStudents: 0, maxUnits: 0, ai: false });
      return draw();
    }
    if (a === "delplan") {
      D.plans.splice(+b.dataset.i, 1);
      return draw();
    }
    if (a === "delqris") {
      D.qrisImage = "";
      return draw();
    }
    if (a === "save") {
      billSt.busy = true;
      draw();
      try {
        const r = await billPost({ action: "settings", settings: D });
        billSt.draft = JSON.parse(JSON.stringify(r.settings));
        toast(T("✓ Pengaturan pembayaran tersimpan", "✓ Payment settings saved"));
      } finally {
        billSt.busy = false;
      }
      await billLoad();
      return;
    }
    if (a === "confirm") {
      if (billSt.cf !== "c:" + b.dataset.id) {
        billSt.cf = "c:" + b.dataset.id;
        return draw();
      }
      billSt.cf = "";
      const r = await billPost({ action: "confirm", invoice: b.dataset.id });
      toast(T("✓ Lunas. Aktif sampai ", "✓ Paid. Active until ") + (r.expiresAt || ""));
      await billLoad();
      try {
        await __pull();
      } catch (x) {}
      return;
    }
    if (a === "reject") {
      await billPost({ action: "reject", invoice: b.dataset.id });
      toast(T("Tagihan ditolak", "Invoice rejected"));
      await billLoad();
      return;
    }
    if (a === "record") {
      const club = document.getElementById("bl_rc").value,
        months = +document.getElementById("bl_rm").value,
        amount = document.getElementById("bl_ra").value,
        note = document.getElementById("bl_rn").value;
      billSt.rec = { club, months, amount, note };
      if (!club) return toast(T("Pilih dojang dulu", "Pick a dojang first"));
      const r = await billPost({ action: "record", club, months, amount, note });
      billSt.rec = { club: "", months: 1, amount: "", note: "" };
      toast(T("✓ Tercatat. Aktif sampai ", "✓ Recorded. Active until ") + (r.expiresAt || ""));
      await billLoad();
      try {
        await __pull();
      } catch (x) {}
      return;
    }
  } catch (err) {
    billSt.busy = false;
    toast((err && err.message) || String(err));
  }
});
document.addEventListener("change", (e) => {
  if (!e.target || e.target.id !== "bl_qris" || !e.target.files || !e.target.files[0]) return;
  billCollect();
  const f = e.target.files[0],
    fr = new FileReader();
  fr.onload = () => {
    const img = new Image();
    img.onload = () => {
      const m = 700,
        k = Math.min(1, m / Math.max(img.width, img.height)),
        cv = document.createElement("canvas");
      cv.width = Math.round(img.width * k);
      cv.height = Math.round(img.height * k);
      const cx = cv.getContext("2d");
      cx.fillStyle = "#fff";
      cx.fillRect(0, 0, cv.width, cv.height);
      cx.drawImage(img, 0, 0, cv.width, cv.height);
      let u = cv.toDataURL("image/png");
      if (u.length > 580000) u = cv.toDataURL("image/jpeg", 0.9);
      if (u.length > 580000) return toast(T("Gambar terlalu besar", "Image too large"));
      billSt.draft.qrisImage = u;
      draw();
    };
    img.src = fr.result;
  };
  fr.readAsDataURL(f);
});
function draw() {
  if (__role === "superadmin" && !__club) {
    if (cur !== "sa" && cur !== "upd" && cur !== "pay" && cur !== "pan" && cur !== "tlg") cur = "sa";
    $("#app").innerHTML = V[cur]();
    document
      .querySelectorAll("nav button[data-v],#mbar button[data-v]")
      .forEach((b) => b.setAttribute("aria-current", b.dataset.v == cur));
    applyLogoAll();
    return;
  }
  try {
    sync(__rawStudents);
    const evBy = new Map();
    E.forEach((x) => {
      if (x && !isParentCoachEvalDoc(x) && x.ev && typeof x.ev === "object")
        Object.keys(x.ev).forEach((k) => {
          const v = x.ev[k];
          if (v) {
            const l = evBy.get(k);
            if (l) l.push(v);
            else evBy.set(k, [v]);
          }
        });
    });
    LIBUR_SKIP = liburSkipFor(Um);
    const attPct = attOf(S),
      // progres sabuk: kehadiran sejak sabuk sekarang, sama dengan nilainya dan dengan portal orang tua
      attBelt = attCalc(S, A, Um, "", { all: SK_ALL(), jad: J, dari: (s) => s.sejak });
    S.forEach((s) => {
      s.att = (attPct.get(s.id) || {}).pct || 0;
      s.attB = (attBelt.get(s.id) || {}).pct || 0;
      s.pct = prog(s);
      const sEvs = evBy.get(s.id) || [];
      s.sk = computeStudentSkills(s._rawSk, sEvs);
    });
    syncUnitSelect();
    if (!V[cur] || (ROLE !== "owner" && !STAFF_VIEWS.includes(cur))) cur = "dash";
    if (ROLE !== "owner" && WHO && window.__cn !== WHO) {
      window.__cn = WHO;
      coachName = WHO;
    }
    $("#app").innerHTML = V[cur]();
    applyLogoAll();
    document
      .querySelectorAll("nav button[data-v],#mbar button[data-v]")
      .forEach((b) => b.setAttribute("aria-current", b.dataset.v == cur));
    {
      const mm = document.getElementById("mMore");
      if (mm) mm.setAttribute("aria-current", !["dash", "abs", "pen", "mur"].includes(cur));
    }
    if (cur == "kon") {
      const c = $("#cap"),
        pv = $("#pv");
      c.oninput = () => {
        $("#cnt").textContent = c.value.length;
        pv.textContent = c.value || T("Keterangan akan tampil di sini.", "Caption will appear here.");
      };
      $("#cig").onclick = () => {
        ig = !ig;
        draw();
        toast(
          ig
            ? T("Instagram terhubung (contoh)", "Instagram connected (demo)")
            : T("Instagram diputuskan", "Instagram disconnected"),
        );
      };
      $("#pub").onclick = () => {
        if (!c.value.trim()) return toast(T("Tulis keterangan dulu", "Write a caption first"));
        const t = [$("#p1").checked && "Instagram", $("#p2").checked && T("Situs", "Website")].filter(Boolean);
        if (!t.length) return toast(T("Pilih tujuan unggahan", "Select a publish destination"));
        Q.unshift({
          t: c.value.slice(0, 60),
          p: t.join(" + "),
          d: $("#dt").value ? T("Terjadwal", "Scheduled") : T("Terbit", "Published"),
        });
        draw();
        toast(T("Terbit", "Published"));
      };
    }
    autoMark();
    applyAdminFilterDOM();
    if (ROLE !== "owner") lockStaffUI();
  } catch (err) {
    console.error("Dojang HQ render error:", err);
    // error tampilan yang sudah ditangkap di sini tidak sampai ke window.onerror: laporkan ke log teknis (Super Admin)
    if (window.__errRep) window.__errRep(err && err.message, "draw:" + cur, err && err.stack);
    const appEl = $("#app");
    if (appEl)
      appEl.innerHTML = `${langBarHtml()}<div class="sec"><h2>${T("Terjadi Kendala Tampilan", "Display Error")}</h2><p class="mu">${esc(err && err.message ? err.message : String(err))}</p><p style="margin-top:14px"><button class="btn" data-reload="1">🔄 ${T("Muat Ulang", "Reload")}</button></p></div>`;
  }
}
document.addEventListener("click", (e) => {
  const lb = e.target.closest("[data-setlang]");
  if (lb) {
    lang = lb.dataset.setlang;
    localStorage.setItem("dojang_lang", lang);
    document.documentElement.lang = lang;
    ST = db ? T("Tersambung ke database Dojang HQ", "Connected to Dojang HQ database") : "";
    syncPinTexts();
    buildNav();
    draw();
    return;
  }
  const b = e.target.closest("[data-v],[data-sid],[data-lid]");
  if (!b) return;
  if (b.dataset.v) {
    // keluar dari menu Murid: mode pilih banyak murid ditutup
    if (b.dataset.v !== cur) ((pickMode = ""), pickSel.clear(), (cfAktifAll = ""));
    cur = b.dataset.v;
  }
  if (b.dataset.sid) selId = b.dataset.sid;
  if (b.dataset.lid) {
    selId = b.dataset.lid;
    cur = "lap";
  }
  draw();
});
{
  const setSheet = (on) => {
    document.body.classList.toggle("msheet", on);
    const m = document.getElementById("mMore");
    if (m) m.setAttribute("aria-expanded", on);
  };
  document.addEventListener("click", (e) => {
    if (e.target.closest("#mMore")) {
      setSheet(!document.body.classList.contains("msheet"));
      return;
    }
    if (document.body.classList.contains("msheet") && (e.target.closest("#mback") || e.target.closest("nav button")))
      setSheet(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.body.classList.contains("msheet")) setSheet(false);
  });
  addEventListener("resize", () => {
    if (!matchMedia("(max-width:760px)").matches && document.body.classList.contains("msheet")) setSheet(false);
  });
}
let ST = "",
  RW = null,
  db = null,
  Um = [],
  edUm = null,
  umDraft = {},
  absLiburOk = "",
  pickMode = "", // pilih banyak murid di menu Murid: "cuti" (cutikan) | "aktif" (aktifkan lagi)
  pickSel = new Set(),
  pickKet = "",
  pickSampai = "",
  cfAktifAll = "",
  cfUm = null,
  TC = [],
  TCA = [],
  tcSel = null,
  tcEd = null,
  tcDate = "",
  cfTc = null,
  cfTcA = null,
  A = [],
  P = [],
  Lz = [],
  J = [],
  E = [],
  CE = [],
  CList = [],
  ed = null,
  edCoach = null,
  cf = null,
  cfKel = null,
  showKel = false,
  cfCls = null,
  cfCoach = null,
  cfNow = null,
  edCls = null,
  clsWarn = "",
  showMig = false,
  showArsip = false,
  cfReset = null,
  cfLulus = null,
  cfAtt = null,
  cfParentRev = null,
  cfEvalLog = null,
  ad = ymd(),
  ym = ymd().slice(0, 7);
let coachName = localStorage.getItem("dojang_coach") || HEAD(),
  evSaveStatus = "",
  evTimer = null;
let coachEvalBy = localStorage.getItem("dojang_coach_eval_by") || HEAD(),
  cevSaveStatus = "",
  cevTimer = null,
  selCoachId = "";
let fSearch = "",
  fBelt = "all",
  fKls = "all";
function sync(docs) {
  __rawStudents = Array.isArray(docs) ? docs : [];
  const BL = getBL();
  S.length = 0;
  KS.length = 0;
  __rawStudents.forEach((d) => {
    if (!d) return;
    const rawName = String(d.n ?? d.name ?? "Tanpa Nama");
    const s = {
      ...d,
      _n: rawName,
      _ortu: String(d.ortu || ""),
      gender: String(d.gender || ""),
      _note: String(d.note || T("Belum ada catatan.", "No notes yet.")),
      _rawSk: { ...(d.sk && typeof d.sk === "object" ? d.sk : {}) },
      unit: String(d.unit || "Utama"),
      unit2: (Array.isArray(d.unit2) ? d.unit2 : [])
        .map((x) => String(x || "").trim())
        .filter((x, i, a) => x && slug(x) !== slug(d.unit || "Utama") && a.findIndex((y) => slug(y) === slug(x)) === i)
        .slice(0, 5),
      kls: String(d.kls || "")
        .trim()
        .slice(0, 20),
      fee: d.fee !== undefined && d.fee !== null && d.fee !== "" ? Number(d.fee) : null,
      cuti: !!d.cuti,
      cutiKet: String(d.cutiKet || ""),
      cutiTgl: String(d.cutiTgl || ""),
      a: ageOf(d.lahir, d.a),
    };
    const rawBi = d.v == 2 ? d.bi || 0 : ([0, 1, 3, 5, 7, 10][d.bi || 0] ?? 0);
    s.bi = Math.max(0, Math.min(10, Number(rawBi) || 0));
    s.n = esc(rawName);
    s.ortu = esc(s._ortu);
    s.note = esc(s._note);
    s.b = isEN() ? BL[s.bi][0] + " belt" : "Sabuk " + BL[s.bi][0].toLowerCase();
    s.c = BL[s.bi][1];
    s.nx = s.bi < 10 ? BL[s.bi + 1][0].toLowerCase() : "dan";
    s.sk = { ...s._rawSk };
    SK.forEach((k) => (s.sk[k] = Number.isFinite(Number(s.sk[k])) ? Number(s.sk[k]) : 50));
    s.pct = Number(d.pct) || 0;
    s.keluar = isKeluar(d);
    s.keluarTgl = String(d.keluarTgl || "");
    (s.keluar ? KS : S).push(s);
  });
  S.sort((a, b) => String(a._n || "").localeCompare(String(b._n || ""), "id"));
  KS.sort((a, b) => String(b.keluarTgl).localeCompare(String(a.keluarTgl)));
}
const prog = (s) => {
  const since = s.sejak || "0000-00-00";
  // kehadiran & nilai sama-sama dihitung sejak sabuk sekarang (kehadiran dari attCalc: per unit, tanpa hari libur)
  const att = (s.attB || 0) / 100;
  const r = [];
  E.filter((x) => !isParentCoachEvalDoc(x) && String(x.date || x.id || "") >= since && x.ev && x.ev[s.id]).forEach(
    (x) => getAllEvalScoresFromEntry(x.ev[s.id]).forEach((val) => r.push(val)),
  );
  const sc = r.length ? r.reduce((p, c) => p + c, 0) / r.length / 5 : 0;
  return Math.round((sc * 0.7 + att * 0.3) * 100);
};
const busy = new Set();
const autoMark = () => {
  if (!db || RW === false) return;
  S.forEach((s) => {
    if (s.bi >= 10 || s.cuti || busy.has(s.id)) return;
    const want = s.pct >= 70 && !s.siap && !s.tolak;
    const clr = s.pct < 70 && s.tolak;
    if (!want && !clr) return;
    busy.add(s.id);
    db.collection("students")
      .doc(s.id)
      .update(want ? { siap: true } : { tolak: false })
      .then(
        () => busy.delete(s.id),
        () => busy.delete(s.id),
      );
  });
};
buildNav();
const need = () =>
  `<div class="hud">${hudStHtml()}${hudUnitHtml()}<div class="hud-r">${__role === "superadmin" && __club ? `<button class="btn ghost" style="padding:5px 10px;font-size:12.5px" data-a="backToSa">👑 ${T("Kembali ke Super Admin", "Back to Super Admin")}</button>` : ""} ${ROLE === "owner" && staffState.list.some((u) => u.pending) ? `<button class="btn" style="padding:5px 10px;font-size:12.5px;background:#C8102E" data-v="pel" data-ui="pelTab" data-val="akun">🔔 ${staffState.list.filter((u) => u.pending).length} ${T("pelatih menunggu persetujuan", "coaches awaiting approval")}</button>` : ""}${langBarHtml(true)}</div></div>`;
// ===== UI: HUD, tab halaman, menu ⋯ per murid =====
let absTab = "hari",
  iurF = "all",
  pelTab = "akun";
function hudStHtml() {
  const off = navigator.onLine === false,
    ok = !off && !!ST,
    tt = off
      ? T(
          "Offline — perubahan absensi/iuran disimpan di HP dan dikirim saat ada sinyal",
          "Offline — attendance/tuition changes are kept on this device and sent when online",
        )
      : ok
        ? ST
        : T("Menghubungkan ke database…", "Connecting to database…");
  return `<span class="hud-st ${off ? "off" : ok ? "ok" : "wait"}" title="${esc(tt)}" role="status"><i aria-hidden="true"></i><span class="hud-stx">${off ? "Offline" : ok ? T("Tersinkron", "Synced") : T("Memuat…", "Loading…")}</span></span>`;
}
function hudUnitHtml() {
  const units = getUnits(),
    pill = `<span class="pill hud-upill">${esc(unitLabel())}</span>`;
  if (units.length < 2) return pill;
  return (
    `<label class="hud-unit"><span class="sr">${T("Pilih Unit Dojang", "Select Dojang Unit")}</span><select id="hudUnit"><option value="all" ${curUnit === "all" ? "selected" : ""}>🌐 ${T("Semua unit", "All units")} (${units.length})</option>${units.map((u) => `<option value="${esc(u)}" ${curUnit === u ? "selected" : ""}>🥋 ${esc(u)}</option>`).join("")}</select></label>` +
    pill
  );
}
const segTabs = (key, val, opts) =>
  `<div class="segtabs" role="group">${opts.map(([v, l]) => `<button type="button" data-ui="${key}" data-val="${v}" aria-pressed="${val === v}">${l}</button>`).join("")}</div>`;
// Form "berhenti dari klub" di bawah baris murid
const kelFormHtml = (s) =>
  `<div class="note" style="flex-basis:100%;margin:8px 0 0;border-left-color:#C0392B"><b>🚪 ${T("Berhenti dari klub", "Left the club")}: ${s.n}</b><div class="mu" style="font-size:13px;margin:4px 0 8px">${T("Mulai tanggal ini murid tidak tampil lagi di daftar murid dan absensi, tidak ditagih iuran, dan tidak dihitung kuota paket. Bulan terakhir ditagih sesuai aturan iuran klub. Tunggakan sebelum berhenti tetap tercatat di Iuran. Bisa diaktifkan lagi kapan saja.", "From this date the student no longer appears in the student list or attendance, is not billed, and does not count toward the plan quota. The last month is billed by the club's tuition rule. Arrears from before leaving stay in Tuition. Can be reactivated any time.")}</div><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><label class="mu" style="font-size:13px;margin:0;display:flex;gap:6px;align-items:center">${T("Berhenti sejak", "Left on")} <input id="kelTgl" type="date" max="${ymd()}" value="${ymd()}" style="padding:6px 8px"></label><input id="kelKet" type="text" maxlength="80" placeholder="${T("Alasan (opsional)", "Reason (optional)")}" style="flex:1 1 160px;padding:6px 8px"><button class="btn" data-a="kelGo" data-id="${s.id}">${T("Simpan", "Save")}</button><button class="btn ghost" data-a="kelNo">${T("Batal", "Cancel")}</button></div></div>`;
// Daftar murid yang sudah berhenti (menu Murid, admin klub): bisa diaktifkan lagi atau dihapus
const kelSecHtml = () => {
  const L = unitKS();
  if (ROLE !== "owner" || !L.length) return "";
  return `<div class="sec"><h2 style="cursor:pointer;margin:0" data-a="toggleKel">🚪 ${T("Murid berhenti", "Students who left")} (${L.length}) ${showKel ? "▾" : "▸"}</h2>${
    showKel
      ? `<p class="mu" style="margin:8px 0 10px;font-size:13px">${T("Tidak tampil di daftar murid, absensi, dan kuota paket. Tunggakan sebelum berhenti tetap ada di Iuran → Riwayat Iuran.", "Hidden from the student list, attendance and plan quota. Arrears from before leaving stay in Tuition → Tuition History.")}</p>${L.map(
          (s) =>
            `<div class="row" style="flex-wrap:wrap"><span style="flex:1 1 0;min-width:0"><b>${s.n}</b> ${unitPills(s)} <span class="pill warn">🚪 ${isYmd(s.keluarTgl) ? esc(fmtTgl(s.keluarTgl)) : T("Berhenti", "Left")}</span> <span class="mu">${s.ortu ? T("Wali: ", "Guardian: ") + esc(s.ortu) + " · " : ""}${s.b}${s.keluarKet ? " · " + esc(s.keluarKet) : ""}</span></span><span style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" data-a="kelBack" data-id="${s.id}">${T("Aktifkan lagi", "Reactivate")}</button><button class="btn ghost dn" data-a="del" data-id="${s.id}">${cf == s.id ? T("Yakin hapus? Ketuk lagi", "Confirm delete? Tap again") : T("Hapus", "Delete")}</button></span></div>`,
        ).join("")}`
      : ""
  }</div>`;
};
const rowActs = (s) =>
  `<span class="racts"><button class="btn ghost" data-a="edit" data-id="${s.id}">${T("Ubah", "Edit")}</button><details class="rmenu"${cf == s.id ? " open" : ""}><summary class="btn ghost" aria-label="${T("Aksi lain untuk", "More actions for")} ${esc(s._n)}">⋯</summary><div class="rmenu-p"><button type="button" class="rm-i" data-lid="${s.id}">📊 ${T("Laporan murid", "Student report")}</button><button type="button" class="rm-i" data-a="copyPortal" data-id="${s.id}">🔗 ${T("Salin link Portal Orang Tua", "Copy parent portal link")}</button><button type="button" class="rm-i" data-a="copyChamp" data-id="${s.id}">🏆 ${T("Salin link Champion (tanpa portal)", "Copy Champion link (no portal)")}</button>${ROLE === "owner" ? `<button type="button" class="rm-i" data-a="kelForm" data-id="${s.id}">🚪 ${T("Berhenti dari klub", "Left the club")}</button>` : ""}<button type="button" class="rm-i dn" data-a="del" data-id="${s.id}">🗑️ ${cf == s.id ? T("Yakin hapus? Ketuk lagi", "Confirm delete? Tap again") : T("Hapus murid", "Delete student")}</button></div></details></span>${cfKel === s.id ? kelFormHtml(s) : ""}`;
addEventListener("online", () =>
  document.querySelectorAll(".hud-st").forEach((el) => {
    el.outerHTML = hudStHtml();
  }),
);
addEventListener("offline", () =>
  document.querySelectorAll(".hud-st").forEach((el) => {
    el.outerHTML = hudStHtml();
  }),
);
// simpan dulu nilai yang baru diketik sebelum layar berganti (auto-save menunggu 0,65 detik)
const flushEvalSaves = () => {
  if (evTimer && document.querySelector("[data-ev],[data-en]")) {
    clearTimeout(evTimer);
    evTimer = null;
    saveCurrentEval(true);
  }
  if (cevTimer && document.querySelector("[data-pcev],[data-pcen]")) {
    clearTimeout(cevTimer);
    cevTimer = null;
    saveCoachTeachingEval(true);
  }
};
document.addEventListener(
  "click",
  (e) => {
    if (
      e.target.closest &&
      e.target.closest(
        "[data-v],[data-ui],[data-lid],[data-champ],#mMore,[data-a=openLog],[data-a=pickCoach],[data-a=openCoachEvalLog]",
      )
    )
      flushEvalSaves();
  },
  true,
);
// konfirmasi "Yakin hapus?" tidak ikut terbawa ke halaman lain
document.addEventListener(
  "click",
  (e) => {
    const b = e.target.closest && e.target.closest("[data-v],[data-lid]");
    if (!b) return;
    const to = b.dataset.v || (b.dataset.lid ? "lap" : "");
    if (to && to !== cur) {
      cf = null;
      cfCls = null;
      cfCoach = null;
      cfReset = null;
      cfUm = null;
      cfAtt = null;
      cfEvalLog = null;
      cfParentRev = null;
      cfLulus = null;
    }
  },
  true,
);
document.addEventListener(
  "change",
  (e) => {
    if (e.target && e.target.id === "ad") flushEvalSaves();
  },
  true,
);
document.addEventListener(
  "click",
  (e) => {
    const b = e.target.closest && e.target.closest("[data-ui]");
    if (!b) return;
    const u = b.dataset.ui,
      v = b.dataset.val || "";
    if (u === "absTab") absTab = v === "rekap" ? "rekap" : "hari";
    else if (u === "iurF") iurF = v === "unpaid" || v === "paid" ? v : "all";
    else if (u === "iurUnpaid") iurF = "unpaid";
    else if (u === "pelTab") pelTab = v === "kinerja" || v === "internal" ? v : "akun";
    else if (u === "absToday") {
      ad = ymd();
      absTab = "hari";
      evSaveStatus = "";
      if (v && getUnits().includes(v)) {
        curUnit = v;
        localStorage.setItem("dojang_unit", curUnit);
        selId = "";
      }
    } else return;
    if (!b.dataset.v) {
      e.preventDefault();
      draw();
    }
  },
  true,
);
// tab Pelatih ikut tombol yang ditekan
document.addEventListener(
  "click",
  (e) => {
    const b = e.target.closest && e.target.closest("[data-a]");
    if (!b) return;
    const a = b.dataset.a;
    if (cur === "pel") {
      if (a === "pickCoachRep") pelTab = "kinerja";
      else if (a === "openCoachEvalLog") pelTab = "internal";
      else if (a === "addCoach" || a === "editCoach" || a === "stfFromCoach") pelTab = "akun";
    }
    if (a === "umEdit" || a === "edit" || a === "add" || a === "addCoach" || a === "editCoach")
      setTimeout(() => {
        const m = document.querySelector("main");
        if (m && m.scrollIntoView) m.scrollIntoView({ behavior: "smooth", block: "start" });
        else scrollTo(0, 0);
      }, 0);
  },
  true,
);
document.addEventListener("click", (e) => {
  document.querySelectorAll("details.rmenu[open]").forEach((d) => {
    if (!d.contains(e.target)) d.removeAttribute("open");
  });
});
// panel menu ⋯ selalu masuk layar (di HP tombolnya bisa berada di kiri)
document.addEventListener(
  "toggle",
  (e) => {
    const d = e.target;
    if (!d || !d.classList || !d.classList.contains("rmenu") || !d.open) return;
    const pn = d.querySelector(".rmenu-p");
    if (!pn) return;
    pn.style.left = "";
    pn.style.right = "";
    const r = pn.getBoundingClientRect();
    if (r.left < 8) {
      pn.style.left = "0";
      pn.style.right = "auto";
    }
  },
  true,
);
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t && t.id === "hudUnit") {
    curUnit = t.value || "all";
    localStorage.setItem("dojang_unit", curUnit);
    selId = "";
    draw();
  }
});
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target && e.target.classList && e.target.classList.contains("kpi-go")) {
    e.preventDefault();
    e.target.click();
  }
});
const emp = () =>
  `<div class="sec"><h2>${T("Belum ada murid di", "No students yet in")} ${esc(unitLabel())}</h2><p class="mu">${T("Tambahkan murid baru untuk unit ini, atau ubah pilihan unit di menu kiri.", "Add a new student for this unit, or switch the selected unit on the left menu.")}</p><button class="btn" data-a="add">${T("Tambah murid", "Add student")}</button> ${!S.length ? `<button class="btn ghost" data-a="seed">${T("Muat contoh data", "Load sample data")}</button>` : ""}</div>`;
function klsChips() {
  const L = [
    ...new Set(
      unitS()
        .map((s) => s.kls)
        .filter(Boolean),
    ),
  ].sort(klsSort);
  if (!L.includes(fKls)) fKls = "all";
  if (!L.length) return "";
  return `<div class="filter-chips" style="margin-top:6px"><button class="chip" data-fkls="all" aria-pressed="${fKls === "all"}">🏫 ${T("Semua kelas", "All grades")}</button>${L.map((k) => `<button class="chip" data-fkls="${esc(k)}" aria-pressed="${fKls === k}">${esc(k)}</button>`).join("")}</div>`;
}
function renderFilterBox(total) {
  const tot = total ?? unitS().length,
    BELT_CATS = getBeltCats();
  return `<div class="filter-box"><div class="filter-top"><input id="fSearchInp" type="search" placeholder="🔍 ${T("Cari nama murid...", "Search student name...")}" value="${esc(fSearch)}" style="flex:1">${fSearch || fBelt !== "all" || fKls !== "all" ? `<button class="btn ghost" data-a="resetFilter" style="padding:7px 12px">Reset</button>` : ""}</div><div class="filter-chips">${BELT_CATS.map(([k, lbl, col]) => `<button class="chip" data-fbelt="${k}" aria-pressed="${fBelt === k}">${k !== "all" ? `<span class="dot" style="background:${col};margin-right:2px"></span>` : ""}${lbl}</button>`).join("")}</div>${klsChips()}<div id="fFilterCnt" class="mu" style="font-size:12px;margin-top:8px">${isEN() ? `Showing ${tot} of ${tot} active students` : `Menampilkan ${tot} dari ${tot} murid aktif`}</div></div>`;
}
function applyAdminFilterDOM() {
  const rows = document.querySelectorAll("[data-srow]");
  if (!rows.length) return;
  const q = fSearch.trim().toLowerCase();
  rows.forEach((row) => {
    const name = row.dataset.name || "";
    const bi = +row.dataset.bi || 0;
    const ok =
      (!q || name.includes(q)) && matchBeltCat(bi, fBelt) && (fKls === "all" || (row.dataset.kls || "") === fKls);
    row.style.display = ok ? "flex" : "none";
  });
  // hitungan hanya murid aktif (baris cuti ikut tersaring tapi tidak dihitung di sini)
  const actRows = [...rows].filter((r) => r.dataset.srow !== "2"),
    actVis = actRows.filter((r) => r.style.display !== "none").length;
  const cnt = document.getElementById("fFilterCnt");
  if (cnt)
    cnt.textContent = isEN()
      ? `Showing ${actVis} of ${actRows.length} active students`
      : `Menampilkan ${actVis} dari ${actRows.length} murid aktif`;
  document
    .querySelectorAll("[data-fbelt]")
    .forEach((btn) => btn.setAttribute("aria-pressed", btn.dataset.fbelt === fBelt));
}
function getCoachRecords(incl) {
  const m = new Map(),
    arch = new Set();
  CList.forEach((c) => {
    if (c.arsip) {
      arch.add(c.id);
      arch.add(slug(c.name || c.id));
    }
  });
  const put = (rawName, extra = {}) => {
    const clean = String(rawName || "").trim();
    if (!clean) return;
    const key = slug(clean);
    if (!incl && (arch.has(key) || (extra.id && arch.has(extra.id)))) return;
    const prev = m.get(key) || {
      id: key,
      name: clean,
      gender: "",
      wa: "",
      dan: "DAN 1 Kukkiwon",
      unit: "Utama",
      bio: "",
    };
    m.set(key, { ...prev, ...extra, id: extra.id || prev.id || key, name: extra.name || prev.name || clean });
  };
  // nama yang hanya muncul di jadwal / penilaian (belum punya data pelatih) ditandai legacy, dirapikan lewat banner "Rapikan data pelatih"
  const putD = (n) => {
    const t = String(n || "").trim();
    if (t && !m.has(slug(t))) put(t, { legacy: true });
  };
  put(HEAD(), { unit: "Semua Unit" });
  CList.forEach((c) => put(c.name || c.id, c));
  J.forEach((c) => clsCoachNames(c).forEach(putD));
  E.filter((x) => !isParentCoachEvalDoc(x) && x.coach !== AI_COACH).forEach((x) => putD(x.coach));
  return [...m.values()].sort((a, b) => String(a.name).localeCompare(String(b.name), "id"));
}
function getCoaches() {
  return getCoachRecords().map((c) => c.name);
}

// ==COACH-START==
const COACH_TITLES = /\b(sabeum(?:nim)?|sabum(?:nim)?|saboenim|master|coach|kak|pak|bu|sensei|kyosanim|ssaem)\b/g;
const normN = (x) =>
  String(x || "")
    .toLowerCase()
    .replace(COACH_TITLES, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const clsSlots = (c) => {
  const days = DAY_RX.filter((d) =>
    d[1].test(
      String((c && c.h) || "")
        .toLowerCase()
        .replace(/’/g, "'"),
    ),
  ).map((d) => d[0]);
  const tm = [...String((c && c.j) || "").matchAll(/(\d{1,2})[.:](\d{2})/g)]
    .map((m) => +m[1] * 60 + +m[2])
    .filter((x) => x < 1440);
  if (!days.length || !tm.length) return null;
  const st = tm[0];
  return { days, st, en: tm[1] > st ? tm[1] : st + 90 };
};
const clsClash = (a, b) => {
  const x = clsSlots(a),
    y = clsSlots(b);
  return !!(x && y && x.days.some((d) => y.days.includes(d)) && x.st < y.en && y.st < x.en);
};
// ==COACH-END==
const coachNameById = (id) => {
  if (id === slug(HEAD())) return HEAD();
  const r = CList.find((c) => c.id === id);
  return r ? r.name || r.id : "";
};
const clsCoachNames = (c) => {
  const ns = (Array.isArray(c && c.cids) ? c.cids : []).map(coachNameById).filter(Boolean);
  return ns.length
    ? ns
    : String((c && c.p) || "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
};
const clsP = (c) => clsCoachNames(c).join(", ");
const coachMine = (x, c) =>
  (Array.isArray(x.cids) && x.cids.includes(c.id)) || clsCoachNames(x).some((n) => slug(n) === slug(c.name));
const coachClasses = (c) => J.filter((x) => coachMine(x, c));
const coachImpact = (c) => {
  const ks = slug(c.name);
  return {
    cls: coachClasses(c),
    evals: E.filter(
      (x) =>
        x.coach !== AI_COACH &&
        (isParentCoachEvalDoc(x)
          ? x.targetCoachId === c.id || slug(x.targetCoachName || "") === ks
          : slug(x.coach || "") === ks),
    ),
    acct: isHeadRec(c) ? null : acctFor(c),
  };
};
// Nama pelatih yang belum terdaftar (hanya ada di jadwal / penilaian) dikelompokkan per nama yang mirip ("Shandy" ~ "Sabeum Shandy")
function legacyGroups() {
  const reg = new Map(),
    regSlug = new Set([slug(HEAD())]);
  const addReg = (id, name) => {
    const k = normN(name);
    if (k && !reg.has(k)) reg.set(k, { id, name });
  };
  addReg(slug(HEAD()), HEAD());
  CList.forEach((c) => {
    addReg(c.id, c.name || c.id);
    regSlug.add(c.id);
    regSlug.add(slug(c.name || c.id));
  });
  const use = new Map();
  const hit = (n, f) => {
    n = String(n || "").trim();
    if (!n || regSlug.has(slug(n))) return;
    const k = slug(n),
      u = use.get(k) || { name: n, nCls: 0, nEval: 0 };
    u[f]++;
    use.set(k, u);
  };
  J.forEach((c) => {
    if (Array.isArray(c.cids) && c.cids.length) return;
    String(c.p || "")
      .split(",")
      .forEach((p) => hit(p, "nCls"));
  });
  E.filter((x) => !isParentCoachEvalDoc(x) && x.coach !== AI_COACH).forEach((x) => hit(x.coach, "nEval"));
  const g = new Map();
  use.forEach((u) => {
    const k = normN(u.name) || slug(u.name),
      e = g.get(k) || { key: k, variants: [] };
    e.variants.push(u);
    g.set(k, e);
  });
  return [...g.values()]
    .map((e) => {
      const r = reg.get(e.key);
      if (r) return { ...e, id: r.id, name: r.name, exists: true };
      const best = [...e.variants].sort(
        (a, b) => b.nCls + b.nEval - (a.nCls + a.nEval) || b.name.length - a.name.length,
      )[0];
      return { ...e, id: slug(best.name), name: best.name, exists: false };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "id"));
}
const clsNoIds = () => J.filter((c) => !(Array.isArray(c.cids) && c.cids.length) && String(c.p || "").trim());
// Ganti nama pelatih di riwayat penilaian (map: slug nama lama -> nama baru). Dokumen yang bentrok digabung.
async function rewriteEvalCoach(map) {
  const C = (n) => db.collection(n),
    done = new Map();
  let n = 0;
  for (const x of E) {
    if (isParentCoachEvalDoc(x) || x.coach === AI_COACH || !x.coach) continue;
    const nn = map.get(slug(x.coach));
    if (!nn || nn === x.coach) continue;
    const d = x.date || String(x.id || "").slice(0, 10),
      nid = d + "__" + slug(nn);
    if (nid === x.id) {
      await C("evaluations").doc(x.id).update({ coach: nn });
      n++;
      continue;
    }
    const tgt = done.get(nid) || E.find((y) => y.id === nid);
    const { id: _i, ...rest } = x;
    const doc = {
      ...rest,
      date: d,
      coach: nn,
      updatedAt: ymd() + " " + hm(),
      ev: { ...(x.ev || {}), ...((tgt && tgt.ev) || {}) },
    };
    await C("evaluations").doc(nid).set(doc);
    done.set(nid, doc);
    await C("evaluations").doc(x.id).delete();
    n++;
  }
  return n;
}
async function migApply(sel) {
  const C = (n) => db.collection(n),
    groups = legacyGroups().filter((g) => sel.has(g.key)),
    nm = new Map();
  CList.forEach((c) => nm.set(slug(c.name || c.id), { id: c.id, name: c.name || c.id }));
  nm.set(slug(HEAD()), { id: slug(HEAD()), name: HEAD() });
  for (const g of groups) {
    if (!g.exists)
      await C("coaches")
        .doc(g.id)
        .set({
          name: g.name,
          gender: "",
          wa: "",
          dan: "DAN 1 Kukkiwon",
          unit: "Semua Unit",
          bio: "",
          updatedAt: new Date().toISOString(),
        });
    g.variants.forEach((u) => nm.set(slug(u.name), { id: g.id, name: g.name }));
  }
  let nC = 0;
  for (const c of clsNoIds()) {
    const names = String(c.p || "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
      rs = names.map((n) => nm.get(slug(n)));
    const patch = { p: [...new Set(rs.map((r, i) => (r ? r.name : names[i])))].join(", ") };
    if (rs.every(Boolean)) patch.cids = [...new Set(rs.map((r) => r.id))];
    await C("classes").doc(c.id).update(patch);
    nC++;
  }
  const map = new Map();
  groups.forEach((g) => g.variants.forEach((u) => map.set(slug(u.name), g.name)));
  const nE = await rewriteEvalCoach(map);
  return { coaches: groups.filter((g) => !g.exists).length, classes: nC, evals: nE };
}
async function stripCoachFromClasses(c) {
  const C = (n) => db.collection(n);
  for (const x of coachClasses(c)) {
    const names = String(x.p || "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .filter((n) => slug(n) !== slug(c.name));
    await C("classes")
      .doc(x.id)
      .update({ p: names.join(", "), cids: (Array.isArray(x.cids) ? x.cids : []).filter((i) => i !== c.id) });
  }
}
async function archiveCoach(c) {
  const C = (n) => db.collection(n),
    base = CList.find((x) => x.id === c.id) || {
      name: c.name,
      gender: c.gender || "",
      wa: c.wa || "",
      dan: c.dan || "DAN 1 Kukkiwon",
      unit: c.unit || "Semua Unit",
      bio: c.bio || "",
    };
  const { id: _i, ...rest } = base;
  await C("coaches")
    .doc(c.id)
    .set({ ...rest, arsip: true, arsipAt: ymd(), updatedAt: new Date().toISOString() });
  await stripCoachFromClasses(c);
  const u = isHeadRec(c) ? null : acctFor(c);
  if (u && u.active) {
    try {
      await staffApi({ action: "toggle", username: u.username, active: false });
      await staffLoad();
    } catch (e) {}
  }
}
async function purgeCoach(c) {
  const C = (n) => db.collection(n),
    im = coachImpact(c);
  await stripCoachFromClasses(c);
  for (const x of im.evals) await C("evaluations").doc(x.id).delete();
  await C("coaches").doc(c.id).delete();
  if (im.acct) {
    try {
      await staffApi({ action: "delete", username: im.acct.username });
      await staffLoad();
    } catch (e) {}
  }
  try {
    const arr = JSON.parse(localStorage.getItem("dojang_coaches") || "[]").filter((x) => slug(x) !== slug(c.name));
    localStorage.setItem("dojang_coaches", JSON.stringify(arr));
  } catch (err) {}
}
async function renameCoachRefs(id, oldName, newName) {
  const C = (n) => db.collection(n);
  for (const x of J) {
    const names = String(x.p || "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    if (!names.some((n) => slug(n) === slug(oldName))) continue;
    await C("classes")
      .doc(x.id)
      .update({ p: names.map((n) => (slug(n) === slug(oldName) ? newName : n)).join(", ") });
  }
  await rewriteEvalCoach(new Map([[slug(oldName), newName]]));
  const u = acctFor({ id, name: oldName });
  if (u) {
    try {
      await staffApi({
        action: "save",
        username: u.username,
        name: newName,
        coachId: id,
        perm: u.perm,
        units: u.units,
      });
      await staffLoad();
    } catch (e) {}
  }
}
// ---- tampilan: rapikan data, hapus/arsip, arsip
const migBanner = () => {
  if (ROLE !== "owner") return "";
  const g = legacyGroups(),
    nc = clsNoIds().length;
  if (!g.length && !nc) return "";
  const prev = showMig
    ? `<div style="margin:8px 0">${g.map((x) => `<label class="tg" style="display:flex;gap:6px;align-items:flex-start;margin:4px 0"><input type="checkbox" data-mig="${esc(x.key)}" checked><span>${x.variants.map((u) => esc(u.name)).join(" + ")} → <b>${esc(x.name)}</b> <span class="mu" style="font-size:12.5px">${x.exists ? T("(sudah terdaftar)", "(already registered)") : T("(didaftarkan baru)", "(registered as new)")} · ${x.variants.reduce((t, u) => t + u.nCls, 0)} ${T("jadwal", "classes")}, ${x.variants.reduce((t, u) => t + u.nEval, 0)} ${T("penilaian", "evaluations")}</span></span></label>`).join("")}<p class="mu" style="font-size:12.5px">${T("Nama yang mirip digabung ke satu pelatih. Jadwal dihubungkan ke data pelatih dan riwayat penilaian memakai nama gabungan. Hilangkan centang untuk melewati satu kelompok.", "Similar names are merged into one coach. Schedules are linked to the coach record and evaluation history uses the merged name. Untick to skip a group.")}</p><button class="btn" data-a="migApply">${T("Terapkan", "Apply")}</button> </div>`
    : "";
  return `<div class="note" style="border-left-color:#F2B600"><b>🧹 ${T("Rapikan data pelatih", "Tidy up coach data")}</b><div class="mu" style="font-size:13px;margin:4px 0">${g.length} ${T("nama pelatih belum terdaftar / dobel", "coach names unregistered / duplicated")} · ${nc} ${T("jadwal belum terhubung ke data pelatih", "schedules not linked to a coach record")}</div>${prev}<button class="btn ghost" data-a="migPreview">${showMig ? T("Tutup", "Close") : T("Lihat & rapikan", "Review & tidy up")}</button></div>`;
};
const coachDelPanel = (c) => {
  const im = coachImpact(c);
  return `<div class="note" style="border-left-color:#C0392B;margin:-4px 0 10px"><b>${T("Hapus atau arsipkan", "Delete or archive")} ${esc(c.name)}?</b><div class="mu" style="font-size:13px;margin:6px 0">${T("Terhubung ke", "Linked to")}: ${im.cls.length} ${T("jadwal kelas", "class schedules")} · ${im.evals.length} ${T("penilaian", "evaluations")}${im.acct ? " · " + T("akun login", "login") + " " + esc(im.acct.username) : ""}</div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-a="arsipCoach" data-id="${c.id}">📦 ${T("Arsipkan (disarankan)", "Archive (recommended)")}</button><button class="btn ghost dn" data-a="delCoachNow" data-id="${c.id}">${cfNow === c.id ? T("Yakin hapus permanen?", "Really delete permanently?") : "🗑 " + T("Hapus permanen", "Delete permanently")}</button><button class="btn ghost" data-a="batalDelCoach">${T("Batal", "Cancel")}</button></div><div class="mu" style="font-size:12.5px;margin-top:6px">${T("Arsip: keluar dari jadwal & pilihan pelatih, riwayat penilaian tetap ada, akun login dinonaktifkan, bisa diaktifkan kembali. Hapus permanen: jadwal, penilaian, dan akun login ikut dibuang.", "Archive: removed from schedules & coach pickers, evaluation history kept, login disabled, can be restored. Delete permanently: schedules, evaluations and login are removed too.")}</div></div>`;
};
const archHtml = () => {
  const L = getCoachRecords(true).filter((c) => c.arsip);
  if (!L.length) return "";
  return `<div class="sec"><h2 style="cursor:pointer" data-a="toggleArsip">📦 ${T("Pelatih diarsipkan", "Archived coaches")} (${L.length}) ${showArsip ? "▾" : "▸"}</h2>${showArsip ? L.map((c) => `<div class="row"><span><b>${esc(c.name)}</b> <span class="mu">${T("diarsipkan", "archived")} ${esc(c.arsipAt || "")}</span></span><span style="display:flex;gap:8px"><button class="btn ghost" data-a="unarsipCoach" data-id="${c.id}">↩ ${T("Aktifkan kembali", "Restore")}</button><button class="btn ghost dn" data-a="delCoachNow" data-id="${c.id}">${cfNow === c.id ? T("Yakin hapus permanen?", "Really delete permanently?") : T("Hapus permanen", "Delete permanently")}</button></span></div>`).join("") : ""}</div>`;
};
const coachSched = (c) => {
  const L = coachClasses(c);
  return `<br><span class="mu" style="font-size:13px">📅 ${L.length ? L.map((x) => esc(x.h) + " " + esc(x.j) + " (" + esc(x.unit || "Utama") + ")").join(" · ") : T("belum ada jadwal kelas", "no class schedule yet")}</span>`;
};
function rememberCoach(name) {
  const n = String(name || "").trim();
  if (!n || ROLE !== "owner") return;
  localStorage.setItem("dojang_coach", n);
  const cSlug = slug(n);
  const existing = CList.find((c) => c.id === cSlug || slug(c.name) === cSlug);
  if (!existing && db) {
    db.collection("coaches")
      .doc(cSlug)
      .set({ name: n, updatedAt: new Date().toISOString() })
      .catch(() => {});
  }
}
function computeAdminCoachOnlyStats(cRec) {
  const key = cRec.id,
    nSlug = slug(cRec.name);
  const matching = CE.filter((item) => item.ev && (item.ev[key] || item.ev[nSlug]));
  const keys = [
    ["m", "Mengajar"],
    ["t", "Teknik"],
    ["k", "Komunikasi"],
    ["d", "Disiplin"],
    ["w", "Ketepatan"],
  ];
  const sums = { Mengajar: [], Teknik: [], Komunikasi: [], Disiplin: [], Ketepatan: [] };
  let lastNote = "";
  const sorted = [...matching].sort((a, b) => String(b.date || b.id || "").localeCompare(String(a.date || a.id || "")));
  sorted.forEach((item) => {
    const row = item.ev[key] || item.ev[nSlug];
    if (!row) return;
    if (!lastNote && row.n) lastNote = row.n;
    keys.forEach(([k, label]) => {
      const v = Number(row[k]);
      if (Number.isFinite(v) && v >= 1 && v <= 5) sums[label].push(v);
    });
  });
  const sk = {};
  let totScores = 0,
    cntScores = 0;
  keys.forEach(([, label]) => {
    const arr = sums[label];
    if (arr.length) {
      const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
      sk[label] = Math.round(avg * 20);
      totScores += avg;
      cntScores++;
    } else sk[label] = 0;
  });
  const pct = cntScores ? Math.round((totScores / cntScores) * 20) : 0;
  const avg5 = cntScores ? (totScores / cntScores).toFixed(1) : "–";
  return { sk, pct, avg5, sessions: sorted.length, lastNote };
}
function computeCoachStats(cRec) {
  const adm = computeAdminCoachOnlyStats(cRec);
  const key = cRec.id,
    nSlug = slug(cRec.name);
  const pReviews = E.filter(
    (x) => isParentCoachEvalDoc(x) && (x.targetCoachId === key || slug(x.targetCoachName || "") === nSlug),
  ).sort((a, b) =>
    String(b.updatedAt || b.date || b.id || "").localeCompare(String(a.updatedAt || a.date || a.id || "")),
  );
  const keys = [
    ["m", "Mengajar"],
    ["t", "Teknik"],
    ["k", "Komunikasi"],
    ["d", "Disiplin"],
    ["w", "Ketepatan"],
  ];
  const sk = {};
  let sumAll = 0,
    cntAll = 0;
  keys.forEach(([k, label]) => {
    const pVals = pReviews
      .map((r) => Number((r.ratings || {})[k]))
      .filter((v) => v >= 1 && v <= 5)
      .map((v) => v * 20);
    const hasAdmin = adm.sessions > 0 && adm.sk[label] > 0;
    const totWeight = (hasAdmin ? adm.sessions : 0) + pVals.length;
    if (totWeight > 0) {
      const wSum = (hasAdmin ? adm.sk[label] * adm.sessions : 0) + pVals.reduce((a, b) => a + b, 0);
      sk[label] = Math.round(wSum / totWeight);
      sumAll += sk[label];
      cntAll++;
    } else sk[label] = 0;
  });
  const totalEvalCount = adm.sessions + pReviews.length;
  const pct = cntAll ? Math.round(sumAll / cntAll) : 0;
  const avg5 = cntAll ? (pct / 20).toFixed(1) : "–";
  const lastNote = pReviews.find((r) => r.comment)?.comment || adm.lastNote || "";
  return {
    sk,
    pct,
    avg5,
    sessions: totalEvalCount,
    adminSessions: adm.sessions,
    parentCount: pReviews.length,
    pReviews,
    lastNote,
  };
}
function findCoachEvalDoc(date, evaluator) {
  const eSlug = slug(evaluator);
  return CE.find((x) => (x.date || String(x.id || "").slice(0, 10)) === date && slug(x.evaluator || "") === eSlug);
}
async function saveCoachTeachingEval(silent) {
  if (!db) return;
  const evalName = (coachEvalBy || HEAD()).trim() || HEAD();
  localStorage.setItem("dojang_coach_eval_by", evalName);
  const existing = findCoachEvalDoc(ad, evalName);
  const docId = existing ? existing.id : ad + "__" + slug(evalName);
  const ev = { ...((existing && existing.ev) || {}) };
  const allC = getCoachRecords();
  allC.forEach((c) => {
    if (!document.querySelector('[data-pcev="' + c.id + '"],[data-pcen="' + c.id + '"]')) return;
    const r = {};
    document.querySelectorAll('[data-pcev="' + c.id + '"]').forEach((el) => {
      if (el.value) r[el.dataset.k] = +el.value;
    });
    const n = ((document.querySelector('[data-pcen="' + c.id + '"]') || {}).value || "").trim();
    if (Object.keys(r).length || n) ev[c.id] = { ...r, n };
    else delete ev[c.id];
  });
  const updatedAt = ymd() + " " + hm();
  cevSaveStatus = T("Menyimpan otomatis...", "Auto-saving...");
  const stEl = document.getElementById("cevSt");
  if (stEl) stEl.textContent = cevSaveStatus;
  try {
    await db.collection("coach_evaluations").doc(docId).set({ date: ad, evaluator: evalName, updatedAt, ev });
    for (const c of allC) {
      if (ev[c.id]) {
        const tempList = CE.filter((x) => x.id !== docId).concat([
          { id: docId, date: ad, evaluator: evalName, updatedAt, ev },
        ]);
        const prevCE = CE;
        CE = tempList;
        const st = computeAdminCoachOnlyStats(c);
        CE = prevCE;
        const baseDoc = CList.find((x) => x.id === c.id) || {
          name: c.name,
          gender: c.gender || "",
          wa: c.wa || "",
          dan: c.dan || "DAN 1 Kukkiwon",
          unit: c.unit || "Utama",
          bio: c.bio || "",
        };
        await db
          .collection("coaches")
          .doc(c.id)
          .set({
            ...baseDoc,
            ratingSummary: { ...st.sk, pct: st.pct, sessions: st.sessions, lastNote: st.lastNote },
            updatedAt: new Date().toISOString(),
          });
      }
    }
    cevSaveStatus = T("✓ Tersimpan otomatis (", "✓ Auto-saved (") + hm() + ")";
    const stEl2 = document.getElementById("cevSt");
    if (stEl2) stEl2.textContent = cevSaveStatus;
    if (!silent) toast(T("Penilaian pelatih tersimpan!", "Coach evaluation saved!"));
  } catch (err) {
    cevSaveStatus = T("Gagal menyimpan", "Failed to save");
    const stEl3 = document.getElementById("cevSt");
    if (stEl3) stEl3.textContent = cevSaveStatus;
    if (!silent) toast(T("Gagal menyimpan penilaian pelatih", "Failed to save coach evaluation"));
  }
}
function queueCoachTeachingAutoSave() {
  cevSaveStatus = T("Mengetik...", "Typing...");
  const stEl = document.getElementById("cevSt");
  if (stEl) stEl.textContent = cevSaveStatus;
  clearTimeout(cevTimer);
  cevTimer = setTimeout(() => {
    cevTimer = null;
    saveCoachTeachingEval(true);
  }, 650);
}
function findEvalDoc(date, coach) {
  const cSlug = slug(coach);
  return E.filter((x) => !isParentCoachEvalDoc(x)).find((x) => {
    const d = x.date || String(x.id || "").slice(0, 10);
    if (d !== date) return false;
    if (!x.coach && x.id === date) return true;
    return slug(x.coach || "") === cSlug;
  });
}
async function saveCurrentEval(silent) {
  if (!db) return;
  const cName = (coachName || HEAD()).trim() || HEAD();
  rememberCoach(cName);
  const existing = findEvalDoc(ad, cName);
  const docId = existing ? existing.id : ad + "__" + slug(cName);
  const ev = { ...((existing && existing.ev) || {}) };
  activeS().forEach((s) => {
    const _els = document.querySelectorAll('[data-ev="' + s.id + '"]');
    if (!_els.length && !document.querySelector('[data-en="' + s.id + '"]')) return;
    const r = {};
    _els.forEach((i) => {
      if (i.value) r[i.dataset.k] = +i.value;
    });
    const n = ((document.querySelector('[data-en="' + s.id + '"]') || {}).value || "").trim();
    if (Object.keys(r).length || n) ev[s.id] = { ...r, n };
    else delete ev[s.id];
  });
  const updatedAt = ymd() + " " + hm();
  evSaveStatus = T("Menyimpan otomatis...", "Auto-saving...");
  const stEl = document.getElementById("evSt");
  if (stEl) stEl.textContent = evSaveStatus;
  try {
    await db.collection("evaluations").doc(docId).set({ date: ad, coach: cName, updatedAt, ev });
    evSaveStatus = T("✓ Tersimpan otomatis (", "✓ Auto-saved (") + hm() + " · " + cName + ")";
    const stEl2 = document.getElementById("evSt");
    if (stEl2) stEl2.textContent = evSaveStatus;
    if (!silent)
      toast(T("Penilaian tersimpan & Grafik Keterampilan diperbarui!", "Evaluation saved & Skill Chart updated!"));
  } catch (err) {
    evSaveStatus = T("Gagal menyimpan otomatis", "Auto-save failed");
    const stEl3 = document.getElementById("evSt");
    if (stEl3) stEl3.textContent = evSaveStatus;
    if (!silent) toast(T("Gagal menyimpan", "Failed to save"));
  }
}
function queueAutoSave() {
  evSaveStatus = T("Mengetik...", "Typing...");
  const stEl = document.getElementById("evSt");
  if (stEl) stEl.textContent = evSaveStatus;
  clearTimeout(evTimer);
  evTimer = setTimeout(() => {
    evTimer = null;
    saveCurrentEval(true);
  }, 650);
}
V.dash = () => {
  const _ses = [...A].filter((x) => x && x.id && x.ids).sort((a, b) => (String(a.id) < String(b.id) ? -1 : 1));
  // unit yang latihan di tiap sesi (dihitung sekali; dulu dihitung ulang per murid per sesi)
  const _uOf = new Map(S.map((o) => [o.id, unitsOf(o).map(slug)])),
    _sesi = unitSesi(SK_ALL(), A, Um, J),
    _sesU = _ses.map((x) => [x, new Set([...(_sesi.get(String(x.id).slice(0, 10)) || [])].map(slug))]);
  const _flag = unitS()
    .filter((s) => !s.cuti)
    .map((s) => {
      const _su = _uOf.get(s.id) || [],
        // mulai latihan: isian Mulai latihan, tanggal didaftarkan, atau hadir pertama (bukan "sejak" = tanggal sabuk sekarang)
        from = isYmd(s.masuk) ? s.masuk : isYmd(s.daftar) ? s.daftar : String((_ses.find((x) => x.ids[s.id]) || {}).id || "").slice(0, 10);
      // sesi unitnya, tanpa hari libur, masa cuti, dan sebelum mulai berlatih (yang ia hadiri selalu dihitung)
      const mine = _sesU
        .filter(([x, us]) => {
          if (!_su.some((u) => us.has(u))) return false;
          if (x.ids[s.id]) return true;
          const d = String(x.id).slice(0, 10);
          // libur dimaafkan hanya bila semua unit murid yang latihan di sesi itu sedang libur
          return (
            !(from && d < from) &&
            !inCuti(s, d) &&
            !unitsOf(s)
              .filter((u) => us.has(slug(u)))
              .every((u) => liburOn(Um, [u], d))
          );
        })
        .map((r) => r[0]);
      const l2 = mine.slice(-2);
      return mine.length >= 2 && l2.every((x) => !x.ids[s.id]) && mine.some((x) => x.ids[s.id])
        ? { s, d: l2.map((x) => String(x.id).slice(5)).join(", ") }
        : null;
    })
    .filter(Boolean);
  const _waMsg = (s) =>
    isEN()
      ? `Hello ${s._ortu || "Parent/Guardian of " + s._n}, we noticed ${s._n} was absent from the last 2 training sessions at ${CN()}. We hope all is well and look forward to seeing them again! 🙏`
      : `Halo ${s._ortu || "Orang Tua/Wali " + s._n}, kami perhatikan ananda ${s._n} belum hadir di 2 sesi latihan terakhir di ${CN()}. Semoga sehat-sehat saja ya. Kami tunggu kehadirannya kembali 🙏`;
  const _alertHtml = _flag.length
    ? `<div class="sec"><h2>⚠️ ${T("Perlu dihubungi", "Needs follow-up")} (${_flag.length})</h2><p class="mu" style="margin:0 0 6px">${T("Tidak hadir di 2 sesi latihan terakhir unitnya", "Absent from the last 2 training sessions of their unit")}</p>${_flag.map((f) => `<div class="row"><span><span class="dot" style="background:${f.s.c}"></span><b>${f.s.n}</b>${curUnit === "all" ? ` <span class="pill">${esc(f.s.unit)}</span>` : ""} <span class="mu">(${f.d})</span></span>${ROLE !== "owner" ? "" : wan(f.s.wa) ? `<a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/${wan(f.s.wa)}?text=${encodeURIComponent(_waMsg(f.s))}">${T("Hubungi via WA", "Contact via WA")}</a>` : `<span class="mu">${T("No. WA kosong", "No WA number")}</span>`}</div>`).join("")}</div>`
    : "";
  const _lb = localStorage.getItem("dojang_last_backup");
  const _bd = _lb ? Math.floor((Date.now() - new Date(_lb)) / 864e5) : null;
  const _backupNote =
    _bd === null || _bd >= 7
      ? `<div class="note">💾 ${_bd === null ? T("Data belum pernah dicadangkan dari perangkat ini.", "No backup has been made from this device yet.") : T("Cadangan terakhir " + _bd + " hari lalu.", "Last backup was " + _bd + " days ago.")} <button class="btn ghost" data-v="dat" style="margin-left:8px;padding:5px 12px">${T("Buka menu Data", "Open Data menu")}</button></div>`
      : "";
  const BL = getBL(),
    uAll = unitS(),
    act = activeS(),
    n = act.length,
    cutiN = uAll.length - n,
    // 8 sesi terakhir yang dihadiri murid di tampilan ini, tanpa hari libur
    as = [...A]
      .filter(
        (x) =>
          x &&
          x.ids &&
          act.some((s) => x.ids[s.id]) &&
          (curUnit === "all" || (_sesi.get(String(x.id || "").slice(0, 10)) || new Set()).has(unitKey(curUnit))) &&
          !liburOn(Um, curUnit === "all" ? [] : [curUnit], String(x.id || "").slice(0, 10)),
      )
      .sort((a, b) => (String(a.id || "") < String(b.id || "") ? -1 : 1))
      .slice(-8),
    w = as.map((x) => (n ? Math.round((act.filter((s) => hadirPada(s, x, uSel(curUnit), _sesi.get(String(x.id).slice(0, 10)))).length / n) * 100) : 0)),
    // lunas atau bulan ini libur (bebas iuran): tidak dihitung "belum lunas"
    paid = act.filter((s) => ((P.find((x) => x.id == ym) || {}).ids || {})[s.id] || noFee(s, ym)).length,
    rd = act.filter((s) => (s.siap || s.pct >= 70) && s.bi < 10),
    dd = BL.map((b, i) => [b[0], act.filter((s) => s.bi == i).length, b[1]]).filter((x) => x[1]),
    nc = sortNextCls(unitJ())[0],
    lu = getLogoUri();
  const _ncR = nc ? clsNext(nc, new Date()) : null,
    _now = new Date(),
    _ncToday = !!(
      _ncR &&
      (_ncR.live || Math.floor((_now.getHours() * 60 + _now.getMinutes() + _ncR.mins) / 1440) === 0)
    ),
    _cta = uAll.length
      ? `<button type="button" class="hero-cta" data-v="abs" data-ui="absToday" data-val="${_ncToday && nc.unit && curUnit !== nc.unit && getUnits().length > 1 ? esc(nc.unit) : ""}">✅ ${_ncToday ? T("Absen kelas ini", "Take attendance for this class") : T("Absen hari ini", "Today's attendance")}</button>`
      : "";
  const hero = `<div class="hero"><div class="hl"><img class="hero-logo" src="${esc(lu)}" style="${lu ? "" : "display:none"}" alt="${CNE()}"><div><span>${T("Ringkasan dojang", "Dojang summary")} · ${esc(unitLabel())}</span><h1>${T("Selamat datang, " + esc(WHO || HEAD()), "Welcome, " + esc(WHO || HEAD()))}</h1><p>${CNE()} · ${curUnit === "all" ? getUnits().map(esc).join(" & ") : esc(curUnit)}</p></div></div><div class="hr"><span>${T("Kelas berikutnya", "Next class")}</span><b>${nc ? clsWhen(nc) + "<br>" + esc(nc.j) : T("Belum ada<br>jadwal", "No schedule<br>yet")}</b><small>${nc ? esc(nc.l) + (nc.unit ? " (" + esc(nc.unit) + ")" : "") : T("Isi di menu Jadwal & Unit", "Add in Schedule & Units menu")}</small>${_cta}</div></div>`;
  const _um = umBanner(umActive(Um, curUnit), ROLE === "owner") + (ROLE === "owner" ? cutiDoneNote() : "");
  if (!uAll.length) return need() + hero + _um + emp();
  return (
    need() +
    hero +
    _um +
    `<div class="kpis"><div class="kpi kpi-go" role="button" tabindex="0" data-v="mur"><strong>${n}</strong>${T("Murid aktif", "Active students")}${cutiN ? ` (+${cutiN} ${T("cuti", "on leave")})` : ""}</div><div class="kpi kpi-go" role="button" tabindex="0" data-v="abs"><strong>${w.length ? w[w.length - 1] + "%" : "–"}</strong>${T("Hadir latihan terakhir", "Last session attendance")}${as.length ? ` <span class="mu">(${esc(fmtTgl(String(as[as.length - 1].id || "")))})</span>` : ""}</div>${ROLE !== "owner" ? "" : `<div class="kpi kpi-go" role="button" tabindex="0" data-v="iur" data-ui="iurUnpaid"><strong>${n - paid}</strong>${T("Iuran", "Tuition")} ${ym} ${T("belum lunas", "unpaid")}</div>`}<div class="kpi${ROLE === "owner" ? " kpi-go" : ""}"${ROLE === "owner" ? ' role="button" tabindex="0" data-v="uji"' : ""}><strong>${rd.length}</strong>${T("Siap diuji sabuk", "Ready for belt test")}</div></div>${_alertHtml}${ROLE !== "owner" ? "" : _backupNote}<div class="sec"><h2>${T("Sebaran sabuk", "Belt distribution")} (${esc(unitLabel())})</h2>${n ? `<div class="belt">${dd.map((x) => `<i style="width:${(x[1] / n) * 100}%;background:${x[2]}"></i>`).join("")}</div><div class="legend">${dd.map((x) => `<span><span class="dot" style="background:${x[2]}"></span>${x[0]} ${x[1]}</span>`).join("")}</div>` : `<p class="mu">${T("Semua murid di unit ini sedang cuti.", "All students in this unit are currently on leave.")}</p>`}</div><div class="${rd.length ? "grid" : "grid1"}"><div class="sec"><h2>${T("Kehadiran latihan terakhir", "Recent session attendance")}</h2>${w.length ? `<div class="bars" style="padding-top:20px">${w.map((v) => `<div style="height:${Math.max(v, 3)}%"><span>${v}</span></div>`).join("")}</div><div class="xl">${as.map((x) => `<span>${String(x.id || "").slice(5)}</span>`).join("")}</div>` : `<p class="mu">${T("Belum ada absensi. Catat di menu Absensi.", "No attendance yet. Record it in the Attendance menu.")}</p>`}</div>${rd.length ? `<div class="sec"><h2>${T("Siap diuji naik sabuk", "Ready for belt promotion")}</h2>${rd.map((s) => `<div class="row"><span><span class="dot" style="background:${s.c}"></span>${s.n} ${uTag(s)}<br><span class="mu">${s.b} → ${s.nx}</span></span><button class="btn ghost" data-lid="${s.id}">${T("Lihat laporan", "View report")}</button></div>`).join("")}</div>` : ""}</div>`
  );
};
// ===== Cuti massal =====
const cutiDone = (s) => s.cuti && isYmd(s.cutiSampai) && s.cutiSampai < ymd();
const cutiPill = (s) =>
  cutiDone(s)
    ? `<span class="pill warn">${T("Cuti selesai", "Leave ended")} ${esc(fmtTgl(s.cutiSampai))}</span>`
    : `<span class="pill leave">${T("Cuti", "On Leave")}${isYmd(s.cutiSampai) ? " " + T("s/d", "until") + " " + esc(fmtTgl(s.cutiSampai)) : ""}</span>`;
const pickPanel = (mode) =>
  `<div class="note" style="margin:12px 0 0">${
    mode === "cuti"
      ? `<b>${T("Cutikan beberapa murid sekaligus", "Put several students on leave")}</b><br><span class="mu" style="font-size:13px">${T("Centang murid di bawah (pakai pencarian/filter lalu \"Pilih semua yang tampil\" untuk cepat). Untuk libur seluruh dojang, lebih baik pakai Pengumuman → libur latihan.", "Tick students below (use search/filters, then \"Select all shown\"). For a club-wide break, use Announcements → training break instead.")}</span><div class="f" style="margin-top:10px"><div><label for="pickKet">${T("Alasan / keterangan cuti", "Leave reason")}</label><input id="pickKet" type="text" maxlength="120" value="${esc(pickKet)}" placeholder="${T("Contoh: Ujian sekolah", "e.g. School exams")}"></div><div><label for="pickSampai">${T("Cuti sampai (opsional)", "Leave until (optional)")}</label><input id="pickSampai" type="date" min="${ymd()}" value="${esc(pickSampai)}"></div></div>`
      : `<b>${T("Aktifkan lagi murid yang dipilih", "Reactivate selected students")}</b><br><span class="mu" style="font-size:13px">${T("Centang murid di bawah, lalu tekan Aktifkan.", "Tick students below, then press Reactivate.")}</span>`
  }<p style="margin:10px 0 0;display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" data-a="pickAll">${T("Pilih semua yang tampil", "Select all shown")}</button><button class="btn ghost" data-a="pickNone">${T("Kosongkan pilihan", "Clear selection")}</button>${mode === "aktif" ? `<button class="btn ghost" data-a="pickDone">${T("Pilih yang cutinya selesai", "Select those whose leave ended")}</button>` : ""}</p></div>`;
const pickBar = (mode) =>
  `<div class="stickybar" aria-live="polite"><span>☑️ <b data-pickn>${pickSel.size}</b> ${T("dipilih", "selected")}</span><span style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-a="pickApply" style="background:#fff;color:#13247C">${mode === "cuti" ? T("Cutikan", "Put on leave") : T("Aktifkan lagi", "Reactivate")} (<span data-pickn>${pickSel.size}</span>)</button><button class="btn ghost" data-a="pickCancel" style="color:#fff;border-color:#fff">${T("Batal", "Cancel")}</button></span></div>`;
const pickSync = () => document.querySelectorAll("[data-pickn]").forEach((x) => (x.textContent = pickSel.size));
// Murid yang masa cutinya sudah lewat (diisi "cuti sampai"): diingatkan di Dashboard supaya bisa diaktifkan sekaligus
const cutiDoneNote = () => {
  const L = unitS().filter(cutiDone);
  if (!L.length) return "";
  return `<div class="note" role="note">⏰ <b>${L.length} ${T("murid sudah lewat masa cutinya", "students' leave has ended")}</b>: ${L.slice(0, 6)
    .map((s) => s.n)
    .join(", ")}${L.length > 6 ? ", …" : ""} <button type="button" class="btn ghost" style="padding:4px 12px;font-size:13px;margin-left:6px" data-a="aktifDone">${cfAktifAll === "done" ? T("Yakin aktifkan " + L.length + " murid?", "Reactivate " + L.length + " students?") : T("Aktifkan semua", "Reactivate all")}</button></div>`;
};
// Simpan cuti/aktif untuk banyak murid: satu per satu (batas paket dicek server tiap murid), data ditarik sekali di akhir
async function bulkCuti(ids, on, ket, sampai) {
  const today = ymd();
  let ok = 0,
    lim = "",
    fail = 0;
  for (let i = 0; i < ids.length; i++) {
    if (ids.length > 3) toast(T("Menyimpan ", "Saving ") + (i + 1) + "/" + ids.length + "…");
    const d = on
      ? { cuti: true, cutiKet: ket || "", cutiTgl: today, cutiSampai: sampai || "" }
      : { cuti: false, cutiKet: "", cutiTgl: "", cutiSampai: "" };
    try {
      await db.collection("students").doc(ids[i]).update(d, true);
      ok++;
    } catch (e) {
      if (e && e.upgrade) {
        lim = e.message;
        break; // batas paket tercapai: murid berikutnya pasti ditolak juga
      }
      fail++;
      if (!db || (e && [401, 403, 429].includes(e.status))) break; // sesi habis / ditolak: jangan ulangi untuk murid lain
    }
  }
  await __pullQ().catch(() => {});
  const left = ids.length - ok;
  toast(
    (on
      ? T("✓ " + ok + " murid dicutikan", "✓ " + ok + " students put on leave")
      : T("✓ " + ok + " murid aktif lagi", "✓ " + ok + " students reactivated")) +
      (lim ? ". " + lim : fail ? T(" · " + left + " gagal, coba lagi", " · " + left + " failed, try again") : ""),
  );
  return ok;
}
V.mur = () => {
  const BL = getBL(),
    f = ed,
    uAll = unitS(),
    act = activeS(),
    cuti = uAll.filter((s) => s.cuti);
  const actCnt = act.length,
    cutiCnt = cuti.length,
    units = getUnits();
  const defU = f ? f.unit || (curUnit === "all" ? "Utama" : curUnit) : curUnit === "all" ? "Utama" : curUnit;
  const defFeeVal = f && hasCustomFee(f) ? Number(f.fee) : "";
  const unitDL = `<datalist id="unitList">${units.map((u) => `<option value="${esc(u)}">`).join("")}</datalist>`;
  const existingParents = [...new Set(S.map((s) => s._ortu).filter(Boolean))];
  const parentDL = `<datalist id="parentList">${existingParents.map((p) => `<option value="${esc(p)}">`).join("")}</datalist>`;
  const existingWas = [...new Set(S.map((s) => s.wa).filter(Boolean))];
  const waDL = `<datalist id="waList">${existingWas.map((w) => `<option value="${esc(w)}">`).join("")}</datalist>`;
  const form = f
    ? `<div class="sec"><h2>${f.id ? T("Ubah data murid", "Edit student") : T("Murid baru", "New student")}</h2>${unitDL}${parentDL}${waDL}<p class="mu" style="margin:0 0 12px;font-size:13px">💡 <b>${T("Tip saudara kandung:", "Siblings tip:")}</b> ${T("Isi <b>Nomor WhatsApp</b> atau <b>Nama Orang Tua</b> yang sama untuk murid bersaudara agar pengingat iuran digabung dalam 1 pesan WA.", "Enter the same <b>WhatsApp Number</b> or <b>Parent Name</b> for siblings so tuition reminders are combined into 1 WA message.")}</p><div class="f"><div><label>${T("Nama Murid", "Student Name")}</label><input id="fn" type="text" value="${esc(f._n || "")}"></div><div><label>${T("Gender", "Gender")}</label><select id="fgender"><option value="">${T("Pilih gender...", "Select gender...")}</option><option value="Laki-laki" ${f.gender === "Laki-laki" ? "selected" : ""}>${T("Laki-laki", "Male")}</option><option value="Perempuan" ${f.gender === "Perempuan" ? "selected" : ""}>${T("Perempuan", "Female")}</option></select></div><div><label>${T("Nama Orang Tua / Wali", "Parent / Guardian Name")}</label><input id="fortu" type="text" list="parentList" placeholder="${T("Contoh: Bpk. Budi / Ibu Siska", "Example: Mr. Budi / Mrs. Siska")}" value="${esc(f._ortu || "")}"></div><div><label>${T("Unit Dojang (pilih atau ketik baru)", "Dojang Unit (select or type new)")}</label><input id="fu" type="text" list="unitList" placeholder="Utama / Cabang 2" value="${esc(defU)}"></div>${
        hasSekolah() || f.kls
          ? `<div><label>🏫 ${T("Kelas di sekolah (unit sekolah)", "School grade (school unit)")}</label><input id="fkls" type="text" list="klsList" maxlength="20" placeholder="${T("Contoh: 5A · kosongkan bila bukan unit sekolah", "Example: 5A · leave blank if not a school unit")}" value="${esc(f.kls || "")}"><datalist id="klsList">${[
              ...new Set(S.map((s) => s.kls).filter(Boolean)),
            ]
              .sort(klsSort)
              .map((k) => `<option value="${esc(k)}">`)
              .join("")}</datalist></div>`
          : ""
      }<div><label>${T("Usia", "Age")}</label><input id="fa" type="number" min="3" value="${f.a || ""}"></div><div><label>${T("Tanggal lahir (opsional)", "Date of birth (optional)")}</label><input id="flahir" type="date" min="1940-01-01" max="${ymd()}" value="${esc(f.lahir || "")}" title="${T("Bila diisi, usia dihitung otomatis setiap tahun", "If filled, age updates automatically every year")}"></div><div><label>${T("Mulai latihan (murid baru)", "Started training (new student)")}</label><input id="fmasuk" type="date" min="2000-01-01" value="${esc(f.masuk || (f.id ? "" : ymd()))}" title="${T("Bulan pertama ditagih sesuai aturan iuran klub (pro-rata / separuh bulan). Kosongkan untuk murid lama.", "The first month is billed by the club's tuition rule (pro-rata / half-month). Leave blank for existing students.")}"><span class="mu" style="font-size:12px">${T("Kosongkan untuk murid lama", "Leave blank for existing students")}</span></div><div><label>${T("Sabuk", "Belt")}</label><select id="fb">${BL.map((b, i) => `<option value="${i}" ${(f.bi || 0) == i ? "selected" : ""}>${b[0]}</option>`).join("")}</select></div><div><label>${T("WhatsApp orang tua", "Parent's WhatsApp")}</label><input id="fw" type="tel" list="waList" value="${esc(f.wa || "")}"></div><div><label>${T("Tarif Iuran Khusus unit utama (Rp - opsional)", "Custom Tuition Rate, home unit (Rp - optional)")}</label><input id="ffee" type="number" min="0" step="10000" placeholder="${T("Kosong = ikut unit", "Blank = unit rate")} (${rp(unitFee(defU))})" value="${defFeeVal}"></div></div>${
        units.length > 1
          ? `<div style="margin-top:14px"><label>${T("Ikut latihan juga di unit lain (opsional)", "Also trains at another unit (optional)")}</label><div class="chips" style="margin:4px 0 2px">${units
              .filter((u) => slug(u) !== slug(defU))
              .map(
                (u) =>
                  `<span style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap"><label class="chip" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" data-fu2="${esc(u)}" ${(f.unit2 || []).some((x) => slug(x) === slug(u)) ? "checked" : ""}> ${esc(u)}</label><input type="number" min="0" step="10000" data-fu2fee="${esc(u)}" aria-label="${T("Tarif di unit", "Rate at unit")} ${esc(u)}" title="${T("Tarif di unit ini. Kosong = tarif unit, 0 = gratis", "Rate at this unit. Blank = unit rate, 0 = free")}" placeholder="${T("Tarif", "Rate")} ${rp(unitFee(u))}" value="${f.feeU && okFeeV(f.feeU[slug(u)]) ? Number(f.feeU[slug(u)]) : ""}" style="width:150px;padding:6px 8px"></span>`,
              )
              .join(
                "",
              )}</div><p class="mu" style="margin:2px 0 0;font-size:12.5px">${T("Murid tampil di Absensi & Penilaian unit yang dicentang. Iuran ditagih per unit: tarif unit utama + tarif tiap unit yang dicentang (kotak tarif kosong = tarif unit itu, isi 0 bila gratis di unit itu). Libur satu unit hanya menghapus iuran unit itu.", "The student appears in Attendance & Evaluations of the ticked units. Tuition is billed per unit: home unit rate + the rate of each ticked unit (blank = that unit's rate, 0 = free at that unit). A break at one unit only removes that unit's fee.")}</p></div>`
          : ""
      }<h3 style="margin:16px 0 6px">${T("Nilai keterampilan dasar / manual (0–100, 50 = otomatis ikut penilaian kelas)", "Base / manual skill ratings (0–100, 50 = auto-sync with class evaluations)")}</h3><div class="f">${SK.map((k) => `<div><label>${skLabel(k)}</label><input data-sk="${k}" type="number" min="0" max="100" value="${(f._rawSk || f.sk || {})[k] ?? 50}"></div>`).join("")}</div><div style="margin-top:14px"><label>${T("Catatan pelatih", "Coach's note")}</label><textarea id="fo" rows="3">${esc(f._note == T("Belum ada catatan.", "No notes yet.") ? "" : f._note || "")}</textarea></div><label class="tg" style="margin-top:10px"><input type="checkbox" id="fc" ${f.cuti ? "checked" : ""}> <b>${T("Sedang Cuti", "On Leave")}</b> (${T("nonaktif sementara — dikecualikan dari absensi, penilaian, dan iuran bulanan", "temporarily inactive — excluded from attendance, evaluations, and monthly tuition")})</label><div class="f" style="margin:6px 0 10px"><div><label>${T("Alasan Cuti (opsional)", "Leave Reason (optional)")}</label><input id="fck" type="text" placeholder="${T("Contoh: Fokus ujian sekolah", "Example: School exams")}" value="${esc(f.cutiKet || "")}"></div><div><label>${T("Cuti sampai (opsional, untuk pengingat)", "Leave until (optional, for a reminder)")}</label><input id="fcs" type="date" value="${esc(f.cutiSampai || "")}"></div></div><label class="tg"><input type="checkbox" id="ff" ${f.foto ? "checked" : ""}> ${T("Orang tua mengizinkan foto dan video murid dipublikasikan (UU PDP)", "Parents consent to publishing student photos and videos")}${f.fotoTgl ? ` · <span class="pill">${T("Disetujui:", "Approved:")} ${esc(f.fotoTgl)}</span>` : ""}</label><p><button class="btn" data-a="save">${T("Simpan", "Save")}</button> <button class="btn ghost" data-a="cancel">${T("Batal", "Cancel")}</button></p></div>`
    : "";
  const pickBox = (s, mode) =>
    pickMode === mode
      ? `<input type="checkbox" data-pick="${esc(s.id)}" ${pickSel.has(s.id) ? "checked" : ""} aria-label="${T("Pilih", "Select")} ${s.n}" style="width:22px;height:22px;margin:0 10px 0 0;flex:0 0 auto">`
      : "";
  const activeListHtml = act
    .map((s) => {
      const sibs = getSiblings(s);
      return `<div class="row" data-srow="1" data-name="${esc(s._n.toLowerCase())}" data-kls="${esc(s.kls || "")}" data-bi="${s.bi}" style="flex-wrap:wrap">${pickBox(s, "cuti")}<span style="flex:1 1 0;min-width:0"><span class="dot" style="background:${s.c}"></span><b><button type="button" class="lnk" data-lid="${s.id}" title="${T("Lihat laporan murid", "View student report")}">${s.n}</button></b> ${unitPills(s)}${liburPill(s)} ${s.gender ? `<span class="pill">${isEN() ? (s.gender === "Laki-laki" ? "M" : "F") : s.gender === "Laki-laki" ? "L" : "P"}</span>` : ""} ${sibs.length ? `<span class="pill ok" title="${T("Saudara", "Siblings")}: ${esc(sibs.map((x) => x._n).join(", "))}">👨‍👩‍👧‍👦 ${T("Saudara", "Siblings")}: ${sibs.map((x) => esc(x._n)).join(", ")}</span>` : ""} ${feeParts(s).length > 1 ? `<span class="pill" title="${T("Iuran per unit", "Fee per unit")}">${feeParts(s).map((p) => rp(p.fee)).join(" + ")}/${T("bln", "mo")}</span>` : hasCustomFee(s) ? `<span class="pill">${rp(s.fee)}/${T("bln", "mo")}</span>` : ""} <span class="mu">${s.ortu ? T("Wali: ", "Guardian: ") + esc(s.ortu) + " · " : ""}${s.a || "?"} ${T("th", "yrs")} · ${s.b}${s.foto ? (s.fotoTgl ? " · " + T("izin foto", "photo consent") + " (" + esc(s.fotoTgl) + ")" : " · " + T("izin foto", "photo consent")) : " · " + T("foto belum diizinkan", "no photo consent")}</span></span>${pickMode ? "" : rowActs(s)}</div>`;
    })
    .join("");
  const cutiListHtml = cuti
    .map(
      (s) =>
        `<div class="row" data-srow="2" data-name="${esc(s._n.toLowerCase())}" data-kls="${esc(s.kls || "")}" data-bi="${s.bi}" style="flex-wrap:wrap">${pickBox(s, "aktif")}<span style="flex:1 1 0;min-width:0"><span class="dot" style="background:${s.c}"></span><b>${s.n}</b> ${unitPills(s)} ${s.gender ? `<span class="pill">${isEN() ? (s.gender === "Laki-laki" ? "M" : "F") : s.gender === "Laki-laki" ? "L" : "P"}</span>` : ""} ${cutiPill(s)} <span class="mu">${s.ortu ? T("Wali: ", "Guardian: ") + esc(s.ortu) + " · " : ""}${s.a || "?"} ${T("th", "yrs")} · ${s.b}${s.cutiKet ? " · " + esc(s.cutiKet) : ""}</span></span>${pickMode ? "" : rowActs(s)}</div>`,
    )
    .join("");
  const uLeads = curUnit === "all" ? Lz : Lz.filter((l) => (l.unit || "Utama") === curUnit);
  const ld = `<div class="sec"><h2>${T("Calon murid", "Prospective students / Trials")} (${uLeads.length})</h2>${unitDL}${uLeads.length ? "" : `<p class="mu" style="margin:0">${T("Belum ada calon murid. Catat anak yang ikut latihan percobaan di sini.", "No leads yet. Record trial-class kids here.")}</p>`}<details class="addbox"><summary>＋ ${T("Catat calon murid baru", "Record a new lead")}</summary><div class="f"><div><label>${T("Nama", "Name")}</label><input id="ln" type="text"></div><div><label>${T("Unit Dojang", "Dojang Unit")}</label><input id="lu" type="text" list="unitList" value="${esc(curUnit === "all" ? "Utama" : curUnit)}"></div><div><label>${T("Usia", "Age")}</label><input id="la" type="number"></div><div><label>WhatsApp</label><input id="lw" type="tel"></div></div><p><button class="btn" data-a="lead">${T("Catat calon murid", "Record lead")}</button></p></details>${uLeads.map((l) => `<div class="row"><span>${esc(l.n)} <span class="pill">${esc(l.unit || "Utama")}</span> <span class="mu">${esc(l.a || "")} ${T("th", "yrs")} · ${esc(l.wa || "")}</span></span><span><button class="btn ghost" data-a="conv" data-id="${l.id}">${T("Jadikan murid", "Enroll as student")}</button> <button class="btn ghost dn" data-a="dl" data-id="${l.id}">${T("Hapus", "Delete")}</button></span></div>`).join("")}</div>`;
  return (
    need() +
    `<div class="top"><h1>${T("Murid", "Students")}</h1><button class="btn" data-a="add">${T("Tambah murid", "Add student")}</button></div>` +
    form +
    (uAll.length
      ? `<div class="sec"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2 style="margin:0">${T("Murid Aktif", "Active Students")} (${actCnt}) (${esc(unitLabel())})</h2>${ROLE === "owner" && actCnt && !pickMode ? `<button class="btn ghost" data-a="pickStart" data-id="cuti">☑️ ${T("Cutikan beberapa murid", "Put several on leave")}</button>` : ""}</div>${pickMode === "cuti" ? pickPanel("cuti") : ""}${liburNoteMur(act)}<div style="height:10px"></div>${renderFilterBox(actCnt)}${actCnt ? activeListHtml : `<p class="mu">${T("Tidak ada murid aktif di filter ini.", "No active students match this filter.")}</p>`}${pickMode === "cuti" ? pickBar("cuti") : ""}</div>${cutiCnt ? `<div class="sec"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2 style="margin:0">${T("Murid Sedang Cuti", "Students on Leave")} (${cutiCnt})</h2>${ROLE === "owner" && !pickMode ? `<span style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" data-a="pickStart" data-id="aktif">☑️ ${T("Pilih untuk diaktifkan", "Select to reactivate")}</button><button class="btn ghost" data-a="aktifAll">${cfAktifAll === "all" ? T("Yakin aktifkan " + cutiCnt + " murid?", "Reactivate " + cutiCnt + " students?") : T("Aktifkan semua", "Reactivate all")}</button>${cfAktifAll === "all" ? `<button class="btn ghost" data-a="aktifAllNo">${T("Batal", "Cancel")}</button>` : ""}</span>` : ""}</div><p class="mu" style="margin:8px 0 10px">${T("Selama cuti murid tidak ditagih iuran dan tidak dihitung di absensi & penilaian. Tunggakan sebelum cuti tetap ditagih. Murid yang keluar dari klub: pakai ⋯ → Berhenti dari klub. Untuk libur latihan bersama, pakai Pengumuman → libur latihan, jadi murid tidak perlu dicutikan.", "While on leave, students are not billed and are not counted in attendance & evaluations. Arrears from before the leave are still owed. For students leaving the club: use ⋯ → Left the club. For a club-wide break, use Announcements → training break instead of leave.")}</p>${pickMode === "aktif" ? pickPanel("aktif") : ""}${cutiListHtml}${pickMode === "aktif" ? pickBar("aktif") : ""}</div>` : ""}`
      : f
        ? ""
        : emp()) +
    kelSecHtml() +
    (ROLE !== "owner" ? "" : ld)
  );
};
V.pel = () => {
  const coaches = getCoachRecords();
  const units = getUnits();
  const f = edCoach;
  const danDL = `<datalist id="danList">${DAN_RANKS.map((d) => `<option value="${esc(d)}">`).join("")}</datalist>`;
  const unitDL = `<datalist id="coachUnitList"><option value="${T("Semua Unit", "All Units")}">${units.map((u) => `<option value="${esc(u)}">`).join("")}</datalist>`;
  const coachForm = f
    ? `<div class="sec"><h2>${f.isEdit ? T("Ubah Profil Pelatih", "Edit Coach Profile") : T("Tambah Pelatih Baru", "Add New Coach")}</h2>${danDL}${unitDL}<div class="f"><div><label>${T("Nama Pelatih", "Coach Name")}</label><input id="pc_name" type="text" placeholder="${T("Contoh: Sabeum Budi", "Example: Sabeum Budi")}" value="${esc(f.name || "")}"></div><div><label>${T("Gender", "Gender")}</label><select id="pc_gender"><option value="">${T("Pilih gender...", "Select gender...")}</option><option value="Laki-laki" ${f.gender === "Laki-laki" ? "selected" : ""}>${T("Laki-laki", "Male")}</option><option value="Perempuan" ${f.gender === "Perempuan" ? "selected" : ""}>${T("Perempuan", "Female")}</option></select></div><div><label>${T("No. Telepon / WhatsApp", "Phone / WhatsApp Number")}</label><input id="pc_wa" type="tel" placeholder="0812..." value="${esc(f.wa || "")}"></div><div><label>${T("Tingkatan DAN Saat Ini", "Current DAN Rank")}</label><input id="pc_dan" type="text" list="danList" placeholder="DAN 2 Kukkiwon" value="${esc(f.dan || "DAN 1 Kukkiwon")}"></div><div><label>${T("Unit Dojang Mengajar", "Teaching Dojang Unit")}</label><select id="pc_unit">${(() => {
        const all = T("Semua Unit", "All Units"),
          cur = f.unit || all,
          opts = [all, ...units.filter((u) => u !== all)];
        if (!opts.includes(cur)) opts.push(cur);
        return opts.map((o) => `<option value="${esc(o)}" ${o === cur ? "selected" : ""}>${esc(o)}</option>`).join("");
      })()}</select></div></div><div style="margin-top:12px"><label>${T("Bio / Sertifikasi / Spesialisasi (tampil ke orang pengumuman, ringkasan bulanan)", "Bio / Certifications / Specialization (visible to parents)")}</label><textarea id="pc_bio" rows="2" placeholder="${T("Contoh: Pelatih Poomsae & Kyorugi bersertifikat Kukkiwon, sabar membimbing anak usia dini.", "Example: Kukkiwon-certified Poomsae & Kyorugi coach, experienced with young beginners.")}">${esc(f.bio || "")}</textarea></div><p style="margin-top:14px"><button class="btn" data-a="saveCoach">${T("Simpan Pelatih", "Save Coach")}</button> <button class="btn ghost" data-a="cancelCoach">${T("Batal", "Cancel")}</button></p></div>`
    : "";
  const coachListHtml = coaches
    .map((c) => {
      const st = computeCoachStats(c);
      const isCf = cfCoach === c.id;
      return `<div class="row" style="flex-wrap:wrap;gap:10px"><span><b>🥋 ${esc(c.name)}</b> <span class="pill dan">${esc(c.dan || "DAN 1 Kukkiwon")}</span> ${c.gender ? `<span class="pill">${isEN() ? (c.gender === "Laki-laki" ? "M" : "F") : c.gender === "Laki-laki" ? "L" : "P"}</span>` : ""} <span class="pill">${esc(c.unit || T("Semua Unit", "All Units"))}</span> ${st.sessions ? `<span class="pill ok">★ ${st.avg5}/5 (${st.pct}% · ${st.parentCount} ${T("ortu", "parents")})</span>` : ""}${acctPill(c)}<br><span class="mu" style="font-size:13px">${c.wa ? "📱 " + esc(c.wa) : "📱 " + T("No. telp belum diisi", "Phone not set")}${c.bio ? " · " + esc(c.bio) : ""}</span>${coachSched(c)}</span><span style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" data-a="pickCoachRep" data-id="${c.id}">📊 ${T("Laporan & Share Ortu", "Report & Parent Eval")}</button><button class="btn ghost" data-a="stfFromCoach" data-id="${c.id}">🔑 ${T("Akun login", "Login")}</button><button class="btn ghost" data-a="editCoach" data-id="${c.id}">${T("Ubah", "Edit")}</button>${isHeadRec(c) ? "" : `<button class="btn ghost dn" data-a="askDelCoach" data-id="${c.id}">${isCf ? T("Batal", "Cancel") : T("Hapus / Arsip", "Delete / Archive")}</button>`}</span></div>${isCf ? coachDelPanel(c) : ""}`;
    })
    .join("");
  const existingEval = findCoachEvalDoc(ad, coachEvalBy);
  const cevMap = (existingEval && existingEval.ev) || {};
  const evalRowsHtml = coaches
    .map((c) => {
      const x = cevMap[c.id] || {};
      return `<div class="row" style="flex-wrap:wrap"><span style="flex:1 1 220px"><b>🥋 ${esc(c.name)}</b> <span class="pill dan">${esc(c.dan || "DAN 1")}</span><br><span class="mu" style="font-size:13px">${c.gender ? esc(genderLabel(c.gender)) + " · " : ""}${esc(c.unit || T("Semua Unit", "All Units"))}</span></span><span class="ev">${[
        ["m", T("Cara Mengajar", "Teaching")],
        ["t", T("Teknik", "Technique")],
        ["k", T("Komunikasi", "Communication")],
        ["d", T("Disiplin", "Discipline")],
        ["w", T("Ketepatan", "Punctuality")],
      ]
        .map(
          ([k, l]) =>
            `<label>${l}<select data-pcev="${c.id}" data-k="${k}"><option value="">–</option>${[1, 2, 3, 4, 5].map((n) => `<option ${x[k] == n ? "selected" : ""}>${n}</option>`).join("")}</select></label>`,
        )
        .join(
          "",
        )}</span><input data-pcen="${c.id}" type="text" placeholder="${T("Catatan cara mengajar & performa", "Note on teaching style & performance")} ${esc(c.name)}..." value="${esc(x.n || "")}" style="flex:1 1 100%;margin-top:6px"></div>`;
    })
    .join("");
  const activeRep = coaches.find((c) => c.id === selCoachId) || coaches[0];
  let repSection = "",
    parentRevSection = "";
  if (activeRep) {
    selCoachId = activeRep.id;
    const st = computeCoachStats(activeRep);
    const dispSk = {
      Mengajar: st.sk.Mengajar || 80,
      Teknik: st.sk.Teknik || 80,
      Komunikasi: st.sk.Komunikasi || 80,
      Disiplin: st.sk.Disiplin || 80,
      Ketepatan: st.sk.Ketepatan || 80,
    };
    const dispPct = st.sessions ? st.pct : 0;
    const dispAvg = st.sessions ? st.avg5 : "–";
    const profUrl =
      location.origin + "/?profil_pelatih=" + encodeURIComponent(activeRep.id) + "&club=" + encodeURIComponent(CLUB_ID);
    const waMsg = isEN()
      ? `Hello Parents/Guardians, you can now view the official profile & submit your teaching evaluation for *${activeRep.name}* (${activeRep.dan || "DAN Kukkiwon"}) at ${CN()} via the link below:${NL}${profUrl}${NL}${NL}Your ratings & feedback help us continuously improve training quality for our students! 🙏`
      : `Halo Bapak/Ibu Orang Tua Murid, silakan lihat profil resmi sekaligus berikan evaluasi & masukan cara mengajar untuk pelatih *${activeRep.name}* (${activeRep.dan || "DAN Kukkiwon"}) di ${CN()} melalui tautan berikut:${NL}${profUrl}${NL}${NL}Evaluasi dan saran Bapak/Ibu sangat berarti untuk kemajuan latihan anak-anak kita! 🙏`;
    repSection = `<div class="sec" id="coachRepCard"><div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:12px;margin-bottom:14px"><div><h2>📊 ${T("Laporan Kinerja Pelatih & Share Form Evaluasi ke Orang Tua", "Coach Performance Report & Share Parent Evaluation Form")}</h2><span class="mu">${T("Skor gabungan dari evaluasi Kepala Pelatih & Orang Tua Murid", "Combined score from Head Coach & Parents evaluations")}</span></div><div style="min-width:220px"><label>${T("Pilih Pelatih", "Select Coach")}</label><select id="selCoachRep">${coaches.map((c) => `<option value="${c.id}" ${c.id === activeRep.id ? "selected" : ""}>${esc(c.name)} (${esc(c.dan || "DAN")})</option>`).join("")}</select></div></div><div class="grid" style="box-shadow:none"><div><h3 style="font-size:24px">${esc(activeRep.name)} <span class="pill dan">${esc(activeRep.dan || "DAN 1 Kukkiwon")}</span></h3><p class="mu" style="margin:4px 0 14px">${activeRep.gender ? esc(genderLabel(activeRep.gender)) + " · " : ""}${activeRep.wa ? "📱 " + esc(activeRep.wa) + " · " : ""}${activeRep.unit || T("Semua Unit", "All Units")}</p><b>${T("Skor Gabungan Cara Mengajar", "Combined Teaching Score")}: ${st.sessions ? dispAvg + "/5 (" + dispPct + "%)" : T("Belum ada evaluasi", "No evaluations yet")}</b> <span class="mu" style="font-size:13px">(${st.parentCount} ${T("ortu", "parents")}, ${st.adminSessions} ${T("internal", "internal")})</span><div class="meter"><i style="width:${dispPct}%"></i></div>${activeRep.bio ? `<p class="mu" style="margin:8px 0"><b>${T("Profil:", "Profile:")}</b> ${esc(activeRep.bio)}</p>` : ""}<h3 style="margin:14px 0 4px">${T("Catatan / Masukan Terakhir", "Latest Evaluation Note")}</h3><p style="margin:0 0 16px">${esc(st.lastNote || T("Bagikan link evaluasi di bawah ini ke orang tua murid agar mereka dapat memberi penilaian & masukan.", "Share the evaluation link below with parents so they can submit ratings & feedback."))}</p><div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(waMsg)}">📲 ${T("Share Form Evaluasi ke WA Ortu", "Share Evaluation Form to Parents WA")}</a><button class="btn ghost" data-a="copyCoachProf" data-id="${activeRep.id}">🔗 ${T("Salin Link Evaluasi Pelatih", "Copy Coach Evaluation Link")}</button></div></div><div><h3>${T("Grafik Evaluasi Mengajar", "Teaching Evaluation Radar")}</h3>${radar(dispSk)}${Object.entries(
      dispSk,
    )
      .map(
        ([k, v]) =>
          `<div class="sk"><span>${skLabel(k)}</span><div class="meter"><i style="width:${st.sessions ? v : 0}%"></i></div><b>${st.sessions ? v + "%" : "–"}</b></div>`,
      )
      .join("")}</div></div></div>`;
    const pListHtml = st.pReviews.length
      ? st.pReviews
          .map((rv) => {
            const rObj = rv.ratings || {};
            const isCf = cfParentRev === rv.id;
            return `<div class="row" style="flex-wrap:wrap;align-items:flex-start"><div style="flex:1 1 260px"><b>${esc(rv.parentName || T("Orang Tua Murid", "Student Parent"))}</b>${rv.studentName ? ` <span class="pill">${T("Murid:", "Student:")} ${esc(rv.studentName)}</span>` : ""} <span class="mu" style="font-size:12px">· ${esc(rv.date || "")}</span><div class="mu" style="font-size:13px;margin-top:3px">Mengajar: <b>${rObj.m || "–"}/5</b> · Teknik: <b>${rObj.t || "–"}/5</b> · Komunikasi: <b>${rObj.k || "–"}/5</b> · Disiplin: <b>${rObj.d || "–"}/5</b> · Ketepatan: <b>${rObj.w || "–"}/5</b></div>${rv.comment ? `<p style="margin:6px 0 0;font-size:14px">“${esc(rv.comment)}”</p>` : ""}</div><div style="display:flex;gap:6px"><button class="btn ghost dn" data-a="delParentCoachRev" data-id="${rv.id}">${isCf ? T("Yakin hapus?", "Confirm delete?") : T("Hapus", "Delete")}</button>${isCf ? `<button class="btn ghost" data-a="batalDelParentRev">${T("Batal", "Cancel")}</button>` : ""}</div></div>`;
          })
          .join("")
      : `<p class="mu">${T("Belum ada evaluasi dari orang tua untuk", "No parent evaluations yet for")} ${esc(activeRep.name)}. ${T("Klik tombol Share Form Evaluasi ke WA Ortu di atas untuk mengundang orang tua mengisi.", "Click Share Evaluation Form to Parents WA above to invite parents to submit.")}</p>`;
    parentRevSection = `<div class="sec"><h2>👨‍👩‍👧‍👦 ${T("Evaluasi & Masukan dari Orang Tua untuk", "Parent Evaluations & Feedback for")} ${esc(activeRep.name)} (${st.parentCount})</h2>${pListHtml}</div>`;
  }
  const allCLogs = [...CE].sort((a, b) =>
    String(b.updatedAt || b.date || b.id || "").localeCompare(String(a.updatedAt || a.date || a.id || "")),
  );
  const logHtml = allCLogs.length
    ? allCLogs
        .map((item) => {
          const dStr = item.date || String(item.id || "").slice(0, 10);
          const evBy = item.evaluator || T("Kepala Pelatih", "Head Coach");
          const entries = Object.entries(item.ev || {});
          const detail = entries
            .map(([cid, val]) => {
              const cObj = coaches.find((z) => z.id === cid);
              const nm = cObj ? cObj.name : cid;
              return `${esc(nm)} (M:${val.m || "–"}/T:${val.t || "–"}/K:${val.k || "–"}/D:${val.d || "–"}/W:${val.w || "–"}${val.n ? " · " + esc(val.n) : ""})`;
            })
            .join(" • ");
          return `<div class="row" style="flex-wrap:wrap;align-items:flex-start"><div style="flex:1 1 260px"><b>${esc(dStr)}</b> · <span class="pill">${esc(evBy)}</span><span class="mu" style="font-size:12px;margin-left:6px">${entries.length} ${T("pelatih dinilai", "coaches evaluated")}${item.updatedAt ? " · update " + esc(item.updatedAt) : ""}</span><div class="mu" style="font-size:13px;margin-top:4px">${detail || T("Belum ada rincian nilai", "No score details yet")}</div></div><button class="btn ghost" data-a="openCoachEvalLog" data-date="${esc(dStr)}" data-evalby="${esc(evBy)}">${T("Buka / Edit", "Open / Edit")}</button></div>`;
        })
        .join("")
    : `<p class="mu">${T("Belum ada riwayat evaluasi internal pelatih.", "No internal coach evaluation history yet.")}</p>`;
  return (
    need() +
    `<div class="top"><div><h1>${T("Pelatih, Akun Login & Evaluasi", "Coaches, Logins & Evaluation")}</h1><span class="mu">${T("Kelola profil pelatih, akun login & izin akses, evaluasi dari orang tua & penilaian internal", "Manage coach profiles, login accounts & permissions, parent evaluations & internal ratings")}</span></div><button class="btn" data-a="addCoach">+ ${T("Tambah Pelatih", "Add Coach")}</button></div>` +
    (() => {
      if (edCoach) pelTab = "akun";
      const pn = staffState.list.some((u) => u.pending);
      return segTabs("pelTab", pelTab, [
        ["akun", "🥋 " + T("Akun", "Accounts") + (pn ? " 🔔" : "")],
        ["kinerja", "📊 " + T("Kinerja", "Performance")],
        ["internal", "📝 " + T("Nilai internal", "Internal")],
      ]);
    })() +
    (pelTab === "akun"
      ? coachForm +
        migBanner() +
        `<div class="sec"><h2>🥋 ${T("Daftar Pelatih Terdaftar", "Registered Coaches")} (${coaches.length})</h2>${coachListHtml}</div>${archHtml()}` +
        staffSectionHtml()
      : pelTab === "kinerja"
        ? repSection + parentRevSection ||
          `<div class="sec"><p class="mu">${T("Belum ada pelatih. Tambahkan di tab Pelatih & akun.", "No coaches yet. Add one in the Coaches & logins tab.")}</p></div>`
        : `<div class="sec"><div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:12px;margin-bottom:14px"><div><h2>📝 ${T("Penilaian Internal Cara Mengajar Pelatih", "Internal Coach Teaching Evaluation")}</h2><span class="mu">${T("Penilaian dari Kepala Pelatih / Pengurus · Skala 1–5 · Auto-save aktif", "Evaluation by Head Coach / Management · Scale 1–5 · Auto-save enabled")}</span></div><div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end"><div><label>${T("Tanggal Evaluasi", "Evaluation Date")}</label><input id="ad" type="date" value="${ad}"></div><div><label>${T("Penilai", "Evaluator")}</label><input id="coachEvalByInp" type="text" value="${esc(coachEvalBy)}" placeholder="${esc(HEAD())} / Pengurus"></div><span id="cevSt" class="pill">${esc(cevSaveStatus || (existingEval ? T("Tersimpan", "Saved") : T("Siap diisi (auto-save)", "Ready (auto-save)")))}</span></div></div>${evalRowsHtml}<p style="margin-top:14px"><button class="btn" data-a="saveCoachEvalNow">${T("Simpan Penilaian Internal", "Save Internal Evaluation")}</button></p></div><div class="sec"><h2>📜 ${T("Log Riwayat Penilaian Internal", "Internal Evaluation History Log")} (${allCLogs.length} ${T("sesi", "sessions")})</h2>${logHtml}</div>`)
  );
};
// ===== Pengumuman (khusus admin): tampil di Portal Orang Tua & Dashboard selama tanggal berlaku =====
const umText = (u) =>
  "📢 *" +
  (u.judul || T("Pengumuman", "Announcement")) +
  "*" +
  (u.unit ? " (" + u.unit + ")" : "") +
  (u.libur && isYmd(u.liburDari) && isYmd(u.liburSampai)
    ? NL + "🏖️ " + T("Libur latihan: ", "No training: ") + fmtRange(u.liburDari, u.liburSampai)
    : "") +
  (u.isi ? NL + u.isi : "") +
  NL +
  NL +
  "— " +
  CN();
V.pan = () => {
  const su = __role === "superadmin" && !__club;
  return `${langBarHtml()}<div class="top"><div><h1>📖 ${T("Panduan", "Guide")}</h1><span class="mu">${T("Video singkat cara memakai tiap fitur. Bisa juga dibuka tanpa login di", "Short how-to videos. Also available without signing in at")} <code>${esc(location.origin)}/?panduan=1</code></span></div></div>${guideHtml(su ? ["super", "admin"] : ["admin", "champion", "ortu"])}`;
};
// Bagian khusus pengumuman libur: bulan yang dibebaskan dari iuran + penjelasan apa yang otomatis terjadi
const umBebasSel = (e) => {
  const ms = monthsIn(e.liburDari, e.liburSampai);
  // belum pernah diatur: bulan yang seluruhnya libur dicentang otomatis
  return Array.isArray(e.bebasIuran) ? e.bebasIuran.filter((m) => ms.some((x) => x.m === m)) : ms.filter((x) => x.full).map((x) => x.m);
};
const umLiburBox = (e, today) => {
  if (!e.libur) return "";
  const ms = monthsIn(e.liburDari || today, e.liburSampai || e.liburDari || today),
    sel = umBebasSel({ ...e, liburDari: e.liburDari || today, liburSampai: e.liburSampai || e.liburDari || today });
  // ringkasan tanggal: supaya jelas kapan libur mulai (sebelum itu latihan tetap seperti biasa)
  const sum =
    isYmd(e.liburDari) && isYmd(e.liburSampai) && e.liburSampai >= e.liburDari
      ? `<div style="margin-bottom:8px">🗓️ <b>${T("Libur", "Break")} ${esc(fmtRange(e.liburDari, e.liburSampai))}</b> (${Math.round((Date.parse(e.liburSampai) - Date.parse(e.liburDari)) / 864e5) + 1} ${T("hari", "days")})${e.liburDari > today ? ". " + T("Sebelum " + fmtTgl(e.liburDari) + " latihan tetap seperti biasa dan murid tidak ditandai libur.", "Before " + fmtTgl(e.liburDari) + " training continues as usual and students are not marked as on break.") : ""}</div>`
      : `<div style="margin-bottom:8px;color:var(--rd)">🗓️ ${T("Isi tanggal libur dari & sampai.", "Fill in the break start & end dates.")}</div>`;
  return `<div class="note" style="margin-top:12px">${sum}<b>${T("Selama libur, otomatis:", "During the break, automatically:")}</b><br>✓ ${T("Tanggal libur tidak dihitung sebagai sesi, jadi persentase kehadiran murid tidak turun", "Break days are not counted as sessions, so attendance does not drop")}<br>✓ ${T("Kelas berikutnya di Dashboard & Portal melompati hari libur", "Next class on the Dashboard & Portal skips break days")}<br>✓ ${T("Pengumuman hilang sendiri setelah hari terakhir libur", "The announcement disappears after the last day off")}<br>✓ ${T("Murid tidak perlu dicutikan", "No need to put students on leave")}${ms.length ? `<div style="margin-top:10px">${iuranMode() === "prorata" ? `<b>${T("Potong iuran bulan:", "Reduce tuition for:")}</b> <span class="mu" style="font-size:12.5px">(${T("centang bila hari libur di bulan itu tidak ditagih; iuran dipotong pro-rata per hari", "tick if break days in that month are not billed; tuition is pro-rated per day")})</span>` : `<b>${T("Bebas iuran bulan:", "No tuition for:")}</b> <span class="mu" style="font-size:12.5px">(${T("centang bila iuran bulan itu tidak ditagih", "tick if that month is not billed")})</span>`}<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:6px">${ms.map((x) => `<label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" data-umbebas="${x.m}" ${sel.includes(x.m) ? "checked" : ""}> ${esc(fmtBulan(x.m))}${x.full ? "" : ` <span class="mu" style="font-size:12px">(${T("sebagian", "partial")})</span>`}</label>`).join("")}</div></div>` : ""}</div>`;
};
V.umum = () => {
  const units = getUnits(),
    today = ymd(),
    e = edUm || umDraft;
  const list = [...Um].sort((a, b) => String(b.mulai || "").localeCompare(String(a.mulai || "")));
  const st = (u) => (String(u.sampai || "") < today ? "end" : String(u.mulai || "") > today ? "soon" : "on");
  const row = (u) => {
    const s0 = st(u);
    return `<div class="row" style="flex-wrap:wrap;align-items:flex-start;gap:10px"><span style="flex:1 1 260px;min-width:0"><b>${esc(u.judul || "")}</b> <span class="pill">${esc(u.unit || T("Semua unit", "All units"))}</span> ${s0 === "on" ? `<span class="pill ok">${T("Sedang tampil", "Showing")}</span>` : s0 === "soon" ? `<span class="pill">${T("Terjadwal", "Scheduled")}</span>` : `<span class="pill leave">${T("Selesai", "Ended")}</span>`}<br>${u.libur && isYmd(u.liburDari) ? `<span class="pill leave">🏖️ ${T("Libur", "Break")} ${esc(fmtRange(u.liburDari, u.liburSampai))}</span>${Array.isArray(u.bebasIuran) && u.bebasIuran.length ? ` <span class="pill">${iuranMode() === "prorata" ? T("Iuran dipotong", "Fee reduced") : T("Bebas iuran", "No fee")}: ${u.bebasIuran.map((m) => esc(fmtBulan(m))).join(", ")}</span>` : ""}<br>` : ""}<span class="mu" style="font-size:13px">${T("Tampil", "Shown")} ${esc(fmtTgl(u.mulai))} – ${esc(fmtTgl(u.sampai))}</span>${u.isi ? `<div style="white-space:pre-line;margin-top:4px;overflow-wrap:anywhere">${esc(u.isi)}</div>` : ""}</span><span style="display:flex;gap:8px;flex-wrap:wrap">${s0 === "on" ? `<button class="btn ghost" data-a="umEnd" data-id="${esc(u.id)}">${T("Akhiri sekarang", "End now")}</button>` : ""}<button class="btn ghost" data-a="umCopy" data-id="${esc(u.id)}">${T("Salin untuk WA", "Copy for WA")}</button><button class="btn ghost" data-a="umEdit" data-id="${esc(u.id)}">${T("Ubah", "Edit")}</button><button class="btn ghost" style="color:var(--rd)" data-a="umDel" data-id="${esc(u.id)}">${cfUm === u.id ? T("Yakin hapus?", "Confirm delete?") : T("Hapus", "Delete")}</button></span></div>`;
  };
  return (
    need() +
    `<div class="top"><div><h1>📢 ${T("Pengumuman", "Announcements")}</h1><span class="mu">${T("Tampil di atas Portal Orang Tua dan Dashboard selama tanggal berlaku.", "Shown at the top of the Parent Portal and Dashboard while active.")}</span></div></div>` +
    (() => {
      const _f = `<div class="sec"><h2>${e.id ? T("Ubah pengumuman", "Edit announcement") : T("Buat pengumuman", "New announcement")}</h2><label class="tg" style="margin:0 0 12px"><input type="checkbox" id="umLibur" ${e.libur ? "checked" : ""}> 🏖️ ${T("Ini pengumuman libur latihan", "This is a training break")}</label><div class="f"><div><label for="umJudul">${T("Judul", "Title")}</label><input id="umJudul" type="text" maxlength="120" value="${esc(e.judul || "")}" placeholder="${T("Contoh: Libur latihan 25 Desember", "e.g. No training on 25 December")}"></div><div><label for="umUnit">${T("Untuk unit", "For unit")}</label><select id="umUnit"><option value="">${T("Semua unit", "All units")}</option>${(e.unit && !units.some((u) => unitEq(u, e.unit)) ? [...units, e.unit] : units).map((u) => `<option value="${esc(u)}" ${e.unit && unitEq(e.unit, u) ? "selected" : ""}>${esc(u)}</option>`).join("")}</select></div>${
        e.libur
          ? `<div><label for="umLDari">${T("Libur dari", "Break from")}</label><input id="umLDari" type="date" value="${esc(e.liburDari || "")}"></div><div><label for="umLSampai">${T("Libur sampai (hari terakhir libur)", "Break until (last day off)")}</label><input id="umLSampai" type="date" value="${esc(e.liburSampai || "")}"></div><div><label for="umMulai">${T("Umumkan mulai", "Announce from")}</label><input id="umMulai" type="date" value="${esc(e.mulai || today)}"></div>`
          : `<div><label for="umMulai">${T("Tampil mulai", "Show from")}</label><input id="umMulai" type="date" value="${esc(e.mulai || today)}"></div><div><label for="umSampai">${T("Tampil sampai", "Show until")}</label><input id="umSampai" type="date" value="${esc(e.sampai || addDays(today, 7))}"></div>`
      }</div>${umLiburBox(e, today)}<label for="umIsi" style="display:block;margin-top:10px">${T("Isi pengumuman", "Message")}</label><textarea id="umIsi" rows="4" maxlength="1500" style="width:100%;box-sizing:border-box" placeholder="${T("Tulis informasinya di sini...", "Write the details here...")}">${esc(e.isi || "")}</textarea><p style="display:flex;gap:10px;flex-wrap:wrap;margin:12px 0 0"><button class="btn" data-a="umSave">${e.id ? T("Simpan perubahan", "Save changes") : T("Terbitkan", "Publish")}</button>${e.id ? `<button class="btn ghost" data-a="umCancel">${T("Batal", "Cancel")}</button>` : ""}</p></div>`,
        _l = `<div class="sec"><h2>${T("Daftar pengumuman", "All announcements")} (${list.length})</h2>${list.length ? list.map(row).join("") : `<p class="mu">${T("Belum ada pengumuman.", "No announcements yet.")}</p>`}</div>`;
      return e.id ? _f + _l : _l + _f;
    })()
  );
};
// ==IURAN-START== (diuji oleh tests/prorata.test.js)
// Aturan iuran saat cuti / libur (settings/iuran): "separuh" (bawaan) atau "prorata". Lihat iuranBulan di app-core.js.
const iuranMode = () => {
  const d = (__cache.settings || []).find((x) => x.id === "iuran");
  return d && d.mode === "prorata" ? "prorata" : "separuh";
};
// Rincian iuran murid s di bulan m: {amt, full, off, days, why}
const iurOf = (s, m) => iuranBulan(Um, s, m, feeParts(s, m), iuranMode());
// Bagian satu unit u dari rincian r (murid 2 unit: iuran dipecah per unit). u kosong = seluruhnya.
const partOf = (r, s, u) => {
  if (!u) return r;
  if (r.parts) return r.parts.find((p) => unitEq(p.u, u)) || { amt: 0, full: 0, off: 0, days: r.days, why: "" };
  return unitEq((s && s.unit) || "Utama", u) ? r : { amt: 0, full: 0, off: 0, days: r.days, why: "" };
};
// Yang ditagih bulan m (sudah dipotong cuti/libur); u = hanya bagian unit itu
const dueOf = (s, m, u) => partOf(iurOf(s, m), s, u).amt;
// Nominal per unit saat ditandai lunas: tagihan bulan itu (tarif penuh bila ditandai lunas walau bebas iuran penuh)
const paidSnap = (s, m) => {
  const r = iurOf(s, m),
    ps = r.parts || [{ u: (s && s.unit) || "Utama", amt: r.amt, full: r.full }],
    o = {};
  ps.forEach((p) => (o[p.u] = r.amt ? p.amt : p.full));
  return o;
};
// Uang yang masuk dari murid yang ditandai lunas: nominal yang disimpan saat dicentang (tarif lama tetap),
// atau dihitung bila belum ada catatannya
const paidAmt = (s, m, u) => {
  const pd = (typeof P !== "undefined" ? P : []).find((x) => x && x.id == m),
    rec = pd && pd.amt && pd.amt[s.id] && typeof pd.amt[s.id] === "object" ? pd.amt[s.id] : paidSnap(s, m);
  return Object.entries(rec).reduce((t, [k, v]) => t + (!u || unitEq(k, u) ? Number(v) || 0 : 0), 0);
};
// Bulan m tidak ditagih untuk murid s: "libur" (pengumuman libur bebas iuran), "cuti" (cuti sebagian besar / seluruh bulan)
// atau "baru" (belum mulai latihan); "" = ditagih
const noFee = (s, m, u) => {
  const w = partOf(iurOf(s, m), s, u).why;
  return w === "libur" || w === "cuti" || w === "baru" ? w : "";
};
const bebasTxt = (w) =>
  w === "libur"
    ? "🏖️ " + T("Libur, bebas iuran", "Break, no fee")
    : w === "baru"
      ? "🆕 " + T("Belum mulai latihan", "Not started yet")
      : "💤 " + T("Cuti, bebas iuran", "Leave, no fee");
// Kotak pengaturan aturan iuran di menu Iuran (khusus admin klub)
const iurRuleBox = () => {
  if (ROLE !== "owner") return "";
  const m = iuranMode(),
    opt = (v, t, d) =>
      `<label class="tg" style="align-items:flex-start;margin:0 0 10px"><input type="radio" name="iurRule" data-iurrule="${v}" ${m === v ? "checked" : ""} style="margin-top:3px"> <span><b>${t}</b><br><span class="mu" style="font-size:13px">${d}</span></span></label>`;
  return `<details class="tipbox"><summary>⚙️ ${T("Aturan iuran saat cuti / libur", "Tuition rule for leave / breaks")}: ${m === "prorata" ? T("Pro-rata", "Pro-rata") : T("Separuh bulan", "Half-month")}</summary><div class="sec" style="margin:6px 0 14px">${opt(
    "separuh",
    T("Separuh bulan", "Half-month"),
    T("Bulan bebas iuran bila murid cuti minimal separuh bulan, atau bulan itu dicentang \"bebas iuran\" di pengumuman libur. Selain itu tarif penuh.", "A month is free if the student is on leave for at least half of it, or the month is ticked \"no fee\" in a break announcement. Otherwise full rate."),
  )}${opt(
    "prorata",
    T("Pro-rata (per hari)", "Pro-rata (per day)"),
    T("Iuran dipotong sesuai jumlah hari cuti, ditambah hari libur di bulan yang dicentang di pengumuman libur. Dibulatkan ke Rp 1.000. Contoh: tarif Rp 300.000, cuti 10 hari di bulan 30 hari → ditagih Rp 200.000.", "Tuition is reduced by the number of days on leave, plus break days in months ticked in a break announcement. Rounded to Rp 1,000. Example: Rp 300,000 rate, 10 days of leave in a 30-day month → billed Rp 200,000."),
  )}<p class="mu" style="margin:0;font-size:12.5px">${T("Berlaku untuk daftar iuran, tunggakan, rekap, Portal Orang Tua, dan Tanya Dojang.", "Applies to the tuition list, arrears, recap, Parent Portal and Ask Dojang.")}</p></div></details>`;
};
// Label potongan pro-rata, mis. "pro-rata 21/31 hari" ("" bila tidak dipotong sebagian)
// Murid beberapa unit: per unit yang dipotong, mis. "Chevalier PIK 2 libur" atau "Terazza 21/31 hari".
const proLbl = (s, m, u) => {
  const r = partOf(iurOf(s, m), s, u),
    pr = (x) => T("pro-rata " + (x.days - x.off) + "/" + x.days + " hari", "pro-rated " + (x.days - x.off) + "/" + x.days + " days");
  if (r.why !== "prorata") return "";
  if (!r.parts) return pr(r);
  return r.parts
    .filter((p) => p.why)
    .map((p) => p.u + " " + (p.why === "libur" ? T("libur", "on break") : p.why === "cuti" ? T("cuti", "on leave") : p.why === "baru" ? T("belum mulai", "not started") : pr(p)))
    .join(", ");
};
// ==IURAN-END==
// ==ATTCALC-START== (diuji oleh tests/libur.test.js)
// Kehadiran total tiap murid (%): hadir dibagi sesi unitnya sendiri. Sesi = tanggal yang ada murid dari unit itu hadir
// (unit utama + unit tambahan), tidak termasuk hari libur unit itu, sebelum murid terdaftar, atau selama murid cuti.
// Dulu pembaginya semua tanggal absensi semua unit, jadi kehadiran turun saat libur atau saat unit lain latihan.
// m (opsional) = hanya tanggal di bulan "YYYY-MM". Hasil: Map id -> {h: hadir, n: jumlah sesi, pct}
// o.all = semua murid klub (penentu sesi), o.jad = jadwal kelas, o.unit = hanya sesi unit itu (laporan per unit),
// o.dari(s) = hanya sesi sejak tanggal itu (progres sabuk: sejak sabuk sekarang)
const unitKey = (u) => String(u || "").trim().toLowerCase();
const unitKeys = (s) => [...new Set([s.unit || "Utama", ...(Array.isArray(s.unit2) ? s.unit2 : [])].map(unitKey).filter(Boolean))];
// Isi centang hadir (attendance.ids[murid]): true, atau untuk murid 2 unit nama unit tempat ia latihan ("terazza" / "terazza|chevalier pik 2").
// true pada murid 2 unit = centang lama / dari tampilan Semua unit: unitnya tidak tercatat, jadi diperkirakan lewat unitSesi.
const attUnits = (v, units) => (typeof v === "string" ? v.split("|").map(unitKey).filter((u) => units.includes(u)) : []);
// Di unit mana saja murid hadir pada tanggal itu. ses = unit yang latihan hari itu (unitSesi)
const hadirDi = (v, units, ses) => {
  if (!v) return [];
  const ex = attUnits(v, units);
  return ex.length ? ex : units.length === 1 ? units : units.filter((u) => ses && ses.has(u));
};
// Unit yang benar-benar latihan di tiap tanggal: Map tanggal -> Set(unitKey).
// Bukti pasti: murid satu unit, atau centang yang mencatat unitnya. Centang lama murid 2 unit tidak membuktikan keduanya
// (latihan di unit A bukan sesi unit B): bila tidak ada bukti pasti, dipakai jadwal hari itu (yang tidak libur), lalu unit utamanya.
// Sama dengan unitSesi di functions/api/_libur.js.
function unitSesi(all, att, um, jad) {
  const of = new Map((all || []).map((s) => [s.id, unitKeys(s)])),
    hari = new Map(),
    out = new Map();
  (jad || []).forEach((c) => {
    const k = unitKey((c && c.unit) || "Utama"),
      h = String((c && c.h) || "").toLowerCase().replace(/’/g, "'");
    DAY_RX.forEach(([n, rx]) => rx.test(h) && (hari.get(k) || hari.set(k, new Set()).get(k)).add(n));
  });
  (att || []).forEach((x) => {
    if (!x || !x.ids || typeof x.ids !== "object") return;
    const d = String(x.id || "").slice(0, 10),
      us = [],
      pasti = new Set(),
      ses = new Set(out.get(d) || []);
    Object.keys(x.ids).forEach((k) => {
      const u = of.get(k);
      if (!x.ids[k] || !u) return;
      const ex = u.length === 1 ? u : attUnits(x.ids[k], u);
      if (ex.length) ex.forEach((e) => pasti.add(e));
      else us.push(u);
    });
    const wd = new Date(d + "T00:00:00Z").getUTCDay();
    pasti.forEach((u) => ses.add(u));
    us.forEach((u) => {
      if (u.some((k) => pasti.has(k))) return;
      const j = u.filter((k) => (hari.get(k) || new Set()).has(wd) && !liburOn(um, [k], d));
      (j.length ? j : [u[0]]).forEach((k) => ses.add(k));
    });
    out.set(d, ses);
  });
  return out;
}
function attCalc(L, att, um, m, o = {}) {
  const uDates = new Map(),
    only = o.unit ? unitKey(o.unit) : "",
    unitsOf = new Map(L.map((s) => [s.id, unitKeys(s).filter((u) => !only || u === only)])),
    // hadir pada catatan x; laporan satu unit: hanya bila hadirnya di unit itu
    hadirX = (s, x) => !!x.ids[s.id] && (!only || hadirDi(x.ids[s.id], unitKeys(s), sesi.get(String(x.id).slice(0, 10))).includes(only)),
    sesi = unitSesi(o.all || L, att, um, o.jad);
  const liburD = new Map();
  (att || []).forEach((x) => {
    if (!x || !x.ids || typeof x.ids !== "object") return;
    const d = String(x.id || "").slice(0, 10);
    if (m && !d.startsWith(m)) return;
    sesi.get(d).forEach((u) => {
      let st = uDates.get(u);
      if (!st) uDates.set(u, (st = new Map()));
      st.set(d, x);
    });
  });
  const isLib = (u, d) => {
    const k = u + "|" + d;
    if (!liburD.has(k)) liburD.set(k, !!liburOn(um, [u], d));
    return liburD.get(k);
  };
  const out = new Map();
  L.forEach((s) => {
    // mulai latihan: isian Mulai latihan, tanggal didaftarkan, atau hadir pertama.
    // Bukan s.sejak: itu tanggal sabuk sekarang (berganti tiap naik sabuk).
    // Unit tambahan di laporan satu unit: sejak hadir pertama di unit itu (bisa ditambahkan jauh setelah murid mendaftar).
    const awal = (cek) =>
        (att || []).reduce((f, x) => {
          const d = String((x && x.id) || "").slice(0, 10);
          return x && x.ids && typeof x.ids === "object" && cek(x) && (!f || d < f) ? d : f;
        }, ""),
      reg = isYmd(s.masuk) ? s.masuk : isYmd(s.daftar) ? s.daftar : "",
      from = (only && only !== unitKeys(s)[0] && awal((x) => hadirX(s, x))) || reg || awal((x) => x.ids[s.id]),
      mulai = (o.dari && o.dari(s)) || "",
      cr = cutiRanges(s),
      cutiD = (d) => cr.some((r) => r.dari <= d && d <= r.sampai);
    const ses = new Map();
    (unitsOf.get(s.id) || []).forEach((u) =>
      (uDates.get(u) || new Map()).forEach((x, d) => {
        if (ses.has(d) || d < mulai) return;
        const hadir = hadirX(s, x);
        // hari yang murid hadir selalu dihitung; hari lain tidak dihitung bila libur / sebelum daftar / selama cuti
        if (!hadir && ((from && d < from) || cutiD(d) || isLib(u, d))) return;
        ses.set(d, hadir);
      }),
    );
    let h = 0;
    ses.forEach((v) => v && h++);
    out.set(s.id, { h, n: ses.size, pct: ses.size ? Math.round((h / ses.size) * 100) : 0 });
  });
  return out;
}
// ==ATTCALC-END==
const SK_ALL = () => [...S, ...KS];
// kehadiran dari data yang sedang dibuka; u = hanya sesi unit itu, kosong / "all" = semua unit murid
const uSel = (u) => (u && u !== "all" ? unitKey(u) : "");
// murid s hadir di catatan x pada unit u (u kosong = di unit mana pun)
const hadirPada = (s, x, u, ses) => !!(x && x.ids && x.ids[s.id]) && (!u || hadirDi(x.ids[s.id], unitKeys(s), ses).includes(u));
// sesi latihan di bulan m untuk tampilan unit u: tanggal yang unitnya benar-benar latihan (tanpa catatan kosong)
const sesiBulan = (m, u) => {
  const k = uSel(u),
    ses = unitSesi(SK_ALL(), A, Um, J);
  return A.filter((x) => {
    const d = String((x && x.id) || "").slice(0, 10);
    return x && x.ids && d.startsWith(m) && (k ? ses.get(d).has(k) : Object.values(x.ids).some(Boolean));
  })
    .sort((a, b) => String(a.id).localeCompare(String(b.id)))
    .map((x) => ({ x, ses: ses.get(String(x.id).slice(0, 10)) }));
};
// isi centang baru untuk murid s di tampilan unit u. Murid 2 unit: unitnya ikut dicatat, centang di unit lain tetap.
const centangBaru = (s, v, u, ses, now) => {
  const units = s ? unitKeys(s) : [];
  if (!u || units.length < 2 || !units.includes(u)) return now;
  const di = hadirDi(v, units, ses).filter((x) => x !== u);
  if (now) di.push(u);
  return di.length ? units.filter((x) => di.includes(x)).join("|") : false;
};
const attOf = (L, m, u) => attCalc(L, A, Um, m, { all: SK_ALL(), jad: J, unit: u && u !== "all" ? u : "" });
// ===== Ringkasan bulanan (khusus admin) =====
const prevMonth = (m) => {
  const d = new Date(String(m) + "-01T00:00:00");
  d.setMonth(d.getMonth() - 1);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
};
// pertama kali murid tercatat: tanggal daftar, absensi pertama, atau bulan iuran pertama
const firstSeen = (s) => {
  if (isYmd(s.masuk)) return s.masuk;
  let f = /^\d{4}-\d{2}-\d{2}$/.test(String(s.daftar || "")) ? s.daftar : "9999";
  A.forEach((x) => {
    const d = String((x && x.id) || "");
    if (x && x.ids && x.ids[s.id] && d < f) f = d;
  });
  P.forEach((x) => {
    const d = String((x && x.id) || "").slice(0, 7) + "-01";
    if (x && x.ids && x.ids[s.id] && d < f) f = d;
  });
  return f;
};
// u: unit yang dihitung (null = semua). Jumlah murid ikut unit utama (L), uang iuran ikut bagian tiap unit:
// murid 2 unit menyumbang ke kedua unitnya.
function rkpCalc(m, L, u) {
  const ids = new Set(L.map((s) => s.id)),
    act = L.filter((s) => !s.cuti),
    LM = u ? S.filter((s) => inU(s, u)) : L,
    actM = LM.filter((s) => !s.cuti),
    // uang & tunggakan: termasuk murid cuti (tunggakan sebelum cuti) dan murid berhenti (sebelum berhenti)
    // cakupan: satu unit (u) atau seluruh klub (L === S); kelompok lain (mis. daftar per unit lewat L2 tanpa u) tidak ikut murid berhenti / terhapus
    whole = !u && L === S,
    LK = [...LM, ...(u ? KS.filter((s) => inU(s, u)) : whole ? KS : [])];
  const sesU = u ? unitSesi(SK_ALL(), A, Um, J) : null;
  const ses = A.filter(
    (x) =>
      x && x.ids && String(x.id || "").startsWith(m) && Object.keys(x.ids).some((k) => x.ids[k] && ids.has(k)) &&
      (!sesU || sesU.get(String(x.id).slice(0, 10)).has(unitKey(u))),
  );
  // kehadiran dihitung terhadap sesi unit murid itu sendiri, tanpa hari libur (lihat attCalc)
  const mAtt = attOf(L, m, u),
    rates = act.map((s) => mAtt.get(s.id)).filter((r) => r && r.n).map((r) => r.h / r.n);
  const att = rates.length ? Math.round((rates.reduce((a, b) => a + b, 0) / rates.length) * 100) : null;
  const pd = P.find((x) => x.id == m) || {},
    pids = pd.ids || {},
    paid = LK.filter((s) => pids[s.id]),
    bebas = actM.filter((s) => !pids[s.id] && noFee(s, m, u)),
    unpaid = LK.filter((s) => !pids[s.id] && !noFee(s, m, u) && firstSeen(s).slice(0, 7) <= m);
  // murid yang sudah dihapus: pemasukannya tetap dihitung dari nominal yang disimpan saat ditandai lunas
  const known = new Set([...S, ...KS].map((s) => s.id)),
    gone = !u && !whole ? [] : Object.keys(pids).filter((k) => pids[k] && !known.has(k) && pd.amt && pd.amt[k] && typeof pd.amt[k] === "object"),
    goneRp = gone.reduce((t, k) => t + Object.entries(pd.amt[k]).reduce((a, [x, v]) => a + (!u || unitEq(x, u) ? Number(v) || 0 : 0), 0), 0);
  const baru = L.filter((s) => firstSeen(s).slice(0, 7) === m);
  const naik = L.filter(
    (s) => Array.isArray(s.sabukHist) && s.sabukHist.some((h) => h && String(h.t || "").startsWith(m)),
  );
  const nilai = E.filter(
    (x) => x && x.ev && !isParentCoachEvalDoc(x) && String(x.date || x.id || "").startsWith(m),
  ).reduce((a, x) => a + Object.keys(x.ev).filter((k) => ids.has(k)).length, 0);
  return {
    aktif: act.length,
    cuti: L.length - act.length,
    cutiBaru: L.filter((s) => s.cuti && String(s.cutiTgl || "").startsWith(m)).length,
    baru,
    sesi: ses.length,
    att,
    masuk: paid.reduce((a, s) => a + paidAmt(s, m, u), 0) + goneRp,
    lunas: paid.length + gone.length,
    belum: unpaid.length,
    belumRp: unpaid.reduce((a, s) => a + dueOf(s, m, u), 0),
    bebas: bebas.length,
    naik,
    nilai,
  };
}
const rkpGroups = () => {
  const L = homeS();
  if (curUnit !== "all") return [];
  return getUnits()
    .map((u) => [u, L.filter((s) => (s.unit || "Utama") === u)])
    .filter((g) => g[1].length);
};
function rkpWa() {
  const L = homeS(),
    c = rkpCalc(ym, L, curUnit === "all" ? null : curUnit),
    p = rkpCalc(prevMonth(ym), L, curUnit === "all" ? null : curUnit);
  const ln = [
    "📈 *" + T("Ringkasan", "Summary") + " " + fmtBulan(ym) + "* · " + CN() + " (" + unitLabel() + ")",
    "• " +
      T("Murid aktif: ", "Active students: ") +
      c.aktif +
      (c.cuti ? " (" + T("cuti ", "on leave ") + c.cuti + ")" : ""),
    "• " +
      T("Murid baru: ", "New students: ") +
      c.baru.length +
      (c.baru.length ? " (" + c.baru.map((s) => s._n).join(", ") + ")" : ""),
    "• " +
      T("Iuran masuk: ", "Tuition collected: ") +
      rp(c.masuk) +
      " (" +
      T("bulan lalu ", "last month ") +
      rp(p.masuk) +
      ")",
    "• " +
      T("Belum lunas: ", "Unpaid: ") +
      c.belum +
      " " +
      T("murid", "students") +
      " (" +
      rp(c.belumRp) +
      ")" +
      (c.bebas ? " · " + c.bebas + " " + T("bebas iuran karena libur/cuti", "exempt due to break/leave") : ""),
    "• " +
      T("Sesi latihan: ", "Training sessions: ") +
      c.sesi +
      (c.att != null ? " · " + T("rata-rata kehadiran ", "average attendance ") + c.att + "%" : "") +
      (p.att != null ? " (" + T("bulan lalu ", "last month ") + p.att + "%)" : ""),
    "• " +
      T("Naik sabuk: ", "Belt promotions: ") +
      c.naik.length +
      (c.naik.length ? " (" + c.naik.map((s) => s._n).join(", ") + ")" : ""),
    "• " + T("Penilaian pelatih: ", "Coach evaluations: ") + c.nilai,
  ];
  const g = rkpGroups();
  if (g.length > 1) {
    ln.push("", T("*Per unit*", "*By unit*"));
    g.forEach(([u, L2]) => {
      const x = rkpCalc(ym, L2, u);
      ln.push(
        "• " +
          u +
          ": " +
          x.aktif +
          " " +
          T("aktif", "active") +
          ", " +
          x.baru.length +
          " " +
          T("baru", "new") +
          ", " +
          T("hadir ", "attendance ") +
          (x.att != null ? x.att + "%" : "–") +
          ", " +
          T("iuran ", "tuition ") +
          rp(x.masuk) +
          ", " +
          T("belum lunas ", "unpaid ") +
          x.belum,
      );
    });
  }
  return ln.join(NL);
}
function rkpCsv() {
  const q = (x) => '"' + String(x == null ? "" : x).replace(/"/g, '""') + '"';
  const H = [
    T("Unit", "Unit"),
    T("Murid aktif", "Active"),
    T("Cuti", "On leave"),
    T("Murid baru", "New"),
    T("Sesi latihan", "Sessions"),
    T("Rata-rata kehadiran (%)", "Avg attendance (%)"),
    T("Iuran masuk (Rp)", "Collected (Rp)"),
    T("Murid lunas", "Paid"),
    T("Belum lunas", "Unpaid"),
    T("Belum lunas (Rp)", "Unpaid (Rp)"),
    T("Naik sabuk", "Promotions"),
    T("Penilaian", "Evaluations"),
  ];
  const R = (name, x) => [
    name,
    x.aktif,
    x.cuti,
    x.baru.length,
    x.sesi,
    x.att == null ? "" : x.att,
    x.masuk,
    x.lunas,
    x.belum,
    x.belumRp,
    x.naik.length,
    x.nilai,
  ];
  const rows = [
    H,
    ...rkpGroups().map(([u, L2]) => R(u, rkpCalc(ym, L2, u))),
    R(T("Total", "Total") + " (" + unitLabel() + ")", rkpCalc(ym, homeS(), curUnit === "all" ? null : curUnit)),
  ];
  return "﻿" + rows.map((r) => r.map(q).join(",")).join("\r\n");
}
V.rkp = () => {
  const L = homeS(),
    pm = prevMonth(ym),
    c = rkpCalc(ym, L, curUnit === "all" ? null : curUnit),
    p = rkpCalc(pm, L, curUnit === "all" ? null : curUnit);
  const dl = (a, b, f = (x) => x) =>
    a == null || b == null
      ? ""
      : `<small class="mu" style="display:block;font-size:12.5px">${a > b ? "▲" : a < b ? "▼" : "="} ${a === b ? T("sama", "same") : f(Math.abs(a - b))} ${T("vs bulan lalu", "vs last month")}</small>`;
  const money = "font-size:clamp(20px,6.5vw,30px)";
  const kp = `<div class="kpis"><div class="kpi"><strong>${c.aktif}</strong>${T("Murid aktif (saat ini)", "Active students (now)")}${c.cuti ? ` <span class="mu">(+${c.cuti} ${T("cuti", "on leave")})</span>` : ""}</div><div class="kpi"><strong>${c.baru.length}</strong>${T("Murid baru", "New students")}${dl(c.baru.length, p.baru.length)}</div><div class="kpi"><strong style="${money}">${rp(c.masuk)}</strong>${T("Iuran masuk", "Tuition collected")} (${c.lunas})${dl(c.masuk, p.masuk, rp)}</div><div class="kpi"><strong style="${money}">${rp(c.belumRp)}</strong>${T("Belum lunas", "Unpaid")} (${c.belum} ${T("murid", "students")})${c.bebas ? ` <span class="mu">· ${c.bebas} ${T("bebas iuran (libur/cuti)", "exempt (break/leave)")}</span>` : ""}</div><div class="kpi"><strong>${c.att == null ? "–" : c.att + "%"}</strong>${T("Rata-rata kehadiran", "Average attendance")} (${c.sesi} ${T("sesi", "sessions")})${dl(c.att, p.att, (x) => x + "%")}</div><div class="kpi"><strong>${c.naik.length}</strong>${T("Naik sabuk", "Belt promotions")}${dl(c.naik.length, p.naik.length)}</div><div class="kpi"><strong>${c.nilai}</strong>${T("Penilaian pelatih", "Coach evaluations")}${dl(c.nilai, p.nilai)}</div></div>`;
  const g = rkpGroups();
  const tbl =
    g.length > 1
      ? `<div class="sec"><h2>${T("Per unit", "By unit")}</h2><div class="tbl-wrap"><table class="att-tbl"><thead><tr><th>${T("Unit", "Unit")}</th><th class="c">${T("Aktif", "Active")}</th><th class="c">${T("Baru", "New")}</th><th class="c">${T("Kehadiran", "Attendance")}</th><th class="c">${T("Iuran masuk", "Collected")}</th><th class="c">${T("Belum lunas", "Unpaid")}</th><th class="c">${T("Naik sabuk", "Promoted")}</th></tr></thead><tbody>${g
          .map(([u, L2]) => {
            const x = rkpCalc(ym, L2, u);
            return `<tr><td><b>${esc(u)}</b></td><td class="c">${x.aktif}</td><td class="c">${x.baru.length}</td><td class="c">${x.att == null ? "–" : x.att + "%"}</td><td class="c">${rp(x.masuk)}</td><td class="c">${x.belum}</td><td class="c">${x.naik.length}</td></tr>`;
          })
          .join("")}</tbody></table></div></div>`
      : "";
  const names = (t, arr) =>
    arr.length
      ? `<div class="row"><span><b>${t}</b><br><span class="mu">${arr.map((s) => esc(s._n)).join(", ")}</span></span></div>`
      : "";
  const det =
    c.baru.length || c.naik.length
      ? `<div class="sec"><h2>${T("Rincian", "Details")}</h2>${names(T("Murid baru", "New students"), c.baru)}${names(T("Naik sabuk", "Belt promotions"), c.naik)}</div>`
      : "";
  return (
    need() +
    `<div class="top"><div><h1>📈 ${T("Ringkasan bulanan", "Monthly Summary")}</h1><span class="mu">${esc(unitLabel())} · ${esc(fmtBulan(ym))}</span></div><div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap"><div><label for="ym">${T("Pilih Bulan", "Select Month")}</label><input id="ym" type="month" value="${ym}"></div><button class="btn ghost" data-a="rkpCopy">${T("Salin untuk WA", "Copy for WA")}</button><button class="btn ghost" data-a="rkpCsv">${T("Unduh CSV", "Download CSV")}</button></div></div>` +
    kp +
    tbl +
    det +
    `<p class="mu" style="font-size:12.5px">${T("Murid baru dihitung dari tanggal daftar, absensi pertama, atau iuran pertama. Kenaikan sabuk tercatat sejak fitur riwayat sabuk dipasang. Jumlah murid aktif dan cuti adalah kondisi saat ini.", "New students are counted from their sign-up date, first attendance or first payment. Belt promotions are recorded since the belt history feature was added. Active and on-leave counts reflect the current state.")}</p>`
  );
};
V.abs = () => {
  // tanggal yang dipilih libur untuk unit ini ("Semua unit": hanya libur semua unit)
  const absLibur = liburOn(Um, curUnit === "all" ? [] : [curUnit], ad);
  const uAll = unitS(),
    act = activeS(),
    r = A.find((x) => x.id == ad),
    uk = uSel(curUnit),
    sesHari = r ? unitSesi(SK_ALL(), [r], Um, J).get(ad) : null,
    // di tampilan satu unit, centang = hadir di unit itu (murid 2 unit bisa saja hadir di unit satunya)
    cek = (s) => hadirPada(s, r, uk, sesHari),
    lain = (s) => {
      const units = unitKeys(s);
      if (!r || !r.ids[s.id] || units.length < 2) return "";
      const di = hadirDi(r.ids[s.id], units, sesHari).filter((u) => u !== uk);
      return di.length
        ? ` <span class="pill">${T("hadir di", "present at")} ${unitsOf(s).filter((u) => di.includes(unitKey(u))).map(esc).join(" + ")}</span>`
        : "";
    },
    c = act.filter(cek).length,
    cutiN = uAll.length - act.length;
  const mSes = sesiBulan(ym, curUnit);
  const totSes = mSes.length;
  // per murid: sesi unitnya sendiri bulan ini, tanpa hari libur (lihat attCalc)
  const mAtt = attOf(act, ym, curUnit),
    mOf = (s) => mAtt.get(s.id) || { h: 0, n: 0, pct: 0 },
    withSes = act.filter((s) => mOf(s).n);
  const avgAtt = withSes.length ? Math.round(withSes.reduce((sum, s) => sum + mOf(s).pct, 0) / withSes.length) : 0;
  const repRows = act
    .map((s) => {
      const { h, n: nSes, pct } = mOf(s);
      const abs = nSes - h;
      const badge = nSes
        ? pct >= 80
          ? `<span class="pill ok">${pct}%</span>`
          : pct >= 50
            ? `<span class="pill">${pct}%</span>`
            : `<span class="pill warn">${pct}%</span>`
        : `<span class="mu">–</span>`;
      return `<tr><td><span class="dot" style="background:${s.c}"></span><b>${s.n}</b>${uTag(s)}</td><td class="c"><b>${h}</b></td><td class="c">${abs}</td><td class="c">${nSes}</td><td class="c">${badge}</td></tr>`;
    })
    .join("");
  const sesChips = mSes
    .map(({ x, ses }) => {
      const cnt = act.filter((s) => hadirPada(s, x, uk, ses)).length;
      const isCf = cfAtt === x.id;
      return `<span class="ses-pill"><span>📅 ${String(x.id || "").slice(5)} (${cnt}/${act.length})</span><button type="button" data-a="delAtt" data-id="${x.id}" title="${uk ? T("Hapus sesi latihan unit ini saja", "Delete this unit's session only") : T("Hapus sesi latihan ini (semua unit)", "Delete this training session (all units)")}">${isCf ? (uk ? T("Yakin hapus?", "Confirm delete?") : T("Hapus semua unit?", "Delete for all units?")) : "×"}</button>${isCf ? `<button type="button" data-a="batalDelAtt" style="color:var(--mu)">${T("Batal", "Cancel")}</button>` : ""}</span>`;
    })
    .join("");
  const repSec = `<div class="sec"><div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:12px;margin-bottom:14px"><div><h2>📊 ${T("Laporan Absensi Bulanan", "Monthly Attendance Report")} (${ym})</h2><span class="mu">${T("Total", "Total")} ${totSes} ${T("sesi tercatat · Rata-rata kehadiran", "sessions recorded · Average attendance")} ${avgAtt}%</span></div><div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap"><div><label>${T("Pilih Bulan", "Select Month")}</label><input id="ym" type="month" value="${ym}"></div><button class="btn ghost" data-a="copyAttRep">${T("Salin Ringkasan WA", "Copy WA Summary")}</button></div></div>${totSes ? `<div class="chips" style="margin-bottom:14px">${sesChips}</div>` : ""}<div class="tbl-wrap"><table class="att-tbl"><thead><tr><th>${T("Nama Murid", "Student Name")}</th><th class="c">${T("Hadir", "Present")}</th><th class="c">${T("Tidak Hadir", "Absent")}</th><th class="c">${T("Total Sesi", "Total Sessions")}</th><th class="c">${T("Persentase", "Percentage")}</th></tr></thead><tbody>${repRows}</tbody></table></div></div>`;
  return (
    need() +
    `<div class="top"><h1>${T("Absensi", "Attendance")}</h1>${absTab === "rekap" ? "" : `<div><label>${T("Tanggal latihan", "Training date")}</label><input id="ad" type="date" value="${ad}"></div>`}</div>` +
    (uAll.length
      ? segTabs("absTab", absTab, [
          ["hari", "✅ " + T("Absen harian", "Daily check-in")],
          ["rekap", "📊 " + T("Rekap bulanan", "Monthly recap")],
        ]) +
        (absTab === "rekap"
          ? repSec
          : absLibur && absLiburOk !== ad
            ? `<div class="sec"><div class="note" role="note" style="margin:0">🏖️ <b>${esc(fmtTgl(ad))} ${T("libur latihan", "is a training break")}</b>${absLibur.judul ? " · " + esc(absLibur.judul) : ""}${absLibur.unit ? ` <span class="pill">${esc(absLibur.unit)}</span>` : ""}<br>${T("Tanggal libur tidak dihitung sebagai sesi, jadi kehadiran murid tidak turun. Tidak perlu absen atau mencutikan murid.", "Break days are not counted as sessions, so attendance does not drop. No need to take attendance or put students on leave.")}</div><p style="margin:12px 0 0;display:flex;gap:10px;flex-wrap:wrap"><button class="btn ghost" data-a="absLiburOk">${T("Tetap isi absensi (ada latihan)", "Take attendance anyway")}</button>${c ? `<span class="mu" style="align-self:center">${c} ${T("murid sudah tercatat hadir", "students already marked present")}</span>` : ""}</p></div>`
            : `<div class="sec"><h2>${T("Hadir", "Present")} ${c} ${T("dari", "of")} ${act.length} ${T("murid aktif", "active students")} · ${esc(unitLabel())}${cutiN ? ` <span class="mu" style="font-size:15px">(${cutiN} ${T("cuti disembunyikan", "on leave hidden")})</span>` : ""}</h2>${renderFilterBox(act.length)}${act.map((s) => `<label class="row" data-srow="1" data-name="${esc(s._n.toLowerCase())}" data-kls="${esc(s.kls || "")}" data-bi="${s.bi}"><span><span class="dot" style="background:${s.c}"></span>${s.n} ${uTag(s)} <span class="mu">${s.b} · ${s.att}% total</span>${lain(s)}</span><input type="checkbox" data-ab="${s.id}" ${cek(s) ? "checked" : ""} style="width:24px;height:24px"></label>`).join("")}<div class="stickybar" aria-live="polite"><span>✅ ${T("Hadir", "Present")} <b>${c}</b> / ${act.length}</span><span class="sb-mu">${T("Tersimpan otomatis tiap centang", "Saved automatically on each tick")}</span></div></div>`)
      : emp())
  );
};
V.pen = () => {
  const uAll = unitS();
  if (!uAll.length) return need() + emp();
  const act = activeS();
  const coaches = getCoaches();
  const existing = findEvalDoc(ad, coachName);
  const ev = (existing && existing.ev) || {};
  const allLogs = [...E]
    .filter((x) => !isParentCoachEvalDoc(x))
    .sort((a, b) =>
      String(b.updatedAt || b.date || b.id || "").localeCompare(String(a.updatedAt || a.date || a.id || "")),
    );
  const chipsHtml = coaches
    .map(
      (c) =>
        `<button class="chip" aria-pressed="${slug(c) === slug(coachName)}" data-a="pickCoach" data-coach="${esc(c)}">🥋 ${esc(c)}</button>`,
    )
    .join("");
  const rowsHtml = act
    .map((s) => {
      const x = ev[s.id] || {};
      return `<div class="row" data-srow="1" data-name="${esc(s._n.toLowerCase())}" data-kls="${esc(s.kls || "")}" data-bi="${s.bi}" style="flex-wrap:wrap"><span style="flex:1 1 200px"><span class="dot" style="background:${s.c}"></span><b>${s.n}</b> ${uTag(s)} <span class="mu">${s.b}</span></span><span class="ev">${SK_EVAL_FIELDS.map(
        (fDef) => {
          const curVal = readEvalFieldScore(x, fDef);
          return `<label>${isEN() ? fDef.en : fDef.id}<select data-ev="${s.id}" data-k="${fDef.key}"><option value="">–</option>${[1, 2, 3, 4, 5].map((n) => `<option ${curVal == n ? "selected" : ""}>${n}</option>`).join("")}</select></label>`;
        },
      ).join(
        "",
      )}</span><input data-en="${s.id}" type="text" placeholder="${T("Catatan singkat (**tebal** = penting) dari", "Short note (**bold** = key point) from")} ${esc(coachName)}" value="${esc(x.n || "")}" style="flex:1 1 100%;margin-top:6px"></div>`;
    })
    .join("");
  const _stMap = new Map(S.map((z) => [z.id, z]));
  const logHtml = allLogs.length
    ? allLogs
        .slice(0, evLogLimit)
        .map((item) => {
          const dStr = item.date || String(item.id || "").slice(0, 10);
          const cStr = item.coach || T("Pelatih", "Coach");
          const evMap = item.ev || {};
          const entries = Object.entries(evMap);
          const _open = evLogOpen.has(item.id);
          const detail = !_open
            ? ""
            : entries
                .map(([sid, val]) => {
                  const st = _stMap.get(sid);
                  const sName = st ? st._n : T("Murid", "Student");
                  return `<div class="ev-item"><div class="ev-name"><b>${esc(sName)}</b></div><div>${formatEvalEntryScores(val)}</div>${fmtEvalNote(val)}</div>`;
                })
                .join("");
          return `<div class="row" style="flex-wrap:wrap;align-items:flex-start"><div style="flex:1 1 260px"><b>${esc(dStr)}</b> · <span class="pill">${esc(cStr)}</span><span class="mu" style="font-size:12px;margin-left:6px">${entries.length} ${T("murid dinilai", "students evaluated")}${item.updatedAt ? " · update " + esc(item.updatedAt) : ""}</span>${entries.length ? `<div style="margin-top:6px"><button class="btn ghost" data-a="evLogToggle" data-id="${esc(item.id)}" style="padding:4px 10px;font-size:12.5px">${_open ? "▲ " + T("Sembunyikan rincian", "Hide details") : "▼ " + T("Lihat rincian", "Show details")}</button></div>` : `<div class="mu" style="font-size:12.5px">${T("Belum ada rincian nilai", "No score details yet")}</div>`}${_open ? `<div class="ev-list">${detail}</div>` : ""}</div><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn ghost" data-a="openLog" data-date="${esc(dStr)}" data-coach="${esc(cStr)}">${T("Buka / Edit", "Open / Edit")}</button><button class="btn ghost dn" data-a="delEvalLog" data-id="${esc(item.id)}">${cfEvalLog === item.id ? T("Yakin hapus?", "Confirm delete?") : T("Hapus", "Delete")}</button>${cfEvalLog === item.id ? `<button class="btn ghost" data-a="batalDelEvalLog">${T("Batal", "Cancel")}</button>` : ""}</div></div>`;
        })
        .join("") +
      (allLogs.length > evLogLimit
        ? `<p style="margin-top:12px"><button class="btn ghost" data-a="evLogMore">${T("Tampilkan lebih banyak", "Show more")} (${allLogs.length - evLogLimit} ${T("sesi lagi", "more sessions")})</button></p>`
        : "")
    : `<p class="mu">${T("Belum ada riwayat log penilaian.", "No evaluation log history yet.")}</p>`;
  return (
    need() +
    `${ROLE !== "owner" ? "" : `<details class="tipbox"><summary>🔗 ${T("Link Portal Pelatih untuk asisten", "Coach portal link for assistants")}</summary><div class="note" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin:8px 0 0"><span>${T("Bagikan tautan ini ke asisten pelatih agar bisa langsung menilai 5 aspek (Poomsae, Kyorugi, Kekuatan, Kelenturan, Disiplin) tanpa akses Admin.", "Share this link with assistant coaches to evaluate all 5 aspects (Poomsae, Kyorugi, Strength, Flexibility, Discipline) without Admin access.")}</span><button class="btn" data-a="copyCoachPortal">${T("Salin Link Portal Pelatih", "Copy Coach Portal Link")}</button></div></details>`}<div class="top"><div><h1>${T("Penilaian kelas", "Class Evaluations")}</h1><span class="mu">${T("5 Aspek (Poomsae, Kyorugi, Kekuatan, Kelenturan, Disiplin) · Otomatis sinkron ke Grafik Keterampilan", "5 Aspects (Poomsae, Kyorugi, Strength, Flexibility, Discipline) · Auto-synced to Skill Chart")} · ${esc(unitLabel())}</span></div><div style="display:flex;gap:12px;flex-wrap:wrap"><div><label>${T("Tanggal sesi", "Session date")}</label><input id="ad" type="date" value="${ad}"></div><div><label>${T("Nama pelatih penilai", "Evaluating coach")}</label><input id="coachInp" type="text" list="coachList" value="${esc(coachName)}" placeholder="${T("Ketik nama pelatih...", "Enter coach name...")}"></div></div></div><datalist id="coachList">${coaches.map((c) => `<option value="${esc(c)}">`).join("")}</datalist><div class="chips" role="group" aria-label="${T("Pilih cepat pelatih", "Quick select coach")}">${chipsHtml}</div><div class="sec"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px"><h2>${T("Lembar Nilai:", "Score Sheet:")} ${esc(coachName)} (${ad})</h2><span style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><span class="pill ok">${T("Dinilai", "Scored")} ${
      act.filter((s) => {
        const x = ev[s.id];
        return !!x && SK_EVAL_FIELDS.some((fd) => readEvalFieldScore(x, fd));
      }).length
    }/${act.length}</span><span id="evSt" class="pill">${esc(evSaveStatus || (existing ? T("Tersimpan", "Saved") : T("Siap diisi (auto-save)", "Ready (auto-save)")))}</span></span></div>${act.length ? renderFilterBox(act.length) + rowsHtml + `<p style="margin-top:14px"><button class="btn" data-a="evsave">${T("Simpan Sekarang", "Save Now")}</button></p>` : `<p class="mu">${T("Semua murid di unit ini sedang cuti (tidak tampil di penilaian).", "All students in this unit are on leave (hidden from evaluations.")}</p>`}</div><div class="sec"><h2>📜 ${T("Log Riwayat Penilaian Semua Pelatih", "All Coaches Evaluation History Log")} (${allLogs.length} ${T("sesi", "sessions")})</h2>${logHtml}</div>`
  );
};
V.iur = () => {
  // murid 2 unit tampil di daftar iuran kedua unitnya; nominal di tampilan satu unit = bagian unit itu saja.
  // Satu centang Lunas untuk semua unitnya (orang tua membayar sekali).
  const IU = curUnit === "all" ? null : curUnit,
    uAll = unitS(),
    ids = (P.find((x) => x.id == ym) || {}).ids || {},
    // murid cuti / berhenti tetap muncul bila bulan ini ada tagihannya (mis. tunggakan sebelum cuti) atau sudah lunas
    shows = (s, u) => !s.cuti || ids[s.id] || !noFee(s, ym, u),
    act = [...uAll, ...unitKS()].filter((s) => shows(s, IU)),
    actSet = new Set(act),
    cuti = uAll.filter((s) => s.cuti && !actSet.has(s)),
    paidAct = act.filter((s) => ids[s.id]),
    // bulan yang dibebaskan karena libur (pengumuman libur) tidak ditagih
    isBebas = (s) => !ids[s.id] && !!noFee(s, ym, IU),
    bebasAct = act.filter(isBebas),
    unpaidAct = act.filter((s) => !ids[s.id] && !isBebas(s)),
    totPaid = paidAct.reduce((sum, s) => sum + paidAmt(s, ym, IU), 0),
    totUnpaid = unpaidAct.reduce((sum, s) => sum + dueOf(s, ym, IU), 0),
    proN = unpaidAct.filter((s) => proLbl(s, ym, IU)).length,
    subTitle =
      curUnit === "all"
        ? T("Tarif sesuai unit & tarif khusus murid", "Rates based on unit & custom student rates")
        : T("Tarif unit ", "Unit ") +
          curUnit +
          T(": ", " rate: ") +
          rp(unitFee(curUnit)) +
          T("/bln (kecuali tarif khusus)", "/mo (unless custom rate)");
  const seenFam = new Set();
  const famGroup = (s) => {
    const fk = familyKey(s);
    if (fk.startsWith("id:")) return [s];
    return [...S, ...KS].filter((x) => familyKey(x) === fk && shows(x));
  };
  const libN = bebasAct.filter((s) => noFee(s, ym, IU) === "libur").length,
    cutiMN = bebasAct.length - libN;
  const proNote = proN
    ? `<div class="note" role="note">✂️ ${T(proN + " murid ditagih pro-rata bulan ini (dipotong sesuai hari cuti / libur).", proN + " students are billed pro-rata this month (reduced by days on leave / break).")}</div>`
    : "";
  const bebasNote = bebasAct.length
    ? `<div class="note" role="note">${libN ? "🏖️ " + T("Bulan " + fmtBulan(ym) + " libur latihan: " + libN + " murid tidak ditagih (diatur di menu Pengumuman).", fmtBulan(ym) + " is a training break: " + libN + " students are not billed (set in Announcements).") : ""}${libN && cutiMN ? "<br>" : ""}${cutiMN ? "💤 " + T(cutiMN + (iuranMode() === "prorata" ? " murid cuti sepanjang bulan ini, jadi tidak ditagih." : " murid sebagian besar bulan ini cuti, jadi tidak ditagih."), cutiMN + (iuranMode() === "prorata" ? " students were on leave all month, so they are not billed." : " students were on leave for most of this month, so they are not billed.")) : ""}</div>`
    : "";
  return (
    need() +
    `<div class="top"><div><h1>${T("Iuran bulanan", "Monthly Tuition")}</h1><span class="mu">${esc(subTitle)}</span></div><div><label>${T("Bulan", "Month")}</label><input id="ym" type="month" value="${ym}"></div></div>` +
    (uAll.length
      ? `<div class="kpis"><div class="kpi"><strong>${rp(totPaid)}</strong>${T("Terkumpul", "Collected")} (${paidAct.length} ${T("lunas", "paid")})</div><div class="kpi"><strong>${rp(totUnpaid)}</strong>${T("Belum masuk", "Outstanding")} (${unpaidAct.length} ${T("belum lunas", "unpaid")})</div></div>${bebasNote}${proNote}${iurRuleBox()}<div class="sec"><h2>${T("Daftar iuran murid aktif", "Active students tuition list")} (${ym})</h2>${segTabs(
          "iurF",
          iurF,
          [
            ["all", T("Semua", "All") + " (" + act.length + ")"],
            ["unpaid", T("Belum lunas", "Unpaid") + " (" + unpaidAct.length + ")"],
            ["paid", T("Lunas", "Paid") + " (" + paidAct.length + ")"],
          ],
        )}${act
          .filter((s) => iurF === "all" || (iurF === "paid" ? !!ids[s.id] : !ids[s.id] && !isBebas(s)))
          .map((s) => {
            const isPaid = !!ids[s.id],
              bebas = isBebas(s);
            // f / pl = bagian unit yang sedang dilihat; fAll / plAll = seluruh tagihan (untuk pesan WA ke orang tua)
            const f = isPaid ? paidAmt(s, ym, IU) : dueOf(s, ym, IU),
              pl = proLbl(s, ym, IU),
              fAll = dueOf(s, ym),
              plAll = proLbl(s, ym);
            const grp = famGroup(s);
            const unpaidSibs = grp.filter((x) => !ids[x.id] && !noFee(x, ym));
            const fk = familyKey(s);
            const isPrimaryUnpaid = unpaidSibs.length > 0 && !seenFam.has(fk);
            if (isPrimaryUnpaid) seenFam.add(fk);
            const sapa = isEN()
              ? s._ortu
                ? "Hello " + s._ortu + ", "
                : "Hello Parent/Guardian of " + s._n + ", "
              : s._ortu
                ? "Halo " + s._ortu + ", "
                : "Halo Orang Tua/Wali " + s._n + ", ";
            let pesanWa = "";
            if (unpaidSibs.length > 1) {
              const totFam = unpaidSibs.reduce((sum, x) => sum + dueOf(x, ym), 0);
              const rincian = unpaidSibs.map((x) => "• " + x._n + " (" + x.unit + "): " + rp(dueOf(x, ym)) + (proLbl(x, ym) ? " (" + proLbl(x, ym) + ")" : "")).join(NL);
              pesanWa = isEN()
                ? sapa +
                  "hope you are doing well. A gentle reminder for " +
                  CN() +
                  " monthly tuition for " +
                  ym +
                  ":" +
                  NL +
                  rincian +
                  NL +
                  "Total amount: " +
                  rp(totFam) +
                  ". Thank you very much! 🙏"
                : sapa +
                  "semoga sehat selalu ya Pak/Bu. Mengingatkan sedikit untuk iuran latihan " +
                  CNE() +
                  " bulan " +
                  ym +
                  " untuk ananda:" +
                  NL +
                  rincian +
                  NL +
                  "Total keseluruhan: " +
                  rp(totFam) +
                  ". Terima kasih banyak sebelumnya, salam sehat! 🙏";
            } else {
              pesanWa = isEN()
                ? sapa +
                  "hope you are doing well. A gentle reminder for " +
                  CN() +
                  " monthly tuition for " +
                  ym +
                  " for " +
                  s._n +
                  " amounting to " +
                  rp(fAll) +
                  (plAll ? " (" + plAll + ")" : "") +
                  ". Thank you very much! 🙏"
                : sapa +
                  "semoga sehat selalu ya Pak/Bu. Mengingatkan sedikit untuk iuran latihan " +
                  CNE() +
                  " bulan " +
                  ym +
                  " ananda " +
                  s._n +
                  " sebesar " +
                  rp(fAll) +
                  (plAll ? " (" + plAll + ")" : "") +
                  ". Terima kasih banyak sebelumnya, salam sehat! 🙏";
            }
            const waTarget = unpaidSibs.map((x) => wan(x.wa)).find(Boolean) || wan(s.wa);
            let remBtn = "";
            if (!isPaid && !bebas) {
              if (isPrimaryUnpaid) {
                remBtn = `<a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/${waTarget}?text=${encodeURIComponent(pesanWa)}">${unpaidSibs.length > 1 ? T("Ingatkan", "Remind") + " (" + unpaidSibs.length + " " + T("saudara", "siblings") + ")" : T("Ingatkan", "Remind")}</a> `;
              } else if (unpaidSibs.length > 1) {
                remBtn = `<span class="pill" style="margin-right:6px">${T("Digabung ke 1 WA", "Merged into 1 WA")}</span>`;
              }
            }
            return `<div class="row" style="flex-wrap:wrap"><span><span class="dot" style="background:${s.c}"></span><b>${s.n}</b> ${uTag(s)} ${s.keluar ? `<span class="pill warn">🚪 ${T("Berhenti", "Left")}${isYmd(s.keluarTgl) ? " " + esc(fmtTgl(s.keluarTgl)) : ""}</span>` : s.cuti ? `<span class="pill leave">${T("Cuti", "On Leave")}</span>` : ""} ${grp.length > 1 ? `<span class="pill ok">${T("Saudara", "Siblings")} (${grp.length})</span>` : ""} ${s.ortu ? `<span class="mu">· ${T("Wali:", "Guardian:")} ${esc(s.ortu)}</span>` : ""} <span class="mu">· ${rp(f)}</span>${liburPill(s)} ${pl ? `<span class="pill leave" title="${T("Tarif penuh", "Full rate")} ${rp(studentFee(s))}">✂️ ${esc(pl)}</span>` : ""} ${feeParts(s).length > 1 ? `<span class="pill" title="${T("Iuran per unit", "Fee per unit")}">${feeParts(s).map((p) => esc(p.u) + " " + rp(p.fee)).join(" + ")}</span>` : ""} ${hasCustomFee(s) ? `<span class="pill">${T("Tarif khusus", "Custom rate")}</span>` : ""}</span><span style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${remBtn}<label class="pay-chk ${isPaid || bebas ? "paid" : ""}"><input type="checkbox" data-py="${s.id}" ${isPaid ? "checked" : ""}> ${isPaid ? "✓ " + T("Lunas", "Paid") : bebas ? (bebasTxt(noFee(s, ym, IU))) : T("Belum Lunas", "Unpaid")}</label></span></div>`;
          })
          .join(
            "",
          )}${iurF !== "all" && act.length && !(iurF === "paid" ? paidAct : unpaidAct).length ? `<p class="mu">${iurF === "paid" ? T("Belum ada yang lunas bulan ini.", "No payments yet this month.") : T("🎉 Semua murid aktif sudah lunas.", "🎉 All active students have paid.")}</p>` : ""}${cuti.length ? `<h3 style="margin:20px 0 6px">${T("Murid Sedang Cuti", "Students on Leave")} (${cuti.length} — ${T("bebas tagihan", "exempt from tuition")})</h3>${cuti.map((s) => `<div class="row"><span><span class="dot" style="background:${s.c}"></span>${s.n} <span class="pill">${esc(s.unit)}</span> <span class="mu">${esc(s.cutiKet || "")}</span></span><span class="pill leave">${T("Cuti", "On Leave")}</span></div>`).join("")}` : ""}</div>`
      : emp())
  );
};
V.uji = () => {
  const uAll = unitS();
  return (
    need() +
    `<div class="top"><div><h1>${T("Ujian kenaikan sabuk", "Belt Promotion Test")}</h1><span class="mu">${T("Tandai siap ujian di Laporan murid, lalu tombol Luluskan muncul di sini. Klik dua kali untuk konfirmasi kenaikan sabuk.", "Students with ≥70% progress are marked ready automatically. Click twice to confirm belt promotion.")}</span></div></div>` +
    (uAll.length
      ? `<div class="sec">${[...activeS()]
          .sort((a, b) => !!b.siap - !!a.siap || b.pct - a.pct)
          .map(
            (s) =>
              `<div class="row"><span style="flex:1"><span class="dot" style="background:${s.c}"></span>${s.n} ${uTag(s)} <span class="mu">${s.b} → ${s.nx}</span>${s.siap ? ` <span class="pill">${T("Siap ujian", "Ready for test")}</span>` : ""}<div class="meter"><i style="width:${s.pct}%"></i></div></span><span style="display:flex;gap:10px;align-items:center"><b>${s.pct}%</b>${s.siap && s.bi < 10 ? `<button class="btn" style="${cfLulus == s.id ? "background:var(--ok)" : ""}" data-a="lulus" data-id="${s.id}">${cfLulus == s.id ? T("Yakin naik ke ", "Confirm promote to ") + s.nx + "?" : T("Luluskan ke ", "Promote to ") + s.nx}</button>${cfLulus == s.id ? `<button class="btn ghost" data-a="batalLulus">${T("Batal", "Cancel")}</button>` : ""}` : ""}</span></div>`,
          )
          .join("")}</div>`
      : emp())
  );
};
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const dayLbl = (d) => (isEN() ? DAY_NAMES_EN : DAY_NAMES_ID)[d];
const clsParse = (c) => {
  const s0 = clsSlots(c),
    tm = [...String((c && c.j) || "").matchAll(/(\d{1,2})[.:](\d{2})/g)]
      .map((m) => +m[1] * 60 + +m[2])
      .filter((x) => x < 1440),
    t = (x) => String(Math.floor(x / 60)).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0");
  return { days: s0 ? s0.days : [], st: tm[0] != null ? t(tm[0]) : "", en: tm[1] != null ? t(tm[1]) : "" };
};
const clsOrder = (c) => {
  const s0 = clsSlots(c);
  return s0 ? Math.min(...s0.days.map((d) => DAY_ORDER.indexOf(d))) * 10000 + s0.st : 99999;
};
const unitSummary = (u) => {
  const cl = J.filter((c) => slug(c.unit || "Utama") === slug(u)),
    nm = [...new Set(cl.flatMap(clsCoachNames))];
  return `📅 ${cl.length} ${T("kelas", "classes")}` + (nm.length ? ` · 🥋 ${nm.map(esc).join(", ")}` : "");
};
const clsRow = (c) => {
  const names = clsCoachNames(c);
  return `<div class="row" style="flex-wrap:wrap;gap:10px"><span><b>${esc(c.h)}, ${esc(c.j)}</b> <span class="pill">${esc(c.unit || "Utama")}</span><br><span class="mu">${c.l ? "📍 " + esc(c.l) + " · " : ""}${names.length ? names.map((n) => "🥋 " + esc(n)).join(" · ") : `<i>${T("belum ada pelatih", "no coach yet")}</i>`}</span></span><span style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" data-a="editCls" data-id="${c.id}">${T("Ubah", "Edit")}</button><button class="btn ghost" data-a="copyCls" data-id="${c.id}">${T("Salin", "Copy")}</button><button class="btn ghost dn" data-a="dc" data-id="${c.id}">${cfCls == c.id ? T("Yakin hapus jadwal?", "Confirm delete?") : T("Hapus", "Delete")}</button>${cfCls == c.id ? `<button class="btn ghost" data-a="batalDc">${T("Batal", "Cancel")}</button>` : ""}</span></div>`;
};
const clsForm = () => {
  const f = edCls;
  if (!f) return "";
  const units = getUnits(),
    uopts = units.includes(f.unit) || !f.unit ? units : [...units, f.unit],
    recs = getCoachRecords();
  return `<div class="sec" style="border-top:4px solid #F2B600"><h2>${f.id ? T("Ubah Jadwal Kelas", "Edit Class") : T("Tambah Jadwal Kelas", "Add a Class")}</h2>${clsWarn ? `<div class="note" role="alert" style="border-left-color:#C0392B">⚠️ ${esc(clsWarn)}<div class="mu" style="font-size:12.5px;margin-top:4px">${T("Klik Simpan sekali lagi bila memang disengaja.", "Click Save again if this is intentional.")}</div></div>` : ""}<div class="f"><div><label>${T("Unit Dojang", "Dojang Unit")}</label><select id="ku">${uopts.map((u) => `<option value="${esc(u)}" ${slug(u) === slug(f.unit || "Utama") ? "selected" : ""}>${esc(u)}</option>`).join("")}</select></div><div><label>${T("Jam mulai", "Start time")}</label><input id="kst" type="time" value="${esc(f.st || "")}"></div><div><label>${T("Jam selesai", "End time")}</label><input id="ken" type="time" value="${esc(f.en || "")}"></div><div><label>${T("Lokasi", "Location")}</label><input id="kl" type="text" placeholder="Ruang A / Lantai 2" value="${esc(f.l || "")}"></div></div><label style="display:block;margin-top:10px">${T("Hari (bisa lebih dari satu)", "Days (one or more)")}</label><div style="display:flex;flex-wrap:wrap;gap:6px 14px">${DAY_ORDER.map((d) => `<label class="tg" style="margin:0"><input type="checkbox" data-kday="${d}" ${(f.days || []).includes(d) ? "checked" : ""}> ${dayLbl(d)}</label>`).join("")}</div><label style="display:block;margin-top:10px">${T("Pelatih", "Coaches")}</label><div style="display:flex;flex-wrap:wrap;gap:6px 14px">${recs.map((r) => `<label class="tg" style="margin:0"><input type="checkbox" data-kcoach="${esc(r.id)}" ${(f.cids || []).includes(r.id) ? "checked" : ""}> 🥋 ${esc(r.name)}</label>`).join("")}</div><p class="mu" style="font-size:12.5px">${T("Pelatih baru ditambah di menu Pelatih. Pilihan ini terhubung ke data pelatih, jadi ganti nama atau arsip pelatih ikut berlaku di semua jadwal.", "Add new coaches in the Coaches menu. This list is linked to coach records, so renaming or archiving a coach applies to every schedule.")}</p><p style="margin-top:10px"><button class="btn" data-a="saveCls">${T("Simpan jadwal", "Save class")}</button> <button class="btn ghost" data-a="cancelCls">${T("Batal", "Cancel")}</button></p></div>`;
};
V.jad = () => {
  const units = getUnits(),
    uClasses = unitJ()
      .slice()
      .sort((a, b) => clsOrder(a) - clsOrder(b)),
    clsGroups =
      curUnit === "all"
        ? units.map((u) => [u, uClasses.filter((c) => slug(c.unit || "Utama") === slug(u))]).filter((g) => g[1].length)
        : [[null, uClasses]],
    body = uClasses.length
      ? clsGroups
          .map(([u, l]) => (u ? `<h3 style="margin:14px 0 6px">🥋 ${esc(u)}</h3>` : "") + l.map(clsRow).join(""))
          .join("")
      : `<p class="mu">${T("Belum ada jadwal kelas di", "No class schedules yet in")} ${esc(unitLabel())}.</p>`;
  return (
    need() +
    migBanner() +
    `<div class="top"><h1>${T("Jadwal & Unit Dojang", "Schedule & Dojang Units")}</h1></div>` +
    clsForm() +
    `<div class="sec"><h2>${T("Jadwal Kelas", "Class Schedule")} (${uClasses.length})</h2>${body}<p style="margin-top:10px"><button class="btn ghost" data-a="addCls">＋ ${T("Tambah jadwal kelas", "Add a class")}</button></p></div>` +
    `<div class="sec"><h2>${T("Kelola Unit Dojang & Tarif Standar", "Manage Dojang Units & Standard Rates")}</h2><p class="mu">${T("Atur tarif standar iuran bulanan per unit dojang (bisa juga ditimpa per anak di menu Murid).", "Set standard monthly tuition rates per dojang unit (can also be overridden per student in Students menu).")}</p>${units
      .map(
        (u) =>
          `<div class="row" style="flex-wrap:wrap"><span><b>🥋 ${esc(u)}</b> <span class="mu">(${S.filter((s) => s.unit === u).length} ${T("murid", "students")}${(() => {
            const n = S.filter((s) => s.unit !== u && inU(s, u)).length;
            return n ? " + " + n + " " + T("dari unit lain", "from other units") : "";
          })()})</span><br><span class="mu" style="font-size:12.5px">${unitSummary(u)}</span></span><span style="display:flex;gap:8px;align-items:center"><span class="mu" style="font-size:13px">Rp</span><input id="ufee_${slug(u)}" type="number" min="0" step="10000" value="${unitFee(u)}" style="width:140px;padding:7px 9px"><label class="mu" style="font-size:12.5px;display:flex;align-items:center;gap:6px;margin:0">${T("berlaku mulai", "effective from")} <input id="ufrom_${slug(u)}" type="month" value="${ymd().slice(0, 7)}" style="padding:6px 8px"></label><button class="btn ghost" data-a="saveUnitFee" data-unit="${esc(u)}">${T("Simpan Tarif", "Save Rate")}</button></span>${unitSekHtml(u)}</div>`,
      )
      .join(
        "",
      )}<details class="addbox"><summary>＋ ${T("Tambah unit dojang", "Add a dojang unit")}</summary><div class="f" style="max-width:620px;margin-bottom:4px"><div><label>${T("Nama Unit Dojang Baru", "New Dojang Unit Name")}</label><input id="newUnitInp" type="text" placeholder="${T("Misal: Gading Serpong", "Example: Gading Serpong")}"></div><div><label>${T("Tarif Iuran Bulanan (Rp)", "Monthly Tuition Rate (Rp)")}</label><input id="newUnitFee" type="number" min="0" step="10000" value="500000"></div><div style="display:flex;align-items:flex-end"><button class="btn" data-a="addUnit">${T("Tambah Unit", "Add Unit")}</button></div></div></details></div>`
  );
};

// ===== MULTI USER: Pelatih = hanya lihat laporan =====
if (ROLE !== "owner") RW = false;
const STAFF_BASE_A = new Set([
  "resetFilter",
  "pickLapSib",
  "openLog",
  "pickCoach",
  "evLogToggle",
  "evLogMore",
  "tcOpen",
  "tcDate",
]);
let evLogOpen = new Set(),
  evLogLimit = 15;
document.addEventListener(
  "click",
  (e) => {
    const b = e.target.closest('[data-a="evLogToggle"],[data-a="evLogMore"]');
    if (!b) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (b.dataset.a === "evLogMore") evLogLimit += 15;
    else {
      const id = b.dataset.id;
      if (evLogOpen.has(id)) evLogOpen.delete(id);
      else evLogOpen.add(id);
    }
    draw();
  },
  true,
);
const STAFF_NAV_IDS = new Set(["ad", "ym", "lapSelMurid", "fSearchInp", "hudUnit", "tcd"]);
const canEvNow = () => !!PERM.nilai && coachName === WHO;
const staffOkAction = (a) =>
  STAFF_BASE_A.has(a) || (a === "evsave" && canEvNow()) || (a === "absLiburOk" && !!PERM.absen);
const staffOkInput = (t) => {
  if (STAFF_NAV_IDS.has(t.id) || t.type === "search") return true;
  const ds = t.dataset || {};
  if (ds.ab !== undefined || ds.tca !== undefined) return !!PERM.absen;
  if (ds.ev !== undefined || ds.en !== undefined) return canEvNow();
  return false;
};
function lockStaffUI() {
  if (window.__mustPw) openPwDialog(true);
  const root = document.getElementById("app");
  if (!root) return;
  root.querySelectorAll("[data-a]").forEach((b) => {
    if (!staffOkAction(b.dataset.a)) b.remove();
  });
  root.querySelectorAll('a[href*="wa.me"]').forEach((a) => a.remove());
  root.querySelectorAll("input,select,textarea").forEach((el) => {
    if (!staffOkInput(el)) el.disabled = true;
  });
}
document.addEventListener(
  "click",
  (e) => {
    if (ROLE === "owner") return;
    const b = e.target.closest("[data-a]");
    if (b && !staffOkAction(b.dataset.a)) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  },
  true,
);
["change", "input"].forEach((ev) =>
  document.addEventListener(
    ev,
    (e) => {
      if (ROLE === "owner") return;
      const t = e.target;
      if (t && t.closest && t.closest("#app") && !staffOkInput(t)) e.stopImmediatePropagation();
    },
    true,
  ),
);
// ===== Riwayat iuran (khusus Super Admin, tampil di bawah menu Iuran) =====
let iurRange = 12;
const iurMonths = (n) => {
  const out = [];
  let [y, m] = ym.split("-").map(Number);
  for (let i = 0; i < n; i++) {
    out.unshift(y + "-" + String(m).padStart(2, "0"));
    m--;
    if (!m) {
      m = 12;
      y--;
    }
  }
  return out;
};
const rpShort = (n) =>
  n >= 1e6 ? (n / 1e6).toFixed(1).replace(".0", "") + " jt" : n >= 1e3 ? Math.round(n / 1e3) + " rb" : String(n);
function iurHistoryData() {
  const IU = curUnit === "all" ? null : curUnit,
    // murid cuti / berhenti ikut dihitung: tunggakan sebelum cuti / berhenti tetap ditagih (bulan cuti sendiri bebas)
    act = [...unitS(), ...unitKS()],
    months = iurMonths(iurRange).reverse(); // bulan terbaru di kiri
  const paidBy = new Map();
  P.forEach((p) => {
    paidBy.set(String(p.id).slice(0, 7), new Set(Object.keys(p.ids || {}).filter((k) => p.ids[k])));
  });
  const first = new Map(),
    mark = (sid, mm) => {
      const c = first.get(sid);
      if (!c || mm < c) first.set(sid, mm);
    };
  P.forEach((p) => {
    const mm = String(p.id).slice(0, 7);
    Object.keys(p.ids || {}).forEach((k) => {
      if (p.ids[k]) mark(k, mm);
    });
  });
  A.forEach((a) => {
    const mm = String(a.id).slice(0, 7);
    Object.keys(a.ids || {}).forEach((k) => {
      if (a.ids[k]) mark(k, mm);
    });
  });
  const rows = act
    .map((s) => {
      let owe = 0;
      const cells = months.map((mm) => {
        const ps = paidBy.get(mm);
        if (ps && ps.has(s.id)) return "paid";
        if (s.keluar && isYmd(s.keluarTgl) && mm > s.keluarTgl.slice(0, 7)) return "na";
        // bulan pertama: bulan masuk (Tanggal mulai latihan / tanggal didaftarkan), atau absen / iuran pertama
        const f0 = first.get(s.id),
          jm = isYmd(s.masuk) ? s.masuk.slice(0, 7) : isYmd(s.daftar) && (!f0 || s.daftar.slice(0, 7) < f0) ? s.daftar.slice(0, 7) : "",
          st = jm || f0;
        const nf = st && mm >= st ? noFee(s, mm, IU) : "";
        if (nf === "baru") return "na";
        if (nf) return nf === "libur" ? "free" : "cuti";
        if (st && mm >= st) {
          owe++;
          return "due";
        }
        return "na";
      });
      return { s, cells, owe, amt: months.reduce((t, mm, i) => t + (cells[i] === "due" ? dueOf(s, mm, IU) : 0), 0) };
    })
    .filter((r) => !r.s.cuti || r.owe > 0 || r.cells.includes("paid"))
    .sort((a, b) => b.owe - a.owe || String(a.s.n).localeCompare(String(b.s.n)));
  const colTot = months.map((mm, i) => {
    const ps = rows.filter((r) => r.cells[i] === "paid");
    return { n: ps.length, amt: ps.reduce((t, r) => t + paidAmt(r.s, mm, IU), 0) };
  });
  return {
    months,
    rows,
    colTot,
    totOwe: rows.reduce((t, r) => t + r.amt, 0),
    nOwe: rows.filter((r) => r.owe > 0).length,
  };
}
function iurHistoryHtml() {
  if (!activeS().length && !unitKS().length) return "";
  const h = iurHistoryData();
  const mLbl = (mm) => mm.slice(5) + "/" + mm.slice(2, 4);
  const cell = (c) =>
    c === "paid"
      ? `<td style="text-align:center;color:var(--ok);font-weight:800">✓</td>`
      : c === "due"
        ? `<td style="text-align:center;color:var(--rd);font-weight:800">✗</td>`
        : c === "free"
          ? `<td style="text-align:center" title="${T("Libur, bebas iuran", "Break, no fee")}">🏖️</td>`
          : c === "cuti"
            ? `<td style="text-align:center" title="${T("Cuti, bebas iuran", "On leave, no fee")}">💤</td>`
            : `<td style="text-align:center;color:var(--mu)">·</td>`;
  const head = `<tr><th style="text-align:left;position:sticky;left:0;background:var(--sf);padding:6px 8px;min-width:130px">${T("Murid", "Student")}</th><th style="padding:6px 8px;white-space:nowrap;text-align:right">${T("Belum lunas", "Unpaid")}</th>${h.months.map((mm) => `<th style="padding:6px 5px;font-size:12px;white-space:nowrap">${mLbl(mm)}</th>`).join("")}</tr>`;
  const body = h.rows
    .map(
      (r) =>
        `<tr style="border-top:1px solid var(--ln)"><td style="position:sticky;left:0;background:var(--sf);padding:6px 8px;white-space:nowrap"><b>${esc(r.s._n)}</b>${r.s.keluar ? ` <span class="pill warn" style="font-size:11px">🚪 ${T("Berhenti", "Left")}</span>` : r.s.cuti ? ` <span class="pill leave" style="font-size:11px">${T("Cuti", "Leave")}</span>` : ""}${curUnit === "all" ? ` <span class="mu" style="font-size:11.5px">${esc(r.s.unit || "")}</span>` : ""}</td><td style="padding:6px 8px;white-space:nowrap;text-align:right">${r.owe ? `<b style="color:var(--rd)">${r.owe} ${T("bln", "mo")}</b><br><span class="mu" style="font-size:12px">${rpShort(r.amt)}</span>` : `<span style="color:var(--ok)">✓</span>`}</td>${r.cells.map(cell).join("")}</tr>`,
    )
    .join("");
  const foot = `<tr style="border-top:2px solid var(--ln)"><td style="position:sticky;left:0;background:var(--sf);padding:6px 8px"><b>${T("Terkumpul", "Collected")}</b></td><td></td>${h.colTot.map((c) => `<td style="text-align:center;font-size:11.5px;padding:6px 3px;white-space:nowrap">${rpShort(c.amt)}<br><span class="mu">${c.n}</span></td>`).join("")}</tr>`;
  return `<div class="sec" id="iurHist"><div style="display:flex;justify-content:space-between;align-items:flex-end;gap:10px;flex-wrap:wrap"><div><h2 style="margin:0">📅 ${T("Riwayat Iuran", "Tuition History")}</h2><span class="mu">${T("Siapa yang menunggak berapa bulan", "Who is behind, and by how many months")}</span></div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><select id="iurRange" style="width:auto"><option value="6" ${iurRange === 6 ? "selected" : ""}>6 ${T("bulan", "months")}</option><option value="12" ${iurRange === 12 ? "selected" : ""}>12 ${T("bulan", "months")}</option><option value="24" ${iurRange === 24 ? "selected" : ""}>24 ${T("bulan", "months")}</option></select><button class="btn ghost" data-a="iurCsv">⬇️ CSV</button></div></div><div class="kpis" style="margin-top:12px"><div class="kpi"><strong style="font-size:clamp(20px,6.5vw,30px)">${rp(h.totOwe)}</strong>${T("Perkiraan tunggakan", "Estimated arrears")}</div><div class="kpi"><strong style="font-size:clamp(20px,6.5vw,30px)">${h.nOwe}</strong>${T("murid menunggak", "students behind")}</div></div><div style="overflow-x:auto;margin-top:8px"><table style="border-collapse:collapse;width:100%;font-size:13.5px"><thead>${head}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table></div><p class="mu" style="font-size:12px;margin:10px 0 0">${T("✓ lunas · ✗ belum lunas · 🏖️ libur · 💤 cuti (keduanya bebas iuran) · · belum dihitung. Murid dihitung sejak tanggal mulai latihan / didaftarkan (atau pertama kali hadir / membayar), sampai tanggal berhenti. Tunggakan sebelum cuti atau berhenti tetap ditagih. Nilai tunggakan memakai tarif yang berlaku di bulan itu.", "✓ paid · ✗ unpaid · 🏖️ break · 💤 leave (both no fee) · · not counted. A student counts from their start / registration date (or first attendance / payment) until they leave. Arrears from before leave or leaving are still owed. Amounts use the rate in effect that month.")}</p></div>`;
}
const __iurOrig = V.iur;
V.iur = () => {
  const h = __iurOrig();
  return ROLE === "owner" ? h + iurHistoryHtml() : h;
};
document.addEventListener(
  "change",
  (e) => {
    if (ROLE === "owner" && e.target.id === "iurRange") {
      iurRange = +e.target.value || 12;
      draw();
    }
  },
  true,
);
document.addEventListener(
  "click",
  (e) => {
    if (ROLE !== "owner") return;
    const b = e.target.closest('[data-a="iurCsv"]');
    if (!b) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    const h = iurHistoryData(),
      q = (x) => '"' + String(x == null ? "" : x).replace(/"/g, '""') + '"';
    const lines = [
      [
        T("Nama", "Name"),
        T("Unit", "Unit"),
        T("Wali", "Guardian"),
        ...h.months,
        T("Bulan belum lunas", "Months unpaid"),
        T("Perkiraan tunggakan (Rp)", "Estimated arrears (Rp)"),
      ]
        .map(q)
        .join(","),
    ];
    h.rows.forEach((r) =>
      lines.push(
        [
          r.s.n,
          r.s.unit || "",
          r.s.ortu || "",
          ...r.cells.map((c) => (c === "paid" ? T("Lunas", "Paid") : c === "due" ? T("Belum", "Unpaid") : c === "free" ? T("Libur", "Break") : c === "cuti" ? T("Cuti", "Leave") : "-")),
          r.owe,
          r.amt,
        ]
          .map(q)
          .join(","),
      ),
    );
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "riwayat-iuran-" + ym + ".csv";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1500);
    toast(T("CSV diunduh", "CSV downloaded"));
  },
  true,
);
// ===== Latihan TC (Training Center): sesi tambahan untuk murid terpilih dari unit mana saja =====
// Program disimpan di koleksi "tc" (daftar peserta), absensinya di "tc_absen" dengan id "<program>__<tanggal>".
// Terpisah dari absensi rutin, jadi persentase kehadiran latihan biasa tidak berubah.
const tcaTc = (x) => String((x && x.tc) || String((x && x.id) || "").split("__")[0]);
const tcaDate = (x) => String((x && x.date) || String((x && x.id) || "").split("__")[1] || "");
const tcSesOf = (t) =>
  TCA.filter((x) => x && x.ids && tcaTc(x) === t.id && Object.values(x.ids).some(Boolean)).sort((a, b) =>
    tcaDate(a).localeCompare(tcaDate(b)),
  );
const tcStat = (t) => {
  const d = ymd();
  return t.mulai && d < t.mulai ? "soon" : t.sampai && d > t.sampai ? "done" : "on";
};
const tcPes = (t) =>
  (Array.isArray(t && t.peserta) ? t.peserta : []).map((id) => S.find((s) => s.id === id)).filter(Boolean);
const tcPer = (t) => [t.mulai ? fmtTgl(t.mulai) : "", t.sampai ? fmtTgl(t.sampai) : ""].filter(Boolean).join(" – ");
const tcStPill = (t) => {
  const s = tcStat(t);
  return s === "on"
    ? `<span class="pill ok">${T("Berjalan", "Running")}</span>`
    : s === "soon"
      ? `<span class="pill">${T("Akan datang", "Upcoming")}</span>`
      : `<span class="pill leave">${T("Selesai", "Finished")}</span>`;
};
function tcLapHtml(s) {
  const L = TC.filter((t) => Array.isArray(t.peserta) && t.peserta.includes(s.id));
  if (!L.length) return "";
  return (
    `<h3 style="margin:16px 0 4px">🏅 ${T("Latihan TC", "TC training")}</h3>` +
    L.map((t) => {
      const ses = tcSesOf(t),
        h = ses.filter((x) => x.ids[s.id]).length;
      return `<div class="row"><span><b>${esc(t.nama || "TC")}</b> ${tcStPill(t)}<br><span class="mu">${esc(tcPer(t))}</span></span><span><b>${h}</b>/${ses.length} ${T("sesi", "sessions")}</span></div>`;
    }).join("")
  );
}
function tcFilterDOM() {
  if (!tcEd) return;
  const q = String(tcEd._q || "")
      .trim()
      .toLowerCase(),
    fu = tcEd._u && tcEd._u !== "all" ? slug(tcEd._u) : "";
  document.querySelectorAll("[data-tcrow]").forEach((r) => {
    const ok = (!q || (r.dataset.name || "").includes(q)) && (!fu || (r.dataset.units || "").split(" ").includes(fu));
    r.style.display = ok ? "" : "none";
  });
}
const __TCF = {
  tcNama: "nama",
  tcMulai: "mulai",
  tcSampai: "sampai",
  tcHari: "h",
  tcJam: "j",
  tcLok: "l",
  tcPel: "p",
  tcKet: "ket",
};
["input", "change"].forEach((ev) =>
  document.addEventListener(ev, (e) => {
    const t = e.target;
    if (!t || !tcEd) return;
    const k = __TCF[t.id];
    if (k) tcEd[k] = t.value;
    if (t.id === "tcQ") {
      tcEd._q = t.value;
      tcFilterDOM();
    }
  }),
);
V.tc = () => {
  const own = ROLE === "owner",
    canAbs = own || !!PERM.absen;
  if (!tcDate) tcDate = ymd();
  const ord = { on: 0, soon: 1, done: 2 };
  const list = [...TC].sort(
    (a, b) =>
      ord[tcStat(a)] - ord[tcStat(b)] ||
      String(b.mulai || "").localeCompare(String(a.mulai || "")) ||
      String(a.nama || "").localeCompare(String(b.nama || "")),
  );
  if (tcSel && !TC.some((t) => t.id === tcSel)) tcSel = null;
  if (tcSel === null && list.length && tcStat(list[0]) === "on") tcSel = list[0].id; // program yang sedang berjalan langsung terbuka
  let form = "";
  if (own && tcEd) {
    const f = tcEd,
      sel = new Set(f.peserta || []),
      units = getUnits();
    const pool = S.filter((s) => !s.cuti || sel.has(s.id))
      .slice()
      .sort((a, b) => klsSort(a.unit, b.unit) || String(a._n).localeCompare(String(b._n), "id"));
    const q = String(f._q || "")
        .trim()
        .toLowerCase(),
      fu = f._u || "all",
      vis = (s) => (!q || s._n.toLowerCase().includes(q)) && (fu === "all" || inU(s, fu));
    form = `<div class="sec" style="border-top:4px solid #F2B600"><h2>${f.id ? T("Ubah program TC", "Edit TC program") : T("Program TC baru", "New TC program")}</h2><div class="f"><div><label>${T("Nama program", "Program name")}</label><input id="tcNama" type="text" maxlength="80" placeholder="${T("Contoh: TC Kejurda 2026", "Example: TC Regional Championship 2026")}" value="${esc(f.nama || "")}"></div><div><label>${T("Mulai", "Start")}</label><input id="tcMulai" type="date" value="${esc(f.mulai || "")}"></div><div><label>${T("Selesai (opsional)", "End (optional)")}</label><input id="tcSampai" type="date" value="${esc(f.sampai || "")}"></div><div><label>${T("Hari", "Days")}</label><input id="tcHari" type="text" maxlength="60" placeholder="${T("Sabtu & Minggu", "Saturday & Sunday")}" value="${esc(f.h || "")}"></div><div><label>${T("Jam", "Time")}</label><input id="tcJam" type="text" maxlength="40" placeholder="07.00 – 10.00" value="${esc(f.j || "")}"></div><div><label>${T("Lokasi", "Location")}</label><input id="tcLok" type="text" maxlength="80" placeholder="${T("GOR / Unit Utama", "Sports hall / Main unit")}" value="${esc(f.l || "")}"></div><div><label>${T("Pelatih", "Coach")}</label><input id="tcPel" type="text" maxlength="80" value="${esc(f.p || "")}"></div></div><div style="margin-top:12px"><label>${T("Catatan untuk orang tua (opsional)", "Note for parents (optional)")}</label><textarea id="tcKet" rows="2" maxlength="600" placeholder="${T("Contoh: bawa body protector & air minum", "Example: bring body protector & water")}">${esc(f.ket || "")}</textarea></div><h3 style="margin:16px 0 6px">${T("Peserta", "Participants")} (<span id="tcCnt">${sel.size}</span>)</h3><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"><input id="tcQ" type="search" placeholder="🔍 ${T("Cari nama murid...", "Search student name...")}" value="${esc(f._q || "")}" style="flex:1 1 180px">${units.length > 1 ? `<select id="tcU" aria-label="${T("Saring unit", "Filter unit")}"><option value="all">${T("Semua unit", "All units")}</option>${units.map((u) => `<option value="${esc(u)}" ${fu === u ? "selected" : ""}>${esc(u)}</option>`).join("")}</select>` : ""}<button class="btn ghost" data-a="tcAll">${T("Centang yang tampil", "Tick shown")}</button><button class="btn ghost" data-a="tcNone">${T("Hapus centang yang tampil", "Untick shown")}</button></div><div style="max-height:380px;overflow:auto;border:1px solid var(--ln);border-radius:12px;padding:0 10px">${pool.map((s) => `<label class="row" data-tcrow="1" data-name="${esc(s._n.toLowerCase())}" data-units="${esc(unitsOf(s).map(slug).join(" "))}" style="${vis(s) ? "" : "display:none"}"><span><span class="dot" style="background:${s.c}"></span>${s.n} ${unitPills(s)} <span class="mu">${s.b}${s.cuti ? " · " + T("cuti", "on leave") : ""}</span></span><input type="checkbox" data-tcp="${s.id}" ${sel.has(s.id) ? "checked" : ""} style="width:22px;height:22px"></label>`).join("") || `<p class="mu">${T("Belum ada murid.", "No students yet.")}</p>`}</div><p style="margin-top:14px"><button class="btn" data-a="tcSave">${T("Simpan program TC", "Save TC program")}</button> <button class="btn ghost" data-a="tcCancel">${T("Batal", "Cancel")}</button></p></div>`;
  }
  let det = "";
  const t = tcSel && TC.find((x) => x.id === tcSel);
  if (t) {
    const pes = tcPes(t).filter((s) => !s.cuti),
      key = t.id + "__" + tcDate,
      rec = TCA.find((x) => x.id === key),
      ids = (rec && rec.ids) || {},
      ses = tcSesOf(t),
      c = pes.filter((s) => ids[s.id]).length;
    const outRange = (t.mulai && tcDate < t.mulai) || (t.sampai && tcDate > t.sampai);
    const rows = pes
      .map((s) => {
        const h = ses.filter((x) => x.ids[s.id]).length;
        return `<label class="row"><span><span class="dot" style="background:${s.c}"></span>${s.n} ${unitPills(s)} <span class="mu">${s.b} · TC ${h}/${ses.length}</span></span><input type="checkbox" data-tca="${s.id}" ${ids[s.id] ? "checked" : ""} ${canAbs ? "" : "disabled"} style="width:24px;height:24px"></label>`;
      })
      .join("");
    const chips = ses
      .map((x) => {
        const n = pes.filter((s) => x.ids[s.id]).length,
          isCf = cfTcA === x.id;
        return `<span class="ses-pill"><button type="button" data-a="tcDate" data-date="${esc(tcaDate(x))}" style="all:unset;cursor:pointer">📅 ${esc(tcaDate(x).slice(5))} (${n}/${pes.length})</button>${own ? `<button type="button" data-a="delTcA" data-id="${esc(x.id)}" title="${T("Hapus sesi TC ini", "Delete this TC session")}">${isCf ? T("Yakin hapus?", "Confirm delete?") : "×"}</button>${isCf ? `<button type="button" data-a="tcBatal" style="color:var(--mu)">${T("Batal", "Cancel")}</button>` : ""}` : ""}</span>`;
      })
      .join("");
    det = `<div class="sec" id="tcDet" style="border-top:4px solid #1D3FA6"><div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:12px;margin-bottom:10px"><div><h2>✅ ${T("Absensi TC", "TC attendance")}: ${esc(t.nama || "TC")}</h2><span class="mu">${T("Terpisah dari absensi latihan rutin", "Separate from regular class attendance")}</span></div><div><label>${T("Tanggal sesi TC", "TC session date")}</label><input id="tcd" type="date" value="${esc(tcDate)}"></div></div>${outRange ? `<div class="note" style="border-left-color:#F2B600">${T("Tanggal ini di luar periode program.", "This date is outside the program period.")}</div>` : ""}${ses.length ? `<div class="chips" style="margin-bottom:12px">${chips}</div>` : ""}${pes.length ? rows + `<div class="stickybar" aria-live="polite"><span>✅ ${T("Hadir", "Present")} <b>${c}</b> / ${pes.length}</span><span class="sb-mu">${canAbs ? T("Tersimpan otomatis tiap centang", "Saved automatically on each tick") : T("Hanya lihat", "View only")}</span></div>` : `<p class="mu">${T("Belum ada peserta aktif.", "No active participants yet.")}</p>`}${t.ket ? `<p class="mu" style="margin-top:10px">📝 ${esc(t.ket)}</p>` : ""}</div>`;
  }
  const cards = list
    .map((t) => {
      const pes = tcPes(t),
        ses = tcSesOf(t),
        rate =
          pes.length && ses.length
            ? Math.round(
                (pes.reduce((a, s) => a + ses.filter((x) => x.ids[s.id]).length, 0) / (pes.length * ses.length)) * 100,
              )
            : null,
        open = tcSel === t.id,
        us = [...new Set(pes.map((s) => s.unit))];
      return `<div class="row" style="flex-wrap:wrap;gap:10px"><span style="flex:1 1 260px"><b>🏅 ${esc(t.nama || "TC")}</b> ${tcStPill(t)}<br><span class="mu">${[tcPer(t), [t.h, t.j].filter(Boolean).join(", "), t.l, t.p].filter(Boolean).map(esc).join(" · ")}</span><br><span class="mu">${pes.length} ${T("peserta", "participants")}${us.length ? " (" + us.map(esc).join(", ") + ")" : ""} · ${ses.length} ${T("sesi", "sessions")}${rate != null ? " · " + T("rata-rata hadir ", "avg attendance ") + rate + "%" : ""}</span></span><span style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn${open ? "" : " ghost"}" data-a="tcOpen" data-id="${t.id}">${open ? T("Tutup", "Close") : "✅ " + T("Absensi", "Attendance")}</button>${own ? `<button class="btn ghost" data-a="tcEdit" data-id="${t.id}">${T("Ubah", "Edit")}</button><button class="btn ghost dn" data-a="tcDel" data-id="${t.id}">${cfTc === t.id ? T("Yakin hapus program + absensinya?", "Delete program + its attendance?") : T("Hapus", "Delete")}</button>${cfTc === t.id ? `<button class="btn ghost" data-a="tcBatal">${T("Batal", "Cancel")}</button>` : ""}` : ""}</span></div>`;
    })
    .join("");
  return (
    need() +
    `<div class="top"><div><h1>🏅 ${T("Latihan TC", "TC Training")}</h1><span class="mu">${T("Sesi latihan tambahan untuk murid terpilih (mis. persiapan kejuaraan). Peserta boleh dari unit mana saja.", "Extra training sessions for selected students (e.g. championship prep). Participants can come from any unit.")}</span></div>${own && !tcEd ? `<button class="btn" data-a="tcNew">+ ${T("Program TC baru", "New TC program")}</button>` : ""}</div>` +
    form +
    det +
    `<div class="sec"><h2>${T("Program TC", "TC programs")} (${list.length})</h2>${cards || `<p class="mu">${own ? T("Belum ada program TC. Tekan + Program TC baru, pilih pesertanya, lalu absen tiap sesi di sini.", "No TC programs yet. Press + New TC program, choose participants, then take attendance for each session here.") : T("Belum ada program TC untuk unit Anda.", "No TC programs for your units yet.")}</p>`}</div>`
  );
};
const __jadOwner = V.jad;
V.jad = () => {
  if (ROLE === "owner") return __jadOwner();
  const uClasses = unitJ();
  return (
    need() +
    `<div class="top"><h1>${T("Jadwal Kelas", "Class Schedule")}</h1></div><div class="sec"><h2>${T("Jadwal Kelas", "Class Schedule")} (${esc(unitLabel())})</h2>${uClasses.length ? uClasses.map((c) => `<div class="row"><span><b>${esc(c.h)}, ${esc(c.j)}</b> <span class="pill">${esc(c.unit || "Utama")}</span><br><span class="mu">${esc(c.l)} · ${esc(clsP(c))}</span></span></div>`).join("") : `<p class="mu">${T("Belum ada jadwal kelas di", "No class schedules yet in")} ${esc(unitLabel())}.</p>`}</div>`
  );
};

// ===== MULTI USER: ganti kata sandi sendiri (pelatih) =====
function openPwDialog(force) {
  if (document.getElementById("pwDlg")) return;
  const d = document.createElement("div");
  d.id = "pwDlg";
  d.style.cssText =
    "position:fixed;inset:0;z-index:9500;background:rgba(10,15,40,.55);display:flex;align-items:center;justify-content:center;padding:16px";
  d.innerHTML = `<div class="sec" style="width:100%;max-width:380px;margin:0"><h2>🔑 ${T("Ganti kata sandi", "Change password")}</h2>${force ? `<p class="mu" style="margin:0 0 10px">${T("Ini kali pertama Anda masuk. Demi keamanan, ganti kata sandi awal dari admin dengan kata sandi baru milik Anda.", "This is your first sign-in. For security, replace the initial password from the admin with your own new one.")}</p>` : ""}<input id="pwOld" type="password" autocomplete="current-password" placeholder="${T("Kata sandi lama", "Current password")}" style="margin-bottom:10px"><input id="pwNew" type="password" autocomplete="new-password" placeholder="${T("Kata sandi baru (min. 8, huruf & angka)", "New password (min. 8, letters & digits)")}" style="margin-bottom:10px"><p id="pwErr" style="color:#C8102E;font-size:13px;margin:0 0 8px;display:none"></p><div style="display:flex;gap:8px"><button class="btn" id="pwSave">${T("Simpan", "Save")}</button>${force ? "" : `<button class="btn ghost" id="pwCancel">${T("Batal", "Cancel")}</button>`}</div></div>`;
  document.body.appendChild(d);
  document.getElementById("pwOld").focus();
  {
    const cb = document.getElementById("pwCancel");
    if (cb) cb.onclick = () => d.remove();
  }
  document.getElementById("pwSave").onclick = async () => {
    const er = document.getElementById("pwErr");
    er.style.display = "none";
    try {
      const r = await fetch("/api/staff", {
        method: "POST",
        headers: { "content-type": "application/json", "X-Dojang-Token": __tok },
        body: JSON.stringify({
          action: "change_password",
          old: document.getElementById("pwOld").value,
          next: document.getElementById("pwNew").value,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.token) {
        er.textContent = j.error || T("Gagal menyimpan", "Failed to save");
        er.style.display = "block";
        return;
      }
      __tok = j.token;
      localStorage.setItem("dojang_token", j.token);
      window.__etag = "";
      window.__mustPw = false;
      d.remove();
      toast(T("✓ Kata sandi diganti", "✓ Password changed"));
    } catch (e) {
      er.textContent = T("Gagal menghubungi server", "Failed to reach server");
      er.style.display = "block";
    }
  };
}
document.addEventListener("click", (e) => {
  if (ROLE !== "owner" && e.target.closest("#pwBtn")) openPwDialog();
});

// ===== MULTI USER: akun login pelatih (khusus Super Admin, tampil di menu Pelatih) =====
const staffState = {
  list: [],
  loaded: false,
  loading: false,
  err: "",
  shown: null,
  name: "",
  user: "",
  pass: "",
  pA: false,
  pN: false,
  units: [],
  coachId: "",
  cfDel: "",
  bulk: null,
};
async function staffApi(body) {
  const r = await fetch("/api/staff", {
    method: "POST",
    headers: __hdr({ "content-type": "application/json" }),
    body: JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok)
    throw new Error(
      d.error ||
        (r.status === 404
          ? T("File server staff.js belum terpasang", "Server file staff.js is not installed")
          : "HTTP " + r.status),
    );
  return d;
}
async function staffLoad() {
  staffState.loading = true;
  try {
    const d = await staffApi({ action: "list" });
    staffState.list = d.users || [];
    staffState.err = "";
  } catch (e) {
    staffState.err = e.message || String(e);
  }
  staffState.loading = false;
  staffState.loaded = true;
  if (cur === "pel") draw();
}
const auditState = { rows: [], loaded: false, loading: false, err: "" };
const AUD_L = {
  login: ["masuk", "signed in"],
  absensi: ["mengisi absensi", "recorded attendance"],
  absensi_tc: ["mengisi absensi TC", "recorded TC attendance"],
  penilaian: ["mengisi penilaian", "filled evaluations"],
  ganti_sandi: ["mengganti kata sandi", "changed password"],
  akun_simpan: ["menyimpan akun", "saved account"],
  akun_aktif: ["mengubah status akun", "changed account status"],
  akun_hapus: ["menghapus akun", "deleted account"],
  akun_massal: ["membuat akun massal", "bulk-created accounts"],
  data_simpan: ["menyimpan", "saved"],
  data_hapus: ["menghapus", "deleted"],
  daftar: ["mendaftar akun", "registered an account"],
  akun_setuju: ["menyetujui akun", "approved an account"],
  akun_tolak: ["menolak pendaftaran", "rejected a registration"],
};
function auditHtml() {
  const a = auditState;
  const nm = (id) => (S.find((x) => x.id === id) || {}).n || id;
  const det = (r) => {
    const d = r.detail || {};
    if (r.action === "absensi")
      return (
        String(d.id || "") +
        (d.set
          ? ": " +
            Object.keys(d.set)
              .map((k) => nm(k) + " " + (d.set[k] ? "✓" : "✗"))
              .join(", ")
          : "")
      );
    if (r.action === "penilaian")
      return String(d.id || "").slice(0, 10) + " · " + (d.n || 0) + " " + T("murid", "students");
    if (r.action === "akun_simpan") return (d.username || "") + (d.created ? " (" + T("baru", "new") + ")" : "");
    if (r.action === "akun_aktif")
      return (d.username || "") + " → " + (d.active ? T("aktif", "active") : T("nonaktif", "disabled"));
    if (r.action === "akun_hapus") return d.username || "";
    if (r.action === "akun_massal") return (d.count || 0) + " " + T("akun", "accounts");
    if (r.action === "data_simpan" || r.action === "data_hapus") {
      const CL = {
        students: T("murid", "student"),
        attendance: T("absensi", "attendance"),
        evaluations: T("penilaian", "evaluation"),
        payments: T("iuran", "tuition"),
        classes: T("jadwal", "class"),
        coaches: T("pelatih", "coach"),
        units: T("unit", "unit"),
        tc: T("program TC", "TC program"),
        tc_absen: T("absensi TC", "TC attendance"),
        settings: T("pengaturan", "settings"),
        pengumuman: T("pengumuman", "announcement"),
      };
      return (
        (CL[d.coll] || d.coll || "") +
        " · " +
        (d.nm || (d.coll === "students" ? nm(d.id) : d.id) || "") +
        (d.set && typeof d.set === "object"
          ? ": " +
            Object.keys(d.set)
              .map((k) => nm(k) + " " + (d.set[k] ? "✓" : "✗"))
              .join(", ")
          : "")
      );
    }
    return "";
  };
  const rows = a.rows
    .map(
      (r) =>
        `<div class="row" style="font-size:13px;padding:7px 0"><span>${r.role === "owner" ? "🛡️" : "🥋"} <span class="mu">${esc(fmtLast(r.t))}</span> · <b>${esc(r.who)}</b> ${esc((AUD_L[r.action] || [r.action, r.action])[isEN() ? 1 : 0])} <span class="mu">${esc(det(r))}</span></span></div>`,
    )
    .join("");
  const body = a.loading
    ? `<p class="mu">${T("Memuat...", "Loading...")}</p>`
    : a.err
      ? `<p class="mu" style="color:var(--rd)">${esc(a.err)}</p>`
      : a.loaded
        ? rows
          ? `<div style="max-height:360px;overflow:auto;margin-top:6px">${rows}</div>`
          : `<p class="mu">${T("Belum ada aktivitas tercatat.", "No activity recorded yet.")}</p>`
        : `<p class="mu" style="font-size:12.5px">${T("Mencatat login, pengisian absensi & penilaian oleh pelatih, serta perubahan akun. Disimpan 90 hari.", "Records sign-ins, attendance & evaluation entries by coaches, and account changes. Kept for 90 days.")}</p>`;
  return `<div style="margin-top:22px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><b>🕑 ${T("Riwayat aktivitas pelatih", "Coach activity log")}</b><button class="btn ghost" data-a="stfAudit">${a.loaded ? T("Muat ulang", "Reload") : T("Tampilkan", "Show")}</button></div>${body}</div>`;
}
const acctFor = (c) =>
  staffState.list.find((u) => u.coachId && u.coachId === c.id) ||
  staffState.list.find((u) => !u.coachId && slug(u.name) === slug(c.name));
const isHeadRec = (c) => slug(c.name) === slug(HEAD());
const acctPill = (c) => {
  if (isHeadRec(c))
    return ` <span class="pill ok">👑 ${T("Kepala Pelatih · masuk lewat tab Admin", "Head Coach · signs in via Admin tab")}</span>`;
  if (!staffState.loaded) return "";
  const u = acctFor(c);
  return u
    ? ` <span class="pill ${u.active ? "ok" : "warn"}">🔑 ${esc(u.username)}${u.active ? "" : " (" + T("nonaktif", "disabled") + ")"}</span>`
    : ` <span class="pill">🔑 ${T("belum punya akun", "no login yet")}</span>`;
};
const fmtLast = (iso) => {
  const d = new Date(iso);
  return isNaN(d)
    ? ""
    : d.toLocaleString(isEN() ? "en-GB" : "id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
};
function staffSectionHtml() {
  if (ROLE !== "owner") return "";
  if (!staffState.loaded && !staffState.loading) staffLoad();
  const s = staffState;
  const shown = s.shown
    ? `<div class="note" style="border-left:4px solid #2E9E5B"><b>✓ ${T("Akun tersimpan. Kirim data masuk ini ke pelatih (hanya tampil sekarang):", "Account saved. Send these sign-in details to the coach (shown only now):")}</b><br>${T("Alamat", "Address")}: ${esc(location.origin)}/?pelatih=1&club=${esc(CLUB_ID)}<br>${T("Kode dojang", "Dojang code")}: <b>${esc(CLUB_ID)}</b><br>${T("Nama pengguna", "Username")}: <b>${esc(s.shown.username)}</b><br>${T("Kata sandi", "Password")}: <b>${esc(s.shown.pass)}</b><div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" data-a="stfCopy">${T("Salin pesan untuk WA", "Copy message for WA")}</button><button class="btn ghost" data-a="stfHide">${T("Tutup", "Close")}</button></div></div>`
    : "";
  const rows = s.list
    .slice()
    .sort((x, y) => !!y.pending - !!x.pending)
    .map(
      (u) =>
        `<div class="row" style="flex-wrap:wrap;gap:10px"><span><b>🔑 ${esc(u.name)}</b> <span class="pill">${esc(u.username)}</span> ${u.pending ? `<span class="pill warn">⏳ ${T("Menunggu persetujuan", "Awaiting approval")}</span>` : u.active ? `<span class="pill ok">${T("Aktif", "Active")}</span>` : `<span class="pill warn">${T("Nonaktif", "Disabled")}</span>`}${u.perm && u.perm.absen ? `<span class="pill">✎ ${T("Absensi", "Attendance")}</span>` : ""}${u.perm && u.perm.nilai ? `<span class="pill">✎ ${T("Penilaian", "Evaluations")}</span>` : ""}${u.units && u.units.length ? `<span class="pill">📍 ${esc(u.units.join(", "))}</span>` : ""}<br><span class="mu" style="font-size:12.5px">${u.lastLogin ? T("Terakhir masuk: ", "Last sign-in: ") + esc(fmtLast(u.lastLogin)) : T("Belum pernah masuk", "Never signed in")}</span></span><span style="display:flex;gap:6px;flex-wrap:wrap">${u.pending ? `<button class="btn" data-a="stfApprove" data-mode="view" data-u="${esc(u.username)}">✓ ${T("Setujui (lihat saja)", "Approve (view only)")}</button><button class="btn" data-a="stfApprove" data-mode="full" data-u="${esc(u.username)}">✓ ${T("Setujui + absen & nilai", "Approve + attendance & evals")}</button><button class="btn ghost dn" data-a="stfReject" data-u="${esc(u.username)}">${s.cfDel === "rej:" + u.username ? T("Yakin tolak?", "Confirm reject?") : T("Tolak", "Reject")}</button>` : ""}<button class="btn ghost" data-a="stfEdit" data-u="${esc(u.username)}">${T("Ganti sandi / izin", "Password / permissions")}</button>${u.pending ? "" : `<button class="btn ghost" data-a="stfToggle" data-u="${esc(u.username)}" data-on="${u.active ? "0" : "1"}">${u.active ? T("Nonaktifkan", "Disable") : T("Aktifkan", "Enable")}</button>`}<button class="btn ghost dn" data-a="stfDel" data-u="${esc(u.username)}">${s.cfDel === u.username ? T("Yakin hapus?", "Confirm delete?") : T("Hapus", "Delete")}</button></span></div>`,
    )
    .join("");
  const list =
    s.loading && !s.loaded
      ? `<p class="mu">${T("Memuat daftar akun...", "Loading accounts...")}</p>`
      : s.err
        ? `<div class="note"><b>${T("Gagal memuat:", "Failed to load:")}</b> ${esc(s.err)}<br><span class="mu">${T("Pastikan file functions/api/staff.js terpasang dan variabel TOKEN_SECRET sudah diisi di Cloudflare.", "Make sure functions/api/staff.js is installed and the TOKEN_SECRET variable is set in Cloudflare.")}</span> <button class="btn ghost" data-a="stfReload" style="margin-left:8px">${T("Coba lagi", "Retry")}</button></div>`
        : rows ||
          `<p class="mu">${T("Belum ada akun login. Isi formulir di atas, atau klik 🔑 Akun login pada nama pelatih.", "No login accounts yet. Use the form above, or click 🔑 Login on a coach.")}</p>`;
  const missing = s.loaded ? getCoachRecords().filter((c) => !isHeadRec(c) && !acctFor(c)).length : 0;
  const bulkBtn =
    missing > 0 && !s.err
      ? `<button class="btn" data-a="stfBulk" style="background:#2E9E5B">⚡ ${T("Buat akun untuk " + missing + " pelatih yang belum punya", "Create accounts for " + missing + " coaches without one")}</button>`
      : "";
  const bulkHtml = s.bulk
    ? `<div class="note" style="border-left:4px solid #2E9E5B"><b>✓ ${s.bulk.created.length} ${T("akun dibuat. Kata sandi ini hanya tampil sekarang:", "accounts created. These passwords are shown only now:")}</b>${s.bulk.created.map((x) => `<div class="row" style="padding:6px 0"><span><b>${esc(x.name)}</b> · ${esc(x.username)} · <b>${esc(x.password)}</b></span></div>`).join("")}<p class="mu" style="font-size:12.5px;margin:8px 0">${T("Pelatih wajib mengganti kata sandi saat pertama kali masuk.", "Coaches must change their password on first sign-in.")}${s.bulk.skipped.length ? " " + T("Sudah punya akun (dilewati): ", "Already have accounts (skipped): ") + esc(s.bulk.skipped.join(", ")) : ""}</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" data-a="stfCopyAll">${T("Salin semua pesan untuk WA", "Copy all messages for WA")}</button><button class="btn ghost" data-a="stfHideBulk">${T("Tutup", "Close")}</button></div></div>`
    : "";
  const names = getCoachRecords()
    .map((c) => `<option value="${esc(c.name)}">`)
    .join("");
  return `<div class="sec" id="staffSec"><h2>🔑 ${T("Akun Login Pelatih", "Coach Login Accounts")} (${s.list.length})</h2><p class="mu" style="margin:0 0 10px">${T('Pelatih masuk lewat tab "Pelatih" di layar login. Secara bawaan akun hanya bisa melihat laporan.', 'Coaches sign in through the "Coach" tab on the login screen. By default an account can only view reports.')}</p><div class="note" style="margin:0 0 12px"><b>${T("Tautan untuk pelatih", "Links for coaches")}</b><p class="mu" style="margin:6px 0 4px">${T("1) Pendaftaran pelatih baru (Anda setujui di daftar di bawah):", "1) New coach registration (you approve below):")}<br><b style="word-break:break-all">${esc(location.origin)}/?daftar=1&club=${esc(CLUB_ID)}</b></p><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><button class="btn ghost" data-a="stfLink" data-k="daftar" data-do="copy">📋 ${T("Salin", "Copy")}</button><button class="btn ghost" data-a="stfLink" data-k="daftar" data-do="wa">📲 ${T("Kirim WA", "Send WA")}</button></div><p class="mu" style="margin:6px 0 4px">${T("2) Login pelatih yang sudah punya akun:", "2) Sign-in for coaches with an account:")}<br><b style="word-break:break-all">${esc(location.origin)}/?pelatih=1&club=${esc(CLUB_ID)}</b></p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" data-a="stfLink" data-k="login" data-do="copy">📋 ${T("Salin", "Copy")}</button><button class="btn ghost" data-a="stfLink" data-k="login" data-do="wa">📲 ${T("Kirim WA", "Send WA")}</button></div></div><details style="margin-bottom:12px"><summary class="mu" style="cursor:pointer">${T("Apa yang bisa dan tidak bisa dilihat pelatih?", "What can and can't coaches see?")}</summary><div class="note" style="margin-top:8px"><b>${T("Bisa dilihat:", "Can see:")}</b> ${T("Dashboard, Murid, Absensi, Penilaian, Laporan murid, Jadwal kelas. Hanya lihat, kecuali izin Absensi / Penilaian dicentang.", "Dashboard, Students, Attendance, Evaluations, Student report, Class schedule. View only, unless the Attendance / Evaluations permission is ticked.")}<br><b>${T("Tidak bisa dilihat:", "Hidden:")}</b> ${T("Iuran dan tarif, nomor WhatsApp orang tua, Update App, Data & Backup, Analisa Video, ulasan orang tua untuk pelatih, calon murid.", "Tuition and rates, parents' WhatsApp numbers, Update App, Data & Backup, Video Analysis, parent reviews of coaches, leads.")}</div></details>${bulkBtn ? `<p>${bulkBtn}</p>` : ""}${bulkHtml}${shown}<datalist id="stfCoachNames">${names}</datalist><div class="f"><div><label>${T("Nama pelatih", "Coach name")}</label><input id="stfName" type="text" list="stfCoachNames" value="${esc(s.name)}" placeholder="Sabeum Andi"></div><div><label>${T("Nama pengguna (untuk login)", "Username (for sign-in)")}</label><input id="stfUser" type="text" value="${esc(s.user)}" autocapitalize="none" placeholder="andi"></div><div><label>${T("Kata sandi (min. 8, huruf & angka)", "Password (min. 8, letters & digits)")}</label><input id="stfPass" type="text" value="${esc(s.pass)}" autocomplete="off" placeholder="${T("kosong = tidak diganti", "blank = unchanged")}"></div></div><div style="margin:12px 0"><label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="stfPA" ${s.pA ? "checked" : ""} style="width:auto"> ${T("Boleh mengisi Absensi", "Can record Attendance")}</label><label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="stfPN" ${s.pN ? "checked" : ""} style="width:auto"> ${T("Boleh mengisi Penilaian (hanya atas nama sendiri)", "Can fill Evaluations (own name only)")}</label><span class="mu" style="font-size:12.5px">${T("Kalau tidak dicentang, akun itu hanya bisa melihat laporan.", "If unchecked, the account can only view reports.")}</span></div><div style="margin:10px 0"><span class="mu" style="font-size:12.5px;display:block;margin-bottom:4px">${T("Unit yang boleh diakses (tidak dicentang = semua unit):", "Units this coach can access (none ticked = all units):")}</span>${getUnits()
    .map(
      (u) =>
        `<label style="display:inline-flex;gap:6px;align-items:center;margin-right:14px"><input type="checkbox" data-stfunit="${esc(u)}" ${s.units.includes(u) ? "checked" : ""} style="width:auto"> ${esc(u)}</label>`,
    )
    .join(
      "",
    )}</div><p style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-a="stfSave">${T("Simpan akun", "Save account")}</button><button class="btn ghost" data-a="stfGen">${T("Buat kata sandi acak", "Generate random password")}</button></p><div style="margin-top:16px">${list}</div>${auditHtml()}</div>`;
}
document.addEventListener(
  "input",
  (e) => {
    const t = e.target;
    if (t.id === "stfName") staffState.name = t.value;
    else if (t.id === "stfUser") staffState.user = t.value;
    else if (t.id === "stfPass") staffState.pass = t.value;
    else if (t.id === "stfPA") staffState.pA = t.checked;
    else if (t.id === "stfPN") staffState.pN = t.checked;
    else if (t.dataset && t.dataset.stfunit !== undefined) {
      const un = t.dataset.stfunit;
      staffState.units = t.checked ? [...new Set([...staffState.units, un])] : staffState.units.filter((x) => x !== un);
    }
  },
  true,
);
document.addEventListener(
  "click",
  async (e) => {
    if (ROLE !== "owner") return;
    const b = e.target.closest('[data-a^="stf"]');
    if (!b) return;
    e.stopImmediatePropagation();
    const a = b.dataset.a,
      g = (i) => (document.getElementById(i)?.value || "").trim();
    try {
      if (a === "stfGen") {
        const al = "abcdefghjkmnpqrstuvwxyz23456789";
        staffState.name = g("stfName");
        staffState.user = g("stfUser");
        staffState.pA = !!document.getElementById("stfPA")?.checked;
        staffState.pN = !!document.getElementById("stfPN")?.checked;
        staffState.units = [...document.querySelectorAll("[data-stfunit]")]
          .filter((x) => x.checked)
          .map((x) => x.dataset.stfunit);
        staffState.pass = Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => al[x % al.length]).join("");
        return draw();
      }
      if (a === "stfReload") {
        staffState.loaded = false;
        staffState.err = "";
        return draw();
      }
      if (a === "stfHide") {
        staffState.shown = null;
        return draw();
      }
      if (a === "stfLink") {
        const reg = b.dataset.k === "daftar";
        const url = location.origin + "/?" + (reg ? "daftar=1" : "pelatih=1") + "&club=" + encodeURIComponent(CLUB_ID);
        const msg =
          (reg
            ? "Halo, silakan daftar sebagai pelatih di " +
              (window.__CLUB_NAME || "dojang kami") +
              " lewat tautan ini. Setelah disetujui kepala pelatih, Anda bisa masuk:"
            : "Halo, ini tautan login pelatih " + (window.__CLUB_NAME || "dojang kami") + ":") +
          " " +
          url;
        if (b.dataset.do === "wa") {
          window.open("https://wa.me/?text=" + encodeURIComponent(msg), "_blank");
          return;
        }
        try {
          await navigator.clipboard.writeText(url);
          toast(T("Tautan disalin", "Link copied"));
        } catch (x) {
          toast(T("Gagal menyalin", "Copy failed"));
        }
        return;
      }
      if (a === "stfCopy") {
        const sh = staffState.shown;
        if (!sh) return;
        const msg =
          "Halo " +
          sh.name +
          ", ini akun Dojang HQ Anda:" +
          NL +
          "Link login pelatih: " +
          location.origin +
          "/?pelatih=1&club=" +
          CLUB_ID +
          NL +
          "Kode dojang: " +
          CLUB_ID +
          NL +
          "Nama pengguna: " +
          sh.username +
          NL +
          "Kata sandi: " +
          sh.pass +
          NL +
          "Jangan dibagikan ke orang lain.";
        try {
          await navigator.clipboard.writeText(msg);
          toast(T("Pesan disalin!", "Message copied!"));
        } catch (x) {
          toast(T("Gagal menyalin", "Copy failed"));
        }
        return;
      }
      if (a === "stfAudit") {
        auditState.loading = true;
        auditState.err = "";
        draw();
        try {
          const d = await staffApi({ action: "audit", limit: 100 });
          auditState.rows = d.rows || [];
          auditState.loaded = true;
        } catch (e) {
          auditState.err = e.message || String(e);
        }
        auditState.loading = false;
        draw();
        return;
      }
      if (a === "stfBulk") {
        const nm = getCoachRecords()
          .filter((c) => !isHeadRec(c) && !acctFor(c))
          .map((c) => c.name);
        if (!nm.length) return toast(T("Semua pelatih sudah punya akun", "All coaches already have accounts"));
        const d = await staffApi({ action: "bulk_create", names: nm });
        staffState.bulk = { created: d.created || [], skipped: d.skipped || [] };
        toast(
          T(
            "✓ Akun dibuat untuk " + staffState.bulk.created.length + " pelatih",
            "✓ Accounts created for " + staffState.bulk.created.length + " coaches",
          ),
        );
        await staffLoad();
        return;
      }
      if (a === "stfHideBulk") {
        staffState.bulk = null;
        return draw();
      }
      if (a === "stfCopyAll") {
        const bk = staffState.bulk;
        if (!bk || !bk.created.length) return;
        const msg = bk.created
          .map(
            (x) =>
              "Halo " +
              x.name +
              ", ini akun Dojang HQ Anda:" +
              NL +
              "Link login pelatih: " +
              location.origin +
              "/?pelatih=1&club=" +
              CLUB_ID +
              NL +
              "Kode dojang: " +
              CLUB_ID +
              NL +
              "Nama pengguna: " +
              x.username +
              NL +
              "Kata sandi awal: " +
              x.password +
              NL +
              "Saat pertama masuk, Anda akan diminta membuat kata sandi baru. Jangan dibagikan ke orang lain.",
          )
          .join(NL + NL + "------" + NL + NL);
        try {
          await navigator.clipboard.writeText(msg);
          toast(T("Semua pesan disalin!", "All messages copied!"));
        } catch (x) {
          toast(T("Gagal menyalin", "Copy failed"));
        }
        return;
      }
      if (a === "stfFromCoach") {
        const c = getCoachRecords().find((x) => x.id === b.dataset.id);
        if (!c) return;
        const u = acctFor(c);
        staffState.name = c.name;
        staffState.coachId = c.id;
        staffState.user = u ? u.username : slug(c.name);
        staffState.pass = "";
        staffState.pA = !!(u && u.perm && u.perm.absen);
        staffState.pN = !!(u && u.perm && u.perm.nilai);
        staffState.units = (u && u.units) || [];
        draw();
        {
          const el = document.getElementById("staffSec");
          if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        return;
      }
      if (a === "stfEdit") {
        const u = staffState.list.find((x) => x.username === b.dataset.u);
        if (u) {
          staffState.name = u.name;
          staffState.coachId = u.coachId || "";
          staffState.user = u.username;
          staffState.pass = "";
          staffState.pA = !!(u.perm && u.perm.absen);
          staffState.pN = !!(u.perm && u.perm.nilai);
          staffState.units = u.units || [];
        }
        draw();
        {
          const el = document.getElementById("staffSec");
          if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        return;
      }
      if (a === "stfApprove") {
        const full = b.dataset.mode === "full";
        await staffApi({ action: "approve", username: b.dataset.u, perm: { absen: full, nilai: full } });
        toast(T("✓ Akun disetujui", "✓ Account approved"));
        await staffLoad();
        return;
      }
      if (a === "stfReject") {
        if (staffState.cfDel !== "rej:" + b.dataset.u) {
          staffState.cfDel = "rej:" + b.dataset.u;
          return draw();
        }
        await staffApi({ action: "approve", approve: false, username: b.dataset.u });
        staffState.cfDel = "";
        toast(T("Pendaftaran ditolak", "Registration rejected"));
        await staffLoad();
        return;
      }
      if (a === "stfToggle") {
        await staffApi({ action: "toggle", username: b.dataset.u, active: b.dataset.on === "1" });
        toast(T("Status akun diubah", "Account status changed"));
        await staffLoad();
        return;
      }
      if (a === "stfDel") {
        if (staffState.cfDel !== b.dataset.u) {
          staffState.cfDel = b.dataset.u;
          return draw();
        }
        await staffApi({ action: "delete", username: b.dataset.u });
        staffState.cfDel = "";
        toast(T("Akun dihapus", "Account deleted"));
        await staffLoad();
        return;
      }
      if (a === "stfSave") {
        const name = g("stfName");
        let user = g("stfUser").toLowerCase();
        const pass = g("stfPass");
        if (!name) return toast(T("Isi nama pelatih dulu", "Enter the coach name first"));
        if (!user) user = slug(name);
        const d = await staffApi({
          action: "save",
          username: user,
          name,
          coachId: staffState.coachId || undefined,
          password: pass,
          perm: {
            absen: !!document.getElementById("stfPA")?.checked,
            nilai: !!document.getElementById("stfPN")?.checked,
          },
          units: [...document.querySelectorAll("[data-stfunit]")]
            .filter((x) => x.checked)
            .map((x) => x.dataset.stfunit),
        });
        staffState.shown = pass ? { username: user, pass, name } : null;
        staffState.name = "";
        staffState.coachId = "";
        staffState.user = "";
        staffState.pass = "";
        staffState.pA = false;
        staffState.pN = false;
        staffState.units = [];
        toast(
          d.created
            ? T("✓ Akun pelatih dibuat", "✓ Coach account created")
            : T("✓ Akun diperbarui", "✓ Account updated"),
        );
        await staffLoad();
        return;
      }
    } catch (err) {
      toast((err && err.message) || String(err));
    }
  },
  true,
);

document.addEventListener("click", async (e) => {
  const fb = e.target.closest("[data-fbelt]");
  if (fb) {
    fBelt = fb.dataset.fbelt;
    return draw();
  }
  const fk = e.target.closest("[data-fkls]");
  if (fk) {
    fKls = fk.dataset.fkls;
    return draw();
  }
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const a = b.dataset.a,
    id = b.dataset.id;
  if (a === "newClub") {
    edClub = { isEdit: false };
    pendingClubLogo = "";
    cfDelClub = null;
    return draw();
  }
  if (a === "editClub") {
    const found = __saClubs.find((c) => c.id === id);
    if (found) {
      edClub = { ...found, isEdit: true };
      pendingClubLogo = found.logo || "";
    }
    return draw();
  }
  if (a === "cancelClub") {
    edClub = null;
    pendingClubLogo = "";
    return draw();
  }
  if (a === "clearClubLogo") {
    pendingClubLogo = "";
    if (edClub) edClub.logo = "";
    return draw();
  }
  if (a === "saveClub") {
    const nm = (document.getElementById("sc_name")?.value || "").trim();
    const rawId = (document.getElementById("sc_id")?.value || "").trim() || slug(nm);
    const cid = slug(rawId);
    const uName = (document.getElementById("sc_user")?.value || "").trim().toLowerCase() || cid;
    const uPin = (document.getElementById("sc_pin")?.value || "").trim();
    if (!nm || !cid || (!uPin && !(edClub && edClub.isEdit)))
      return toast(T("Nama dojang, Slug ID, dan PIN wajib diisi", "Dojang name, Slug ID, and PIN are required"));
    if (uPin && uPin.length < 6) return toast(T("PIN admin minimal 6 karakter (disarankan 8+, campuran huruf dan angka)", "Admin PIN must be at least 6 characters (8+ with letters and numbers recommended)"));
    const payload = {
      name: nm,
      adminUser: uName,
      ...(uPin ? { adminPin: uPin } : {}),
      headCoach: (document.getElementById("sc_hc")?.value || "").trim() || "Kepala Pelatih",
      ownerWa: (document.getElementById("sc_wa")?.value || "").trim(),
      plan: document.getElementById("sc_plan")?.value || "Basic",
      expiresAt: (document.getElementById("sc_exp")?.value || "").trim(),
      status: document.getElementById("sc_status")?.value || "active",
      logo: pendingClubLogo || (edClub && edClub.logo) || "",
      updatedAt: new Date().toISOString(),
    };
    await db.collection("clubs").doc(cid).set(payload);
    edClub = null;
    pendingClubLogo = "";
    toast(T("✓ Dojang klien tersimpan!", "✓ Client dojang saved!"));
    return;
  }
  if (a === "extendClub") {
    const found = __saClubs.find((c) => c.id === id);
    if (!found) return;
    const days = +b.dataset.days || 30;
    const base = found.expiresAt && found.expiresAt > ymd() ? found.expiresAt : ymd();
    await db
      .collection("clubs")
      .doc(id)
      .patch({ expiresAt: addDays(base, days), status: "active" });
    toast(T("✓ Masa aktif diperpanjang +", "✓ Extended +") + days + T(" hari", " days"));
    return;
  }
  if (a === "delClub") {
    if (cfDelClub !== id) {
      cfDelClub = id;
      return draw();
    }
    await db.collection("clubs").doc(id).delete();
    cfDelClub = null;
    toast(T("Dojang klien dihapus", "Client dojang deleted"));
    return;
  }
  if (a === "enterClub") {
    __targetClub = id;
    localStorage.setItem("dojang_target_club", id);
    cur = "dash";
    await __pull();
    return;
  }
  if (a === "backToSa") {
    __targetClub = "";
    localStorage.removeItem("dojang_target_club");
    cur = "sa";
    await __pull();
    return;
  }

  if (a === "ghRun") {
    if (__role !== "superadmin" || __club) return;
    const tok = document.getElementById("ghTok").value.trim();
    const raw = document.getElementById("ghPkg").value.trim();
    const title = (document.getElementById("ghTitle")?.value || "").trim() || "Update Dojang HQ SaaS (" + ymd() + ")";
    const resBox = document.getElementById("ghRes");
    if (!tok || !raw)
      return toast(T("Isi Token GitHub & kode HTML update dulu", "Enter GitHub Token & update HTML code first"));
    localStorage.removeItem("dojang_gh_tok");
    const clean = raw
      .replace(new RegExp("^" + BT3 + "[a-zA-Z0-9_-]*\\s*\\n?", "i"), "")
      .replace(new RegExp("\\n?\\s*" + BT3 + "$"), "")
      .trim();
    // cegah salinan lama menimpa versi yang sedang jalan
    const vNew = +((clean.match(/id="appVer"[^>]*>v(\d+)</) || [])[1] || 0),
      vCur = +((document.getElementById("appVer")?.textContent || "").replace(/\D/g, "") || 0);
    if (
      vCur &&
      vNew < vCur &&
      !confirm(
        T(
          "Kode yang ditempel " +
            (vNew ? "versi v" + vNew : "tidak punya nomor versi") +
            ", lebih lama dari versi yang sedang jalan (v" +
            vCur +
            "). Perubahan terbaru bisa hilang. Tetap kirim sebagai PR?",
          "The pasted code is " +
            (vNew ? "version v" + vNew : "unversioned") +
            ", older than the running version (v" +
            vCur +
            "). Recent changes may be lost. Send as a PR anyway?",
        ),
      )
    )
      return;
    resBox.innerHTML = `<span class="pill">${T("Membuat Pull Request di GitHub...", "Creating a Pull Request on GitHub...")}</span>`;
    try {
      const r = await fetch("/api/deploy", {
        method: "POST",
        headers: __hdr({ "content-type": "application/json" }),
        body: JSON.stringify({ token: tok, mode: "pr", title, files: [{ path: "index.html", content: clean }] }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Failed");
      resBox.innerHTML = `<div class="note">✓ ${T("Pull Request dibuat. Periksa perubahannya di GitHub, lalu merge supaya semua klien mendapat update.", "Pull Request created. Review it on GitHub, then merge so all clients get the update.")}${d.prUrl ? ` <a href="${esc(d.prUrl)}" target="_blank" rel="noopener">${T("Buka PR", "Open PR")} ↗</a>` : ""}</div>`;
      toast(T("✓ Pull Request dibuat", "✓ Pull Request created"));
    } catch (err) {
      resBox.innerHTML = `<span class="pill warn">Error: ${esc(err.message)}</span>`;
    }
    return;
  }

  if (a == "resetFilter") {
    fSearch = "";
    fBelt = "all";
    fKls = "all";
    return draw();
  }
  if (a == "pickLapSib") {
    selId = id;
    return draw();
  }
  if (a == "add") {
    ed = {};
    cf = null;
    cur = "mur";
    return draw();
  }
  if (a == "edit") {
    ed = S.find((s) => s.id == id);
    return draw();
  }
  if (a == "cancel") {
    ed = null;
    return draw();
  }
  if (a == "addCoach") {
    edCoach = { isEdit: false };
    cfCoach = null;
    return draw();
  }
  if (a == "editCoach") {
    const found = getCoachRecords().find((c) => c.id === id);
    if (found) edCoach = { ...found, isEdit: true };
    return draw();
  }
  if (a == "cancelCoach") {
    edCoach = null;
    return draw();
  }
  if (a == "pickCoachRep") {
    selCoachId = id;
    draw();
    const el = document.getElementById("coachRepCard");
    if (el) el.scrollIntoView({ behavior: "smooth" });
    return;
  }
  if (a == "openCoachEvalLog") {
    ad = b.dataset.date || ad;
    coachEvalBy = b.dataset.evalby || coachEvalBy;
    localStorage.setItem("dojang_coach_eval_by", coachEvalBy);
    cevSaveStatus = "";
    draw();
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  if (a == "batalLulus") {
    cfLulus = null;
    return draw();
  }
  if (a == "batalDc") {
    cfCls = null;
    return draw();
  }
  if (a == "batalNaik") {
    cfNaik = null;
    return draw();
  }
  if (a == "tcOpen") {
    tcSel = tcSel === id ? "" : id;
    cfTcA = null;
    draw();
    if (tcSel) {
      const el = document.getElementById("tcDet");
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    return;
  }
  if (a == "tcDate") {
    tcDate = b.dataset.date || tcDate;
    cfTcA = null;
    return draw();
  }
  if (a == "tcBatal") {
    cfTc = null;
    cfTcA = null;
    return draw();
  }
  if (a == "tcNew") {
    tcEd = {
      nama: "",
      mulai: ymd(),
      sampai: "",
      h: "",
      j: "",
      l: "",
      p: HEAD(),
      ket: "",
      peserta: [],
      _q: "",
      _u: "all",
    };
    cfTc = null;
    draw();
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  if (a == "tcEdit") {
    const t = TC.find((x) => x.id === id);
    if (t) {
      const { clubId: _c, ...rest } = t;
      tcEd = { ...rest, peserta: [...(Array.isArray(t.peserta) ? t.peserta : [])], _q: "", _u: "all" };
    }
    cfTc = null;
    draw();
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  if (a == "tcCancel") {
    tcEd = null;
    return draw();
  }
  if (a == "tcAll" || a == "tcNone") {
    if (!tcEd) return;
    const sel = new Set(tcEd.peserta || []);
    document.querySelectorAll("[data-tcrow]").forEach((r) => {
      if (r.style.display === "none") return;
      const cb = r.querySelector("[data-tcp]");
      if (!cb) return;
      cb.checked = a == "tcAll";
      if (cb.checked) sel.add(cb.dataset.tcp);
      else sel.delete(cb.dataset.tcp);
    });
    tcEd.peserta = [...sel];
    const n = document.getElementById("tcCnt");
    if (n) n.textContent = sel.size;
    return;
  }
  if (a == "batalDelAtt") {
    cfAtt = null;
    return draw();
  }
  if (a == "batalDelCoach") {
    cfCoach = null;
    return draw();
  }
  if (a == "batalDelParentRev") {
    cfParentRev = null;
    return draw();
  }
  if (a == "batalDelEvalLog") {
    cfEvalLog = null;
    return draw();
  }
  if (a == "batalReset") {
    cfReset = null;
    return draw();
  }
  if (a == "pickCoach") {
    coachName = b.dataset.coach || HEAD();
    rememberCoach(coachName);
    evSaveStatus = "";
    return draw();
  }
  if (a == "openLog") {
    ad = b.dataset.date || ad;
    coachName = b.dataset.coach || coachName;
    rememberCoach(coachName);
    evSaveStatus = "";
    draw();
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  if (a == "copyChamp") {
    const url = location.origin + "/champion?id=" + encodeURIComponent(id);
    try {
      await navigator.clipboard.writeText(url);
      toast(T("Link Champion murid disalin!", "Student Champion link copied!"));
    } catch (err) {
      prompt(T("Salin link Champion murid di bawah ini:", "Copy student Champion link below:"), url);
    }
    return;
  }
  if (a == "copyPortal") {
    const url = location.origin + "/?portal=" + encodeURIComponent(id);
    try {
      await navigator.clipboard.writeText(url);
      toast(T("Link Portal Orang Tua disalin!", "Parent Portal link copied!"));
    } catch (err) {
      prompt(T("Salin link Portal Orang Tua di bawah ini:", "Copy Parent Portal link below:"), url);
    }
    return;
  }
  if (a == "copyCoachProf") {
    const url = location.origin + "/?profil_pelatih=" + encodeURIComponent(id) + "&club=" + encodeURIComponent(CLUB_ID);
    try {
      await navigator.clipboard.writeText(url);
      toast(T("Link Form Evaluasi Pelatih disalin!", "Coach Evaluation link copied!"));
    } catch (err) {
      prompt(T("Salin link Form Evaluasi Pelatih di bawah ini:", "Copy Coach Evaluation link below:"), url);
    }
    return;
  }
  if (a == "copyCoachPortal") {
    const url = location.origin + "/?pelatih=1&club=" + encodeURIComponent(CLUB_ID);
    try {
      await navigator.clipboard.writeText(url);
      toast(T("Link Portal Pelatih disalin!", "Coach Portal link copied!"));
    } catch (err) {
      prompt(T("Salin link Portal Pelatih di bawah ini:", "Copy Coach Portal link below:"), url);
    }
    return;
  }
  if (a == "copyAttRep") {
    const act = activeS(),
      mSes = sesiBulan(ym, curUnit);
    const tot = mSes.length,
      mAtt = attOf(act, ym, curUnit);
    const lines = act.map((s) => {
      const { h, n, pct } = mAtt.get(s.id) || { h: 0, n: 0, pct: 0 };
      return `• ${s._n}: ${h}/${n} ${T("sesi", "sessions")} (${pct}%)`;
    });
    const txt = isEN()
      ? `📊 ${CN()} Attendance Report (${unitLabel()})${NL}Month: ${ym} (Total ${tot} sessions)${NL}${NL}` +
        (lines.join(NL) || "No active students yet.")
      : `📊 Laporan Absensi ${CN()} (${unitLabel()})${NL}Bulan: ${ym} (Total ${tot} sesi)${NL}${NL}` +
        (lines.join(NL) || "Belum ada murid aktif.");
    try {
      await navigator.clipboard.writeText(txt);
      toast(T("Ringkasan absensi disalin!", "Attendance summary copied!"));
    } catch (err) {
      prompt(T("Salin ringkasan absensi:", "Copy attendance summary:"), txt);
    }
    return;
  }
  if (a == "anaClear") {
    anaState.res = null;
    anaState.err = "";
    return draw();
  }
  if (a == "anaRun") {
    const st = S.find((x) => x.id === anaState.stu);
    if (!st) return toast(T("Pilih murid dulu", "Select a student first"));
    if (!st.foto) return toast(T("Murid ini belum punya izin foto/video", "This student has no photo/video consent"));
    if (!anaState.file) return toast(T("Pilih video dulu", "Choose a video first"));
    if (anaState.busy) return;
    anaState.busy = true;
    anaState.res = null;
    anaState.err = "";
    anaState.msg = T("Mengambil gambar dari video...", "Extracting frames...");
    draw();
    try {
      let d;
      if (anaState.engine === "cloud") {
        const frames = await anaFrames(anaState.file, anaState.mode === "kyorugi" ? 12 : 10);
        anaState.msg = T("Menganalisa (±15–40 detik)...", "Analyzing (~15–40s)...");
        draw();
        const r = await fetch("/api/analyze", {
          method: "POST",
          headers: __hdr({ "content-type": "application/json" }),
          body: JSON.stringify({
            mode: anaState.mode,
            lang,
            student: { age: st.a || null, belt: st.b, gender: st.gender || "" },
            frames,
          }),
        });
        d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "HTTP " + r.status);
      } else {
        d = {
          result: await poseAnalyze(anaState.file, anaState.mode, st, (m) => {
            anaState.msg = m;
            const bt = document.querySelector('[data-a="anaRun"]');
            if (bt) bt.textContent = "⏳ " + m;
          }),
        };
      }
      const entry = {};
      SK_EVAL_FIELDS.forEach((f) => {
        const x = Number(d.result[f.key]);
        if (x >= 1 && x <= 5) entry[f.key] = x;
      });
      if (!Object.keys(entry).length)
        throw new Error(
          T(
            "Tidak ada aspek yang bisa dinilai dari video ini. Pastikan seluruh badan terlihat dan ada gerakan tendangan atau kuda-kuda.",
            "No aspect could be scored from this video. Make sure the whole body is visible and kicks or stances are shown.",
          ),
        );
      if (!db) throw new Error(T("Masukkan PIN terlebih dahulu", "Enter PIN first"));
      const date = ymd(),
        ex = findEvalDoc(date, AI_COACH),
        docId = ex ? ex.id : date + "__" + slug(AI_COACH),
        ev = { ...((ex && ex.ev) || {}) },
        old = ev[st.id] || null,
        m = {};
      SK_EVAL_FIELDS.forEach((f) => {
        const a0 = Number(old && old[f.key]),
          b0 = entry[f.key],
          hasA = Number.isFinite(a0) && a0 >= 1;
        if (b0 && hasA) m[f.key] = Math.round((a0 + b0) / 2);
        else if (b0) m[f.key] = b0;
        else if (hasA) m[f.key] = a0;
      });
      const an =
        anaState.engine === "cloud"
          ? {
              src: "cloud",
              m: anaState.mode,
              txt: String(d.result.catatan || "").slice(0, 300),
              tips: (d.result.saran || []).slice(0, 3).map((x) => String(x).slice(0, 160)),
            }
          : Object.assign({ src: "device", m: anaState.mode }, d.result.data || {}, anaCtx(st, date, anaState.mode));
      an.cnt = old && old.an && old.an.cnt ? old.an.cnt + 1 : old ? 2 : 1;
      m.an = an;
      m.n = "🎥 Analisa video";
      ev[st.id] = m;
      await db
        .collection("evaluations")
        .doc(docId)
        .set({ date, coach: AI_COACH, updatedAt: ymd() + " " + hm(), ev });
      anaState.saved = { sid: st.id, docId, date, prev: old, an };
      anaRecentAdd(st.id);
      anaState.res = d.result;
    } catch (err) {
      anaState.err = err.message || String(err);
    }
    anaState.busy = false;
    anaState.msg = "";
    draw();
    return;
  }
  if (!db) return toast(T("Masukkan PIN terlebih dahulu", "Enter PIN first"));
  const C = (n) => db.collection(n),
    v = (i) => (document.getElementById(i)?.value || "").trim();
  try {
    if (a == "saveCoach") {
      const cName = v("pc_name");
      if (!cName) return toast(T("Isi nama pelatih dulu", "Enter coach name first"));
      const docId = (edCoach && edCoach.id) || slug(cName);
      if (edCoach && edCoach.isEdit && CList.some((x) => x.id !== docId && slug(x.name || x.id) === slug(cName)))
        return toast(
          T(
            "Sudah ada pelatih dengan nama itu. Pakai nama lain, atau hapus / arsipkan yang dobel dulu.",
            "A coach with that name already exists. Use another name, or delete / archive the duplicate first.",
          ),
        );
      const existingDoc = CList.find((x) => x.id === docId) || {};
      const payload = {
        ...existingDoc,
        name: cName,
        gender: v("pc_gender"),
        wa: v("pc_wa"),
        dan: v("pc_dan") || "DAN 1 Kukkiwon",
        unit: v("pc_unit") || T("Semua Unit", "All Units"),
        bio: v("pc_bio"),
        updatedAt: new Date().toISOString(),
      };
      delete payload.id;
      await C("coaches").doc(docId).set(payload);
      if (edCoach && edCoach.isEdit && edCoach.name && edCoach.name !== cName)
        await renameCoachRefs(docId, edCoach.name, cName);
      edCoach = null;
      selCoachId = docId;
      toast(T("Data pelatih tersimpan", "Coach profile saved"));
    } else if (a == "saveCoachEvalNow") {
      await saveCoachTeachingEval(false);
      return;
    } else if (a == "anaSave") {
      const st = S.find((x) => x.id === anaState.stu);
      if (!st) return toast(T("Pilih murid dulu", "Select a student first"));
      const byName = (v("ana_by") || coachName || HEAD()).trim(),
        date = v("ana_date") || ad;
      const sc = {};
      SK_EVAL_FIELDS.forEach((f) => {
        const x = v("ana_sc_" + f.key);
        if (x) sc[f.key] = +x;
      });
      if (!Object.keys(sc).length) return toast(T("Isi minimal satu nilai", "Set at least one score"));
      rememberCoach(byName);
      const existing = findEvalDoc(date, byName),
        docId = existing ? existing.id : date + "__" + slug(byName);
      const ev = { ...((existing && existing.ev) || {}) },
        prev = ev[st.id] || {};
      const note = ("🎥 " + v("ana_note")).trim();
      ev[st.id] = { ...prev, ...sc, n: (prev.n ? prev.n + " | " : "") + note };
      await C("evaluations")
        .doc(docId)
        .set({ date, coach: byName, updatedAt: ymd() + " " + hm(), ev });
      anaState.res = null;
      anaState.file = null;
      anaState.err = "";
      toast(
        T(
          "✓ Tersimpan ke Penilaian & Grafik Keterampilan " + st._n,
          "✓ Saved to Evaluations & Skill Chart of " + st._n,
        ),
      );
    } else if (a == "anaUndo") {
      const sv = anaState.saved;
      if (sv) {
        const ex = findEvalDoc(sv.date, AI_COACH),
          ev2 = { ...((ex && ex.ev) || {}) },
          id0 = ex ? ex.id : sv.docId;
        if (sv.prev) ev2[sv.sid] = sv.prev;
        else delete ev2[sv.sid];
        if (Object.keys(ev2).length)
          await C("evaluations")
            .doc(id0)
            .set({ date: sv.date, coach: AI_COACH, updatedAt: ymd() + " " + hm(), ev: ev2 });
        else await C("evaluations").doc(id0).delete();
      }
      anaState.res = null;
      anaState.saved = null;
      anaState.file = null;
      toast(T("Penilaian AI dibatalkan", "AI evaluation undone"));
    } else if (a == "saveLogo") {
      const u = dataLogoPending;
      if (!u) return toast(T("Pilih file logo dulu", "Choose a logo file first"));
      let ok = true;
      try {
        await C("settings").doc("logo").set({ data: u, updatedAt: new Date().toISOString() });
      } catch (err) {
        ok = false;
      }
      try {
        localStorage.setItem(LOGO_KEY(), u);
      } catch (err) {}
      window.__LOGO_DATA__ = u;
      dataLogoPending = "";
      applyLogoAll();
      buildNav();
      toast(
        ok
          ? T("✓ Logo tersimpan & tampil di semua halaman", "✓ Logo saved & shown on all pages")
          : T(
              "Logo hanya tersimpan di perangkat ini (server menolak)",
              "Logo saved on this device only (server rejected)",
            ),
      );
    } else if (a == "delLogo") {
      if (!confirm(T("Hapus logo dan kembali ke logo bawaan?", "Remove the logo and go back to the default?"))) return;
      let ok = true;
      try {
        await C("settings").doc("logo").set({ data: "", updatedAt: new Date().toISOString() });
      } catch (err) {
        ok = false;
      }
      try {
        localStorage.removeItem(LOGO_KEY());
      } catch (err) {}
      window.__LOGO_DATA__ = "";
      dataLogoPending = "";
      applyLogoAll();
      buildNav();
      toast(
        ok
          ? T("Logo dihapus", "Logo removed")
          : T("Logo dihapus di perangkat ini saja", "Logo removed on this device only"),
      );
    } else if (a == "delEvalLog") {
      if (cfEvalLog !== id) {
        cfEvalLog = id;
        return draw();
      }
      await C("evaluations").doc(id).delete();
      cfEvalLog = null;
      toast(T("Log penilaian dihapus", "Evaluation log deleted"));
    } else if (a == "delParentCoachRev") {
      if (cfParentRev !== id) {
        cfParentRev = id;
        return draw();
      }
      await C("evaluations").doc(id).delete();
      cfParentRev = null;
      toast(T("Evaluasi orang tua dihapus", "Parent evaluation deleted"));
    } else if (a == "addUnit") {
      const rawU = v("newUnitInp");
      if (!rawU) return toast(T("Ketik nama unit dojang dulu", "Enter new dojang unit name first"));
      const feeVal = +v("newUnitFee") || RP;
      const uName = ensureUnit(rawU, feeVal);
      toast(T("Unit ", "Unit ") + uName + " (" + rp(feeVal) + ") " + T("ditambahkan!", "added!"));
    } else if (a == "saveUnitFee") {
      const uName = b.dataset.unit;
      const feeVal = +v("ufee_" + slug(uName));
      if (!(feeVal > 0)) return toast(T("Masukkan nominal iuran yang valid", "Enter a valid tuition amount"));
      // bulan sebelum "berlaku mulai" tetap memakai tarif lama (rekap & tunggakan lama tidak berubah)
      const dari = /^\d{4}-\d{2}$/.test(v("ufrom_" + slug(uName))) ? v("ufrom_" + slug(uName)) : ymd().slice(0, 7);
      await C("units")
        .doc(slug(uName))
        .set({ ...unitKeep(uName), name: uName, ...unitFeePatch(uName, feeVal, dari), updatedAt: new Date().toISOString() });
      toast(T("Tarif ", "Rate for ") + uName + T(" diubah ke ", " updated to ") + rp(feeVal) + T(" mulai ", " from ") + fmtBulan(dari));
    } else if (a == "save") {
      const isFoto = document.getElementById("ff").checked;
      const _lh = v("flahir"),
        lahir = /^\d{4}-\d{2}-\d{2}$/.test(_lh) && _lh >= "1940-01-01" && _lh <= ymd() ? _lh : "";
      if (_lh && !lahir) return toast(T("Tanggal lahir tidak valid", "Invalid date of birth"));
      const isCuti = document.getElementById("fc").checked;
      const uName = ensureUnit(v("fu") || "Utama");
      const rawFee = v("ffee");
      const customFee = rawFee !== "" && Number(rawFee) >= 0 ? Number(rawFee) : null;
      const _u2el = [...document.querySelectorAll("[data-fu2]")];
      const unit2 = (
        _u2el.length
          ? _u2el.filter((i) => i.checked).map((i) => i.dataset.fu2)
          : Array.isArray(ed.unit2)
            ? ed.unit2
            : []
      ).filter((u) => slug(u) !== slug(uName));
      // tarif khusus per unit tambahan (kosong = tarif unit); tanpa kotak di layar: pertahankan yang lama
      const _f2 = [...document.querySelectorAll("[data-fu2fee]")],
        feeU = {};
      unit2.forEach((u) => {
        const el = _f2.find((i) => slug(i.dataset.fu2fee) === slug(u)),
          val = el ? el.value : ed.feeU && okFeeV(ed.feeU[slug(u)]) ? String(ed.feeU[slug(u)]) : "";
        if (val !== "" && Number(val) >= 0) feeU[slug(u)] = Number(val);
      });
      const kls = document.getElementById("fkls") ? v("fkls").slice(0, 20) : String(ed.kls || "");
      const o = {
        n: v("fn"),
        gender: v("fgender"),
        ortu: v("fortu"),
        unit: uName,
        unit2,
        kls,
        fee: customFee,
        feeU,
        masuk: isYmd(v("fmasuk")) ? v("fmasuk") : "",
        a: ageOf(lahir, +v("fa") || 0),
        lahir,
        v: 2,
        bi: +v("fb"),
        wa: v("fw"),
        note: v("fo"),
        cuti: isCuti,
        cutiKet: v("fck"),
        cutiTgl: isCuti ? (ed.cuti && ed.cutiTgl) || ymd() : "",
        cutiSampai: isCuti && isYmd(v("fcs")) ? v("fcs") : "",
        foto: isFoto,
        fotoTgl: isFoto ? ed.fotoTgl || ymd() : "",
        sk: {},
      };
      document.querySelectorAll("[data-sk]").forEach((i) => (o.sk[i.dataset.sk] = Math.min(100, +i.value || 0)));
      if (!o.n) return toast(T("Isi nama murid", "Enter student name"));
      if (ed.id && o.bi !== ed.bi) {
        let h = Array.isArray(ed.sabukHist) ? [...ed.sabukHist] : [];
        if (o.bi > ed.bi) h.push({ bi: o.bi, t: ymd() });
        else h = h.filter((x) => +x.bi <= o.bi);
        o.sabukHist = h;
      }
      if (ed.id) await C("students").doc(ed.id).update(o);
      else await C("students").add({ ...o, daftar: ymd() });
      ed = null;
      toast(T("Tersimpan", "Saved"));
    } else if (a == "del") {
      if (cf != id) {
        cf = id;
        return draw();
      }
      const _raw = (__rawStudents || []).find((x) => x && x.id === id);
      await C("students").doc(id).delete();
      cf = null;
      if (_raw) {
        const { id: _rid, ...rest } = _raw;
        const nm = String(rest.n || rest.name || "");
        undoToast(T("Murid dihapus", "Student deleted") + (nm ? ": " + nm : ""), async () => {
          await C("students").doc(id).set(rest);
          toast(T("✓ Murid dikembalikan", "✓ Student restored"));
        });
      } else toast(T("Murid dihapus", "Student deleted"));
    } else if (a == "delAtt") {
      if (cfAtt != id) {
        cfAtt = id;
        return draw();
      }
      const r = A.find((x) => x.id === id),
        uk = uSel(curUnit),
        done = T("Sesi latihan ", "Training session ") + id + (uk ? " " + unitLabel() : "") + T(" dihapus", " deleted");
      cfAtt = null;
      if (!r) return draw();
      const old = { ...(r.ids || {}) };
      if (!uk) {
        const { id: _i, ...rest } = r;
        await C("attendance").doc(id).delete();
        undoToast(done, () => C("attendance").doc(id).set(rest));
      } else {
        // tampilan satu unit: hanya centang unit ini yang dihapus, absensi unit lain di tanggal yang sama tetap
        const ses = unitSesi(SK_ALL(), [r], Um, J).get(String(id).slice(0, 10)),
          diff = {};
        SK_ALL().forEach((s) => {
          if (hadirPada(s, r, uk, ses)) diff[s.id] = centangBaru(s, old[s.id], uk, ses, false);
        });
        const kirim = async (df) => {
          await window.__mergeIds("attendance", id, { date: id }, df);
          const z = A.find((x) => x.id === id);
          if (z) z.ids = { ...(z.ids || {}), ...df };
          draw();
        };
        await kirim(diff);
        undoToast(done, () => kirim(Object.fromEntries(Object.keys(diff).map((k) => [k, old[k]]))));
      }
    } else if (a == "seed") {
      for (const s of [
        ["Alya Putri", "Perempuan", "Ibu Rina", 9, 1, 88, [82, 60, 70, 85, 92]],
        ["Raka Pratama", "Laki-laki", "Bpk. Doni", 11, 2, 62, [68, 74, 80, 55, 70]],
        ["Nadia Wijaya", "Perempuan", "Ibu Rina", 8, 0, 91, [75, 48, 55, 78, 95]],
        ["Kevin Santoso", "Laki-laki", "Bpk. Hendra", 13, 3, 74, [80, 82, 76, 66, 78]],
      ])
        await C("students").add({
          n: s[0],
          gender: s[1],
          ortu: s[2],
          unit: "Utama",
          fee: null,
          a: s[3],
          v: 2,
          bi: s[4],
          pct: s[5],
          sk: Object.fromEntries(SK.map((k, i) => [k, s[6][i]])),
          note: "",
          cuti: false,
          cutiKet: "",
          cutiTgl: "",
          foto: true,
          fotoTgl: ymd(),
          wa: "",
        });
      toast(T("Contoh data dimuat", "Sample data loaded"));
    } else if (a == "lead") {
      if (!v("ln")) return toast(T("Isi nama calon murid", "Enter lead name"));
      const uName = ensureUnit(v("lu") || "Utama");
      await C("leads").add({ n: v("ln"), unit: uName, a: +v("la") || 0, wa: v("lw") });
      toast(T("Tercatat", "Recorded"));
    } else if (a == "conv") {
      const l = Lz.find((x) => x.id == id);
      await C("students").add({
        n: l.n,
        daftar: ymd(),
        gender: "",
        ortu: "",
        unit: l.unit || "Utama",
        fee: null,
        a: l.a,
        v: 2,
        bi: 0,
        pct: 0,
        sk: {},
        wa: l.wa,
        note: "",
        cuti: false,
        cutiKet: "",
        cutiTgl: "",
        foto: false,
        fotoTgl: "",
      });
      await C("leads").doc(id).delete();
      toast(T("Jadi murid", "Enrolled as student"));
    } else if (a == "dl") await C("leads").doc(id).delete();
    else if (a == "tanda") {
      const s = S.find((x) => x.id == id);
      await C("students")
        .doc(id)
        .update(s.siap ? { siap: false, tolak: true } : { siap: true, tolak: false });
      toast(
        s.siap ? T("Tanda siap dibatalkan", "Ready mark removed") : T("Ditandai siap ujian", "Marked ready for test"),
      );
    } else if (a == "lulus") {
      if (cfLulus != id) {
        cfLulus = id;
        return draw();
      }
      const s = S.find((x) => x.id == id);
      await C("students")
        .doc(id)
        .update({
          v: 2,
          bi: s.bi + 1,
          pct: 0,
          sejak: ymd(),
          siap: false,
          tolak: false,
          sabukHist: [...(Array.isArray(s.sabukHist) ? s.sabukHist : []), { bi: s.bi + 1, t: ymd() }],
        });
      cfLulus = null;
      toast(T("Naik ke sabuk ", "Promoted to ") + s.nx);
    } else if (a == "umSave") {
      const libur = !!document.getElementById("umLibur")?.checked,
        liburDari = libur ? v("umLDari") : "",
        liburSampai = libur ? v("umLSampai") : "",
        judul = v("umJudul") || (libur ? T("Libur latihan", "Training break") : ""),
        isi = v("umIsi"),
        unit = v("umUnit");
      let mulai = v("umMulai"),
        sampai = libur ? liburSampai : v("umSampai");
      if (!judul && !isi) return toast(T("Isi judul atau isi pengumuman", "Enter a title or message"));
      if (libur && (!isYmd(liburDari) || !isYmd(liburSampai) || liburSampai < liburDari))
        return toast(
          T(
            "Isi tanggal libur dari & sampai (sampai tidak boleh sebelum dari)",
            "Fill in the break start & end dates (end cannot be before start)",
          ),
        );
      // pengumuman libur: tampil sejak diumumkan sampai hari terakhir libur
      if (libur && mulai > liburSampai) mulai = liburDari;
      if (!isYmd(mulai) || !isYmd(sampai) || sampai < mulai)
        return toast(
          T(
            "Periksa tanggal tampil (sampai tidak boleh sebelum mulai)",
            "Check the dates (end cannot be before start)",
          ),
        );
      const o = {
        judul: judul.slice(0, 120),
        isi: isi.slice(0, 1500),
        unit,
        mulai,
        sampai,
        libur,
        liburDari,
        liburSampai,
        bebasIuran: libur ? [...document.querySelectorAll("[data-umbebas]:checked")].map((x) => x.dataset.umbebas) : [],
        updatedAt: new Date().toISOString(),
      };
      if (edUm && edUm.id) await C("pengumuman").doc(edUm.id).update(o);
      else await C("pengumuman").add({ ...o, dibuat: ymd() });
      edUm = null;
      umDraft = {};
      toast(
        sampai < ymd()
          ? T(
              "Tersimpan (tanggalnya sudah lewat, jadi tidak tampil)",
              "Saved (dates are in the past, so it is not shown)",
            )
          : libur
            ? T(
                "✓ Libur disimpan. Kehadiran & jadwal otomatis menyesuaikan, murid tidak perlu dicutikan.",
                "✓ Break saved. Attendance & schedule adjust automatically, no need to put students on leave.",
              )
            : T("✓ Pengumuman disimpan", "✓ Announcement saved"),
      );
    } else if (a == "pickStart") {
      pickMode = id === "aktif" ? "aktif" : "cuti";
      pickSel = new Set();
      cfAktifAll = "";
    } else if (a == "pickCancel") {
      pickMode = "";
      pickSel = new Set();
    } else if (a == "pickAll" || a == "pickNone" || a == "pickDone") {
      document.querySelectorAll("[data-pick]").forEach((x) => {
        const row = x.closest("[data-srow]"),
          st = S.find((z) => z.id === x.dataset.pick);
        const on =
          a == "pickNone" ? false : a == "pickDone" ? !!(st && cutiDone(st)) || x.checked : (row && row.style.display !== "none") || x.checked;
        x.checked = on;
        if (on) pickSel.add(x.dataset.pick);
        else pickSel.delete(x.dataset.pick);
      });
      return pickSync();
    } else if (a == "pickApply") {
      const on = pickMode === "cuti",
        pool = new Set(S.filter((z) => !!z.cuti !== on).map((z) => z.id)),
        ids = [...pickSel].filter((x) => pool.has(x));
      if (!ids.length) return toast(T("Belum ada murid yang dipilih", "No students selected"));
      const sampai = on ? v("pickSampai") : "";
      if (sampai && (!isYmd(sampai) || sampai < ymd()))
        return toast(T("Tanggal 'cuti sampai' sudah lewat", "The 'leave until' date is in the past"));
      const ket = on ? v("pickKet").slice(0, 120) : "";
      pickMode = "";
      pickSel = new Set();
      pickKet = pickSampai = "";
      await bulkCuti(ids, on, ket, sampai);
    } else if (a == "aktifAll" || a == "aktifDone") {
      const key = a == "aktifAll" ? "all" : "done";
      if (cfAktifAll !== key) {
        cfAktifAll = key;
        return draw();
      }
      cfAktifAll = "";
      const ids = unitS()
        .filter((z) => z.cuti && (key === "all" || cutiDone(z)))
        .map((z) => z.id);
      if (ids.length) await bulkCuti(ids, false);
    } else if (a == "aktifAllNo") {
      cfAktifAll = "";
    } else if (a == "absLiburOk") {
      absLiburOk = ad;
    } else if (a == "umEnd") {
      const u = Um.find((x) => x.id == id);
      if (!u) return;
      const kemarin = addDays(ymd(), -1),
        o = { sampai: kemarin, mulai: String(u.mulai || "") > kemarin ? kemarin : u.mulai, updatedAt: new Date().toISOString() };
      // libur diakhiri: hari ini latihan lagi (libur yang belum mulai dibatalkan)
      if (u.libur && isYmd(u.liburDari)) {
        if (u.liburDari > kemarin) o.libur = false;
        else if (u.liburSampai > kemarin) {
          o.liburSampai = kemarin;
          // bulan setelah libur berakhir kembali ditagih (bulan berjalan tetap bebas bila tadinya bebas)
          o.bebasIuran = (Array.isArray(u.bebasIuran) ? u.bebasIuran : []).filter((m) => m <= kemarin.slice(0, 7));
        }
      }
      await C("pengumuman").doc(id).update(o);
      if (edUm && edUm.id === id) edUm = null;
      toast(
        u.libur
          ? T(
              "Libur diakhiri, latihan mulai hari ini dihitung lagi. Periksa bulan bebas iuran di menu Pengumuman bila perlu.",
              "Break ended, sessions count again from today. Check the no-fee months in Announcements if needed.",
            )
          : T("Pengumuman diturunkan", "Announcement taken down"),
      );
    } else if (a == "umEdit") {
      const u = Um.find((x) => x.id == id);
      edUm = u ? { ...u } : null;
      cfUm = null;
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (a == "umCancel") {
      edUm = null;
    } else if (a == "umDel") {
      if (cfUm != id) {
        cfUm = id;
        return draw();
      }
      await C("pengumuman").doc(id).delete();
      cfUm = null;
      if (edUm && edUm.id === id) edUm = null;
      toast(T("Pengumuman dihapus", "Announcement deleted"));
    } else if (a == "umCopy") {
      const u = Um.find((x) => x.id == id);
      if (u) {
        try {
          await navigator.clipboard.writeText(umText(u));
          toast(T("Teks disalin, tinggal tempel di WA", "Text copied, paste it in WA"));
        } catch (x) {
          toast(T("Gagal menyalin", "Copy failed"));
        }
      }
      return;
    } else if (a == "rkpCopy") {
      try {
        await navigator.clipboard.writeText(rkpWa());
        toast(T("Ringkasan disalin, tinggal tempel di WA", "Summary copied, paste it in WA"));
      } catch (x) {
        toast(T("Gagal menyalin", "Copy failed"));
      }
      return;
    } else if (a == "rkpCsv") {
      await dlFile("ringkasan-" + ym + ".csv", rkpCsv());
      toast(T("CSV diunduh", "CSV downloaded"));
      return;
    } else if (a == "cls") {
      if (!v("jh")) return toast(T("Isi hari kelas", "Enter class day"));
      const uName = ensureUnit(v("ju") || "Utama");
      await C("classes").add({ unit: uName, h: v("jh"), j: v("jj"), l: v("jl"), p: v("jp") });
      toast(T("Kelas tersimpan", "Class saved"));
    } else if (a == "evsave") {
      await saveCurrentEval(false);
      return;
    } else if (a == "tcSave") {
      if (!tcEd) return;
      const f = tcEd,
        g = (k) => (document.getElementById(k) ? v(k) : String(f[__TCF[k]] || "").trim());
      const doc = {
        nama: g("tcNama").slice(0, 80),
        mulai: g("tcMulai"),
        sampai: g("tcSampai"),
        h: g("tcHari").slice(0, 60),
        j: g("tcJam").slice(0, 40),
        l: g("tcLok").slice(0, 80),
        p: g("tcPel").slice(0, 80),
        ket: g("tcKet").slice(0, 600),
        peserta: [...new Set(f.peserta || [])].filter((x) => S.some((s) => s.id === x)),
        updatedAt: new Date().toISOString(),
      };
      if (!doc.nama) return toast(T("Isi nama program TC", "Enter the TC program name"));
      const okD = (x) => !x || /^\d{4}-\d{2}-\d{2}$/.test(x);
      if (!okD(doc.mulai) || !okD(doc.sampai)) return toast(T("Tanggal tidak valid", "Invalid date"));
      if (doc.mulai && doc.sampai && doc.sampai < doc.mulai)
        return toast(T("Tanggal selesai lebih awal dari tanggal mulai", "End date is before the start date"));
      if (!doc.peserta.length) return toast(T("Pilih minimal 1 peserta", "Choose at least 1 participant"));
      if (f.id) {
        await C("tc")
          .doc(f.id)
          .set({ ...doc, dibuat: f.dibuat || ymd() });
        tcSel = f.id;
      } else {
        const r = await C("tc").add({ ...doc, dibuat: ymd() });
        tcSel = r.id;
      }
      tcEd = null;
      toast(T("Program TC tersimpan", "TC program saved"));
    } else if (a == "tcDel") {
      if (cfTc !== id) {
        cfTc = id;
        return draw();
      }
      cfTc = null;
      for (const x of TCA.filter((x) => tcaTc(x) === id)) await C("tc_absen").doc(x.id).delete();
      await C("tc").doc(id).delete();
      if (tcSel === id) tcSel = "";
      toast(T("Program TC dihapus", "TC program deleted"));
    } else if (a == "delTcA") {
      if (cfTcA !== id) {
        cfTcA = id;
        return draw();
      }
      cfTcA = null;
      await C("tc_absen").doc(id).delete();
      toast(T("Sesi TC dihapus", "TC session deleted"));
    } else if (a == "naikKls") {
      const u = b.dataset.unit;
      if (cfNaik !== u) {
        cfNaik = u;
        return draw();
      }
      cfNaik = null;
      const mx = klsMaxOf(u),
        t = ymd();
      let up = 0,
        lul = 0;
      const jobs = [];
      S.filter((s) => slug(s.unit) === slug(u) && s.kls).forEach((s) => {
        const nk = klsNext(s.kls, mx);
        if (!nk || nk === s.kls) return;
        if (nk === KLS_LULUS) lul++;
        else up++;
        jobs.push(() =>
          C("students")
            .doc(s.id)
            .update({ kls: nk, klsUndo: { from: s.kls, to: nk, t } }),
        );
      });
      for (let i = 0; i < jobs.length; i += 4) await Promise.all(jobs.slice(i, i + 4).map((f) => f()));
      toast(
        "⬆️ " +
          up +
          T(" murid naik kelas", " students moved up") +
          (lul ? " · " + lul + T(" lulus (cek di menu Murid)", " graduated (check the Students menu)") : ""),
      );
    } else if (a == "undoKls") {
      const u = b.dataset.unit;
      const L = S.filter((s) => slug(s.unit) === slug(u) && s.klsUndo && s.kls === s.klsUndo.to);
      for (let i = 0; i < L.length; i += 4)
        await Promise.all(
          L.slice(i, i + 4).map((s) => C("students").doc(s.id).update({ kls: s.klsUndo.from, klsUndo: null })),
        );
      toast("↩ " + L.length + T(" murid kembali ke kelas sebelumnya", " students moved back"));
    } else if (a == "dc") {
      if (cfCls != id) {
        cfCls = id;
        return draw();
      }
      await C("classes").doc(id).delete();
      cfCls = null;
      toast(T("Jadwal kelas dihapus", "Class schedule deleted"));
    } else if (a == "delCoach") {
      const cKey = id || slug(b.dataset.coach || "");
      if (slug(HEAD()) === cKey)
        return toast(
          T("Kepala pelatih tidak bisa dihapus (ganti nama kepala di Data).", "The head coach cannot be deleted."),
        );
      if (cfCoach !== cKey) {
        cfCoach = cKey;
        return draw();
      }
      const c = getCoachRecords(true).find((x) => x.id === cKey) || { id: cKey, name: b.dataset.coach || cKey };
      await purgeCoach(c);
      cfCoach = null;
      toast(T("Data pelatih dihapus", "Coach deleted"));
    } else if (a == "askDelCoach") {
      cfNow = null;
      cfCoach = cfCoach === id ? null : id;
      return draw();
    } else if (a == "arsipCoach") {
      const c = getCoachRecords(true).find((x) => x.id === id);
      if (!c || isHeadRec(c)) return;
      await archiveCoach(c);
      cfCoach = null;
      cfNow = null;
      toast(T("Pelatih diarsipkan", "Coach archived"));
      draw();
    } else if (a == "unarsipCoach") {
      const c = getCoachRecords(true).find((x) => x.id === id);
      if (!c) return;
      const { id: _i, ...rest } = CList.find((x) => x.id === id) || { name: c.name };
      await C("coaches")
        .doc(id)
        .set({ ...rest, arsip: false, arsipAt: "", updatedAt: new Date().toISOString() });
      toast(
        T(
          "Pelatih diaktifkan kembali (akun login perlu diaktifkan manual)",
          "Coach restored (re-enable the login manually)",
        ),
      );
    } else if (a == "delCoachNow") {
      const c = getCoachRecords(true).find((x) => x.id === id);
      if (!c || isHeadRec(c)) return;
      if (cfNow !== id) {
        cfNow = id;
        return draw();
      }
      await purgeCoach(c);
      cfCoach = null;
      cfNow = null;
      toast(T("Pelatih dihapus permanen", "Coach deleted permanently"));
      draw();
    } else if (a == "toggleKel") {
      showKel = !showKel;
      return draw();
    } else if (a == "kelForm") {
      cfKel = id;
      cf = null;
      return draw();
    } else if (a == "kelNo") {
      cfKel = null;
      return draw();
    } else if (a == "kelGo") {
      // berhenti = cuti (tidak ditagih, tidak dihitung kuota, dicatat ke riwayat cuti saat diaktifkan lagi) + tanda keluar
      const s = S.find((x) => x.id === id);
      if (!s) return;
      const t = String((document.getElementById("kelTgl") || {}).value || ""),
        tgl = isYmd(t) && t <= ymd() ? t : ymd(),
        ket = String((document.getElementById("kelKet") || {}).value || "").trim().slice(0, 80);
      await C("students")
        .doc(id)
        .update({
          keluar: true,
          keluarTgl: tgl,
          keluarKet: ket,
          cuti: true,
          cutiTgl: s.cuti && isYmd(s.cutiTgl) && s.cutiTgl < tgl ? s.cutiTgl : tgl,
          cutiKet: s.cuti ? s.cutiKet || "" : "",
          cutiSampai: "",
        });
      cfKel = null;
      toast("🚪 " + s._n + T(" ditandai berhenti", " marked as left"));
    } else if (a == "kelBack") {
      const s = KS.find((x) => x.id === id);
      try {
        await C("students").doc(id).update({ keluar: false, keluarTgl: "", keluarKet: "", cuti: false, cutiKet: "", cutiTgl: "", cutiSampai: "" });
        toast("✓ " + (s ? s._n : "") + T(" aktif lagi", " is active again"));
      } catch (e) {
        toast((e && e.message) || T("Gagal menyimpan", "Save failed"));
      }
    } else if (a == "toggleArsip") {
      showArsip = !showArsip;
      return draw();
    } else if (a == "migPreview") {
      showMig = !showMig;
      return draw();
    } else if (a == "migApply") {
      const sel = new Set(
        [...document.querySelectorAll("[data-mig]")].filter((x) => x.checked).map((x) => x.dataset.mig),
      );
      const r = await migApply(sel);
      showMig = false;
      toast(
        "✓ " +
          r.coaches +
          T(" pelatih didaftarkan, ", " coaches registered, ") +
          r.classes +
          T(" jadwal dihubungkan, ", " schedules linked, ") +
          r.evals +
          T(" penilaian dirapikan", " evaluations tidied"),
      );
      draw();
    } else if (a == "addCls") {
      clsWarn = "";
      edCls = { unit: curUnit === "all" ? "Utama" : curUnit, days: [], st: "", en: "", l: "", cids: [] };
      draw();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    } else if (a == "editCls" || a == "copyCls") {
      const c = J.find((x) => x.id == id);
      if (!c) return;
      const recs = getCoachRecords(),
        cids =
          Array.isArray(c.cids) && c.cids.length
            ? c.cids
            : clsCoachNames(c).map((n) => {
                const r = recs.find((x) => slug(x.name) === slug(n));
                return r ? r.id : slug(n);
              });
      const p = clsParse(c);
      clsWarn = "";
      edCls =
        a == "editCls"
          ? { id: c.id, unit: c.unit || "Utama", ...p, l: c.l || "", cids }
          : { unit: c.unit || "Utama", days: [], st: p.st, en: p.en, l: c.l || "", cids };
      draw();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    } else if (a == "cancelCls") {
      edCls = null;
      clsWarn = "";
      return draw();
    } else if (a == "saveCls") {
      const days = [...document.querySelectorAll("[data-kday]")].filter((x) => x.checked).map((x) => +x.dataset.kday),
        cids = [...document.querySelectorAll("[data-kcoach]")].filter((x) => x.checked).map((x) => x.dataset.kcoach);
      edCls = { ...edCls, unit: v("ku") || "Utama", days, st: v("kst"), en: v("ken"), l: v("kl"), cids };
      if (!days.length) return toast(T("Pilih minimal satu hari", "Pick at least one day"));
      if (!edCls.st) return toast(T("Isi jam mulai", "Enter the start time"));
      if (edCls.en && edCls.en <= edCls.st)
        return toast(T("Jam selesai harus setelah jam mulai", "End time must be after the start time"));
      const recs = getCoachRecords(),
        h = DAY_ORDER.filter((d) => days.includes(d))
          .map((d) => DAY_NAMES_ID[d])
          .join(", "),
        j = edCls.st.replace(":", ".") + (edCls.en ? "-" + edCls.en.replace(":", ".") : ""),
        cand = { h, j };
      const clash = [];
      cids.forEach((cid) => {
        const r = recs.find((x) => x.id === cid);
        if (!r) return;
        J.filter((x) => x.id !== edCls.id && coachMine(x, r) && clsClash(cand, x)).forEach((x) =>
          clash.push(r.name + ": " + x.h + " " + x.j + " (" + (x.unit || "Utama") + ")"),
        );
      });
      if (clash.length) {
        const w = T("Jadwal bentrok. ", "Schedule clash. ") + clash.join(" · ");
        if (clsWarn !== w) {
          clsWarn = w;
          return draw();
        }
      }
      for (const cid of cids) {
        const r = recs.find((x) => x.id === cid);
        if (r && r.legacy && !CList.some((x) => x.id === cid))
          await C("coaches")
            .doc(cid)
            .set({
              name: r.name,
              gender: "",
              wa: "",
              dan: "DAN 1 Kukkiwon",
              unit: "Semua Unit",
              bio: "",
              updatedAt: new Date().toISOString(),
            });
      }
      const payload = {
        unit: ensureUnit(edCls.unit),
        h,
        j,
        l: edCls.l,
        p: cids
          .map((cid) => (recs.find((x) => x.id === cid) || {}).name)
          .filter(Boolean)
          .join(", "),
        cids,
      };
      if (edCls.id) await C("classes").doc(edCls.id).update(payload);
      else await C("classes").add(payload);
      toast(edCls.id ? T("Jadwal diperbarui", "Class updated") : T("Kelas tersimpan", "Class saved"));
      edCls = null;
      clsWarn = "";
      draw();
    } else if (a == "resetCol") {
      const target = b.dataset.col;
      if (cfReset !== target) {
        cfReset = target;
        return draw();
      }
      if (target === "students") {
        for (const s of S) await C("students").doc(s.id).delete();
        toast(T("Semua data murid dihapus", "All student records deleted"));
      } else if (target === "coaches") {
        for (const c of CList) await C("coaches").doc(c.id).delete();
        localStorage.removeItem("dojang_coaches");
        toast(T("Semua data pelatih dihapus", "All coach records deleted"));
      }
      cfReset = null;
    }
  } catch (x) {
    toast(T("Gagal menyimpan", "Failed to save"));
  }
  draw();
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "ghPkg") {
    const hint = document.getElementById("ghFmt");
    if (!hint) return;
    const val = t.value.trim();
    if (!val) {
      hint.innerHTML = "";
      return;
    }
    try {
      const p = parseUpdatePayload(val, document.getElementById("ghTitle")?.value);
      const kb = (p.files.reduce((s, f) => s + f.content.length, 0) / 1024).toFixed(1);
      hint.innerHTML = `<span class="pill ok">✓ ${esc(p.modeLabel)} · ${kb} KB</span>`;
    } catch (err) {
      hint.innerHTML = `<span class="pill warn">⚠️ ${esc(err.message)}</span>`;
    }
    return;
  }
  if (t.id === "fSearchInp") {
    fSearch = t.value;
    applyAdminFilterDOM();
    return;
  }
  if (t.id === "coachInp") {
    coachName = t.value;
    rememberCoach(coachName);
    return;
  }
  if (t.id === "coachEvalByInp") {
    coachEvalBy = t.value;
    localStorage.setItem("dojang_coach_eval_by", coachEvalBy);
    return;
  }
  if (t.dataset.en) {
    queueAutoSave();
    return;
  }
  if (t.dataset.pcen) {
    queueCoachTeachingAutoSave();
  }
});
document.addEventListener("change", async (e) => {
  const t = e.target;
  if (t.id === "anaStu") {
    anaState.stu = t.value;
    anaState.res = null;
    anaState.err = "";
    return;
  }
  if (t.id === "anaMode") {
    anaState.mode = t.value;
    return;
  }
  if (t.id === "anaEngine") {
    anaState.engine = t.value;
    draw();
    return;
  }
  if (t.id === "anaFile") {
    anaState.file = (t.files && t.files[0]) || null;
    anaState.err = "";
    draw();
    return;
  }
  if (t.id === "logoFileData") {
    const f = t.files && t.files[0];
    if (!f) return;
    if (!/^image\//.test(f.type)) {
      toast(T("File harus berupa gambar", "File must be an image"));
      return;
    }
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        const maxD = 256;
        const sc = Math.min(1, maxD / Math.max(im.width, im.height));
        const w = Math.max(1, Math.round(im.width * sc)),
          h = Math.max(1, Math.round(im.height * sc));
        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        cv.getContext("2d").drawImage(im, 0, 0, w, h);
        let _u = cv.toDataURL("image/webp", 0.88);
        if (_u.indexOf("data:image/webp") !== 0) _u = cv.toDataURL("image/png");
        dataLogoPending = _u;
        draw();
        toast(T("Pratinjau siap. Klik Simpan Logo.", "Preview ready. Click Save Logo."));
      };
      im.onerror = () => toast(T("Gambar tidak bisa dibaca", "Cannot read image"));
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
    return;
  }
  if (t.id === "logoFileInp") {
    const f = t.files && t.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        const maxD = 480;
        const scale = Math.min(1, maxD / Math.max(im.width, im.height));
        const w = Math.max(1, Math.round(im.width * scale));
        const h = Math.max(1, Math.round(im.height * scale));
        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        const ctx = cv.getContext("2d");
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(im, 0, 0, w, h);
        pendingLogoUri = cv.toDataURL("image/png");
        localStorage.setItem(LOGO_KEY(), pendingLogoUri);
        draw();
        toast(T("Logo asli siap dipasang! Klik tombol Pasang Logo.", "Original logo ready! Click Apply Logo button."));
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
    return;
  }
  if (t.id === "ad") {
    ad = t.value || ad;
    evSaveStatus = "";
    cevSaveStatus = "";
    return draw();
  }
  if (t.id === "ym") {
    ym = t.value || ym;
    return draw();
  }
  if (t.dataset && t.dataset.tcp !== undefined) {
    if (!tcEd) return;
    const sel = new Set(tcEd.peserta || []);
    if (t.checked) sel.add(t.dataset.tcp);
    else sel.delete(t.dataset.tcp);
    tcEd.peserta = [...sel];
    const n = document.getElementById("tcCnt");
    if (n) n.textContent = sel.size;
    return;
  }
  if (t.id === "tcU") {
    if (tcEd) {
      tcEd._u = t.value;
      tcFilterDOM();
    }
    return;
  }
  if (t.id === "tcd") {
    tcDate = t.value || ymd();
    cfTcA = null;
    return draw();
  }
  if (t.dataset && (t.dataset.usek !== undefined || t.dataset.utype !== undefined || t.dataset.ukmax !== undefined)) {
    if (ROLE !== "owner" || !db) return;
    const isSek = t.dataset.usek !== undefined || t.dataset.utype !== undefined,
      u = isSek ? (t.dataset.usek !== undefined ? t.dataset.usek : t.dataset.utype) : t.dataset.ukmax,
      sekOn = t.dataset.utype !== undefined ? t.value === "sekolah" : t.checked;
    const patch = isSek ? { sekolah: sekOn } : { klsMax: Math.max(1, Math.min(12, Math.round(+t.value || 6))) };
    try {
      await db
        .collection("units")
        .doc(slug(u))
        .set({ ...unitKeep(u), name: u, fee: unitFee(u), ...patch, updatedAt: new Date().toISOString() });
      toast(
        isSek
          ? sekOn
            ? T(
                "🏫 Unit sekolah aktif. Isi kelas murid di menu Murid.",
                "🏫 School unit on. Fill in grades in the Students menu.",
              )
            : T("Unit sekolah dimatikan", "School unit turned off")
          : T("Kelas tertinggi disimpan", "Highest grade saved"),
      );
    } catch (x) {
      toast(T("Gagal menyimpan", "Failed to save"));
    }
    return draw();
  }
  if (t.dataset && t.dataset.tca !== undefined) {
    if (!db) return toast(T("Masukkan PIN terlebih dahulu", "Enter PIN first"));
    const sid = t.dataset.tca,
      tid = tcSel;
    if (!tid) return;
    const date = tcDate || ymd(),
      key = tid + "__" + date,
      now = t.checked;
    let r = TCA.find((x) => x.id === key);
    const was = !!(r && r.ids && r.ids[sid]);
    if (r) r.ids = { ...(r.ids || {}), [sid]: now };
    else {
      r = { id: key, tc: tid, date, ids: { [sid]: now } };
      TCA.push(r);
    }
    draw();
    try {
      const res = await window.__mergeIds("tc_absen", key, { tc: tid, date }, { [sid]: now });
      if (res === "queued")
        toast(
          "📶 " +
            T(
              "Tidak ada sinyal: disimpan di HP ini dan dikirim otomatis nanti.",
              "Offline: saved on this phone and sent automatically later.",
            ),
        );
    } catch (x) {
      const r2 = TCA.find((z) => z.id === key);
      if (r2) r2.ids = { ...(r2.ids || {}), [sid]: was };
      draw();
      toast("⚠️ " + T("Belum tersimpan", "Not saved") + (x && x.message ? ": " + x.message : ""));
    }
    return;
  }
  if (t.id === "coachInp") {
    coachName = t.value.trim() || HEAD();
    rememberCoach(coachName);
    evSaveStatus = "";
    return draw();
  }
  if (t.id == "lapSelMurid") {
    selId = t.value;
    return draw();
  }
  if (t.id == "selCoachRep") {
    selCoachId = t.value;
    return draw();
  }
  if (t.dataset.ev) {
    queueAutoSave();
    return;
  }
  if (t.dataset.pcev) {
    queueCoachTeachingAutoSave();
    return;
  }
  const att = !!t.dataset.ab,
    id = t.dataset.ab || t.dataset.py;
  if (!id) return;
  if (!db) return toast(T("Masukkan PIN terlebih dahulu", "Enter PIN first"));
  const key = att ? ad : ym;
  const colArr = att ? A : P;
  const r = colArr.find((x) => x.id == key);
  const was = (r && r.ids && r.ids[id]) || false,
    now = !att
      ? t.checked
      : centangBaru(stuById(id), was, uSel(curUnit), r ? unitSesi(SK_ALL(), [r], Um, J).get(key) : null, t.checked);
  const ids = { ...((r && r.ids) || {}), [id]: now };
  // nominal iuran per unit saat dicentang lunas (dibaca paidAmt): kenaikan tarif nanti tidak mengubah bulan ini
  const stSnapS = !att && now ? stuById(id) : null,
    stSnap = stSnapS ? paidSnap(stSnapS, key) : null;
  if (r) r.ids = ids;
  if (r && !att) r.amt = { ...(r.amt || {}), [id]: stSnap };
  else colArr.push(att ? { id: key, date: key, ids } : { id: key, month: key, ids, amt: { [id]: stSnap } });
  draw();
  try {
    // hanya centang ini yang dikirim, jadi centang orang lain yang belum termuat di HP ini tidak tertimpa
    const res = await window.__mergeIds(
      att ? "attendance" : "payments",
      key,
      att
        ? { date: key }
        : { month: key, updatedAt: ymd() + " " + hm(), amt: { [id]: now && stSnap ? stSnap : null } },
      { [id]: now },
    );
    const stObj = stuById(id),
      stName = stObj ? stObj._n : T("Murid", "Student");
    if (res === "queued")
      toast(
        "📶 " +
          T(
            "Tidak ada sinyal: " + stName + " disimpan di HP ini dan dikirim otomatis nanti.",
            "Offline: " + stName + " saved on this phone and will be sent automatically.",
          ),
      );
    else if (!att)
      toast(
        now
          ? T("✓ Iuran ", "✓ Tuition for ") + stName + T(" ditandai LUNAS", " marked PAID")
          : T("Status iuran ", "Tuition for ") + stName + T(" diubah ke Belum Lunas", " marked Unpaid"),
      );
  } catch (x) {
    // ditolak server: kembalikan centang supaya layar sesuai dengan data yang benar-benar tersimpan
    const r2 = colArr.find((z) => z.id == key);
    if (r2) r2.ids = { ...(r2.ids || {}), [id]: was };
    draw();
    toast(
      "⚠️ " +
        T("Belum tersimpan", "Not saved") +
        (x && x.message ? ": " + x.message : "") +
        T(". Centang dikembalikan, silakan coba lagi.", ". Checkbox reverted, please try again."),
    );
  }
});
(async () => {
  try {
    const c = window.claude && (await claude.use("db"));
    if (!c) return;
    db = c;
    let dq = false;
    const drawSoon = () => {
      if (dq) return;
      dq = true;
      queueMicrotask(() => {
        dq = false;
        const ghBusy =
          (cur === "ana" && (anaState.busy || anaState.res || window.__anaVid)) ||
          (cur === "upd" &&
            ((document.getElementById("ghPkg")?.value || "").trim() ||
              (document.getElementById("ghRes")?.innerHTML || "").trim() ||
              (document.getElementById("verList")?.innerHTML || "").trim() ||
              (document.getElementById("verRes")?.innerHTML || "").trim() ||
              pendingLogoUri));
        if (!ghBusy && !document.activeElement?.closest?.("#app input,#app textarea,#app select")) draw();
      });
    };
    const sub = (n, f) =>
      db.collection(n).onSnapshot(
        (q) => {
          f(q.docs.map((d) => ({ id: d.id, ...d.data() })));
          drawSoon();
        },
        () => toast(T("Data belum bisa dimuat", "Unable to load data")),
      );
    sub("students", sync);
    sub("attendance", (x) => (A = x));
    sub("payments", (x) => (P = x));
    sub("leads", (x) => (Lz = x));
    sub("evaluations", (x) => (E = x));
    sub("coach_evaluations", (x) => (CE = x));
    sub("classes", (x) => (J = x));
    sub("coaches", (x) => (CList = x));
    sub("units", (x) => (UList = x));
    sub("pengumuman", (x) => (Um = x));
    sub("tc", (x) => (TC = x));
    sub("tc_absen", (x) => (TCA = x));
    draw();
  } catch (e) {}
})();
draw();
const DCOL = [
  "students",
  "attendance",
  "payments",
  "leads",
  "classes",
  "evaluations",
  "coach_evaluations",
  "coaches",
  "units",
  "pengumuman",
  "tc",
  "tc_absen",
];
const dlFile = async (name, text) => {
  let dl = null;
  try {
    dl = window.claude ? await claude.use("downloads") : null;
  } catch (e) {}
  if (dl) {
    try {
      await dl.save({ filename: name, data: text });
      return;
    } catch (e) {}
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
};
// isian form pengumuman disimpan sementara supaya tidak hilang saat layar diperbarui otomatis
const __UMF = {
  umJudul: "judul",
  umIsi: "isi",
  umMulai: "mulai",
  umSampai: "sampai",
  umUnit: "unit",
  umLDari: "liburDari",
  umLSampai: "liburSampai",
};
["input", "change"].forEach((ev) =>
  document.addEventListener(ev, (e) => {
    const t = e.target,
      d = edUm || umDraft;
    if (!t) return;
    // pilih banyak murid (cuti massal): simpan pilihan & isian supaya tidak hilang saat layar diperbarui otomatis
    if (t.dataset && t.dataset.pick && ev === "change") {
      if (t.checked) pickSel.add(t.dataset.pick);
      else pickSel.delete(t.dataset.pick);
      return pickSync();
    }
    if (t.id === "pickKet") return void (pickKet = t.value);
    if (t.id === "pickSampai") return void (pickSampai = t.value);
    if (t.id === "umLibur") {
      if (ev !== "change") return;
      d.libur = t.checked;
      if (d.libur && !d.judul) d.judul = T("Libur latihan", "Training break");
      return draw();
    }
    if (t.dataset && t.dataset.umbebas && ev === "change") {
      const cur = umBebasSel({ ...d, liburDari: d.liburDari || ymd(), liburSampai: d.liburSampai || d.liburDari || ymd() });
      d.bebasIuran = t.checked ? [...new Set([...cur, t.dataset.umbebas])] : cur.filter((m) => m !== t.dataset.umbebas);
      return;
    }
    const k = __UMF[t.id];
    if (!k) return;
    d[k] = t.value;
    // rentang libur berubah: perbarui pilihan bulan bebas iuran
    if (ev === "change" && (k === "liburDari" || k === "liburSampai")) {
      if (k === "liburDari" && (!d.liburSampai || d.liburSampai < t.value)) d.liburSampai = t.value;
      // isi "sampai" dulu: "dari" ikut tanggal itu (libur 1 hari), bukan diam-diam hari ini
      if (k === "liburSampai" && t.value && (!d.liburDari || d.liburDari > t.value)) d.liburDari = t.value;
      draw();
    }
  }),
);
// ==POSE-GUARD-START== (diuji oleh tests/pose-guard.test.js: blok ini tidak boleh memakai variabel dari luar)
// Penyaring "kerangka hantu": MediaPipe kadang menggambar pose di benda mati (botol, kursi, tas, tiang, bayangan).
// Lapis 1 plausible(): cek anatomi tiap frame. Lapis 2 poseConfirmer(): subjek baru sah setelah 8 frame berturut-turut lolos.
// Lapis 3 KIN/kinPt(): gerbang kinematik sebelum gerakan (tendangan, teknik poomsae) dihitung.
// Disesuaikan untuk Taekwondo (WT): kuda-kuda kyorugi menyamping dan putaran poomsae membuat bahu tampak sempit,
// tendangan samping/belakang (yeop/dwi chagi) membuat badan sangat miring, dan kamera boleh dari belakang badan.
const PG = {
  coreV: 0.5,
  coreVBack: 0.4, // visibility bahu & pinggul (11,12,23,24)
  meanV: 0.6,
  meanVBack: 0.5, // rata-rata visibility titik utama (0, 11-16, 23-28; dari belakang tanpa hidung)
  minTorsoH: 0.06, // torso minimal 6% tinggi frame
  minDrop: 0.3, // pinggul minimal 0.3 x torso di bawah bahu (badan miring s.d. ±72°, cukup untuk yeop/dwi chagi)
  maxShW: 1.8, // lebar bahu maks 1.8 x torso (batas bawah tidak dipakai: posisi menyamping/kyorugi/putaran)
  noseTol: 0.1, // hidung tidak boleh lebih dari 0.1 x torso di bawah garis bahu
  maxArm: 1.4,
  maxLegSeg: 1.7, // panjang tiap segmen lengan / kaki relatif torso
  segV: 0.3, // segmen dicek bila kedua ujungnya visibility > 0.3
  noseV: 0.5, // hidung harus terlihat (kecuali kamera dari belakang)
  legV: 0.5,
  legVBack: 0.4, // kaki lengkap: lutut & pergelangan kaki di atas nilai ini
  minBodyH: 0.2, // tinggi kepala sampai kaki minimal 20% tinggi frame
  minLeg: 0.8, // panjang kaki (paha + betis) minimal 0.8 x torso
  confN: 8,
  confGap: 0.5,
  lostT: 1.2, // konfirmasi: 8 frame berturut-turut, jeda maks 0.5 dtk; hilang > 1.2 dtk = konfirmasi ulang
};
const KIN = {
  distV: 0.5,
  proxV: 0.4, // pergelangan (tangan/kaki) > 0.5 dan siku/lutut > 0.4 supaya dihitung
  distVBack: 0.35,
  proxVBack: 0.3, // dari belakang badan visibility memang lebih rendah
  vMax: 80, // di atas 80 torso/detik = loncatan tracking, dibuang
  dispKick: 0.8, // tendangan: pergelangan kaki pindah minimal 0.8 x torso dari titik awal
  dispMove: 0.5, // teknik poomsae (makki/jireugi dsb.): minimal 0.5 x torso; jireugi dari depan tampak memendek
};
// L = landmark MediaPipe (x,y 0..1, visibility), W/H = ukuran frame dalam piksel, opt.view = auto|depan|samping|belakang
// plausibleWhy(): "" bila lolos, atau penyebab ditolak: vis (titik tubuh kurang jelas), small (badan terlalu kecil),
// legs (kaki tidak utuh), pose (bentuk/posisi tidak wajar). Dipakai juga untuk pesan penyebab bila analisa gagal.
function plausibleWhy(L, W, H, opt) {
  if (!L || L.length < 29 || !(W > 0) || !(H > 0)) return "vis";
  const v = (i) => {
    const q = L[i],
      x = q && (q.visibility !== undefined ? q.visibility : q.v);
    return typeof x === "number" && isFinite(x) ? x : 0;
  };
  const P = (i) => ({ x: L[i].x * W, y: L[i].y * H });
  const view = (opt && opt.view) || "auto";
  // dari belakang badan wajah tidak terlihat: aturan hidung diganti syarat kedua kaki lengkap
  const back = view === "belakang" || (view === "auto" && v(0) < PG.noseV);
  if ([11, 12, 23, 24].some((i) => v(i) < (back ? PG.coreVBack : PG.coreV))) return "vis";
  const ids = back
    ? [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
    : [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  if (ids.reduce((s, i) => s + v(i), 0) / ids.length < (back ? PG.meanVBack : PG.meanV)) return "vis";
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
    mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const sh = mid(P(11), P(12)),
    hp = mid(P(23), P(24)),
    tor = d(sh, hp);
  if (!(tor >= PG.minTorsoH * H)) return "small";
  if (hp.y - sh.y < PG.minDrop * tor) return "pose";
  if (d(P(11), P(12)) > PG.maxShW * tor) return "pose";
  if (!back && v(0) < PG.noseV) return "vis";
  if (!back && P(0).y > sh.y + PG.noseTol * tor) return "pose";
  const long = (a, b, mx) => v(a) > PG.segV && v(b) > PG.segV && d(P(a), P(b)) > mx * tor;
  if (
    [
      [11, 13],
      [13, 15],
      [12, 14],
      [14, 16],
    ].some((s) => long(s[0], s[1], PG.maxArm))
  )
    return "pose";
  if (
    [
      [23, 25],
      [25, 27],
      [24, 26],
      [26, 28],
    ].some((s) => long(s[0], s[1], PG.maxLegSeg))
  )
    return "pose";
  const lv = back ? PG.legVBack : PG.legV,
    legs = [
      [23, 25, 27],
      [24, 26, 28],
    ].filter((g) => v(g[1]) > lv && v(g[2]) > lv);
  if (legs.length < (back ? 2 : 1)) return "legs";
  if (Math.max(...legs.map((g) => d(P(g[0]), P(g[1])) + d(P(g[1]), P(g[2])))) < PG.minLeg * tor) return "legs";
  const top = !back && v(0) >= PG.noseV ? Math.min(P(0).y, sh.y) : sh.y - 0.3 * tor,
    foot = Math.max(...legs.map((g) => P(g[2]).y));
  if (foot - top < PG.minBodyH * H) return "small";
  return "";
}
function plausible(L, W, H, opt) {
  return !plausibleWhy(L, W, H, opt);
}
// Konfirmasi per subjek. step(t detik, ok) -> true bila data frame ini boleh dipakai (subjek sudah sah dan frame lolos).
// gap/lost opsional: kamera live memakai jeda yang menyesuaikan kecepatan AI di HP (lihat liveTrackStep)
function poseConfirmer() {
  let streak = 0,
    lastOk = -1e9,
    conf = false;
  return {
    step(t, ok, gap, lost) {
      const G = gap || PG.confGap,
        LT = lost || PG.lostT;
      if (ok) {
        if (conf && t - lastOk > LT) conf = false;
        streak = !conf && t - lastOk > G ? 1 : streak + 1;
        lastOk = t;
        if (!conf && streak >= PG.confN) conf = true;
        return conf;
      }
      streak = 0;
      if (conf && t - lastOk > LT) conf = false;
      return false;
    },
    get confirmed() {
      return conf;
    },
  };
}
// fr: [{t,p}] urut waktu (p=null bila tidak terdeteksi/tidak lolos plausible). Frame sebelum subjek sah dikosongkan.
// retro=true (video unggahan, dianalisa setelah selesai): setelah subjek sah, 8 frame yang mengesahkannya ikut dipakai.
// Kamera live tetap ketat: data baru dipakai setelah sah.
function poseConfirmSeq(fr, retro) {
  const c = poseConfirmer(),
    out = fr.map((f) => ({ t: f.t, p: c.step(f.t, !!f.p) ? f.p : null }));
  if (retro)
    for (let k = 0; k < out.length; k++)
      if (out[k].p && (k === 0 || !out[k - 1].p))
        for (let j = k - 1; j >= 0 && j > k - PG.confN && fr[j].p && !out[j].p; j--) out[j].p = fr[j].p;
  return out;
}
// Catatan per video: berapa frame terbaca, dan kenapa sisanya ditolak (untuk pesan penyebab)
function poseDiag() {
  return { n: 0, none: 0, ok: 0, rej: { vis: 0, small: 0, legs: 0, pose: 0 } };
}
function poseDiagAdd(dg, Ls, W, H, opt) {
  dg.n++;
  if (!Ls || !Ls.length) {
    dg.none++;
    return;
  }
  const why = Ls.map((L) => plausibleWhy(L, W, H, opt));
  if (why.some((w) => !w)) {
    dg.ok++;
    return;
  }
  const by = Object.keys(dg.rej).sort(
    (a, b) => why.filter((w) => w === b).length - why.filter((w) => w === a).length,
  )[0];
  dg.rej[by]++;
}
// Titik ujung yang boleh dipakai menghitung gerakan: pergelangan tangan 15/16 (siku 13/14), pergelangan kaki 27/28 (lutut 25/26)
const KIN_PROX = { 15: 13, 16: 14, 27: 25, 28: 26 };
function kinPt(p, i, back) {
  const a = p && p[i],
    b = p && p[KIN_PROX[i]];
  return a && b && a.v > (back ? KIN.distVBack : KIN.distV) && b.v > (back ? KIN.proxVBack : KIN.proxV) ? a : null;
}
// Jumlah frame yang diambil dari video unggahan: jeda antar frame dijaga < 0.5 dtk supaya konfirmasi 8 frame tetap bisa jalan di video panjang
function poseN(dur) {
  return Math.max(Math.min(240, Math.max(20, Math.round(dur * 8))), Math.ceil((dur * 0.98) / (PG.confGap * 0.9)) + 1);
}
// ==POSE-ZOOM-START== (diuji oleh tests/pose-zoom.test.js: blok ini tidak boleh memakai variabel dari luar)
// Orang yang jauh: frame penuh dikecilkan ke 640 px, jadi badan hanya puluhan piksel dan model tidak menemukannya.
// Cadangannya: bila frame biasa gagal, cari orang di potongan persegi beresolusi ASLI video (zoom), lalu kunci area
// itu (ROI) untuk frame berikutnya. Landmark dari potongan dipetakan balik ke koordinat frame penuh (0..1).
const ZOOM = {
  px: 512, // sisi kanvas potongan yang dikirim ke model
  minSrc: 96, // tinggi badan minimal di video ASLI (piksel); di bawah ini hasil zoom hanya buram
  maxScans: 10, // batas pencarian ulang per video (video tanpa orang tidak boleh makan waktu tanpa batas)
  roiMul: 1.7, // sisi ROI = 1.7 x sisi terbesar kotak badan
};
// Potongan persegi (piksel video asli) untuk mencari orang, yang paling dekat tengah layar lebih dulu.
function zoomTiles(vw, vh) {
  const base = Math.min(vw, vh),
    out = [],
    seen = new Set();
  [
    [0.55, 0.5],
    [0.3, 0.75],
  ].forEach(([f, st]) => {
    const s = Math.round(Math.min(f * vh, base)),
      step = Math.max(1, Math.round(s * st));
    const xs = [],
      ys = [];
    for (let x = 0; x + s < vw; x += step) xs.push(x);
    xs.push(vw - s);
    for (let y = 0; y + s < vh; y += step) ys.push(y);
    ys.push(vh - s);
    xs.forEach((x) =>
      ys.forEach((y) => {
        const k = x + "," + y + "," + s;
        if (!seen.has(k)) (seen.add(k), out.push({ x, y, s }));
      }),
    );
  });
  const cx = vw / 2,
    cy = vh / 2;
  return out.sort((a, b) => Math.hypot(a.x + a.s / 2 - cx, a.y + a.s / 2 - cy) - Math.hypot(b.x + b.s / 2 - cx, b.y + b.s / 2 - cy));
}
// Landmark potongan r (0..1 di dalam potongan) -> koordinat frame penuh (0..1)
function zoomMap(Lc, r, vw, vh) {
  return Lc.map((p) => ({ ...p, x: (r.x + p.x * r.s) / vw, y: (r.y + p.y * r.s) / vh }));
}
// Tinggi badan (kepala/bahu sampai kaki) di video asli, piksel
function zoomSrcBody(L, vh) {
  const ok = (i) => L[i] && (L[i].visibility === undefined || L[i].visibility > 0.3),
    ys = [27, 28, 29, 30, 31, 32].filter(ok).map((i) => L[i].y),
    top = [0, 11, 12].filter(ok).map((i) => L[i].y);
  if (!ys.length || !top.length) return 0;
  return (Math.max(...ys) - Math.min(...top)) * vh;
}
// Persegi sisi s (maks. sisi pendek frame) berpusat di (cx, cy), digeser supaya tetap di dalam frame
function zoomSquare(cx, cy, s, vw, vh) {
  s = Math.round(Math.min(vw, vh, s));
  return { x: Math.round(Math.max(0, Math.min(vw - s, cx - s / 2))), y: Math.round(Math.max(0, Math.min(vh - s, cy - s / 2))), s };
}
// ROI persegi di sekeliling badan (piksel video asli), tetap di dalam frame
function zoomRoi(L, vw, vh) {
  const pts = L.filter((p) => p && (p.visibility === undefined || p.visibility > 0.3));
  if (!pts.length) return null;
  const x0 = Math.min(...pts.map((p) => p.x)) * vw,
    x1 = Math.max(...pts.map((p) => p.x)) * vw,
    y0 = Math.min(...pts.map((p) => p.y)) * vh,
    y1 = Math.max(...pts.map((p) => p.y)) * vh;
  const base = Math.min(vw, vh);
  return zoomSquare((x0 + x1) / 2, (y0 + y1) / 2, Math.max(0.2 * base, Math.max(x1 - x0, y1 - y0) * ZOOM.roiMul), vw, vh);
}
// ROI diperlebar (mis. orang bergerak cepat ke luar ROI), tetap di dalam frame
function zoomWiden(r, vw, vh, mul) {
  return zoomSquare(r.x + r.s / 2, r.y + r.s / 2, r.s * mul, vw, vh);
}
// ==POSE-ZOOM-END==
// Cari orang yang jauh dengan zoom (lihat ZOOM). zs = keadaan per video: {n: jumlah frame, roi, miss, fail, scans}.
// Mengembalikan landmark dalam koordinat frame penuh (0..1) yang sudah lolos plausible() DI POTONGAN, atau null.
function poseZoom(lm, v, zs, vw) {
  const VW = v.videoWidth,
    VH = v.videoHeight;
  if (!(VW > 0 && VH > 0)) return null;
  if (!zs.cv) {
    zs.cv = document.createElement("canvas");
    zs.cv.width = zs.cv.height = ZOOM.px;
  }
  const cx = zs.cv.getContext("2d");
  const tryRect = (r) => {
    let o;
    try {
      cx.drawImage(v, r.x, r.y, r.s, r.s, 0, 0, ZOOM.px, ZOOM.px);
      o = lm.detect(zs.cv);
    } catch (e) {
      return null;
    }
    const Lc = o && o.landmarks && o.landmarks[0];
    if (!Lc || !plausible(Lc, ZOOM.px, ZOOM.px, { view: vw })) return null;
    const Lf = zoomMap(Lc, r, VW, VH);
    return zoomSrcBody(Lf, VH) < ZOOM.minSrc ? null : { L: Lf, roi: zoomRoi(Lf, VW, VH) };
  };
  if (zs.roi) {
    for (const r of [zs.roi, zoomWiden(zs.roi, VW, VH, 1.5)]) {
      const h = tryRect(r);
      if (h) {
        zs.roi = h.roi || zs.roi;
        zs.miss = 0;
        return h.L;
      }
    }
    if (++zs.miss < 3) return null;
    zs.roi = null; // hilang 3 frame berturut-turut: cari ulang dari awal
  }
  // belum terkunci: pencarian penuh hanya tiap beberapa frame gagal dan dibatasi jumlahnya
  zs.fail = (zs.fail || 0) + 1;
  if ((zs.fail - 1) % Math.max(3, Math.round((zs.n || 30) / ZOOM.maxScans)) !== 0 || (zs.scans || 0) >= ZOOM.maxScans) return null;
  zs.scans = (zs.scans || 0) + 1;
  for (const r of zoomTiles(VW, VH)) {
    const h = tryRect(r);
    if (h) {
      zs.roi = h.roi;
      zs.miss = 0;
      return h.L;
    }
  }
  return null;
}
// Satu frame: hasil model biasa r, atau (bila tidak lolos) hasil zoom. Mengembalikan {L, ok}; mencatat ke dg (diagnosis).
function poseReadFrame(r, w, h, vw, lm, v, zs, dg) {
  let L = r && r.landmarks && r.landmarks[0];
  if (L && plausible(L, w, h, { view: vw })) {
    poseDiagAdd(dg, [L], w, h, { view: vw });
    return { L, ok: true };
  }
  const Z = poseZoom(lm, v, zs, vw);
  if (!Z) {
    poseDiagAdd(dg, L ? [L] : [], w, h, { view: vw });
    return { L, ok: false };
  }
  dg.n++;
  dg.ok++;
  dg.zoom = (dg.zoom || 0) + 1;
  return { L: Z, ok: true };
}
// ---- Penyetelan otomatis dari log teknis ----
// Ambang bawaan + batas aman penyetelan [min, maks, langkah]. Batas sama dengan BOUNDS di functions/api/techlog.js.
// Di luar batas ini penyaring bisa meloloskan kerangka di benda, jadi penyetel otomatis tidak boleh melewatinya.
const PG_DEF = { ...PG };
const PG_BOUNDS = {
  meanV: [0.5, 0.65, 0.025],
  meanVBack: [0.45, 0.55, 0.025],
  coreV: [0.4, 0.55, 0.025],
  legV: [0.4, 0.55, 0.025],
  minTorsoH: [0.04, 0.07, 0.005],
  minBodyH: [0.15, 0.22, 0.01],
  confN: [6, 10, 1],
};
// legV ikut menyetel legVBack dengan selisih yang sama
function poseCfgApply(pg) {
  const o = {};
  Object.keys(PG_BOUNDS).forEach((k) => {
    const b = PG_BOUNDS[k];
    let v = Number(pg && pg[k]);
    if (!Number.isFinite(v)) v = PG_DEF[k];
    if (k === "confN") v = Math.round(v);
    o[k] = Math.min(b[1], Math.max(b[0], v));
  });
  Object.assign(PG, PG_DEF, o, {
    legVBack: Math.max(0.3, PG_DEF.legVBack + (o.legV - PG_DEF.legV)),
    coreVBack: Math.max(0.3, PG_DEF.coreVBack + (o.coreV - PG_DEF.coreV)),
  });
  return o;
}
// Log titik tubuh tanpa gambar: 13 titik (hidung, bahu-pergelangan tangan, pinggul-pergelangan kaki) x (x, y, visibility)
const POSE_LOG_IDS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const q3 = (x) => String(Math.max(0, Math.min(999, Math.round(x * 999)))).padStart(3, "0"),
  q2 = (x) => String(Math.max(0, Math.min(99, Math.round((Number(x) || 0) * 99)))).padStart(2, "0");
function poseEnc(L) {
  return L
    ? POSE_LOG_IDS.map((i) => {
        const p = L[i] || {};
        return q3(p.x || 0) + q3(p.y || 0) + q2(p.visibility !== undefined ? p.visibility : p.v);
      }).join("")
    : "";
}
function poseDec(s) {
  if (!s || s.length !== POSE_LOG_IDS.length * 8) return null;
  const L = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
  POSE_LOG_IDS.forEach((i, k) => {
    const o = k * 8;
    L[i] = { x: +s.slice(o, o + 3) / 999, y: +s.slice(o + 3, o + 6) / 999, visibility: +s.slice(o + 6, o + 8) / 99 };
  });
  return L;
}
// Ulangi satu analisa dari log dengan ambang PG yang sedang aktif. sub = {w,h,view,fr:[string...]}, dt = jeda antar frame (dtk)
// Hasil: bagian frame yang terpakai (lolos plausible, sah, dan titik inti terlihat) seperti syarat 40% di analisa.
function poseSimSub(sub) {
  const dec = sub._dec || (sub._dec = sub.fr.map(poseDec)),
    w = sub.w,
    h = sub.h,
    dt = sub.dt || 0.125,
    th = sub.view === "belakang" ? 0.35 : 0.5;
  const fr = dec.map((L, i) => ({ t: i * dt, p: L && plausible(L, w, h, { view: sub.view || "auto" }) ? L : null }));
  const cf = poseConfirmSeq(fr, true);
  let ok = 0;
  cf.forEach((f) => {
    const L = f.p;
    if (!L) return;
    if (![11, 12, 23, 24, 25, 26, 27, 28].every((i) => L[i].visibility > th)) return;
    if (
      Math.hypot(((L[11].x + L[12].x - L[23].x - L[24].x) / 2) * w, ((L[11].y + L[12].y - L[23].y - L[24].y) / 2) * h) <
      8
    )
      return;
    ok++;
  });
  return dec.length ? ok / dec.length : 0;
}
// Cari ambang terbaik: sebanyak mungkin analisa yang lolos (>= 40% frame terpakai), tapi tiap langkah yang lebih longgar
// dari bawaan "dihukum" 0.3 analisa, jadi ambang hanya dilonggarkan bila benar-benar menyelamatkan analisa nyata.
// Ada laporan kerangka di benda (ghost) → tidak dilonggarkan; semua ambang dikencangkan 1 langkah (maks. sampai bawaan).
function poseTune(subs, cur, ghosts) {
  const keys = Object.keys(PG_BOUNDS),
    saved = { ...PG },
    start = poseCfgApply(cur || {});
  const loose = (pg) =>
    keys.reduce((s, k) => {
      const b = PG_BOUNDS[k],
        d = (PG_DEF[k] - pg[k]) / b[2];
      return s + Math.max(0, Math.round(d * 1000) / 1000);
    }, 0);
  // rekaman yang hasilnya sama di setelan terlonggar maupun terketat tidak terpengaruh ambang: dihitung sekali saja
  const lo = {},
    hi = {};
  keys.forEach((k) => {
    lo[k] = PG_BOUNDS[k][0];
    hi[k] = PG_BOUNDS[k][1];
  });
  poseCfgApply(lo);
  const vLo = subs.map(poseSimSub);
  poseCfgApply(hi);
  const vHi = subs.map(poseSimSub);
  const fixPass = subs.filter((s, i) => vHi[i] >= 0.4).length,
    live = subs.filter((s, i) => vLo[i] >= 0.4 !== vHi[i] >= 0.4);
  const evalPg = (pg) => {
    poseCfgApply(pg);
    let pass = fixPass,
      used = 0;
    live.forEach((s) => {
      const v = poseSimSub(s);
      used += v;
      if (v >= 0.4) pass++;
    });
    return { pass, used, score: pass - 0.3 * loose(pg) };
  };
  try {
    const base = evalPg(start);
    if (ghosts > 0) {
      const pg = { ...start };
      keys.forEach((k) => {
        const b = PG_BOUNDS[k];
        if (pg[k] < PG_DEF[k]) pg[k] = Math.min(PG_DEF[k], +(pg[k] + b[2]).toFixed(4));
      });
      const r = evalPg(pg),
        full = (p) => {
          poseCfgApply(p);
          return subs.reduce((a, s) => a + poseSimSub(s), 0);
        };
      return { pg, before: { ...base, used: full(start) }, after: { ...r, used: full(pg) }, mode: "tighten" };
    }
    let best = { pg: { ...start }, ...base };
    for (let round = 0; round < 2; round++)
      keys.forEach((k) => {
        const b = PG_BOUNDS[k];
        for (let st = -2; st <= 2; st++) {
          if (!st) continue;
          const v = +(best.pg[k] + st * b[2]).toFixed(4);
          if (v < b[0] - 1e-9 || v > b[1] + 1e-9) continue;
          const pg = { ...best.pg, [k]: v },
            r = evalPg(pg);
          if (r.score > best.score + 1e-9 || (Math.abs(r.score - best.score) < 1e-9 && r.used > best.used + 1e-9))
            best = { pg, ...r };
        }
      });
    const full = (pg) => {
      poseCfgApply(pg);
      return subs.reduce((a, s) => a + poseSimSub(s), 0);
    };
    return {
      pg: best.pg,
      before: { ...base, used: full(start) },
      after: { pass: best.pass, used: full(best.pg), score: best.score },
      mode: "search",
      contested: live.length,
    };
  } finally {
    Object.assign(PG, saved);
  }
}
// ==POSE-GUARD-END==
// ===== LOG TEKNIS & PENYETELAN OTOMATIS =====
// Tiap analisa video mengirim log anonim (angka titik tubuh tanpa gambar/nama, penyebab gagal) ke /api/techlog.
// Super Admin menekan satu tombol: log diuji ulang dengan berbagai ambang, ambang terbaik (dalam batas aman) diterapkan
// ke semua klien, dan log yang sudah dipakai dihapus. Gagal kirim log tidak pernah mengganggu pengguna.
let poseCfgVer = 0;
(() => {
  try {
    const c = JSON.parse(localStorage.getItem("pose_cfg") || "null");
    if (c) {
      poseCfgApply(c.pg || {});
      poseCfgVer = c.ver || 0;
    }
  } catch (e) {}
  fetch("/api/techlog?cfg=1", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((c) => {
      if (!c || !c.pg) return;
      poseCfgApply(c.pg);
      poseCfgVer = c.ver || 0;
      try {
        localStorage.setItem("pose_cfg", JSON.stringify({ pg: c.pg, ver: c.ver || 0 }));
      } catch (e) {}
    })
    .catch(() => {});
})();
function techLog(kind, rec) {
  try {
    if (!(__atok || __tok || __pin)) return Promise.resolve(null);
    const hd = ROLE === "pelatih" ? { "X-Dojang-Token": __tok } : __hdr();
    hd["content-type"] = "application/json";
    const body = JSON.stringify({
      kind,
      rec: {
        ...rec,
        ver: (document.getElementById("appVer") || {}).textContent || "",
        cfg: poseCfgVer,
        ua: navigator.userAgent.slice(0, 160),
        cpu: !!_poseCPU,
      },
    });
    if (body.length > 118000) return Promise.resolve(null);
    return fetch("/api/techlog", { method: "POST", headers: hd, body })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => (d && d.id) || null)
      .catch(() => null);
  } catch (e) {
    return Promise.resolve(null);
  }
}
const tlKeep = (id) => {
  if (id) anaState.lastLogId = id;
};
const tlErr = (e) => (e ? (e.lowValid !== undefined || e._low ? "low" : String(e.message || e).slice(0, 120)) : "");
// error aplikasi (maks. 5 per sesi, pesan sama hanya sekali)
(() => {
  let n = 0;
  const seen = new Set();
  const rep = (msg, src, stack) => {
    msg = String(msg || "").slice(0, 300);
    if (!msg || n >= 5 || seen.has(msg) || /ResizeObserver|^Script error/.test(msg)) return;
    seen.add(msg);
    n++;
    techLog("err", {
      msg,
      src: String(src || "").slice(0, 200),
      stack: String(stack || "").slice(0, 800),
      view: typeof cur !== "undefined" ? cur : "",
    });
  };
  window.__errRep = rep;
  window.addEventListener("error", (e) =>
    rep(
      e.message,
      String(e.filename || "")
        .split("/")
        .pop() +
        ":" +
        e.lineno +
        ":" +
        e.colno,
      e.error && e.error.stack,
    ),
  );
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason;
    rep((r && r.message) || String(r), "promise", r && r.stack);
  });
})();
document.addEventListener(
  "click",
  async (e) => {
    const b = e.target.closest("[data-tl]");
    if (!b) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const a = b.dataset.tl;
    if (a === "ghost") {
      const ref = anaState.lastLogId;
      if (!ref) return;
      anaState.ghostSent = ref;
      draw();
      await techLog("ghost", { ref, mode: anaState.mode });
      toast(
        T(
          "Terima kasih! Laporan dipakai saat penyetelan berikutnya.",
          "Thanks! The report will be used in the next tuning.",
        ),
      );
      return;
    }
    if (a === "reload") {
      tlSt.at = Date.now();
      return tlLoad();
    }
    if (a === "tune") return tlTune();
    if (a === "rollback") return tlRollback();
    if (a === "copy") {
      const txt = tlText();
      try {
        await navigator.clipboard.writeText(txt);
        toast(T("Ringkasan disalin", "Summary copied"));
      } catch (x) {
        prompt(T("Salin teks di bawah ini:", "Copy the text below:"), txt);
      }
    }
  },
  true,
);

// ---- halaman Super Admin ----
const tlSt = { at: 0, busy: false, data: null, err: "", msg: "", res: null };
const TL_LBL = {
  meanV: ["Kejelasan rata-rata titik tubuh", "Average body-point clarity"],
  meanVBack: ["Kejelasan rata-rata (kamera dari belakang)", "Average clarity (camera behind)"],
  coreV: ["Kejelasan bahu & pinggul", "Shoulder & hip clarity"],
  legV: ["Kejelasan lutut & pergelangan kaki", "Knee & ankle clarity"],
  minTorsoH: ["Ukuran badan minimal (torso / tinggi layar)", "Minimum body size (torso / frame height)"],
  minBodyH: ["Tinggi badan minimal (kepala–kaki / tinggi layar)", "Minimum body height (head–feet / frame height)"],
  confN: ["Frame berturut-turut untuk konfirmasi", "Consecutive frames to confirm"],
};
const tlFmt = (k, v) =>
  k === "confN"
    ? String(Math.round(v))
    : k === "minTorsoH" || k === "minBodyH"
      ? Math.round(v * 1000) / 10 + "%"
      : (+v).toFixed(3).replace(/0$/, "");
const tlDate = (t) => (t ? new Date(t + 7 * 3600e3).toISOString().slice(0, 16).replace("T", " ") : "–");
async function tlLoad() {
  tlSt.busy = true;
  tlSt.err = "";
  draw();
  try {
    const r = await fetch("/api/techlog", { headers: __hdr(), cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "HTTP " + r.status);
    tlSt.data = d;
  } catch (e) {
    tlSt.err = e.message || String(e);
  }
  tlSt.busy = false;
  draw();
}
function tlSum(d) {
  const logs = (d && d.logs) || [],
    ana = logs.filter((l) => l.kind === "ana"),
    err = logs.filter((l) => l.kind === "err"),
    gh = logs.filter((l) => l.kind === "ghost");
  const subs = [];
  ana.forEach((l) => ((l.rec && l.rec.subs) || []).forEach((s) => subs.push({ l, s })));
  const rej = { vis: 0, small: 0, legs: 0, pose: 0 };
  let fn = 0,
    fnone = 0;
  ana.forEach((l) => {
    const g = l.rec && l.rec.dg;
    if (!g) return;
    fn += g.n || 0;
    fnone += g.none || 0;
    Object.keys(rej).forEach((k) => (rej[k] += (g.rej && g.rej[k]) || 0));
  });
  const byMode = {};
  subs.forEach(({ l, s }) => {
    const k =
      (l.rec.mode || "?") +
      " · " +
      (l.rec.src === "live" ? T("kamera live", "live camera") : T("unggah", "upload")) +
      (l.rec.multi ? " · " + T("banyak orang", "multi") : "");
    const o = byMode[k] || (byMode[k] = { n: 0, f: 0 });
    o.n++;
    if (!s.ok) o.f++;
  });
  const errs = {};
  err.forEach((l) => {
    const k = (l.rec && l.rec.msg) || "?";
    const o = errs[k] || (errs[k] = { n: 0, last: 0, src: l.rec.src, view: l.rec.view, clubs: new Set() });
    o.n++;
    o.last = Math.max(o.last, l.t);
    o.clubs.add(l.clubId);
  });
  const tune = [];
  ana.slice(0, 150).forEach((l) =>
    ((l.rec && l.rec.subs) || []).forEach((s) => {
      if (s.fr && s.fr.length && l.rec.w && l.rec.h)
        tune.push({ w: l.rec.w, h: l.rec.h, view: l.rec.view, dt: l.rec.dt, fr: s.fr });
    }),
  );
  return { logs, ana, err, gh, subs, fail: subs.filter((x) => !x.s.ok), rej, fn, fnone, byMode, errs, tune };
}
async function tlTune() {
  const d = tlSt.data;
  if (!d || tlSt.busy) return;
  const S = tlSum(d);
  if (S.tune.length < 5)
    return toast(
      T(
        "Data belum cukup: minimal 5 rekaman analisa video unggahan.",
        "Not enough data: at least 5 uploaded-video analyses.",
      ),
    );
  tlSt.busy = true;
  tlSt.err = "";
  tlSt.msg = T(
    "Menguji ulang " + S.tune.length + " rekaman dengan berbagai ambang... (jangan tutup halaman)",
    "Re-testing " + S.tune.length + " recordings with different thresholds... (keep this page open)",
  );
  draw();
  await new Promise((r) => setTimeout(r, 60));
  try {
    const cur = (d.cfg && d.cfg.pg) || {},
      t = poseTune(S.tune, cur, S.gh.length);
    const curFull = {};
    Object.keys(PG_BOUNDS).forEach((k) => (curFull[k] = k in cur ? cur[k] : PG_DEF[k]));
    const changes = Object.keys(PG_BOUNDS)
      .filter((k) => Math.abs(curFull[k] - t.pg[k]) > 1e-9)
      .map((k) => ({ k, from: curFull[k], to: t.pg[k] }));
    const errTop = Object.entries(S.errs)
      .sort((a, b) => b[1].n - a[1].n)
      .slice(0, 10)
      .map(([msg, o]) => ({ msg, n: o.n, src: o.src, view: o.view }));
    const report = {
      subs: S.tune.length,
      ghosts: S.gh.length,
      mode: t.mode,
      before: { pass: t.before.pass, used: Math.round((t.before.used / S.tune.length) * 100) },
      after: { pass: t.after.pass, used: Math.round((t.after.used / S.tune.length) * 100) },
      changes,
      rej: S.rej,
      frames: S.fn,
      errTop,
      logs: S.logs.length,
    };
    const before = Math.max(...S.logs.map((l) => l.t || 0));
    const r = await fetch("/api/techlog", {
      method: "POST",
      headers: __hdr({ "content-type": "application/json" }),
      body: JSON.stringify({ action: "apply", pg: t.pg, before, report }),
    });
    const o = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(o.error || "HTTP " + r.status);
    poseCfgApply(o.cfg.pg);
    poseCfgVer = o.cfg.ver;
    try {
      localStorage.setItem("pose_cfg", JSON.stringify({ pg: o.cfg.pg, ver: o.cfg.ver }));
    } catch (x) {}
    tlSt.res = { ...report, deleted: o.deleted, ver: o.cfg.ver };
    toast(T("✓ Penyetelan selesai & diterapkan ke semua klien", "✓ Tuning done & applied to all clients"));
  } catch (e) {
    tlSt.err = e.message || String(e);
  }
  tlSt.busy = false;
  tlSt.msg = "";
  tlSt.at = Date.now();
  await tlLoad();
}
async function tlRollback() {
  if (tlSt.busy || !confirm(T("Kembalikan ambang ke setelan sebelumnya?", "Restore the previous thresholds?"))) return;
  tlSt.busy = true;
  draw();
  try {
    const r = await fetch("/api/techlog", {
      method: "POST",
      headers: __hdr({ "content-type": "application/json" }),
      body: JSON.stringify({ action: "rollback" }),
    });
    const o = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(o.error || "HTTP " + r.status);
    poseCfgApply(o.cfg.pg || {});
    poseCfgVer = o.cfg.ver;
    try {
      localStorage.setItem("pose_cfg", JSON.stringify({ pg: o.cfg.pg || {}, ver: o.cfg.ver }));
    } catch (x) {}
    tlSt.res = null;
    toast(T("Setelan sebelumnya dipulihkan", "Previous settings restored"));
  } catch (e) {
    tlSt.err = e.message || String(e);
  }
  tlSt.busy = false;
  tlSt.at = Date.now();
  await tlLoad();
}
function tlText() {
  const d = tlSt.data || {},
    S = tlSum(d),
    cfg = d.cfg || {},
    pg = cfg.pg || {},
    L = [];
  L.push("RINGKASAN LOG TEKNIS DOJANG HQ (" + tlDate(Date.now()) + ")");
  L.push(
    "Analisa tercatat: " +
      S.subs.length +
      " (gagal " +
      S.fail.length +
      "), laporan kerangka di benda: " +
      S.gh.length +
      ", error aplikasi: " +
      S.err.length,
  );
  L.push(
    "Per jenis: " +
      Object.entries(S.byMode)
        .map(([k, o]) => k + " " + o.f + "/" + o.n + " gagal")
        .join("; "),
  );
  if (S.fn)
    L.push(
      "Frame ditolak penyaring (dari " +
        S.fn +
        " frame): " +
        Object.entries(S.rej)
          .map(([k, v]) => k + " " + Math.round((v / S.fn) * 100) + "%")
          .join(", ") +
        ", tanpa orang " +
        Math.round((S.fnone / S.fn) * 100) +
        "%",
    );
  L.push(
    "Ambang aktif v" +
      (cfg.ver || 0) +
      ": " +
      Object.keys(PG_BOUNDS)
        .map((k) => k + "=" + (k in pg ? pg[k] : PG_DEF[k]))
        .join(", "),
  );
  const top = Object.entries(S.errs)
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, 10);
  if (top.length) {
    L.push("Error aplikasi teratas:");
    top.forEach(([m, o]) =>
      L.push("- (" + o.n + "x, " + o.clubs.size + " klub, menu " + (o.view || "?") + ", " + (o.src || "?") + ") " + m),
    );
  }
  const ex = S.err.find((l) => l.rec && l.rec.stack);
  if (ex) L.push("Contoh stack: " + ex.rec.stack.slice(0, 500));
  return L.join("\n");
}
V.tlg = () => {
  if (__role !== "superadmin" || __club) return V.dash();
  if (!tlSt.busy && (!tlSt.at || Date.now() - tlSt.at > 30000)) {
    tlSt.at = Date.now();
    setTimeout(tlLoad, 0);
  }
  const d = tlSt.data,
    S = tlSum(d),
    cfg = (d && d.cfg) || { pg: {} },
    pg = cfg.pg || {},
    hist = (d && d.history) || [];
  const kpi = (v, l) => `<div class="kpi"><strong>${v}</strong>${l}</div>`;
  const pct = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "–");
  let h = `${langBarHtml()}<div class="top"><div><h1>🧠 ${T("Log Teknis & Penyetelan Otomatis", "Tech Log & Auto-Tuning")}</h1><span class="mu">${T("Log Analisa Video dari semua dojang (angka titik tubuh tanpa gambar/nama). Disimpan maks. 60 hari, dihapus setelah dipakai menyetel.", "Video Analysis logs from all dojangs (body-point numbers, no images/names). Kept up to 60 days, deleted after tuning.")}</span></div></div>`;
  if (tlSt.err) h += `<div class="sec"><span class="pill warn">${esc(tlSt.err)}</span></div>`;
  if (!d) {
    return h + `<div class="sec"><p class="mu">${tlSt.busy ? T("Memuat log...", "Loading logs...") : ""}</p></div>`;
  }
  h += `<div class="kpis" style="margin:0 0 16px;grid-template-columns:repeat(auto-fit,minmax(140px,1fr))">${kpi(S.subs.length, T("Analisa tercatat", "Analyses logged"))}${kpi(S.fail.length + ` <small style="font-size:14px">(${pct(S.fail.length, S.subs.length)})</small>`, T("Gagal terbaca", "Failed to read"))}${kpi(S.gh.length, T("Laporan kerangka di benda", "Skeleton-on-object reports"))}${kpi(S.err.length, T("Error aplikasi", "App errors"))}</div>`;
  // tombol utama
  const can = S.tune.length >= 5 && !tlSt.busy;
  h += `<div class="sec"><h2>⚙️ ${T("Penyetelan otomatis", "Auto-tuning")}</h2><p class="mu" style="margin:0 0 10px;font-size:13.5px">${T("Satu klik: semua rekaman di log diuji ulang dengan berbagai ambang penyaring. Ambang dilonggarkan hanya bila menyelamatkan analisa yang gagal, tidak pernah melewati batas aman (supaya kerangka di benda tetap tertolak). Ada laporan kerangka di benda → ambang dikencangkan kembali. Hasil langsung berlaku untuk semua klien, log yang dipakai dihapus.", "One click: every logged recording is re-tested with different filter thresholds. Thresholds are loosened only when that rescues failed analyses, never beyond safe limits (so skeletons on objects stay rejected). Skeleton-on-object reports → thresholds are tightened back. Applies to all clients immediately; used logs are deleted.")}</p>
      <p style="display:flex;gap:8px;flex-wrap:wrap;margin:0"><button class="btn" data-tl="tune" ${can ? "" : "disabled"}>🧠 ${tlSt.busy && tlSt.msg ? esc(tlSt.msg) : T("Pelajari log & setel otomatis", "Learn from logs & auto-tune")}</button><button class="btn ghost" data-tl="copy">📋 ${T("Salin ringkasan untuk Claude", "Copy summary for Claude")}</button><button class="btn ghost" data-tl="reload" ${tlSt.busy ? "disabled" : ""}>🔄 ${T("Muat ulang", "Reload")}</button>${hist.length ? `<button class="btn ghost dn" data-tl="rollback" ${tlSt.busy ? "disabled" : ""}>↩️ ${T("Kembalikan setelan sebelumnya", "Restore previous settings")}</button>` : ""}</p>
      ${S.tune.length < 5 ? `<p class="mu" style="margin:8px 0 0;font-size:12.5px">${T("Butuh minimal 5 rekaman analisa video unggahan (sekarang " + S.tune.length + ").", "Needs at least 5 uploaded-video analyses (now " + S.tune.length + ").")}</p>` : ""}</div>`;
  const R = tlSt.res;
  if (R)
    h += `<div class="sec" style="border-top:4px solid var(--ok)"><h2>✓ ${T("Hasil penyetelan", "Tuning result")} (v${R.ver})</h2><p style="margin:0 0 8px">${T("Diuji pada " + R.subs + " rekaman. Analisa lolos: ", "Tested on " + R.subs + " recordings. Analyses passing: ")}<b>${R.before.pass} → ${R.after.pass}</b> · ${T("frame terpakai rata-rata", "average frames used")}: <b>${R.before.used}% → ${R.after.used}%</b></p>${R.mode === "tighten" ? `<div class="note">👻 ${T("Ada " + R.ghosts + " laporan kerangka di benda, jadi ambang dikencangkan kembali ke arah bawaan.", "There were " + R.ghosts + " skeleton-on-object reports, so thresholds were tightened back toward the defaults.")}</div>` : ""}${R.changes.length ? `<div style="overflow-x:auto"><table style="width:100%;font-size:13.5px"><thead><tr><th align="left">${T("Ambang", "Threshold")}</th><th align="left">${T("Sebelum", "Before")}</th><th align="left">${T("Sesudah", "After")}</th></tr></thead><tbody>${R.changes.map((c) => `<tr><td>${esc(T(...TL_LBL[c.k]))}</td><td>${tlFmt(c.k, c.from)}</td><td><b>${tlFmt(c.k, c.to)}</b></td></tr>`).join("")}</tbody></table></div>` : `<p class="mu" style="margin:0">${T("Tidak ada ambang yang perlu diubah: setelan sekarang sudah yang terbaik untuk data ini.", "No threshold needed changing: the current settings are already best for this data.")}</p>`}<p class="mu" style="margin:8px 0 0;font-size:12.5px">${T(R.deleted + " log yang sudah dipakai dihapus.", R.deleted + " used logs deleted.")}</p></div>`;
  // ambang aktif
  h += `<div class="sec"><h2>🎚️ ${T("Ambang aktif", "Active thresholds")} <span class="pill">v${cfg.ver || 0}${cfg.at ? " · " + tlDate(cfg.at) : ""}</span></h2><div style="overflow-x:auto"><table style="width:100%;font-size:13.5px"><thead><tr><th align="left">${T("Ambang", "Threshold")}</th><th align="left">${T("Bawaan", "Default")}</th><th align="left">${T("Aktif", "Active")}</th><th align="left">${T("Batas aman", "Safe range")}</th></tr></thead><tbody>${Object.keys(
    PG_BOUNDS,
  )
    .map((k) => {
      const v = k in pg ? pg[k] : PG_DEF[k],
        b = PG_BOUNDS[k];
      return `<tr><td>${esc(T(...TL_LBL[k]))}</td><td>${tlFmt(k, PG_DEF[k])}</td><td>${Math.abs(v - PG_DEF[k]) > 1e-9 ? "<b>" + tlFmt(k, v) + "</b>" : tlFmt(k, v)}</td><td class="mu">${tlFmt(k, b[0])}–${tlFmt(k, b[1])}</td></tr>`;
    })
    .join("")}</tbody></table></div></div>`;
  // penyebab gagal & per jenis
  const RJ = {
    vis: T("Titik tubuh kurang jelas (buram/cepat/gelap)", "Unclear body points (blur/fast/dark)"),
    small: T("Badan terlalu kecil", "Body too small"),
    legs: T("Kaki tidak utuh", "Legs not fully visible"),
    pose: T("Bentuk badan tidak wajar", "Implausible body shape"),
  };
  h += `<div class="sec"><h2>🔎 ${T("Penyebab frame ditolak", "Why frames were rejected")}</h2>${
    S.fn
      ? Object.keys(RJ)
          .map(
            (k) =>
              `<div class="row" style="justify-content:space-between"><span>${RJ[k]}</span><b>${pct(S.rej[k], S.fn)}</b></div>`,
          )
          .join("") +
        `<div class="row" style="justify-content:space-between"><span>${T("Tidak ada orang terdeteksi", "No person detected")}</span><b>${pct(S.fnone, S.fn)}</b></div><p class="mu" style="margin:8px 0 0;font-size:12.5px">${T("Persen dari " + S.fn + " frame yang dianalisa.", "Percent of " + S.fn + " analyzed frames.")}</p>`
      : `<p class="mu" style="margin:0">${T("Belum ada data.", "No data yet.")}</p>`
  }</div>`;
  const bm = Object.entries(S.byMode);
  if (bm.length)
    h += `<div class="sec"><h2>📊 ${T("Per jenis analisa", "By analysis type")}</h2>${bm.map(([k, o]) => `<div class="row" style="justify-content:space-between"><span>${esc(k)}</span><span><b>${o.f}</b> / ${o.n} ${T("gagal", "failed")} (${pct(o.f, o.n)})</span></div>`).join("")}</div>`;
  const top = Object.entries(S.errs)
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, 10);
  h += `<div class="sec"><h2>🐞 ${T("Error aplikasi", "App errors")}</h2>${top.length ? top.map(([m, o]) => `<div style="border-top:1px solid var(--ln);padding:8px 0"><b>${o.n}×</b> <span class="mu" style="font-size:12.5px">${o.clubs.size} ${T("klub", "club(s)")} · ${T("menu", "menu")} ${esc(o.view || "?")} · ${esc(o.src || "")} · ${tlDate(o.last)}</span><div style="font-family:ui-monospace,monospace;font-size:12.5px;overflow-wrap:anywhere">${esc(m)}</div></div>`).join("") + `<p class="mu" style="margin:8px 0 0;font-size:12.5px">${T("Error kode tidak bisa diperbaiki otomatis. Tekan “Salin ringkasan untuk Claude”, lalu tempel ke sesi Claude untuk diperbaiki.", "Code errors can't be fixed automatically. Press “Copy summary for Claude” and paste it into a Claude session to get them fixed.")}</p>` : `<p class="mu" style="margin:0">${T("Tidak ada error tercatat. 🎉", "No errors logged. 🎉")}</p>`}</div>`;
  return h;
};
const MP_MODEL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task";
let _poseLm = null,
  _poseCPU = false;
const _isIOS = () =>
  /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const _tmo = (p, ms, msg) =>
  new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error(msg)), ms);
    Promise.resolve(p).then(
      (v) => {
        clearTimeout(t);
        res(v);
      },
      (e) => {
        clearTimeout(t);
        rej(e);
      },
    );
  });
let _poseLoading = null;
async function loadPose(progress) {
  if (_poseLm) return _poseLm;
  const say = (m) => {
    try {
      progress && progress(m);
    } catch (e) {}
  };
  if (_poseLoading) {
    say(T("Memuat model deteksi gerakan...", "Loading motion model..."));
    return _poseLoading;
  }
  _poseLoading = (async () => {
    try {
      say(
        T("Memuat model deteksi gerakan (sekali saja, ±5–20 detik)...", "Loading motion model (one time, ~5–20 s)..."),
      );
      let mod = null,
        base = "";
      // hanya versi yang dikunci: ini kode yang dijalankan di halaman admin (token login ada di sini), jadi tidak boleh ikut "latest"
      for (const ver of ["0.10.14"]) {
        try {
          base = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@" + ver;
          mod = await _tmo(import(base + "/vision_bundle.mjs"), 20000, "timeout");
          break;
        } catch (e) {
          mod = null;
        }
      }
      if (!mod)
        throw new Error(
          T(
            "Model deteksi gerakan gagal dimuat dari internet (cdn.jsdelivr.net). Periksa koneksi, VPN, atau pemblokir iklan, lalu coba lagi.",
            "The motion model failed to load from the internet (cdn.jsdelivr.net). Check your connection, VPN or ad-blocker, then try again.",
          ),
        );
      const fs = await _tmo(
        mod.FilesetResolver.forVisionTasks(base + "/wasm"),
        25000,
        T(
          "Mesin deteksi gerakan tidak selesai dimuat. Periksa koneksi internet lalu coba lagi.",
          "The motion engine did not finish loading. Check your connection and try again.",
        ),
      );
      const mk = (d) =>
        mod.PoseLandmarker.createFromOptions(fs, {
          baseOptions: { modelAssetPath: MP_MODEL, delegate: d },
          runningMode: "IMAGE",
          numPoses: 1,
        });
      const first = _isIOS() || _poseCPU ? "CPU" : "GPU";
      try {
        _poseLm = await _tmo(mk(first), first === "GPU" ? 30000 : 60000, "timeout");
      } catch (e) {
        if (first === "CPU")
          throw new Error(
            T(
              "Model deteksi gerakan tidak selesai dimuat (storage.googleapis.com). Periksa koneksi internet lalu coba lagi.",
              "The motion model did not finish loading (storage.googleapis.com). Check your connection and try again.",
            ),
          );
        _poseCPU = true;
        say(T("Mencoba mode kompatibel (CPU)...", "Trying compatibility mode (CPU)..."));
        _poseLm = await _tmo(
          mk("CPU"),
          60000,
          T(
            "Model deteksi gerakan tidak selesai dimuat (storage.googleapis.com). Periksa koneksi internet lalu coba lagi.",
            "The motion model did not finish loading (storage.googleapis.com). Check your connection and try again.",
          ),
        );
      }
      return _poseLm;
    } finally {
      _poseLoading = null;
    }
  })();
  return _poseLoading;
}
// Foto "orang yang dianalisa": satu frame tengah dengan kotak + kerangka di orang yang dibaca AI,
// supaya pelatih tahu siapa yang dianalisa saat ada lebih dari satu orang di video.
async function poseWho(v, w, h, fr) {
  try {
    const ok = fr.filter((f) => f.p);
    if (!ok.length) return null;
    const f = ok[Math.floor(ok.length / 2)];
    if (Math.abs(v.currentTime - f.t) > 0.02)
      await new Promise((res) => {
        const tm = setTimeout(res, 4000);
        v.onseeked = () => {
          clearTimeout(tm);
          res();
        };
        v.currentTime = f.t;
      });
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const c = cv.getContext("2d");
    c.drawImage(v, 0, 0, w, h);
    const q = f.p,
      vis = q.filter((p) => p.v > 0.3);
    if (vis.length < 6) return null;
    const pad = Math.max(6, w / 80),
      x0 = Math.min(...vis.map((p) => p.x)) - pad,
      x1 = Math.max(...vis.map((p) => p.x)) + pad,
      y0 = Math.min(...vis.map((p) => p.y)) - pad,
      y1 = Math.max(...vis.map((p) => p.y)) + pad;
    c.lineWidth = Math.max(3, w / 160);
    c.strokeStyle = c.fillStyle = "#00e676";
    c.strokeRect(x0, y0, x1 - x0, y1 - y0);
    c.beginPath();
    LIVE_SKEL.forEach(([a, b]) => {
      if (q[a] && q[b] && q[a].v > 0.3 && q[b].v > 0.3) {
        c.moveTo(q[a].x, q[a].y);
        c.lineTo(q[b].x, q[b].y);
      }
    });
    c.stroke();
    const fs = Math.max(13, Math.round(w / 38));
    c.font = "700 " + fs + "px sans-serif";
    const lb = T("Dianalisa", "Analyzed"),
      lw = c.measureText(lb).width + 12;
    c.fillRect(x0, Math.max(0, y0 - fs - 8), lw, fs + 8);
    c.fillStyle = "#000";
    c.fillText(lb, x0 + 6, Math.max(0, y0 - fs - 8) + fs);
    return cv.toDataURL("image/jpeg", 0.8);
  } catch (e) {
    return null;
  }
}
function whoHtml() {
  const x = anaState.who;
  if (!x || x.file !== anaState.file || !x.url) return "";
  return `<div class="sec"><h2>👤 ${T("Orang yang dianalisa", "Person analyzed")}</h2><img src="${x.url}" alt="" style="max-width:100%;max-height:340px;border-radius:10px;display:block"><p class="mu" style="font-size:13px;margin:8px 0 0">${T("Kotak hijau = orang yang dibaca AI.", "Green box = the person the AI read.")} ${ROLE === "owner" ? T("Kalau salah orang (ada lebih dari satu di video), pilih “Banyak orang” supaya bisa memilih sendiri.", "If it is the wrong person (more than one in the video), choose “Several people” to pick yourself.") : T("Kalau salah orang, rekam ulang dengan satu orang di layar.", "If it is the wrong person, record again with only one person in view.")}</p></div>`;
}
async function poseAnalyze(file, mode, st, progress) {
  progress(T("Memuat model deteksi gerakan (sekali saja)...", "Loading motion model (one time)..."));
  let lm = await loadPose(progress);
  try {
    await lm.setOptions({ numPoses: 1 });
  } catch (e) {}
  const url = URL.createObjectURL(file),
    v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  try {
    await new Promise((res, rej) => {
      v.onloadedmetadata = res;
      v.onerror = () =>
        rej(new Error(T("Video tidak bisa dibaca (coba format MP4)", "Cannot read the video (try MP4)")));
    });
    try {
      await v.play();
      v.pause();
    } catch (e) {}
    const dur = v.duration;
    if (!isFinite(dur) || dur < 2) throw new Error(T("Video terlalu pendek atau rusak", "Video too short or broken"));
    const n = poseN(dur);
    const sc = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)),
      w = Math.round(v.videoWidth * sc),
      h = Math.round(v.videoHeight * sc);
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext("2d"),
      pts = [],
      ts = [],
      vw = window.__anaView || "auto",
      dg = poseDiag(),
      zs = { n },
      encs = [];
    for (let i = 0; i < n; i++) {
      const tt = dur * (0.02 + (0.96 * i) / (n - 1));
      await new Promise((res) => {
        const tm = setTimeout(res, 6000);
        v.onseeked = () => {
          clearTimeout(tm);
          res();
        };
        v.currentTime = tt;
      });
      ctx.drawImage(v, 0, 0, w, h);
      let r;
      try {
        r = lm.detect(cv);
      } catch (e) {
        if (_poseCPU) throw e;
        _poseCPU = true;
        _poseLm = null;
        lm = await loadPose();
        r = lm.detect(cv);
      }
      // frame biasa gagal (orang jauh / kecil): poseReadFrame mencari dengan zoom di resolusi asli
      const { L, ok: okF } = poseReadFrame(r, w, h, vw, lm, v, zs, dg);
      encs.push(poseEnc(L));
      pts.push(okF ? L.map((p) => ({ x: p.x * w, y: p.y * h, v: p.visibility })) : null);
      ts.push(tt);
      if (i % 5 === 0) progress(T("Menganalisa gerakan ", "Analyzing motion ") + Math.round((i / n) * 100) + "%");
    }
    // subjek baru sah setelah 8 frame berturut-turut lolos plausible(); frame sebelum itu tidak dipakai
    const cf = poseConfirmSeq(
      pts.map((p, i) => ({ t: ts[i], p })),
      true,
    );
    anaState.who = null;
    const whoUrl = await poseWho(v, w, h, cf);
    const lg = (ok, e, valid) =>
      techLog("ana", {
        mode,
        src: "upload",
        multi: false,
        view: vw,
        dur: Math.round(dur * 10) / 10,
        n,
        w,
        h,
        dt: +((dur * 0.96) / (n - 1)).toFixed(4),
        dg,
        subs: [{ ok, err: tlErr(e), valid, fr: encs.slice(0, 240) }],
      }).then(tlKeep);
    try {
      const res = poseScore(
        cf.map((f) => f.p),
        mode,
        st,
        dur,
        null,
        ts,
      );
      lg(true, null, res.data && res.data.conf / 100);
      anaState.who = { url: whoUrl, file };
      return res;
    } catch (e) {
      lg(false, e, e.lowValid);
      if (e.lowValid !== undefined) e.message = poseDiagMsg(dg, e.lowValid);
      throw e;
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}
// Pesan bila badan kurang terbaca: sebut penyebab utamanya supaya pelatih tahu harus memperbaiki apa.
// dg = poseDiag(), valid = bagian frame yang terbaca (0..1), trk = {seen, ok, n} untuk mode banyak orang (opsional)
function poseDiagMsg(dg, valid, trk) {
  const pc = (x) => Math.round(x * 100) + "%",
    out = [
      T(
        "Hanya " + pc(valid) + " bagian video yang tubuhnya terbaca jelas (minimal 40%).",
        "Only " + pc(valid) + " of the video had a clearly readable body (at least 40% needed).",
      ),
    ];
  if (dg && dg.n) {
    const R = dg.rej,
      top = Object.keys(R).sort((a, b) => R[b] - R[a])[0],
      sh = R[top] / dg.n;
    if (dg.none / dg.n >= 0.3)
      out.push(
        T(
          "Di " +
            pc(dg.none / dg.n) +
            " frame tidak ada orang yang terdeteksi sama sekali: cek cahaya, dan pastikan badan tidak terpotong tepi layar.",
          "In " +
            pc(dg.none / dg.n) +
            " of frames no person was detected at all: check lighting and keep bodies inside the frame.",
        ),
      );
    if (sh >= 0.15)
      out.push(
        {
          vis: T(
            "Di " +
              pc(sh) +
              " frame titik tubuh kurang jelas. Penyebab paling sering: video buram, gerakan sangat cepat, atau cahaya kurang. Rekam ulang dengan HP diam (tidak digenggam sambil jalan), tempat terang, dan kalau bisa 60 fps.",
            "In " +
              pc(sh) +
              " of frames body points were unclear. Most common causes: blurry video, very fast motion or poor light. Re-record with the phone held still, bright light and 60 fps if possible.",
          ),
          small: T(
            "Di " +
              pc(sh) +
              " frame badan terlalu kecil di layar: dekatkan kamera atau zoom sampai tinggi badan minimal ±1/4 layar. Aplikasi sudah mencoba zoom otomatis, tapi di video asli badan kurang dari ±100 piksel (terlalu jauh atau resolusi rendah): rekam ulang lebih dekat atau pakai resolusi 1080p.",
            "In " +
              pc(sh) +
              " of frames the body was too small: move closer or zoom until the body is at least about 1/4 of the screen height. Auto-zoom was tried, but the body was under ~100 pixels in the original video (too far or low resolution): re-record closer or at 1080p.",
          ),
          legs: T(
            "Di " + pc(sh) + " frame kaki tidak terlihat utuh: pastikan kepala sampai kaki masuk layar.",
            "In " + pc(sh) + " of frames the legs were not fully visible: keep head to feet inside the frame.",
          ),
          pose: T(
            "Di " + pc(sh) + " frame bentuk badan terbaca tidak wajar, sering karena tertutup lawan atau orang lain.",
            "In " +
              pc(sh) +
              " of frames the body shape read as implausible, often because it was blocked by the opponent or someone else.",
          ),
        }[top],
      );
  }
  if (trk && trk.n) {
    if (trk.seen / trk.n < 0.5 && (!dg || !dg.n || dg.ok / dg.n >= 0.6))
      out.push(
        T(
          "Orang ini hanya terlacak di " +
            pc(trk.seen / trk.n) +
            " video: sering tertutup lawan, keluar layar, atau tertukar dengan orang lain. Coba pilih titik video saat posisi keduanya jelas terpisah.",
          "This person was only tracked in " +
            pc(trk.seen / trk.n) +
            " of the video: often hidden by the opponent, out of frame or swapped. Try picking a moment where both are clearly apart.",
        ),
      );
    else if (trk.ok < trk.seen * 0.6)
      out.push(
        T(
          "Badan terbaca terputus-putus (jarang 8 frame berturut-turut), biasanya karena video buram.",
          "The body was read only intermittently (rarely 8 frames in a row), usually because of blur.",
        ),
      );
  }
  if (out.length === 1)
    out.push(
      T(
        "Pastikan seluruh badan terlihat dan kamera diam.",
        "Make sure the whole body is visible and the camera is steady.",
      ),
    );
  return out.join(" ");
}
// Haluskan getaran deteksi: median 3 frame per titik tubuh (membuang lonjakan 1 frame)
function poseSmooth(pts) {
  return pts.map((p, i) => {
    const a = pts[i - 1],
      b = pts[i + 1];
    if (!p || !a || !b || a.length !== p.length || b.length !== p.length) return p;
    const med = (x, y, z) => (x > y ? (y > z ? y : x > z ? z : x) : x > z ? x : y > z ? z : y);
    return p.map((q, k) => ({ x: med(a[k].x, q.x, b[k].x), y: med(a[k].y, q.y, b[k].y), v: q.v }));
  });
}
function poseSmoothFr(fr) {
  const sm = poseSmooth(fr.map((f) => f.p));
  return fr.map((f, i) => ({ t: f.t, p: sm[i] }));
}
// Sudut kamera: dari depan / samping / belakang badan. "auto" = ditebak dari pose:
// bahu tampak sempit = samping; wajah (hidung) tidak terlihat atau bahu kiri-kanan terbalik = belakang.
function viewLbl(v) {
  return (
    {
      depan: T("dari depan", "front"),
      samping: T("dari samping", "side"),
      belakang: T("dari belakang badan", "from behind"),
    }[v] || T("otomatis", "auto")
  );
}
function poseView(pts) {
  let n = 0,
    side = 0,
    rev = 0;
  const nv = [];
  for (const p of pts || []) {
    if (!p || !p[11] || !p[12] || !p[23] || !p[24]) continue;
    if (Math.min(p[11].v, p[12].v, p[23].v, p[24].v) < 0.35) continue;
    const sh = { x: (p[11].x + p[12].x) / 2, y: (p[11].y + p[12].y) / 2 },
      hp = { x: (p[23].x + p[24].x) / 2, y: (p[23].y + p[24].y) / 2 },
      tor = Math.hypot(sh.x - hp.x, sh.y - hp.y);
    if (tor < 8) continue;
    n++;
    const sw = (p[11].x - p[12].x) / tor;
    if (Math.abs(sw) < 0.35) side++;
    else if (sw < 0) rev++;
    if (p[0]) nv.push(Number(p[0].v) || 0);
  }
  if (n < 5) return "depan";
  if (side / n > 0.5) return "samping";
  nv.sort((a, b) => a - b);
  const nose = nv.length ? nv[Math.floor(nv.length / 2)] : 1;
  return nose < 0.5 || (rev / n > 0.7 && nose < 0.8) ? "belakang" : "depan";
}
function poseScore(pts, mode, st, dur, view, ts) {
  pts = poseSmooth(pts);
  const tAt = (i) => (ts && Number.isFinite(ts[i]) ? ts[i] : (dur * i) / Math.max(1, pts.length - 1));
  const vSel = view || (typeof window !== "undefined" && window.__anaView) || "auto",
    vw = vSel !== "auto" ? vSel : poseView(pts),
    back = vw === "belakang";
  const th = back ? 0.35 : 0.5,
    ok = (p, i) => p[i] && p[i].v > th,
    okW = (p, i) => p[i] && p[i].v > (back ? 0.25 : 0.5),
    d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const ang = (a, b, c) => {
    const x1 = a.x - b.x,
      y1 = a.y - b.y,
      x2 = c.x - b.x,
      y2 = c.y - b.y,
      m = Math.hypot(x1, y1) * Math.hypot(x2, y2);
    return m ? (Math.acos(Math.max(-1, Math.min(1, (x1 * x2 + y1 * y2) / m))) * 180) / Math.PI : 180;
  };
  const rows0 = [];
  pts.forEach((p, i) => {
    if (!p || ![11, 12, 23, 24, 25, 26, 27, 28].every((i) => ok(p, i))) return;
    const sh = { x: (p[11].x + p[12].x) / 2, y: (p[11].y + p[12].y) / 2 },
      hp = { x: (p[23].x + p[24].x) / 2, y: (p[23].y + p[24].y) / 2 },
      tor = d2(sh, hp);
    if (tor < 8) return;
    const kL = (p[26].y - p[27].y) / tor > 0.15,
      kR = (p[25].y - p[28].y) / tor > 0.15,
      hL = (hp.y - p[27].y) / tor,
      hR = (hp.y - p[28].y) / tor,
      both = okW(p, 15) && okW(p, 16);
    rows0.push({
      t: tAt(i),
      tor,
      an: [kinPt(p, 27, back), kinPt(p, 28, back)],
      kL,
      kR,
      hL,
      hR,
      knee: (ang(p[23], p[25], p[27]) + ang(p[24], p[26], p[28])) / 2,
      leg: ((p[27].y + p[28].y) / 2 - hp.y) / tor,
      guard: both ? (hp.y - p[15].y) / tor > 0.35 && (hp.y - p[16].y) / tor > 0.35 : null,
    });
  });
  // Gerbang kinematik (lapis 3): pergelangan kaki yang meloncat > KIN.vMax torso/dtk dibuang sebagai loncatan tracking
  const rows = [];
  let lastA = null;
  rows0.forEach((r) => {
    if (lastA) {
      const dt = r.t - lastA.t;
      if (
        dt > 0 &&
        dt <= PG.confGap &&
        [0, 1].some((s) => r.an[s] && lastA.an[s] && d2(r.an[s], lastA.an[s]) / r.tor / dt > KIN.vMax)
      )
        return;
    }
    rows.push(r);
    lastA = r;
  });
  // tendangan baru dihitung bila pergelangan kaki yang menendang (pergelangan > 0.5, lutut > 0.4) berpindah minimal KIN.dispKick x torso
  // dari titik awalnya; getaran di tempat tidak dihitung. Tinggi tendangan hanya diklasifikasi dari tendangan yang lolos gerbang ini.
  const kk = (r) => (r.kL && !!r.an[0]) || (r.kR && !!r.an[1]);
  for (let a = 0; a < rows.length; ) {
    if (!kk(rows[a])) {
      rows[a].kick = false;
      rows[a].kh = null;
      a++;
      continue;
    }
    let b = a;
    while (b + 1 < rows.length && kk(rows[b + 1])) b++;
    const o = rows[a - 1] || rows[a];
    let pass = false;
    [0, 1].forEach((s) => {
      const s0 = o.an[s] || rows[a].an[s];
      if (!s0) return;
      for (let j = a; j <= b; j++) {
        const r = rows[j];
        if ((s ? r.kR : r.kL) && r.an[s] && d2(r.an[s], s0) / r.tor >= KIN.dispKick) pass = true;
      }
    });
    for (let j = a; j <= b; j++) {
      const r = rows[j],
        gL = pass && r.kL && !!r.an[0],
        gR = pass && r.kR && !!r.an[1];
      r.kick = gL || gR;
      r.kh = gL && gR ? Math.max(r.hL, r.hR) : gL ? r.hL : gR ? r.hR : null;
    }
    a = b + 1;
  }
  const valid = rows.length / pts.length;
  if (valid < 0.4)
    throw Object.assign(
      new Error(
        T(
          "Tubuh murid kurang terdeteksi. Pastikan seluruh badan terlihat, kamera diam, dan hanya ada satu murid di layar.",
          "The student's body was poorly detected. Make sure the whole body is visible, the camera is steady, and only one student is on screen.",
        ),
      ),
      { lowValid: valid },
    );
  const q = (arr, f) => {
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.max(0, Math.floor(f * (s.length - 1))))];
  };
  const lvl = (x, cuts) => 1 + cuts.filter((c) => x >= c).length;
  const kicks = (() => {
    let c = 0,
      run = 0;
    rows.forEach((r) => {
      if (r.kick) run++;
      else {
        if (run >= 2) c++;
        run = 0;
      }
    });
    if (run >= 2) c++;
    return c;
  })();
  const kf = rows.filter((r) => r.kick && r.kh !== null).map((r) => r.kh),
    stand = rows.filter((r) => !r.kick).map((r) => r.knee);
  const expect = 0.35 + 0.075 * (Number(st && st.bi) || 0);
  const kmax = kf.length >= 2 ? q(kf, 0.9) : null,
    k25 = stand.length >= 8 ? q(stand, 0.25) : null;
  const kel = kmax !== null ? lvl(kmax - expect, [-0.35, -0.1, 0.15, 0.4]) : null;
  // dari depan/belakang, tekukan lutut kuda-kuda terlihat memendek -> pakai juga turunnya pinggul (tinggi pinggul saat kuda-kuda dibanding saat berdiri)
  // patokan = saat berdiri tegak; kalau sepanjang rekaman tidak pernah berdiri (atau tidak pernah kuda-kuda), ukuran ini dilewati
  const legs = rows.filter((r) => r.leg > 0.3).map((r) => r.leg),
    legMax = legs.length >= 8 && q(legs, 0.95) - q(legs, 0.1) >= 0.08 ? q(legs, 0.95) : null;
  const hipR = legMax ? rows.filter((r) => !r.kick && r.leg > 0.3).map((r) => r.leg / legMax) : [],
    h25 = hipR.length >= 8 ? q(hipR, 0.25) : null;
  const kekKnee = k25 !== null ? 1 + [170, 160, 150, 135].filter((t) => k25 < t).length : null,
    kekHip = h25 !== null ? 1 + [0.985, 0.965, 0.94, 0.9].filter((c) => h25 < c).length : null;
  const kek =
    vw === "samping" ? kekKnee : kekKnee === null ? kekHip : kekHip === null ? kekKnee : Math.max(kekKnee, kekHip);
  let kyo = null,
    gr = null,
    kpm = null;
  if (mode === "kyorugi") {
    const g = rows.filter((r) => r.guard !== null);
    gr = g.length >= 5 ? g.filter((r) => r.guard).length / g.length : null;
    kpm = kicks / (dur / 60);
    const gs = gr !== null ? lvl(gr, [0.2, 0.4, 0.6, 0.8]) : null,
      ks = lvl(kpm, [0.5, 3, 6, 10]);
    kyo = gs !== null ? Math.round((gs + ks) / 2) : ks;
  }
  const hl = (x) =>
    x < 0.2
      ? T("setinggi pinggang atau lebih rendah", "waist height or lower")
      : x < 0.6
        ? T("sekitar perut hingga dada", "about belly to chest")
        : x < 1
          ? T("sekitar dada hingga bahu", "about chest to shoulder")
          : x < 1.25
            ? T("setinggi bahu hingga wajah", "shoulder to face height")
            : T("setinggi kepala", "head height");
  const notes = [];
  notes.push(
    kmax !== null
      ? T("Tendangan tertinggi ", "Highest kick ") +
          hl(kmax) +
          " (" +
          kicks +
          " " +
          T("tendangan terdeteksi", "kicks detected") +
          ")."
      : T("Tidak ada tendangan yang terlihat jelas.", "No clear kick was visible."),
  );
  if (k25 !== null && vw === "samping")
    notes.push(
      T("Sudut lutut saat kuda-kuda/berdiri sekitar ", "Knee angle in stance about ") + Math.round(k25) + "°.",
    );
  else if (h25 !== null)
    notes.push(
      T("Pinggul turun sekitar ", "Hips lowered about ") +
        Math.max(0, Math.round((1 - h25) * 100)) +
        T("% saat kuda-kuda.", "% in stance."),
    );
  else if (k25 !== null)
    notes.push(
      T("Sudut lutut saat kuda-kuda/berdiri sekitar ", "Knee angle in stance about ") +
        Math.round(k25) +
        "° " +
        T(
          "(dari depan/belakang, lutut bisa tampak lebih lurus dari aslinya).",
          "(from the front/behind, knees can look straighter than they are).",
        ),
    );
  if (gr !== null)
    notes.push(T("Posisi guard terjaga ", "Guard held ") + Math.round(gr * 100) + T("% waktu.", "% of the time."));
  if (kpm !== null) notes.push(Math.round(kpm * 10) / 10 + " " + T("tendangan/menit.", "kicks/min."));
  notes.push(
    T("Sudut kamera: ", "Camera angle: ") +
      viewLbl(vw) +
      (vSel === "auto" ? T(" (terdeteksi otomatis)", " (auto-detected)") : "") +
      ".",
  );
  notes.push(
    T(
      "(Estimasi otomatis dari pose tubuh, bukan penilaian resmi.)",
      "(Automatic estimate from body pose, not an official assessment.)",
    ),
  );
  const saran = [];
  if (kel !== null && kel <= 2)
    saran.push(
      T(
        "Perbanyak peregangan pinggul dan latihan tendangan bertahap untuk menambah tinggi tendangan.",
        "More hip stretching and gradual kicking drills to raise kick height.",
      ),
    );
  if (kek !== null && kek <= 2)
    saran.push(
      T(
        "Latihan kuda-kuda lebih rendah dan squat untuk menguatkan kaki.",
        "Practice deeper stances and squats to build leg strength.",
      ),
    );
  if (gr !== null && gr < 0.4)
    saran.push(
      T(
        "Biasakan tangan tetap di posisi guard saat bergerak dan menendang.",
        "Keep hands in guard position when moving and kicking.",
      ),
    );
  return {
    poomsae: null,
    kyorugi: kyo,
    kekuatan: kek,
    kelenturan: kel,
    disiplin: null,
    catatan: notes.join(" "),
    saran,
    data: {
      kicks,
      kh: kmax,
      knee: k25,
      hip: h25 === null ? null : Math.round(h25 * 100) / 100,
      view: vw,
      guard: gr,
      kpm: kpm === null ? null : Math.round(kpm * 10) / 10,
      conf: Math.round(valid * 100),
      saran: [
        kel !== null && kel <= 2 ? "kel" : "",
        kek !== null && kek <= 2 ? "kek" : "",
        gr !== null && gr < 0.4 ? "grd" : "",
      ].filter(Boolean),
    },
    keyakinan: valid >= 0.8 ? "tinggi" : valid >= 0.6 ? "sedang" : "rendah",
  };
}

function anaFrames(file, n) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file),
      v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    const fail = (m) => {
      URL.revokeObjectURL(url);
      reject(new Error(m));
    };
    v.onerror = () => fail(T("Video tidak bisa dibaca di browser ini", "This browser cannot read the video"));
    v.onloadedmetadata = async () => {
      try {
        const dur = v.duration;
        if (!v.videoWidth || !isFinite(dur) || dur <= 0)
          return fail(T("Video tidak bisa dibaca di browser ini", "This browser cannot read the video"));
        if (dur > 300) return fail(T("Video terlalu panjang (maks 5 menit)", "Video too long (max 5 minutes)"));
        const sc = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)),
          w = Math.round(v.videoWidth * sc),
          h = Math.round(v.videoHeight * sc);
        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        const cx = cv.getContext("2d"),
          out = [];
        for (let i = 0; i < n; i++) {
          await new Promise((r) => {
            const to = setTimeout(r, 8000);
            v.onseeked = () => {
              clearTimeout(to);
              r();
            };
            v.currentTime = Math.min(dur - 0.05, (dur * (i + 0.5)) / n);
          });
          cx.drawImage(v, 0, 0, w, h);
          out.push(cv.toDataURL("image/jpeg", 0.72).split(",")[1]);
        }
        URL.revokeObjectURL(url);
        resolve(out);
      } catch (e) {
        fail(e.message);
      }
    };
    v.src = url;
  });
}
V.ana = () => {
  const act = activeS(),
    pool = act.filter((x) => x.foto),
    hidden = act.length - pool.length;
  const st = pool.find((x) => x.id === anaState.stu) || pool[0];
  if (st) anaState.stu = st.id;
  const modes = [
    ["poomsae", "Poomsae"],
    ["kyorugi", "Kyorugi (sparring)"],
    ["umum", T("Latihan umum", "General training")],
  ];
  const res = anaState.res;
  const intro = `<div class="top"><div><h1>${T("Analisa Video", "Video Analysis")}</h1><span class="mu">${T("Unggah video latihan, AI menilai 5 aspek dan hasilnya langsung masuk ke Penilaian & Grafik Keterampilan.", "Upload a training video; AI scores 5 aspects and the result goes straight into Evaluations & the Skill Chart.")} · ${esc(unitLabel())}</span></div></div>`;
  if (!pool.length)
    return (
      need() +
      intro +
      `<div class="sec"><p class="mu">${T("Belum ada murid aktif dengan izin foto/video orang tua. Centang izin di menu Murid.", "No active students with parental photo/video consent yet. Tick the consent in the Students menu.")}</p></div>`
    );
  const form = `<div class="sec"><div class="f"><div><label>${T("Murid", "Student")}</label><select id="anaStu">${pool.map((x) => `<option value="${x.id}" ${x.id === st.id ? "selected" : ""}>${esc(x._n)} (${esc(x.unit)})</option>`).join("")}</select></div><div><label>${T("Jenis video", "Video type")}</label><select id="anaMode">${modes.map((m) => `<option value="${m[0]}" ${anaState.mode === m[0] ? "selected" : ""}>${m[1]}</option>`).join("")}</select></div><div><label>${T("Mesin analisa", "Analysis engine")}</label><select id="anaEngine"><option value="device" ${anaState.engine !== "cloud" ? "selected" : ""}>${T("Di perangkat ini (gratis, paling privat)", "On this device (free, most private)")}</option><option value="cloud" ${anaState.engine === "cloud" ? "selected" : ""}>${T("AI Cloud (cadangan, kirim gambar kecil)", "AI Cloud (backup, sends small frames)")}</option></select></div></div><div style="margin-top:12px"><label>${T("Video latihan (maks 5 menit, tidak diunggah/disimpan)", "Training video (max 5 min, not uploaded/stored)")}</label><input id="anaFile" type="file" accept="video/*">${anaState.file ? `<p class="mu" style="margin:6px 0 0;font-size:13px">🎞️ ${esc(anaState.file.name)}</p>` : ""}</div>${hidden ? `<p class="mu" style="font-size:12.5px;margin:10px 0 0">${hidden} ${T("murid tidak tampil karena belum ada izin foto/video.", "students hidden: no photo/video consent.")}</p>` : ""}<p style="margin-top:14px"><button class="btn" data-a="anaRun" ${anaState.busy ? "disabled" : ""}>${anaState.busy ? "⏳ " + esc(anaState.msg) : "🎥 " + T("Analisa Sekarang", "Analyze Now")}</button></p>${anaState.err ? `<span class="pill warn">${esc(anaState.err)}</span>` : ""}<p class="mu" style="font-size:12.5px;margin:10px 0 0">${anaState.engine === "cloud" ? T("Yang dikirim ke AI hanya beberapa gambar kecil dari video, plus usia dan sabuk. Nama murid tidak dikirim.", "Only a few small still frames plus age and belt are sent to the AI. The student's name is not sent.") : T("Video diproses langsung di perangkat ini dan tidak dikirim ke mana pun. Yang terukur: tinggi tendangan (Kelenturan), kedalaman kuda-kuda (Kekuatan), dan untuk sparring posisi guard serta jumlah tendangan (Kyorugi). Poomsae dan Disiplin tetap diisi pelatih. Tips: kamera diam, seluruh badan terlihat, satu murid, 10–30 detik.", "The video is processed on this device and sent nowhere. Measured: kick height (Flexibility), stance depth (Strength), and for sparring guard position and kick count (Kyorugi). Poomsae and Discipline are still filled in by the coach. Tips: steady camera, full body visible, one student, 10–30 seconds.")}</p></div>`;
  let out = "";
  if (res) {
    out = `<div class="sec"><h2>✓ ${T("Sudah masuk ke Penilaian & Grafik Keterampilan", "Saved to Evaluations & Skill Chart")} <span class="pill">${T("Keyakinan AI", "AI confidence")}: ${esc(res.keyakinan || "-")}</span></h2><div class="kpis" style="margin:12px 0;grid-template-columns:repeat(auto-fit,minmax(95px,1fr))">${SK_EVAL_FIELDS.map((f) => `<div class="kpi"><strong>${res[f.key] || "–"}</strong>${isEN() ? f.en : f.id}</div>`).join("")}</div>${anaState.saved && anaState.saved.an ? fmtEvalNote({ an: anaState.saved.an }) : `<p style="margin:0 0 8px">${esc(res.catatan || "")}</p>`}<div class="note">${T('Hasil ini estimasi otomatis dan dicatat atas nama "Analisa Video AI". Bisa dibatalkan di sini atau dihapus di menu Penilaian.', 'This is an automatic estimate recorded as "Analisa Video AI". You can undo it here or delete it in Evaluations.')}</div><p style="margin-top:12px"><button class="btn ghost dn" data-a="anaUndo">↩️ ${T("Batalkan penilaian ini", "Undo this evaluation")}</button></p></div>`;
  }
  return need() + intro + form + out;
};

// ===== ANALISA VIDEO: pilih orang di video, banyak murid sekaligus, pilih murid lebih cepat =====
Object.assign(anaState, { pickOn: false, prev: null, prevT: 0.25, sel: [], q: "", multi: null, runId: 0 });
const anaRecent = () => {
  try {
    return JSON.parse(localStorage.getItem("ana_recent") || "[]");
  } catch (e) {
    return [];
  }
};
function anaRecentAdd(id) {
  try {
    localStorage.setItem("ana_recent", JSON.stringify([id, ...anaRecent().filter((x) => x !== id)].slice(0, 6)));
  } catch (e) {}
}
const anaPool = () => activeS().filter((x) => x.foto);
function anaOptsHtml(selId) {
  const pool = anaPool(),
    q = String(anaState.q || "")
      .trim()
      .toLowerCase(),
    rec = anaRecent();
  const list = q
    ? pool.filter(
        (x) =>
          String(x._n || x.n || "")
            .toLowerCase()
            .includes(q) || x.id === selId,
      )
    : pool;
  const rs = list.filter((x) => rec.includes(x.id)).sort((a, b) => rec.indexOf(a.id) - rec.indexOf(b.id)),
    others = list.filter((x) => !rec.includes(x.id));
  const o = (x) =>
    `<option value="${esc(x.id)}" ${x.id === selId ? "selected" : ""}>${esc(x._n)} (${esc(x.unit)})</option>`;
  return (
    (rs.length
      ? `<optgroup label="${T("Terakhir dianalisa", "Recently analyzed")}">${rs.map(o).join("")}</optgroup>`
      : "") +
    (others.length ? `<optgroup label="${T("Semua murid", "All students")}">${others.map(o).join("")}</optgroup>` : "")
  );
}
function anaStuHtml(st) {
  const pool = anaPool(),
    chips = anaRecent()
      .map((id) => pool.find((x) => x.id === id))
      .filter(Boolean)
      .slice(0, 5);
  return `<input id="anaFind" type="search" value="${esc(anaState.q)}" placeholder="🔎 ${T("Cari nama murid...", "Search student name...")}" style="margin-bottom:6px"><select id="anaStu">${anaOptsHtml(st ? st.id : "")}</select>${chips.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${chips.map((x) => `<button type="button" class="btn ghost" data-a="anaChip" data-id="${esc(x.id)}" style="padding:4px 10px;font-size:12.5px">${esc(x._n)}</button>`).join("")}</div>` : ""}`;
}
function poseBox(L) {
  const vis = L.filter((p) => (p.visibility === undefined || p.visibility > 0.3) && p.x > -0.1 && p.x < 1.1);
  if (vis.length < 6) return null;
  const xs = vis.map((p) => p.x),
    ys = vis.map((p) => p.y);
  const x0 = Math.max(0, Math.min(...xs)),
    x1 = Math.min(1, Math.max(...xs)),
    y0 = Math.max(0, Math.min(...ys)),
    y1 = Math.min(1, Math.max(...ys));
  const okp = (i) => L[i] && (L[i].visibility === undefined || L[i].visibility > 0.3);
  const hp =
    okp(23) && okp(24)
      ? { x: (L[23].x + L[24].x) / 2, y: (L[23].y + L[24].y) / 2 }
      : { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, cx: hp.x, cy: hp.y };
}
const anaVideoReady = (v, ms) =>
  new Promise((res, rej) => {
    if (v.readyState >= 1) return res();
    const t = setTimeout(
      () =>
        rej(
          new Error(
            T(
              "Video tidak bisa dibuka (terlalu lama). Coba video lain, sebaiknya MP4 (H.264).",
              "Could not open the video (timed out). Try another video, preferably MP4 (H.264).",
            ),
          ),
        ),
      ms || 20000,
    );
    v.onloadedmetadata = () => {
      clearTimeout(t);
      res();
    };
    v.onerror = () => {
      clearTimeout(t);
      rej(new Error(T("Video tidak bisa dibaca (coba format MP4)", "Cannot read the video (try MP4)")));
    };
  });
async function anaPreview(tr) {
  const file = anaState.file;
  if (!file) return;
  const myId = ++anaState.runId;
  const say = (m) => {
    if (myId !== anaState.runId) return;
    anaState.msg = m;
    const el = document.getElementById("anaPickMsg");
    if (el) el.textContent = m;
  };
  anaState.busy = true;
  anaState.err = "";
  anaState.prev = null;
  say(T("Menyiapkan...", "Preparing..."));
  draw();
  let url = "";
  try {
    const lm = await loadPose(say);
    if (myId !== anaState.runId) return;
    say(T("Membaca video...", "Reading the video..."));
    url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.src = url;
    await anaVideoReady(v);
    try {
      await _tmo(v.play(), 3000, "x");
      v.pause();
    } catch (e) {}
    const dur = v.duration;
    if (!isFinite(dur) || dur < 2) throw new Error(T("Video terlalu pendek atau rusak", "Video too short or broken"));
    say(T("Mencari orang di video...", "Finding people in the video..."));
    const sc = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)),
      w = Math.round(v.videoWidth * sc),
      h = Math.round(v.videoHeight * sc);
    await new Promise((res) => {
      const tm = setTimeout(res, 6000);
      v.onseeked = () => {
        clearTimeout(tm);
        res();
      };
      v.currentTime = dur * (0.02 + 0.96 * tr);
    });
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    cv.getContext("2d").drawImage(v, 0, 0, w, h);
    try {
      await _tmo(lm.setOptions({ numPoses: 6 }), 8000, "x");
    } catch (e) {}
    const r = lm.detect(cv);
    if (myId !== anaState.runId) return;
    const people = ((r && r.landmarks) || [])
      .filter((L) => plausible(L, w, h, { view: window.__anaView || "auto" }))
      .map(poseBox)
      .filter(Boolean)
      .sort((a, b) => a.cx - b.cx);
    people.forEach((p, i) => (p.n = i + 1));
    anaState.prev = { url: cv.toDataURL("image/jpeg", 0.72), w, h, people, t: tr };
  } catch (err) {
    if (myId === anaState.runId) anaState.err = err.message || String(err);
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
  if (myId === anaState.runId) {
    anaState.busy = false;
    anaState.msg = "";
    draw();
  }
}
// Pelacakan beberapa orang antar-bagian video (koordinat 0..1). Jarak diukur relatif terhadap tinggi badan.
// Bila seseorang sempat tidak ditemukan, area pencarian diperlebar bertahap (sampai 3x setelah 4 bagian hilang),
// Selalu hanya menerima orang dengan tinggi badan serupa (0.6-1.6x rata-rata tinggi orang itu) agar tidak tertukar dengan orang lain/pelatih.
function anaTrack(dets, people, iSel) {
  const n = dets.length,
    GATE = 0.9;
  const tracks = people.map((p) => ({
    n: p.n,
    st: p.st,
    cx: p.box.cx,
    cy: p.box.cy,
    h: p.box.h,
    href: p.box.h,
    miss: 0,
    pts: new Array(n).fill(null),
  }));
  const init = tracks.map((t) => ({ cx: t.cx, cy: t.cy, h: t.h, href: t.href }));
  const step = (i) => {
    const ds = dets[i] || [],
      pairs = [];
    tracks.forEach((t, ti) =>
      ds.forEach((d, di) => {
        const dist = Math.hypot(d.b.cx - t.cx, d.b.cy - t.cy) / Math.max(t.h, 0.15),
          gate = GATE * (1 + 0.5 * Math.min(t.miss, 4));
        if (dist > gate) return;
        const r = d.b.h / Math.max(t.href, 0.01);
        if (r < 0.6 || r > 1.6) return;
        pairs.push([dist, ti, di]);
      }),
    );
    pairs.sort((a, b) => a[0] - b[0]);
    const ut = new Set(),
      ud = new Set();
    for (const [, ti, di] of pairs) {
      if (ut.has(ti) || ud.has(di)) continue;
      ut.add(ti);
      ud.add(di);
      const t = tracks[ti],
        d = ds[di];
      t.pts[i] = d.pts;
      t.cx = d.b.cx;
      t.cy = d.b.cy;
      t.h = d.b.h;
      t.href = 0.85 * t.href + 0.15 * d.b.h;
      t.miss = 0;
    }
    tracks.forEach((t, ti) => {
      if (!ut.has(ti)) t.miss++;
    });
  };
  for (let i = iSel; i < n; i++) step(i);
  tracks.forEach((t, k) => {
    t.cx = init[k].cx;
    t.cy = init[k].cy;
    t.h = init[k].h;
    t.href = init[k].href;
    t.miss = 0;
  });
  for (let i = iSel - 1; i >= 0; i--) step(i);
  return tracks;
}
async function poseAnalyzeMulti(file, mode, people, tr, progress) {
  progress(T("Memuat model deteksi gerakan (sekali saja)...", "Loading motion model (one time)..."));
  let lm = await loadPose(progress);
  const setN = async () => {
    try {
      await lm.setOptions({ numPoses: Math.min(6, Math.max(3, people.length + 2)) });
    } catch (e) {}
  };
  await setN();
  const url = URL.createObjectURL(file),
    v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  try {
    await new Promise((res, rej) => {
      v.onloadedmetadata = res;
      v.onerror = () =>
        rej(new Error(T("Video tidak bisa dibaca (coba format MP4)", "Cannot read the video (try MP4)")));
    });
    try {
      await v.play();
      v.pause();
    } catch (e) {}
    const dur = v.duration;
    if (!isFinite(dur) || dur < 2) throw new Error(T("Video terlalu pendek atau rusak", "Video too short or broken"));
    const raw = mode === "__raw",
      n = poseN(dur),
      vw = window.__anaView || "auto",
      dg = poseDiag(),
      rawF = [],
      srcL = new WeakMap(),
      ts = Array.from({ length: n }, (_, i) => dur * (0.02 + (0.96 * i) / (n - 1)));
    const sc = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)),
      w = Math.round(v.videoWidth * sc),
      h = Math.round(v.videoHeight * sc);
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext("2d"),
      dets = [];
    for (let i = 0; i < n; i++) {
      await new Promise((res) => {
        const tm = setTimeout(res, 6000);
        v.onseeked = () => {
          clearTimeout(tm);
          res();
        };
        v.currentTime = dur * (0.02 + (0.96 * i) / (n - 1));
      });
      ctx.drawImage(v, 0, 0, w, h);
      let r;
      try {
        r = lm.detect(cv);
      } catch (e) {
        if (_poseCPU) throw e;
        _poseCPU = true;
        _poseLm = null;
        lm = await loadPose();
        await setN();
        r = lm.detect(cv);
      }
      poseDiagAdd(dg, (r && r.landmarks) || [], w, h, { view: vw });
      rawF.push((r && r.landmarks) || []);
      dets.push(
        ((r && r.landmarks) || [])
          .filter((L) => plausible(L, w, h, { view: vw }))
          .map((L) => {
            const b = poseBox(L);
            if (!b) return null;
            const pts = L.map((p) => ({ x: p.x * w, y: p.y * h, v: p.visibility }));
            srcL.set(pts, L);
            return { b, pts };
          })
          .filter(Boolean),
      );
      if (i % 4 === 0) progress(T("Menganalisa gerakan ", "Analyzing motion ") + Math.round((i / n) * 100) + "%");
    }
    // pelacakan: ikuti tiap orang yang diketuk dari titik pilihan ke depan dan ke belakang
    const iSel = Math.max(0, Math.min(n - 1, Math.round(tr * (n - 1))));
    const tracks = anaTrack(dets, people, iSel);
    // tiap orang baru sah setelah 8 frame berturut-turut lolos plausible(); hilang > 1.2 dtk = konfirmasi ulang
    // log teknis per orang: titik yang terlacak; saat tidak terlacak, deteksi mentah terdekat dari posisi terakhirnya (untuk penyetelan)
    tracks.forEach((t) => {
      let last = null;
      t.enc = t.pts.slice(0, 240).map((p, i) => {
        if (p) {
          const L = srcL.get(p),
            b = L && poseBox(L);
          if (b) last = b;
          return poseEnc(L);
        }
        if (!last) return "";
        let best = null,
          bd = 0.9;
        (rawF[i] || []).forEach((L) => {
          const b = poseBox(L);
          if (!b) return;
          const dd = Math.hypot(b.cx - last.cx, b.cy - last.cy) / Math.max(last.h, 0.15);
          if (dd < bd) {
            bd = dd;
            best = L;
          }
        });
        return poseEnc(best);
      });
    });
    const tlog = {
      mode,
      src: "upload",
      multi: true,
      view: vw,
      dur: Math.round(dur * 10) / 10,
      n,
      w,
      h,
      dt: +((dur * 0.96) / (n - 1)).toFixed(4),
      dg,
    };
    tracks.forEach((t) => {
      const seen = t.pts.filter(Boolean).length;
      t.pts = poseConfirmSeq(
        ts.map((tt, i) => ({ t: tt, p: t.pts[i] })),
        true,
      ).map((f) => f.p);
      t.diag = { dg, trk: { n, seen, ok: t.pts.filter(Boolean).length } };
    });
    // dua orang sering sangat berdekatan -> pelacakan bisa tertukar
    let close = 0;
    if (tracks.length > 1) {
      for (let i = 0; i < n; i++) {
        const ps = dets[i];
        if (ps.length < 2) continue;
        let c = false;
        for (let a = 0; a < ps.length && !c; a++)
          for (let b2 = a + 1; b2 < ps.length; b2++) {
            if (
              Math.hypot(ps[a].b.cx - ps[b2].b.cx, ps[a].b.cy - ps[b2].b.cy) / Math.max(ps[a].b.h, ps[b2].b.h, 0.15) <
              0.5
            ) {
              c = true;
              break;
            }
          }
        if (c) close++;
      }
    }
    const swapRisk = close / n > 0.25;
    if (raw) return { tracks, dur, ts, warn: swapRisk, tlog };
    const out = tracks.map((t) => {
      try {
        const result = poseScore(t.pts, mode, t.st, dur, null, ts);
        return { st: t.st, n: t.n, result, warn: swapRisk, _v: result.data && result.data.conf / 100 };
      } catch (e) {
        return {
          st: t.st,
          n: t.n,
          error: e.lowValid !== undefined ? poseDiagMsg(t.diag.dg, e.lowValid, t.diag.trk) : e.message || String(e),
          warn: swapRisk,
          _v: e.lowValid,
          _low: e.lowValid !== undefined,
        };
      }
    });
    techLog("ana", {
      ...tlog,
      subs: out
        .slice(0, 4)
        .map((o, k) => ({
          ok: !o.error,
          err: o.error ? (o._low ? "low" : String(o.error).slice(0, 120)) : "",
          valid: o._v,
          fr: tracks[k].enc,
        })),
    }).then(tlKeep);
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}
const ANA_COL = ["#C8102E", "#1D3FA6", "#1E7B4F", "#B7791F", "#6B2FA6", "#0E8A8A"];
const anaCount = () => anaState.sel.filter((s) => s.sid).length;
function anaPickHtml() {
  if (!anaState.file) return "";
  if (!anaState.pickOn)
    return `<div class="sec"><h2>👥 ${T("Banyak orang di video?", "Several people in the video?")}</h2><p class="mu" style="margin:0 0 10px">${T("Ketuk orang yang ingin dinilai di gambar video, lalu pilih muridnya. Bisa lebih dari satu murid dalam satu video.", "Tap the people you want to score in the video frame, then choose their student. Several students in one video is possible.")}</p><button class="btn ghost" data-a="anaPickOn" ${anaState.busy ? "disabled" : ""}>👥 ${T("Pilih orang di video", "Pick people in the video")}</button></div>`;
  const pv = anaState.prev;
  if (!pv)
    return `<div class="sec"><h2>👥 ${T("Pilih orang di video", "Pick people in the video")}</h2>${anaState.busy ? `<p class="mu" id="anaPickMsg">${esc(anaState.msg || T("Memuat...", "Loading..."))}</p><p><button class="btn ghost" data-a="anaCancel">${T("Batal", "Cancel")}</button></p>` : `${anaState.err ? `<p style="color:var(--rd);margin:0 0 10px">${esc(anaState.err)}</p>` : ""}<p style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-a="anaPickOn">${T("Coba lagi", "Try again")}</button><button class="btn ghost" data-a="anaPickOff">${T("Tutup", "Close")}</button></p>`}</div>`;
  const marks = pv.people
    .map((p) => {
      const sel = anaState.sel.find((s) => s.n === p.n),
        c = ANA_COL[(p.n - 1) % ANA_COL.length];
      return `<button type="button" data-a="anaPickMark" data-i="${p.n}" aria-label="${T("Orang", "Person")} ${p.n}" style="all:unset;cursor:pointer;position:absolute;box-sizing:border-box;left:${(p.x * 100).toFixed(2)}%;top:${(p.y * 100).toFixed(2)}%;width:${(p.w * 100).toFixed(2)}%;height:${(p.h * 100).toFixed(2)}%;border:${sel ? 4 : 2}px ${sel ? "solid" : "dashed"} ${c};background:${sel ? c + "33" : "transparent"};border-radius:8px"><span style="position:absolute;top:-1px;left:-1px;background:${c};color:#fff;font:700 13px/1 Barlow,sans-serif;padding:4px 8px;border-radius:7px 0 7px 0">${sel ? "✓ " : ""}${p.n}</span></button>`;
    })
    .join("");
  const rows = anaState.sel
    .map((s) => {
      const c = ANA_COL[(s.n - 1) % ANA_COL.length];
      return `<div class="row" style="gap:8px;flex-wrap:wrap"><span style="display:flex;align-items:center;gap:8px;flex:1;min-width:220px"><b style="color:${c}">#${s.n}</b>${anaState.mode === "poomsae" && pmState.free ? `<input data-pmname="${s.n}" value="${esc(s.name || "")}" maxlength="40" placeholder="${T("Nama peserta (bebas diisi)", "Participant name (free text)")}" style="flex:1">` : `<select data-anasel="${s.n}" style="flex:1"><option value="">— ${T("pilih murid", "choose student")} —</option>${anaOptsHtml(s.sid || "")}</select>`}</span><button type="button" class="btn ghost dn" data-a="anaPickRm" data-i="${s.n}">✕</button></div>`;
    })
    .join("");
  return `<div class="sec"><h2>👥 ${T("Pilih orang di video", "Pick people in the video")}</h2><p class="mu" style="margin:0 0 8px;font-size:13px">${T("Ketuk kotak orang yang ingin dinilai, lalu pilih muridnya. Orang yang tidak diketuk tidak dianalisa dan tidak disimpan. Pakai kolom cari di atas untuk menyaring nama.", "Tap the box of each person to score, then choose their student. People you don't tap are not analyzed or stored. Use the search box above to filter names.")}</p><div style="position:relative;display:inline-block;max-width:100%;line-height:0"><img src="${pv.url}" alt="" style="max-width:100%;max-height:420px;border-radius:10px;display:block">${marks}</div>${pv.people.length ? "" : `<p class="mu" style="margin-top:8px">${T("Tidak ada orang terdeteksi di titik ini. Geser penggeser di bawah ke bagian saat seluruh badan murid terlihat.", "No one detected at this point. Slide below to a moment where the student's whole body is visible.")}</p>`}<div style="margin:10px 0"><label style="font-size:13px">${T("Titik di video", "Point in video")}: ${Math.round(pv.t * 100)}%</label><input type="range" id="anaT" min="0" max="100" value="${Math.round(pv.t * 100)}" style="width:100%" ${anaState.busy ? "disabled" : ""}></div>${rows || `<p class="mu" style="font-size:13px">${T("Belum ada orang yang diketuk.", "No one selected yet.")}</p>`}${anaState.mode === "kyorugi" && anaState.sel.length > 1 ? `<div class="note" style="margin-top:8px">${T("Saat sparring, dua orang yang sangat berdekatan bisa tertukar dalam pelacakan. Periksa hasilnya.", "In sparring, two people very close together can get swapped in tracking. Please check the results.")}</div>` : ""}<p style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="anaMultiBtn" data-a="anaRunMulti" ${anaState.busy || !anaCount() ? "disabled" : ""}>${anaState.busy ? "⏳ " + esc(anaState.msg) : "🎥 " + T("Analisa ", "Analyze ") + anaCount() + " " + T("murid", "student(s)")}</button><button class="btn ghost" data-a="anaPickOff" ${anaState.busy ? "disabled" : ""}>${T("Kembali ke satu murid", "Back to single student")}</button>${anaState.busy ? `<button class="btn ghost dn" data-a="anaCancel">${T("Batal", "Cancel")}</button>` : ""}</p></div>`;
}
function anaMultiHtml() {
  const mu = anaState.multi;
  if (!mu) return "";
  const nOk = mu.items.filter((i) => i.saved).length;
  const cards = mu.items
    .map(
      (i) =>
        `<div style="border-top:1px solid var(--ln);padding:12px 0"><b>${esc(i.st._n)}</b> <span class="pill">#${i.n}</span>${i.error ? ` <span class="pill warn">${esc(i.error)}</span>` : `<div class="kpis" style="margin:10px 0;grid-template-columns:repeat(auto-fit,minmax(88px,1fr))">${SK_EVAL_FIELDS.map((f) => `<div class="kpi"><strong>${i.result[f.key] || "–"}</strong>${isEN() ? f.en : f.id}</div>`).join("")}</div>${fmtEvalNote({ an: i.an })}`}</div>`,
    )
    .join("");
  return `<div class="sec"><h2>${nOk ? "✓ " : ""}${nOk} ${T("murid masuk ke Penilaian & Grafik Keterampilan", "students saved to Evaluations & Skill Chart")}</h2>${mu.items.some((i) => i.warn) ? `<div class="note">⚠️ ${T("Ada dua orang yang sering sangat berdekatan, jadi pelacakan bisa tertukar. Cek apakah angkanya masuk akal untuk tiap murid.", "Two people were often very close together, so tracking may have swapped them. Check that each student's numbers look right.")}</div>` : ""}${cards}<div class="note">${T('Hasil ini estimasi otomatis dan dicatat atas nama "Analisa Video AI". Bisa dibatalkan di sini atau dihapus di menu Penilaian.', 'This is an automatic estimate recorded as "Analisa Video AI". You can undo it here or delete it in Evaluations.')}</div>${nOk ? `<p style="margin-top:12px"><button class="btn ghost dn" data-a="anaUndoMulti">↩️ ${T("Batalkan semua penilaian ini", "Undo all of these evaluations")}</button></p>` : ""}</div>`;
}
const __anaOrig = V.ana;
V.ana = () => {
  let h = __anaOrig();
  if (ROLE !== "owner") return h;
  const pool = anaPool();
  if (!pool.length) return h;
  const st = pool.find((x) => x.id === anaState.stu) || pool[0];
  h = h.replace(/<select id="anaStu">[\s\S]*?<\/select>/, () => anaStuHtml(st));
  const extra = anaPickHtml() + anaMultiHtml(),
    mark = '<div class="sec"><h2>✓',
    i = h.indexOf(mark);
  return i >= 0 ? h.slice(0, i) + extra + h.slice(i) : h + extra;
};
// ===== ANALISA POOMSAE (standar penilaian World Taekwondo) =====
// Telemetri sudut sendi, tempo, dan keseimbangan diekstrak di perangkat; video tidak diunggah.
const PM_JURUS = [
  "Gibon 1 Jang",
  "Gibon 2 Jang",
  "Gibon 3 Jang",
  "Taegeuk 1 Jang",
  "Taegeuk 2 Jang",
  "Taegeuk 3 Jang",
  "Taegeuk 4 Jang",
  "Taegeuk 5 Jang",
  "Taegeuk 6 Jang",
  "Taegeuk 7 Jang",
  "Taegeuk 8 Jang",
  "Koryo",
  "Keumgang",
  "Taebaek",
  "Pyongwon",
  "Sipjin",
  "Jitae",
  "Chonkwon",
  "Hansu",
  "Ilyeo",
];
// Kihap resmi per jurus (jumlah dan nomor gerakan). Sumber: "Stomps and Shouts" chart, British Taekwondo Poomsae Referee Department
// (BT Poomsae Competition Rules June 2025, bagian 34), mengacu aturan WT. Gibon bukan poomsae WT, jadi tidak ada ketentuan resmi.
const PM_KIHAP = {
  "Taegeuk 1 Jang": { n: 1, at: [18], t: "tinju terakhir" },
  "Taegeuk 2 Jang": { n: 1, at: [18], t: "tinju terakhir" },
  "Taegeuk 3 Jang": { n: 1, at: [20], t: "tinju terakhir" },
  "Taegeuk 4 Jang": { n: 1, at: [20], t: "tinju terakhir" },
  "Taegeuk 5 Jang": { n: 1, at: [20], t: "pukulan dwi-jumeok (back fist)" },
  "Taegeuk 6 Jang": { n: 1, at: [12], t: "tendangan putar ke-2" },
  "Taegeuk 7 Jang": { n: 1, at: [25], t: "tinju samping terakhir" },
  "Taegeuk 8 Jang": { n: 2, at: [3, 19], t: "tendangan ke-2 pada tendangan ganda" },
  "Koryo": { n: 2, at: [11, 30], t: "tusukan busur (arc thrust)" },
  "Keumgang": { n: 2, at: [11, 21], t: "hentakan kaki ke-1 dan ke-3" },
  "Taebaek": { n: 2, at: [8, 22], t: "pukulan" },
  "Pyongwon": { n: 2, at: [9, 17], t: "pukulan dwi-jumeok pertama tiap set" },
  "Sipjin": { n: 3, at: [5, 10, 23], t: "pukulan samping dan back fist" },
  "Jitae": { n: 2, at: [], t: "hammer punch ke telapak tangan dan pukulan (nomor gerakan tidak tercantum)" },
  "Chonkwon": { n: 1, at: [8], t: "tendangan samping" },
  "Hansu": { n: 2, at: [16, 25], t: "back fist" },
  "Ilyeo": { n: 2, at: [6, 13], t: "pyonsonkkeut kiri dan kanan" },
};
const pmKihapInfo = (j) => {
  const k = PM_KIHAP[j];
  return k ? k.n + "× " + (k.at.length ? "pada gerakan " + k.at.join(" & ") + " " : "") + "(" + k.t + ")" : "";
};
const PM_DUR = [5, 8];
const pmState = {
  fname: "",
  free: false,
  saved: null,
  saveErr: "",
  multi: null,
  jurus: "Taegeuk 1 Jang",
  kat: "",
  ctx: "UKT",
  slow: "",
  busy: false,
  msg: "",
  err: "",
  tel: null,
  rep: null,
  ai: "",
  aiBusy: false,
  aiErr: "",
};
const pmPrompt = (jurus, kat, tel, konteks) => `PERAN & KONTEKS:
Anda adalah Wasit Internasional World Taekwondo (WT) dan Pelatih Kepala Poomsae Kukkiwon. Anda akan menerima data telemetri biomekanik dalam format JSON yang diekstrak secara lokal dari video penampilan Poomsae (tanpa lampiran video).

DATA JURUS:
- Nama Jurus: ${jurus}
- Kategori / Sabuk: ${kat || "-"}
- Konteks: ${konteks || "UKT"}

TUGAS ANDA:
1. Analisa seluruh log (jenis, tingkat, potongan, timestamp), ringkasan, dan parameter pada data JSON di bawah.
2. Nilai menurut aturan World Taekwondo (Poomsae Competition Rules and Interpretation, Pasal 16):
   - Accuracy (basis 4.00): -0.1 untuk setiap kesalahan kecil pada gerakan (kuda-kuda atau gerakan tangan menyimpang dari pedoman penilaian); -0.3 untuk setiap kesalahan besar (gerakan salah atau tidak ada di pedoman, Kihap tidak dibuat atau salah momen, berhenti sementara 3 detik atau lebih, pandangan tidak mengikuti arah gerakan, kaki yang terangkat menyentuh lantai pada Hakdari-seogi, Jireugi tanpa tenaga dan suara, napas terlalu keras); -0.6 jika poomsae diulang dari awal.
   - Presentation (basis 6.00): TIDAK dipotong per kesalahan, dinilai dari keseluruhan penampilan: Speed & Power (0-2.00), Rhythm & Tempo (0-2.00; kontrol kekuatan, kecepatan, dan ritme; kecepatan, tenaga, dan ritme yang seragam dari awal sampai akhir dikurangi), Expression of Energy (0-2.00; ukuran gerakan, konsentrasi, pandangan, Kihap, sikap, percaya diri).
3. Buat tabel Log Kesalahan per Timestamp berisi: Timestamp, Urutan Gerakan, Kesalahan (sebutkan angka dari data), dan Potongan Poin.
4. Susun 3 Program Drill Korektif paling prioritas (Nama Drill, Target Otot/Sendi, Langkah Eksekusi, dan Set/Repetisi) untuk memperbaiki kesalahan terbesar pada data tersebut.

PARAMETER TAMBAHAN (OPSIONAL DI JSON):
- head_yaw_aligned: Boolean, apakah arah hadap wajah/pandangan mata (gaze) mengarah tepat ke sasaran sebelum gerakan dikunci.
- kihap_detected: Boolean, apakah Kihap terbaca sesuai jumlah wajib jurus tersebut.
- is_slow_motion: Boolean; true jika ada gerakan lambat yang disengaja (misal Taegeuk 6-8 atau poomsae sabuk hitam), maka deteksi berhenti 3 detik dinonaktifkan.

ATURAN GUARDRAIL:
1. Null-Safe (Anti-Halusinasi): Jika ada parameter yang bernilai null atau tidak tercantum di JSON, ABAIKAN parameter tersebut. Jangan mengarang angka atau memberi potongan poin.
2. Potongan resmi hanya berasal dari entri log bertingkat "major" atau "minor" yang potongannya bukan 0 (Kihap dan berhenti sementara). Entri bertingkat "observasi" (potongan 0) adalah catatan biomekanik perkiraan: WT tidak menetapkan angka sudut atau jarak, jadi jangan beri potongan dan jangan sebut itu kesalahan resmi; jadikan saran perbaikan. Kesalahan kuda-kuda dan gerakan tangan menurut pedoman resmi tidak bisa dinilai dari data ini karena nama dan urutan gerakan tidak tersedia.
3. Durasi: jangan memberi potongan karena durasi klip. Angka 5-8 detik pada tabel referee hanya untuk gerakan lambat tertentu per gerakan, bukan seluruh klip.
4. Penilaian Gaze & Kihap: gunakan head_yaw_aligned dan kihap_detected (jika tersedia) sebagai dasar utama menilai Expression of Energy (0.00 - 2.00).
5. Jangkar angka Presentation (kalibrasi pelatih, bukan aturan WT; wajib dipatuhi agar skor realistis):
   - Jika Konteks = UKT: rentang normal total Presentation adalah 4.20 - 5.10 (tiap sub-kriteria di kisaran 1.40 - 1.70).
   - Jika Konteks = Simulasi Kejuaraan: gunakan standar ketat di kisaran 3.60 - 4.70. Skor total Presentation di atas 4.80 HANYA boleh diberikan jika peak_velocity konsisten tinggi hingga step terakhir, hip_wobble hampir nol, dan head_yaw_aligned selalu true.
6. Kihap (aturan WT): Kihap tidak dibuat atau salah momen adalah kesalahan besar (-0.3) pada Accuracy dan ikut menentukan Expression of Energy. Pakai kihap_wajib_jumlah dan kihap_wajib_gerakan dari JSON; jangan mengarang jumlah atau titik Kihap sendiri.

DATA TELEMETRI JSON LOKAL:
${JSON.stringify(tel)}`;
const pmDrills = {
  stance: {
    n: "Hold Kuda-kuda Rendah (Ap Kubi / Dwit Kubi)",
    t: "Quadriceps, glute, pinggul",
    s: [
      "Ambil kuda-kuda target, turunkan pinggul sampai lutut depan ±110–125°.",
      "Tahan 20–30 detik, berat badan 60/40 (depan/belakang), punggung tegak.",
      "Ganti sisi, ulangi dengan cermin atau rekam video untuk cek sudut lutut.",
    ],
    r: "3 set × 20–30 detik per sisi",
  },
  lean: {
    n: "Postur Tegak dengan Tongkat",
    t: "Core, erector spinae, glute",
    s: [
      "Letakkan tongkat di punggung (kepala, tulang belikat, bokong menempel).",
      "Lakukan Taegeuk perlahan dengan kuda-kuda target tanpa tongkat lepas dari tiga titik itu.",
      "Pandangan lurus ke depan, bahu rileks, dada terbuka.",
    ],
    r: "3 set × 1 jurus lambat",
  },
  sway: {
    n: "Balance Hold Satu Kaki + Transisi Lambat",
    t: "Otot stabilizer pergelangan kaki, glute medius, core",
    s: [
      "Berdiri satu kaki, lutut lain terangkat setinggi pinggang, tahan 10 detik.",
      "Dari posisi itu turun ke kuda-kuda target tanpa langkah tambahan atau goyang.",
      "Latih transisi jurus dalam 3 hitungan, berhenti 1 detik di setiap kuda-kuda.",
    ],
    r: "3 set × 8 pengulangan per sisi",
  },
  asym: {
    n: "Cermin Simetri Lutut",
    t: "Adduktor, glute medius, lutut",
    s: [
      "Berdiri di depan cermin/kamera dari depan dalam kuda-kuda lebar.",
      "Pastikan kedua lutut searah dengan ujung kaki dan bertekuk sama.",
      "Tahan 15 detik, koreksi, ulangi.",
    ],
    r: "3 set × 15 detik",
  },
  tempo: {
    n: "Latihan Metronom Poomsae",
    t: "Koordinasi, ritme pernapasan",
    s: [
      "Pasang metronom, satu gerakan = satu ketukan (60–70 bpm).",
      "Berhenti tegas di akhir setiap teknik 0,3 detik, lalu lanjut tanpa ragu.",
      "Naikkan tempo bertahap sampai total jurus masuk standar durasi.",
    ],
    r: "4 set × 1 jurus penuh",
  },
  speed: {
    n: "Snap Teknik + Hoshinsul Ringan",
    t: "Bahu, tricep, pinggul (rotasi), betis",
    s: [
      "Latih satu teknik (mis. momtong makki) dengan fokus mulai pelan, ledakan di ujung gerakan.",
      "Gunakan karet resistensi ringan 10 repetisi, lalu tanpa karet 10 repetisi secepat mungkin.",
      "Gabungkan ke 3 gerakan berurutan dengan kontras lambat-cepat.",
    ],
    r: "4 set × 10 repetisi per teknik",
  },
  freeze: {
    n: "Hafalan Urutan Tanpa Jeda",
    t: "Memori gerak, konsentrasi",
    s: [
      "Pecah jurus jadi 3–4 bagian dan hafalkan satu per satu sambil menyebut nama tekniknya.",
      "Latih tiap bagian berulang sampai lancar, lalu sambung dua bagian tanpa berhenti.",
      "Jalankan jurus penuh tanpa jeda lebih dari 2 detik; bila lupa, lanjutkan dari bagian berikutnya, jangan berhenti (jeda 3 detik atau lebih dipotong 0.3).",
    ],
    r: "5 percobaan × 1 jurus penuh",
  },
  kihap: {
    n: "Latihan Kihap Tepat Momen",
    t: "Diafragma, otot perut (core), pernapasan",
    s: [
      "Hafalkan gerakan tempat Kihap (lihat info resmi jurus) dan tandai di video latihan.",
      "Latih Kihap dari perut (diafragma), pendek dan tegas, tepat saat teknik mencapai titik akhir (bersamaan dengan hentakan/pukulan).",
      "Rekam dengan suara dan cek: jumlah Kihap sesuai aturan dan selaras dengan puncak gerakan.",
    ],
    r: "5 set × 1 jurus penuh, fokus Kihap",
  },
  dur: {
    n: "Pacing Durasi Jurus",
    t: "Kontrol tempo, kondisi aerobik",
    s: [
      "Rekam satu segmen jurus dan ukur durasinya.",
      "Targetkan " + PM_DUR[0] + "–" + PM_DUR[1] + " detik; sesuaikan jeda antar gerakan, bukan kecepatan teknik.",
      "Ulangi sampai tiga percobaan berturut-turut masuk target.",
    ],
    r: "5 percobaan × 1 segmen",
  },
};
// Deteksi Kihap dari audio video: ledakan suara pendek (0.08–0.7 dtk) jauh di atas kebisingan latar
function pmDetectBursts(d, sr) {
  const win = Math.max(1, Math.round(sr * 0.02)),
    n = Math.floor(d.length / win),
    env = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let a = 0;
    for (let j = i * win; j < (i + 1) * win; j++) a += d[j] * d[j];
    env[i] = Math.sqrt(a / win);
  }
  if (n < 10) return null;
  const s = [...env].sort((a, b) => a - b),
    med = s[Math.floor(n * 0.5)],
    p99 = s[Math.floor(n * 0.99)];
  if (p99 < 0.0025) return { silent: true, bursts: [] };
  const thr = Math.max(med * 5, p99 * 0.35, 0.006),
    gap = 3,
    bursts = [];
  let i = 0;
  while (i < n) {
    if (env[i] < thr) {
      i++;
      continue;
    }
    let j = i,
      last = i;
    while (j + 1 < n && j - last <= gap) {
      j++;
      if (env[j] >= thr) last = j;
    }
    const dur = (last - i + 1) * 0.02;
    let pk = 0;
    for (let k = i; k <= last; k++) pk = Math.max(pk, env[k]);
    if (dur >= 0.06 && dur <= 0.8)
      bursts.push({
        t: Math.round(i * 0.02 * 100) / 100,
        dur: Math.round(dur * 100) / 100,
        peak: Math.round(pk * 1000) / 1000,
      });
    i = last + 1;
  }
  return { silent: false, bursts };
}
async function pmAudio(file) {
  try {
    if (!file || file.size > 200e6) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC(),
      ab = await file.arrayBuffer();
    const buf = await new Promise((res, rej) => {
      const r = ctx.decodeAudioData(ab, res, rej);
      if (r && r.then) r.then(res, rej);
    });
    try {
      ctx.close && ctx.close();
    } catch (e) {}
    let d = buf.getChannelData(0);
    if (buf.numberOfChannels > 1) {
      const e2 = buf.getChannelData(1),
        m = new Float32Array(d.length);
      for (let i = 0; i < m.length; i++) m[i] = (d[i] + e2[i]) / 2;
      d = m;
    }
    try {
      // saring pita suara manusia (300–3500 Hz) supaya dentuman/musik bass tidak dikira Kihap
      const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (OC) {
        const oc = new OC(1, d.length, buf.sampleRate),
          b2 = oc.createBuffer(1, d.length, buf.sampleRate);
        b2.copyToChannel(d, 0);
        const src = oc.createBufferSource();
        src.buffer = b2;
        const hp = oc.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 300;
        const lp = oc.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 3500;
        src.connect(hp);
        hp.connect(lp);
        lp.connect(oc.destination);
        src.start();
        const r = await oc.startRendering();
        d = r.getChannelData(0);
      }
    } catch (e) {}
    return pmDetectBursts(d, buf.sampleRate);
  } catch (e) {
    return null;
  }
}
async function pmExtract(file, progress) {
  progress(T("Memuat model deteksi gerakan (sekali saja)...", "Loading motion model (one time)..."));
  let lm = await loadPose(progress);
  try {
    await lm.setOptions({ numPoses: 1 });
  } catch (e) {}
  const url = URL.createObjectURL(file),
    v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  try {
    await new Promise((res, rej) => {
      v.onloadedmetadata = res;
      v.onerror = () =>
        rej(new Error(T("Video tidak bisa dibaca (coba format MP4)", "Cannot read the video (try MP4)")));
    });
    try {
      await v.play();
      v.pause();
    } catch (e) {}
    const dur = v.duration;
    if (!isFinite(dur) || dur < 2) throw new Error(T("Video terlalu pendek atau rusak", "Video too short or broken"));
    const n = poseN(dur);
    const sc = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)),
      w = Math.round(v.videoWidth * sc),
      h = Math.round(v.videoHeight * sc);
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext("2d"),
      fr = [],
      vw = window.__anaView || "auto",
      dg = poseDiag(),
      zs = { n },
      encs = [];
    for (let i = 0; i < n; i++) {
      const t = dur * (0.01 + (0.98 * i) / (n - 1));
      await new Promise((res) => {
        const tm = setTimeout(res, 6000);
        v.onseeked = () => {
          clearTimeout(tm);
          res();
        };
        v.currentTime = t;
      });
      ctx.drawImage(v, 0, 0, w, h);
      let r;
      try {
        r = lm.detect(cv);
      } catch (e) {
        if (_poseCPU) throw e;
        _poseCPU = true;
        _poseLm = null;
        lm = await loadPose();
        r = lm.detect(cv);
      }
      const { L, ok: okF } = poseReadFrame(r, w, h, vw, lm, v, zs, dg);
      encs.push(poseEnc(L));
      fr.push({
        t,
        p: okF ? L.map((q) => ({ x: q.x * w, y: q.y * h, v: q.visibility })) : null,
      });
      if (i % 5 === 0) progress(T("Mengukur gerakan ", "Measuring motion ") + Math.round((i / n) * 100) + "%");
    }
    const frc = poseConfirmSeq(fr, true);
    anaState.who = { url: await poseWho(v, w, h, frc), file };
    return {
      fr: frc,
      dur,
      dg,
      tlog: {
        mode: "poomsae",
        src: "upload",
        multi: false,
        view: vw,
        dur: Math.round(dur * 10) / 10,
        n,
        w,
        h,
        dt: +((dur * 0.98) / (n - 1)).toFixed(4),
        dg,
        enc: encs.slice(0, 240),
      },
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
function pmTelemetry(fr, dur, opt) {
  fr = poseSmoothFr(fr);
  opt = opt || {};
  const slow = opt.slow === true || opt.slow === false ? opt.slow : null,
    ctx = opt.ctx === "Simulasi Kejuaraan" ? "Simulasi Kejuaraan" : "UKT";
  const vw = opt.view && opt.view !== "auto" ? opt.view : poseView(fr.map((f) => f.p)),
    noYaw = vw === "belakang" || opt.view === "samping";
  const ok = (p, i) => p[i] && p[i].v > 0.5,
    d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const ang = (a, b, c) => {
    const x1 = a.x - b.x,
      y1 = a.y - b.y,
      x2 = c.x - b.x,
      y2 = c.y - b.y,
      m = Math.hypot(x1, y1) * Math.hypot(x2, y2);
    return m ? (Math.acos(Math.max(-1, Math.min(1, (x1 * x2 + y1 * y2) / m))) * 180) / Math.PI : 180;
  };
  const q = (arr, f) => {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.max(0, Math.floor(f * (s.length - 1))))];
  };
  const rows = [];
  fr.forEach((f) => {
    const p = f.p;
    if (!p || ![11, 12, 23, 24, 25, 26, 27, 28].every((i) => ok(p, i))) return;
    const sh = { x: (p[11].x + p[12].x) / 2, y: (p[11].y + p[12].y) / 2 },
      hp = { x: (p[23].x + p[24].x) / 2, y: (p[23].y + p[24].y) / 2 },
      tor = d2(sh, hp);
    if (tor < 8) return;
    const yaw =
      !noYaw && ok(p, 0) && ok(p, 7) && ok(p, 8) && Math.abs(p[7].x - p[8].x) > 4
        ? (p[0].x - (p[7].x + p[8].x) / 2) / Math.abs(p[7].x - p[8].x)
        : null;
    rows.push({
      t: f.t,
      tor,
      hp,
      sh,
      yaw,
      kL: ang(p[23], p[25], p[27]),
      kR: ang(p[24], p[26], p[28]),
      lean: (Math.atan2(Math.abs(sh.x - hp.x), Math.max(1, hp.y - sh.y)) * 180) / Math.PI,
      ex: [15, 16, 27, 28].map((i) => (ok(p, i) ? { x: p[i].x, y: p[i].y } : null)),
      mx: [15, 16, 27, 28].map((i) => {
        const a = kinPt(p, i, false);
        return a ? { x: a.x, y: a.y } : null;
      }),
    });
  });
  const valid = rows.length / fr.length;
  if (valid < 0.4)
    throw Object.assign(
      new Error(
        opt.diag
          ? poseDiagMsg(opt.diag.dg, valid, opt.diag.trk)
          : T(
              "Tubuh murid kurang terdeteksi. Pastikan seluruh badan terlihat, kamera diam, dan hanya ada satu murid di layar.",
              "The student's body was poorly detected. Make sure the whole body is visible, the camera is steady, and only one student is on screen.",
            ),
      ),
      { lowValid: valid },
    );
  const tor0 = q(
    rows.map((r) => r.tor),
    0.5,
  );
  // kecepatan ekstremitas (panjang torso per detik)
  // gerbang kinematik: pergelangan > 0.5 & siku/lutut > 0.4; kecepatan > KIN.vMax torso/dtk = loncatan tracking, titiknya dibuang
  rows.forEach((r, i) => {
    let m = 0;
    if (i > 0) {
      const a = rows[i - 1],
        dt = r.t - a.t;
      if (dt > 0)
        r.mx.forEach((e, k) => {
          const o = a.mx[k];
          if (!e || !o) return;
          const s = Math.hypot(e.x - o.x, e.y - o.y) / tor0 / dt;
          if (s > KIN.vMax) r.mx[k] = null;
          else m = Math.max(m, s);
        });
    }
    r.sp = m;
  });
  rows.forEach((r, i) => {
    const a = rows[i - 1] || r,
      b = rows[i + 1] || r;
    r.ms = (a.sp + r.sp + b.sp) / 3;
  });
  const p90 = q(
      rows.map((r) => r.ms),
      0.9,
    ),
    thr = Math.max(0.8, 0.35 * p90),
    still = 0.5 * thr;
  const pk0 = [];
  rows.forEach((r, i) => {
    if (r.ms < thr) return;
    const a = rows[i - 1],
      b = rows[i + 1];
    if ((!a || r.ms >= a.ms) && (!b || r.ms >= b.ms)) {
      const last = pk0[pk0.length - 1];
      if (last && r.t - last.t < 0.4) {
        if (r.ms > last.ms) {
          last.t = r.t;
          last.ms = r.ms;
          last.i = i;
        }
      } else pk0.push({ t: r.t, ms: r.ms, i });
    }
  });
  // gerakan baru dihitung bila salah satu titik ujung berpindah minimal KIN.dispMove x torso dari titik awal gerakan (getaran di tempat tidak dihitung)
  const peaks = pk0.filter((pk) => {
    let s = pk.i,
      e = pk.i;
    while (s > 0 && rows[s].ms >= still) s--;
    while (e < rows.length - 1 && rows[e].ms >= still) e++;
    for (let k = 0; k < 4; k++) {
      let o = null;
      for (let j = s; j <= pk.i && !o; j++) o = rows[j].mx[k];
      if (!o) continue;
      for (let j = s; j <= e; j++) {
        const c = rows[j].mx[k];
        if (c && Math.hypot(c.x - o.x, c.y - o.y) / tor0 >= KIN.dispMove) return true;
      }
    }
    return false;
  });
  const moveAt = (t) => 1 + peaks.filter((p) => p.t < t - 0.05).length;
  const evs = [],
    add = (t, type, sev, detail, ded, val) =>
      evs.push({
        t: Math.round(t * 10) / 10,
        gerakan: moveAt(t),
        jenis: type,
        tingkat: sev,
        detail,
        potongan: ded,
        nilai: val,
      });
  // stabilitas per jendela diam
  let i = 0;
  const yawFlags = [];
  while (i < rows.length) {
    if (rows[i].ms >= still) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < rows.length && rows[j + 1].ms < still) j++;
    const seg = rows.slice(i, j + 1);
    if (seg.length >= 3 && seg[seg.length - 1].t - seg[0].t >= 0.35) {
      const mid = seg[Math.floor(seg.length / 2)],
        kmin = Math.min(mid.kL, mid.kR),
        kmax = Math.max(mid.kL, mid.kR);
      const lean = q(
          seg.map((r) => r.lean),
          0.5,
        ),
        ys0 = seg.map((r) => r.yaw).filter((y) => y !== null);
      if (ys0.length >= 2) yawFlags.push(Math.abs(q(ys0, 0.5)) < 0.3);
      const xs = seg.map((r) => r.hp.x / tor0),
        ys = seg.map((r) => r.hp.y / tor0),
        sway = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      if (kmin < 150 && kmin >= 125)
        add(
          mid.t,
          "stance",
          "minor",
          `Kuda-kuda kurang rendah: sudut lutut ${Math.round(kmin)}° (target ≤125°)`,
          -0.1,
          Math.round(kmin),
        );
      if (kmin < 150 && kmax - kmin >= 25)
        add(
          mid.t,
          "asym",
          "minor",
          `Lutut tidak simetris: selisih ${Math.round(kmax - kmin)}° (kiri ${Math.round(mid.kL)}°, kanan ${Math.round(mid.kR)}°)`,
          -0.1,
          Math.round(kmax - kmin),
        );
      if (lean > 18)
        add(
          mid.t,
          "lean",
          "major",
          `Badan miring ${Math.round(lean)}° dari vertikal saat kuda-kuda (batas 10°)`,
          -0.3,
          Math.round(lean),
        );
      else if (lean > 10)
        add(
          mid.t,
          "lean",
          "minor",
          `Badan miring ${Math.round(lean)}° dari vertikal (batas 10°)`,
          -0.1,
          Math.round(lean),
        );
      if (sway > 0.3)
        add(
          mid.t,
          "sway",
          "major",
          `Keseimbangan goyang berat: pinggul bergeser ${sway.toFixed(2)}× panjang torso saat diam (batas 0.30)`,
          -0.3,
          Math.round(sway * 100) / 100,
        );
      else if (sway > 0.15)
        add(
          mid.t,
          "sway",
          "minor",
          `Goyang ringan: pinggul bergeser ${sway.toFixed(2)}× panjang torso (batas 0.15)`,
          -0.1,
          Math.round(sway * 100) / 100,
        );
      const span = seg[seg.length - 1].t - seg[0].t; // aturan WT: berhenti sementara 3 detik atau lebih = kesalahan besar (-0.3). Hanya dinilai jika diketahui TIDAK ada gerakan lambat disengaja.
      if (
        slow === false &&
        span >= 3 &&
        seg.length >= span * 4 &&
        seg[0].t > dur * 0.06 &&
        seg[seg.length - 1].t < dur * 0.94
      )
        add(
          mid.t,
          "freeze",
          "major",
          `Berhenti sementara ${span.toFixed(1)} dtk di tengah penampilan (aturan WT: 3 dtk atau lebih = kesalahan besar)`,
          -0.3,
          Math.round(span * 10) / 10,
        );
    }
    i = j + 1;
  }
  // tempo
  const gaps = [];
  for (let k = 1; k < peaks.length; k++) gaps.push(peaks[k].t - peaks[k - 1].t);
  const mg = q(gaps, 0.5);
  for (let k = 1; k < peaks.length; k++) {
    const g = gaps[k - 1];
    if (mg && g > 1.6 * mg && g > 1.2)
      add(
        peaks[k].t,
        "tempo",
        "minor",
        `Jeda terlalu lama ${g.toFixed(1)} dtk (median ${mg.toFixed(1)} dtk)`,
        -0.1,
        Math.round(g * 10) / 10,
      );
    else if (mg && g < 0.5 * mg && g < 0.45)
      add(
        peaks[k].t,
        "tempo",
        "minor",
        `Gerakan terburu-buru: jeda ${g.toFixed(1)} dtk (median ${mg.toFixed(1)} dtk)`,
        -0.1,
        Math.round(g * 10) / 10,
      );
  }
  // rapikan: maks 1 temuan per jenis per 1 detik, urut waktu
  evs.forEach((e) => {
    if (e.jenis !== "freeze") {
      e.tingkat = "observasi";
      e.potongan = 0;
    }
  }); // WT tidak menetapkan angka sudut/jarak: hanya catatan, tanpa potongan
  evs.sort((a, b) => a.t - b.t);
  const log = [];
  evs.forEach((e) => {
    const o = log.find((x) => x.jenis === e.jenis && Math.abs(x.t - e.t) < 1);
    if (!o) log.push(e);
    else if (e.potongan < o.potongan) Object.assign(o, e);
  });
  const kneeMin = Math.round(
      q(
        rows.map((r) => Math.min(r.kL, r.kR)),
        0.1,
      ),
    ),
    leanMed =
      Math.round(
        q(
          rows.map((r) => r.lean),
          0.5,
        ) * 10,
      ) / 10;
  const stillRows = rows.filter((r) => r.ms < still),
    pv = q(
      rows.map((r) => r.ms),
      0.95,
    ),
    cv =
      gaps.length >= 2
        ? (() => {
            const m = gaps.reduce((a, b) => a + b, 0) / gaps.length;
            return Math.sqrt(gaps.reduce((a, b) => a + (b - m) ** 2, 0) / gaps.length) / m;
          })()
        : null;
  const cl = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const r2 = (x) => Math.round(x * 100) / 100;
  const swayN = log.filter((e) => e.jenis === "sway").length;
  const stab =
    1 -
    cl(
      q(
        stillRows.map((r) => r.lean),
        0.5,
      ) / 20,
      0,
      1,
    ) *
      0.5 -
    cl(swayN / 4, 0, 1) * 0.5;
  const contrast = cl(
    (pv -
      q(
        rows.map((r) => r.ms),
        0.3,
      )) /
      Math.max(1, pv),
    0,
    1,
  );
  const aud = opt.audio && !opt.audio.silent && Array.isArray(opt.audio.bursts) ? opt.audio.bursts : null;
  const req = Number.isFinite(opt.kihapReq) && opt.kihapReq > 0 ? Math.round(opt.kihapReq) : null;
  const synced = aud ? aud.filter((b) => peaks.some((p) => Math.abs(p.t - b.t) <= 0.4)).length : null;
  const man = opt.kihapManual === "1" ? true : opt.kihapManual === "0" ? false : null;
  let kihapOk = aud && req !== null ? aud.length >= req && synced >= req : null;
  let kq = aud && req !== null ? Math.min(1, synced / req) : null;
  if (man !== null) {
    kihapOk = man;
    kq = man ? 1 : 0;
  }
  if (req !== null && kihapOk === false) {
    // aturan WT: Kihap tidak dibuat / salah momen = kesalahan mayor (-0.3) di Accuracy
    const miss = man === false ? req : Math.max(1, req - Math.min(synced || 0, req));
    log.push({
      t: Math.round(dur * 10) / 10,
      gerakan: moveAt(dur),
      jenis: "kihap",
      tingkat: "major",
      detail:
        "Kihap kurang/salah momen: " +
        (man === false ? "tidak ada" : "selaras " + (synced || 0) + " dari " + req + " wajib") +
        (opt.kihapAt && opt.kihapAt.length ? " (resmi: gerakan " + opt.kihapAt.join(" & ") + ")" : ""),
      potongan: -0.3 * miss,
      nilai: miss,
    });
  }
  const accuracy = r2(Math.max(0, 4 + log.reduce((s, e) => s + e.potongan, 0)));
  // Rhythm & Tempo (WT): perubahan kecepatan/tenaga + ritme teratur; seragam dari awal sampai akhir dikurangi
  const mvv = rows.filter((r) => r.ms >= thr).map((r) => r.ms),
    mvm = mvv.length ? mvv.reduce((a, b) => a + b, 0) / mvv.length : 0;
  const varQ =
    mvv.length >= 4 && mvm > 0
      ? cl(Math.sqrt(mvv.reduce((a, b) => a + (b - mvm) ** 2, 0) / mvv.length) / mvm / 0.6, 0, 1)
      : 0.5;
  const regQ = cv === null ? 0.5 : 1 - cl(cv / 0.8, 0, 1);
  const tq = 0.5 * varQ + 0.5 * regQ;
  // ukuran gerakan (Expression of Energy): jangkauan pergelangan tangan relatif panjang torso
  const wd = [];
  rows.forEach((r) =>
    [0, 1].forEach((k) => {
      const e = r.ex[k];
      if (e) wd.push(Math.hypot(e.x - r.hp.x, e.y - r.hp.y) / tor0);
    }),
  );
  const sizeQ = wd.length ? cl(q(wd, 0.9) / 1.0, 0, 1) : 0.5;
  const headOk = yawFlags.length >= 2 ? yawFlags.filter(Boolean).length / yawFlags.length : null;
  // Expression of Energy (WT): pandangan + Kihap (jika terbaca) jadi dasar utama, ditambah ukuran gerakan, konsentrasi/kestabilan, dan kontras tenaga
  const posture = (stab + contrast + sizeQ) / 3,
    comps = [headOk, kq].filter((x) => x !== null),
    eq = comps.length ? 0.7 * (comps.reduce((a, b) => a + b, 0) / comps.length) + 0.3 * posture : posture;
  const sq = cl(pv / 5, 0, 1);
  const wob = (() => {
    const xs = stillRows.map((r) => r.hp.x / tor0);
    return xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
  })();
  const lastPk = peaks.slice(-3).map((p) => p.ms),
    medPk = q(
      peaks.map((p) => p.ms),
      0.5,
    );
  const velConsistent = peaks.length >= 4 && Math.min(...lastPk) >= 0.7 * medPk && medPk >= 2.5;
  const elite = ctx === "Simulasi Kejuaraan" && velConsistent && swayN === 0 && headOk === 1 && kihapOk !== false;
  // Jangkar skor Presentation: UKT tiap sub 1.40–1.70 (total 4.20–5.10); Simulasi 3.60–4.70 (total >4.80 hanya jika elite)
  const anc = (qv) => (ctx === "UKT" ? cl(0.8 + qv, 0.5, 1.7) : cl(0.6 + qv, 0.4, elite ? 1.9 : 1.57));
  const pres = { speedPower: r2(anc(sq)), rhythmTempo: r2(anc(tq)), expression: r2(anc(eq)) };
  const presentation = r2(pres.speedPower + pres.rhythmTempo + pres.expression);
  const tel = {
    konteks: ctx,
    durasi_detik: Math.round(dur * 10) / 10,
    frame_terdeteksi_persen: Math.round(valid * 100),
    jumlah_gerakan_terdeteksi: peaks.length,
    is_slow_motion: slow,
    sudut_kamera: vw,
    head_yaw_aligned: headOk === null ? null : headOk === 1,
    head_yaw_aligned_persen: headOk === null ? null : Math.round(headOk * 100),
    kihap_detected: kihapOk,
    kihap_sumber: man !== null ? "manual" : aud ? "otomatis" : null,
    kihap_wajib_jumlah: req,
    kihap_wajib_gerakan: opt.kihapAt && opt.kihapAt.length ? opt.kihapAt : null,
    kihap_aturan: req !== null ? "WT: Kihap tidak dibuat atau salah momen = kesalahan mayor -0.3 (Accuracy)" : null,
    kihap_terdeteksi_jumlah: aud ? aud.length : null,
    kihap_waktu_detik: aud && aud.length ? aud.map((b) => Math.round(b.t * 10) / 10) : null,
    kihap_sinkron_dengan_gerakan: synced,
    aturan_penilaian: "WT Poomsae Competition Rules and Interpretation (Sept 2024) Pasal 16",
    urutan_gerakan: "tidak diverifikasi (hanya kecepatan, bukan nama teknik)",
    ringkasan: {
      sudut_lutut_terendah_deg: kneeMin,
      kemiringan_badan_median_deg: leanMed,
      peak_velocity_torso_per_dtk: Math.round(pv * 10) / 10,
      peak_velocity_konsisten_hingga_akhir: velConsistent,
      hip_wobble: Math.round(wob * 100) / 100,
      konsistensi_jeda_cv: cv === null ? null : Math.round(cv * 100) / 100,
      median_jeda_dtk: Math.round(mg * 10) / 10,
    },
    log_penyimpangan: log.map((e) => ({
      t: e.t,
      gerakan_ke: e.gerakan,
      jenis: e.jenis,
      tingkat: e.tingkat,
      detail: e.detail,
      potongan: e.potongan,
    })),
  };
  // null-safe: buang parameter null supaya tidak dikarang AI
  const clean = (o) => {
    if (Array.isArray(o)) return o.map(clean);
    if (o && typeof o === "object") {
      const r = {};
      Object.keys(o).forEach((k) => {
        if (o[k] !== null && o[k] !== undefined) r[k] = clean(o[k]);
      });
      return r;
    }
    return o;
  };
  const telc = clean(tel);
  return {
    tel: telc,
    log,
    accuracy,
    pres,
    presentation,
    total: r2(accuracy + presentation),
    ctx,
    conf: valid >= 0.8 ? "tinggi" : valid >= 0.6 ? "sedang" : "rendah",
    peaksT: peaks.map((p) => p.t),
    kihap: {
      man,
      aud: aud ? aud.length : null,
      silent: !!(opt.audio && opt.audio.silent),
      req,
      synced,
      t: aud ? aud.map((b) => Math.round(b.t * 10) / 10) : [],
      ok: kihapOk,
    },
  };
}
function pmKihapLine(k) {
  const chip = (c, t) => `<span class="pill ${c}">${t}</span>`;
  if (k.man !== null && k.man !== undefined)
    return chip(
      k.man ? "ok" : "warn",
      (k.man ? "✓ " : "✗ ") +
        T("Kihap (koreksi manual): ", "Kihap (manual): ") +
        (k.man ? T("terdengar", "heard") : T("tidak ada", "none")),
    );
  if (k.silent)
    return chip(
      "warn",
      "⚠ " +
        T(
          "Kihap TIDAK TERBACA: audio senyap atau terlalu pelan. Gunakan koreksi manual atau rekam ulang dengan suara.",
          "Kihap NOT READ: audio silent or too quiet. Use manual override or re-record with sound.",
        ),
    );
  if (k.aud === null)
    return chip(
      "warn",
      "⚠ " +
        T(
          "Kihap TIDAK TERBACA: audio tidak bisa dibaca dari video ini. Gunakan koreksi manual.",
          "Kihap NOT READ: audio could not be read from this video. Use manual override.",
        ),
    );
  const w = k.aud
    ? T("terdeteksi ", "detected ") +
      k.aud +
      "× (" +
      k.t.map((x) => x.toFixed(1) + "s").join(", ") +
      "), " +
      k.synced +
      T(" selaras dengan gerakan", " in sync with movement")
    : T("tidak terdeteksi", "none detected");
  if (k.req === null)
    return (
      chip(k.aud ? "ok" : "warn", (k.aud ? "✓ " : "⚠ ") + w) +
      ' <span class="mu" style="font-size:12px">' +
      T("tidak ada ketentuan resmi, tidak memengaruhi skor", "no official rule, does not affect the score") +
      "</span>"
    );
  return chip(k.ok ? "ok" : "warn", (k.ok ? "✓ " : "✗ ") + w + " · " + T("wajib ", "required ") + k.req);
}
function pmPickDrills(rep) {
  const sum = {};
  rep.log.forEach((e) => {
    sum[e.jenis] = (sum[e.jenis] || 0) + Math.max(0.1, -e.potongan);
  });
  const lis = Object.keys(sum)
    .sort((a, b) => sum[b] - sum[a])
    .filter((k) => pmDrills[k]);
  if (rep.pres.speedPower < 1.2 && !lis.includes("speed")) lis.push("speed");
  if (rep.pres.rhythmTempo < 1.2 && !lis.includes("tempo")) lis.push("tempo");
  ["stance", "sway", "lean", "tempo", "speed"].forEach((k) => {
    if (!lis.includes(k)) lis.push(k);
  });
  return lis.slice(0, 3).map((k) => pmDrills[k]);
}
const PM_TYPE = {
  freeze: "Berhenti",
  kihap: "Kihap",
  stance: "Kuda-kuda",
  asym: "Simetri",
  lean: "Postur",
  sway: "Keseimbangan",
  tempo: "Tempo",
  dur: "Durasi",
};
function pmResultHtml(rep, o) {
  const p = rep.pres;
  const kp = (v, l, m) =>
    `<div class="kpi"><strong>${v.toFixed(2)}</strong>${l} <span class="mu" style="font-size:11px">/ ${m}</span></div>`;
  const rows = rep.log.length
    ? rep.log
        .map(
          (e) =>
            `<tr><td>${e.t.toFixed(1)}s</td><td>#${e.gerakan}</td><td><b>${esc(PM_TYPE[e.jenis] || e.jenis)}</b> – ${esc(e.detail)}</td><td style="white-space:nowrap;${e.potongan ? "color:var(--rd)" : "opacity:.6"}">${e.potongan ? e.potongan.toFixed(1) : "obs."}</td></tr>`,
        )
        .join("")
    : `<tr><td colspan="4" class="mu">${T("Tidak ada penyimpangan terdeteksi.", "No deviations detected.")}</td></tr>`;
  const dr = pmPickDrills(rep)
    .map(
      (d, i) =>
        `<div style="border-top:1px solid var(--ln);padding:12px 0"><b>${i + 1}. ${esc(d.n)}</b><div class="mu" style="font-size:13px;margin:4px 0">🎯 ${esc(d.t)}</div><ol style="margin:6px 0 6px 18px;padding:0;font-size:14px">${d.s.map((x) => `<li>${esc(x)}</li>`).join("")}</ol><span class="pill">${esc(d.r)}</span></div>`,
    )
    .join("");
  const ai = o.ai
    ? `<div style="white-space:pre-wrap;font-size:14px;line-height:1.55;margin-top:8px">${esc(o.ai)}</div>`
    : "";
  return `<div class="sec"><h2>📊 ${esc(o.title)} <span class="pill">${T("Keyakinan", "Confidence")}: ${esc(rep.conf)}</span></h2><div class="kpis" style="margin:12px 0;grid-template-columns:repeat(auto-fit,minmax(110px,1fr))">${kp(rep.total, "Total", 10)}${kp(rep.accuracy, "Accuracy", 4)}${kp(rep.presentation, "Presentation", 6)}</div><div class="kpis" style="margin:0 0 12px;grid-template-columns:repeat(auto-fit,minmax(110px,1fr))">${kp(p.speedPower, "Speed & Power", 2)}${kp(p.rhythmTempo, "Rhythm & Tempo", 2)}${kp(p.expression, "Expression", 2)}</div><p class="mu" style="margin:0 0 10px;font-size:13px">🗣️ Kihap: ${pmKihapLine(rep.kihap)}</p><h3 style="margin:14px 0 6px">${T("Log Kesalahan per Timestamp", "Error Log by Timestamp")}</h3><div style="overflow-x:auto"><table style="width:100%;font-size:13.5px"><thead><tr><th align="left">${T("Waktu", "Time")}</th><th align="left">${T("Gerakan", "Move")}</th><th align="left">${T("Kesalahan biomekanik", "Biomechanical error")}</th><th align="left">${T("Poin", "Pts")}</th></tr></thead><tbody>${rows}</tbody></table></div><p class="mu" style="font-size:12.5px;margin:6px 0 0">${T("Potongan resmi WT yang bisa dideteksi dari video: Kihap kurang/salah momen dan berhenti 3 dtk atau lebih. “obs.” = catatan biomekanik perkiraan tanpa potongan, karena WT tidak menetapkan angka sudut atau jarak. Kesalahan kuda-kuda dan gerakan tangan menurut pedoman resmi hanya bisa dinilai wasit.", "Official WT deductions detectable from video: missing/mistimed Kihap and stopping for 3 seconds or more. “obs.” = estimated biomechanical notes without deduction, because WT sets no angle or distance numbers. Stance and hand-movement mistakes per the official guidelines can only be judged by a referee.")}</p><h3 style="margin:16px 0 4px">${T("3 Drill Korektif Prioritas", "Top 3 Corrective Drills")}</h3>${dr}<div class="note" style="margin-top:10px">${T("Ini estimasi otomatis dari pose tubuh, bukan penilaian resmi. Urutan gerakan tidak diverifikasi, dan Ambang sudut, jeda, dan goyang adalah perkiraan internal, belum dikalibrasi ke standar WT. Kihap dideteksi dari lonjakan suara pendek di audio video. Arah pandangan hanya perkiraan dari posisi hidung dan telinga.", "This is an automatic estimate from body pose, not an official score. Move order is not verified, and Angle, pause and sway thresholds are internal estimates, not calibrated to WT standards. Kihap is detected from short loud bursts in the video audio. Gaze is only estimated from nose and ear positions.")}</div><p style="margin-top:12px"><button class="btn ghost" data-pm="${o.aiAct}" data-i="${o.i}" ${o.aiBusy ? "disabled" : ""}>${o.aiBusy ? "⏳ " + T("Menyusun laporan...", "Writing report...") : "🧑‍⚖️ " + T("Laporan Wasit AI (Cloud, hanya kirim angka JSON)", "AI Judge Report (Cloud, sends JSON numbers only)")}</button></p>${o.aiErr ? `<span class="pill warn">${esc(o.aiErr)}</span>` : ""}${ai}</div>`;
}
const pmToFive = (t) => Math.max(1, Math.min(5, Math.round(t / 2)));
async function pmSaveEval(items) {
  if (!db) throw new Error(T("Masukkan PIN terlebih dahulu", "Enter PIN first"));
  const date = ymd(),
    ex = findEvalDoc(date, AI_COACH),
    docId = ex ? ex.id : date + "__" + slug(AI_COACH),
    ev = { ...((ex && ex.ev) || {}) },
    undo = [];
  for (const it of items) {
    const st = it.st,
      old = ev[st.id] || null,
      m = {};
    SK_EVAL_FIELDS.forEach((f) => {
      const a0 = Number(old && old[f.key]);
      if (Number.isFinite(a0) && a0 >= 1) m[f.key] = a0;
    });
    const sc = pmToFive(it.rep.total),
      a0 = Number(old && old.poomsae);
    m.poomsae = Number.isFinite(a0) && a0 >= 1 ? Math.round((a0 + sc) / 2) : sc;
    m.an = {
      src: "device",
      m: "poomsae",
      cnt: old && old.an && old.an.cnt ? old.an.cnt + 1 : old ? 2 : 1,
      wt: { j: pmState.jurus, x: it.rep.ctx, a: it.rep.accuracy, p: it.rep.presentation, t: it.rep.total },
      tipsTxt: ((d) => [T("Latihan prioritas: ", "Top drill: ") + d.n + " (" + d.r + ")"])(pmPickDrills(it.rep)[0]),
    };
    m.n = "🎥 Analisa Poomsae WT";
    ev[st.id] = m;
    undo.push({ sid: st.id, prev: old, name: st._n, score: sc });
  }
  await db
    .collection("evaluations")
    .doc(docId)
    .set({ date, coach: AI_COACH, updatedAt: ymd() + " " + hm(), ev });
  undo.forEach((u) => anaRecentAdd(u.sid));
  return { docId, date, undo };
}
async function pmUndoEval(sv) {
  const ex = findEvalDoc(sv.date, AI_COACH),
    ev2 = { ...((ex && ex.ev) || {}) },
    id0 = ex ? ex.id : sv.docId;
  sv.undo.forEach((u) => {
    if (u.prev) ev2[u.sid] = u.prev;
    else delete ev2[u.sid];
  });
  if (Object.keys(ev2).length)
    await db
      .collection("evaluations")
      .doc(id0)
      .set({ date: sv.date, coach: AI_COACH, updatedAt: ymd() + " " + hm(), ev: ev2 });
  else await db.collection("evaluations").doc(id0).delete();
}
function pmSavedHtml() {
  const sv = pmState.saved;
  if (pmState.saveErr) return `<div class="sec"><span class="pill warn">${esc(pmState.saveErr)}</span></div>`;
  if (!sv) return "";
  return `<div class="sec"><h2>✓ ${sv.undo.length} ${T("murid masuk ke Penilaian & Grafik Keterampilan", "students saved to Evaluations & Skill Chart")}</h2>${sv.undo.map((u) => `<div class="soft-l">${esc(u.name)}: Poomsae ${u.score}/5 <span class="mu">(${T("dari total WT", "from WT total")})</span></div>`).join("")}<p class="mu" style="font-size:12.5px;margin:8px 0">${T('Dicatat atas nama "Analisa Video AI". Nilai Poomsae 1–5 diambil dari total WT dibagi 2. Bisa dibatalkan di sini atau dihapus di menu Penilaian.', 'Recorded as "Analisa Video AI". Poomsae 1–5 is the WT total divided by 2. You can undo it here or delete it in Evaluations.')}</p><button class="btn ghost dn" data-pm="undo">↩️ ${T("Batalkan penilaian ini", "Undo this evaluation")}</button></div>`;
}
async function pmAutoSave(items) {
  pmState.saved = null;
  pmState.saveErr = "";
  if (pmState.free || !items.length) return;
  try {
    pmState.saved = await pmSaveEval(items);
  } catch (err) {
    pmState.saveErr = T("Hasil belum tersimpan: ", "Not saved: ") + (err.message || String(err));
  }
}
function pmMultiHtml(m) {
  const ok = m.filter((x) => x.rep).sort((a, b) => b.rep.total - a.rep.total);
  const rank =
    ok.length > 1
      ? `<div class="sec"><h2>🏅 ${T("Perbandingan murid", "Student comparison")} — ${esc(pmState.jurus)}</h2><div style="overflow-x:auto"><table style="width:100%;font-size:13.5px"><thead><tr><th align="left">#</th><th align="left">${T("Murid", "Student")}</th><th align="left">Accuracy</th><th align="left">Presentation</th><th align="left">Total</th></tr></thead><tbody>${ok.map((x, k) => `<tr><td>${k + 1}</td><td>${esc(x.st._n)}</td><td>${x.rep.accuracy.toFixed(2)}</td><td>${x.rep.presentation.toFixed(2)}</td><td><b>${x.rep.total.toFixed(2)}</b></td></tr>`).join("")}</tbody></table></div></div>`
      : "";
  const warn = m.some((x) => x.warn)
    ? `<div class="note">⚠️ ${T("Ada dua orang yang sering sangat berdekatan, jadi pelacakan bisa tertukar. Cek apakah angkanya masuk akal untuk tiap murid.", "Two people were often very close together, so tracking may have swapped them. Check that each student's numbers look right.")}</div>`
    : "";
  const cards = m
    .map((x, i) =>
      x.error
        ? `<div class="sec"><h2>${esc(x.st._n)} <span class="pill">#${x.n}</span></h2><span class="pill warn">${esc(x.error)}</span></div>`
        : `<div style="margin-top:10px">${pmResultHtml(x.rep, { title: x.st._n + " · " + pmState.jurus, ai: x.ai, aiBusy: x.aiBusy, aiErr: x.aiErr, aiAct: "aiN", i })}<p style="margin:6px 0 0"><button class="btn ghost" data-pm="copyN" data-i="${i}">📋 ${T("Salin prompt + JSON", "Copy prompt + JSON")} (${esc(x.st._n)})</button></p></div>`,
    )
    .join("");
  return warn + rank + cards;
}
// ===== UI ANALISA VIDEO TERPADU: satu alur untuk Poomsae, Kyorugi, dan Latihan umum =====
Object.assign(pmState, { people: "one", kihapManual: "", cache: null, fk: null, repName: "" });
const pmOpts = (audio) => ({
  audio,
  view: pmState.view,
  kihapReq: (PM_KIHAP[pmState.jurus] || {}).n || null,
  kihapAt: (PM_KIHAP[pmState.jurus] || {}).at || null,
  kihapManual: pmState.kihapManual,
  ctx: pmState.ctx,
  slow: pmState.slow === "1" ? true : pmState.slow === "0" ? false : null,
});
const pmReset = () => {
  pmState.rep = null;
  pmState.multi = null;
  pmState.saved = null;
  pmState.saveErr = "";
  pmState.ai = "";
  pmState.fk = null;
  pmState.err = "";
};
const uxMulti = () => ROLE === "owner" && pmState.people === "multi";
function pmAttribute(audio, pks) {
  if (!audio) return pks.map(() => null);
  if (audio.silent) return pks.map(() => audio);
  if (pks.length === 1) return [audio];
  const out = pks.map(() => ({ silent: false, bursts: [] }));
  audio.bursts.forEach((b) => {
    const d = pks
      .map((pk, i) => ({ i, d: pk && pk.length ? Math.min(...pk.map((t) => Math.abs(t - b.t))) : 9 }))
      .sort((x, y) => x.d - y.d);
    if (d[0].d > 0.4) return;
    if (d[1] && d[1].d <= 0.4 && d[1].d - d[0].d < 0.12) return;
    out[d[0].i].bursts.push(b);
  });
  return out;
}
async function pmRun() {
  const st = S.find((x) => x.id === anaState.stu),
    free = pmState.free;
  if (!free) {
    if (!st) return toast(T("Pilih murid dulu", "Select a student first"));
    if (!st.foto) return toast(T("Murid ini belum punya izin foto/video", "This student has no photo/video consent"));
  }
  pmReset();
  pmState.busy = true;
  pmState.msg = T("Memulai...", "Starting...");
  draw();
  try {
    let c =
      pmState.cache && pmState.cache.kind === "one" && pmState.cache.file === anaState.file ? pmState.cache : null;
    if (!c) {
      const { fr, dur, dg, tlog } = await pmExtract(anaState.file, (m) => {
        pmState.msg = m;
        const bt = document.querySelector('[data-pm="go"]');
        if (bt) bt.textContent = "⏳ " + m;
      });
      pmState.msg = T("Membaca suara Kihap...", "Reading Kihap sound...");
      draw();
      c = pmState.cache = {
        kind: "one",
        file: anaState.file,
        fr,
        dur,
        dg,
        tlog,
        fresh: true,
        audio: await pmAudio(anaState.file),
      };
    }
    pmState.repName = free ? String(pmState.fname || "").trim() : "";
    const lg = (ok, e, valid) => {
      if (!c.fresh || !c.tlog) return;
      c.fresh = false;
      const { enc, ...rest } = c.tlog;
      techLog("ana", { ...rest, subs: [{ ok, err: tlErr(e), valid, fr: enc }] }).then(tlKeep);
    };
    try {
      pmState.rep = pmTelemetry(c.fr, c.dur, { ...pmOpts(c.audio), diag: { dg: c.dg } });
      lg(true, null, pmState.rep.tel.frame_terdeteksi_persen / 100);
    } catch (e) {
      lg(false, e, e.lowValid);
      throw e;
    }
    if (!free) await pmAutoSave([{ st, rep: pmState.rep }]);
  } catch (err) {
    pmState.err = err.message || String(err);
  }
  pmState.busy = false;
  pmState.msg = "";
  draw();
  uxScroll();
}
async function pmRunMulti() {
  const free = pmState.free,
    asg = free ? anaState.sel : anaState.sel.filter((x) => x.sid);
  if (!asg.length || !anaState.file || !anaState.prev)
    return toast(
      free
        ? T("Ketuk orang di gambar dulu", "Tap people in the image first")
        : T("Ketuk orang di gambar dan pilih muridnya dulu", "Tap people in the image and assign students first"),
    );
  const people = asg
    .map((x) => ({
      n: x.n,
      st:
        S.find((y) => y.id === x.sid) ||
        (free ? { id: "", _n: String(x.name || "").trim() || T("Orang #", "Person #") + x.n, b: "" } : null),
      box: anaState.prev.people.find((p) => p.n === x.n),
    }))
    .filter((x) => x.st && x.box);
  if (!free && people.some((x) => !x.st.foto))
    return toast(T("Ada murid tanpa izin foto/video", "A student has no photo/video consent"));
  pmReset();
  pmState.busy = true;
  pmState.msg = T("Memulai...", "Starting...");
  draw();
  try {
    const key = asg.map((x) => x.n).join(",") + "@" + anaState.prev.t;
    let c =
      pmState.cache &&
      pmState.cache.kind === "multi" &&
      pmState.cache.file === anaState.file &&
      pmState.cache.key === key
        ? pmState.cache
        : null;
    if (!c) {
      const rw = await poseAnalyzeMulti(anaState.file, "__raw", people, anaState.prev.t, (m) => {
        pmState.msg = m;
        const bt = document.querySelector('[data-pm="go"]');
        if (bt) bt.textContent = "⏳ " + m;
      });
      pmState.msg = T("Membaca suara Kihap...", "Reading Kihap sound...");
      draw();
      c = pmState.cache = {
        kind: "multi",
        file: anaState.file,
        key,
        rw,
        fresh: true,
        audio: await pmAudio(anaState.file),
      };
    }
    const rw = c.rw,
      frOf = (t) => rw.ts.map((tt, i) => ({ t: tt, p: t.pts[i] || null }));
    const first = rw.tracks.map((t) => {
      try {
        return pmTelemetry(frOf(t), rw.dur, pmOpts(null));
      } catch (e) {
        return null;
      }
    });
    const aud = pmAttribute(
      c.audio,
      first.map((r) => (r ? r.peaksT : [])),
    );
    pmState.multi = rw.tracks.map((t, i) => {
      try {
        return {
          st: t.st,
          n: t.n,
          warn: rw.warn,
          rep: pmTelemetry(frOf(t), rw.dur, { ...pmOpts(aud[i]), diag: t.diag }),
          ai: "",
          aiBusy: false,
          aiErr: "",
        };
      } catch (err) {
        return {
          st: t.st,
          n: t.n,
          warn: rw.warn,
          error: err.message || String(err),
          _low: err.lowValid !== undefined,
          _v: err.lowValid,
        };
      }
    });
    if (c.fresh && rw.tlog) {
      c.fresh = false;
      techLog("ana", {
        ...rw.tlog,
        mode: "poomsae",
        subs: pmState.multi
          .slice(0, 4)
          .map((x, k) => ({
            ok: !!x.rep,
            err: x.rep ? "" : x._low ? "low" : String(x.error || "").slice(0, 120),
            valid: x.rep ? x.rep.tel.frame_terdeteksi_persen / 100 : x._v,
            fr: (rw.tracks[k] && rw.tracks[k].enc) || [],
          })),
      }).then(tlKeep);
    }
    if (!free)
      await pmAutoSave(pmState.multi.filter((x) => x.rep && x.st && x.st.id).map((x) => ({ st: x.st, rep: x.rep })));
  } catch (err) {
    pmState.err = err.message || String(err);
  }
  pmState.busy = false;
  pmState.msg = "";
  draw();
  uxScroll();
}
// Analisa bebas untuk Kyorugi / Latihan umum: hasil ditampilkan saja, tidak disimpan
async function fkRun() {
  const mode = anaState.mode,
    multi = uxMulti();
  pmReset();
  pmState.busy = true;
  pmState.msg = T("Memulai...", "Starting...");
  draw();
  try {
    const prog = (m) => {
      pmState.msg = m;
      const bt = document.querySelector('[data-pm="go"]');
      if (bt) bt.textContent = "⏳ " + m;
    };
    if (multi) {
      if (!anaState.sel.length || !anaState.prev)
        throw new Error(T("Ketuk orang di gambar dulu", "Tap people in the image first"));
      const people = anaState.sel
        .map((x) => ({
          n: x.n,
          st: { id: "", _n: String(x.name || "").trim() || T("Orang #", "Person #") + x.n, bi: null, a: null },
          box: anaState.prev.people.find((p) => p.n === x.n),
        }))
        .filter((x) => x.box);
      const out = await poseAnalyzeMulti(anaState.file, mode, people, anaState.prev.t, prog);
      pmState.fk = out.map((o) => ({ name: o.st._n, result: o.result, error: o.error, warn: o.warn }));
    } else {
      const res = await poseAnalyze(anaState.file, mode, { bi: null, a: null }, prog);
      pmState.fk = [{ name: String(pmState.fname || "").trim() || T("Peserta", "Participant"), result: res }];
    }
  } catch (err) {
    pmState.err = err.message || String(err);
  }
  pmState.busy = false;
  pmState.msg = "";
  draw();
  uxScroll();
}
async function uxGo() {
  if (pmState.busy || anaState.busy) return;
  if (!anaState.file) return toast(T("Pilih video dulu", "Choose a video first"));
  const mode = anaState.mode,
    free = pmState.free,
    multi = uxMulti();
  if (mode === "poomsae") return multi ? pmRunMulti() : pmRun();
  if (free) return fkRun();
  if (multi) {
    try {
      await anaRunMulti();
    } catch (err) {
      anaState.err = err.message || String(err);
      anaState.busy = false;
      anaState.msg = "";
      draw();
    }
    return;
  }
  const el = document.createElement("button");
  el.dataset.a = "anaRun";
  el.style.display = "none";
  document.body.appendChild(el);
  el.click();
  el.remove();
}
function fkHtml() {
  const fk = pmState.fk;
  if (!fk) return "";
  const cards = fk
    .map(
      (x) =>
        `<div style="border-top:1px solid var(--ln);padding:12px 0"><b>${esc(x.name)}</b>${x.error ? ` <span class="pill warn">${esc(x.error)}</span>` : `<div class="kpis" style="margin:10px 0;grid-template-columns:repeat(auto-fit,minmax(88px,1fr))">${SK_EVAL_FIELDS.map((f) => `<div class="kpi"><strong>${x.result[f.key] || "–"}</strong>${isEN() ? f.en : f.id}</div>`).join("")}</div><p style="margin:0 0 6px">${esc(x.result.catatan || "")}</p>${(x.result.saran || []).map((t) => `<div class="soft-l">🌱 ${esc(t)}</div>`).join("")}`}</div>`,
    )
    .join("");
  return `<div class="sec"><h2>📊 ${T("Hasil analisa bebas", "Free analysis result")}</h2>${fk.some((x) => x.warn) ? `<div class="note">⚠️ ${T("Dua orang sering sangat berdekatan, pelacakan bisa tertukar.", "Two people were often very close together, tracking may be swapped.")}</div>` : ""}${cards}<div class="note">${T("Analisa bebas tidak disimpan ke Penilaian. Estimasi otomatis dari pose tubuh, bukan penilaian resmi.", "Free analysis is not saved to Evaluations. Automatic estimate from body pose, not an official assessment.")}</div></div>`;
}
function uxPickHtml() {
  if (!anaState.file)
    return `<p class="mu" style="margin:0">${T("Pilih video dulu, lalu ketuk orang yang akan dianalisa.", "Choose a video first, then tap the people to analyze.")}</p>`;
  const pv = anaState.prev,
    free = pmState.free;
  if (!pv)
    return anaState.busy
      ? `<p class="mu" id="anaPickMsg" style="margin:0 0 8px">${esc(anaState.msg || T("Memuat...", "Loading..."))}</p><button class="btn ghost" data-a="anaCancel">${T("Batal", "Cancel")}</button>`
      : `${anaState.err ? `<p style="color:var(--rd);margin:0 0 8px">${esc(anaState.err)}</p>` : ""}<button class="btn" data-pm="reload">${T("Muat gambar video", "Load video frame")}</button>`;
  const marks = pv.people
    .map((p) => {
      const sel = anaState.sel.find((s) => s.n === p.n),
        c = ANA_COL[(p.n - 1) % ANA_COL.length];
      return `<button type="button" data-a="anaPickMark" data-i="${p.n}" aria-label="${T("Orang", "Person")} ${p.n}" style="all:unset;cursor:pointer;position:absolute;box-sizing:border-box;left:${(p.x * 100).toFixed(2)}%;top:${(p.y * 100).toFixed(2)}%;width:${(p.w * 100).toFixed(2)}%;height:${(p.h * 100).toFixed(2)}%;border:${sel ? 4 : 2}px ${sel ? "solid" : "dashed"} ${c};background:${sel ? c + "33" : "transparent"};border-radius:8px"><span style="position:absolute;top:-1px;left:-1px;background:${c};color:#fff;font:700 13px/1 Barlow,sans-serif;padding:4px 8px;border-radius:7px 0 7px 0">${sel ? "✓ " : ""}${p.n}</span></button>`;
    })
    .join("");
  const rows = anaState.sel
    .map((s) => {
      const c = ANA_COL[(s.n - 1) % ANA_COL.length];
      return `<div class="row" style="gap:8px;flex-wrap:wrap"><span style="display:flex;align-items:center;gap:8px;flex:1;min-width:220px"><b style="color:${c}">#${s.n}</b>${free ? `<input data-pmname="${s.n}" value="${esc(s.name || "")}" maxlength="40" placeholder="${T("Nama peserta (bebas diisi)", "Participant name (free text)")}" style="flex:1">` : `<select data-anasel="${s.n}" style="flex:1"><option value="">— ${T("pilih murid", "choose student")} —</option>${anaOptsHtml(s.sid || "")}</select>`}</span><button type="button" class="btn ghost dn" data-a="anaPickRm" data-i="${s.n}">✕</button></div>`;
    })
    .join("");
  return `<p class="mu" style="margin:0 0 8px;font-size:13px">${T("Ketuk kotak orang yang ingin dianalisa, lalu isi namanya. Orang yang tidak diketuk tidak dianalisa.", "Tap the box of each person to analyze, then fill in their name. People you don't tap are skipped.")}</p>${free ? "" : `<input id="anaFind" type="search" value="${esc(anaState.q)}" placeholder="🔎 ${T("Cari nama murid...", "Search student name...")}" style="margin-bottom:8px">`}<div style="position:relative;display:inline-block;max-width:100%;line-height:0"><img src="${pv.url}" alt="" style="max-width:100%;max-height:420px;border-radius:10px;display:block">${marks}</div>${pv.people.length ? "" : `<p class="mu" style="margin-top:8px">${T("Tidak ada orang terdeteksi di titik ini. Geser penggeser ke saat seluruh badan terlihat.", "No one detected here. Slide to a moment where the whole body is visible.")}</p>`}<div style="margin:10px 0"><label style="font-size:13px">${T("Titik di video", "Point in video")}: ${Math.round(pv.t * 100)}%</label><input type="range" id="anaT" min="0" max="100" value="${Math.round(pv.t * 100)}" style="width:100%" ${anaState.busy ? "disabled" : ""}></div>${rows || `<p class="mu" style="font-size:13px;margin:0">${T("Belum ada orang yang diketuk.", "No one selected yet.")}</p>`}`;
}
// ===== REDESAIN UI ANALISA VIDEO: pilihan besar, langkah ringkas, tombol aktif bila data lengkap =====
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .seg{display:flex;gap:6px;flex-wrap:wrap}
  .seg button{all:unset;box-sizing:border-box;flex:1 1 auto;min-width:96px;text-align:center;padding:11px 10px;border-radius:12px;border:1.5px solid var(--ln);cursor:pointer;font-weight:600;font-size:14px;line-height:1.25;color:var(--ink);background:var(--sf)}
  .seg button[aria-pressed="true"]{border-color:var(--bl);background:var(--tint);color:var(--bl)}
  .seg button:focus-visible{outline:2px solid var(--bl);outline-offset:2px}
  .ux-l{display:block;font-size:12.5px;font-weight:700;letter-spacing:.02em;color:var(--mu);margin:14px 0 6px}
  .ux-l:first-of-type{margin-top:0}
  .upl{display:flex;align-items:center;gap:12px;padding:16px;border:2px dashed var(--ln);border-radius:14px;cursor:pointer;font-weight:600;position:relative}
  .upl.on{border-style:solid;border-color:var(--ok);background:rgba(30,123,79,.08)}
  .upl input{position:absolute;opacity:0;width:1px;height:1px}
  .ux-step{display:flex;gap:10px;align-items:center;margin:0 0 12px;font-weight:800;font-size:17px}
  .ux-step i{font-style:normal;flex:none;width:26px;height:26px;border-radius:50%;background:var(--bl);color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:14px}
  .ux-chk{margin:0 0 12px;padding:0;list-style:none;font-size:14px}.ux-chk li{padding:3px 0}
  .ux-go{width:100%;box-sizing:border-box;text-align:center;padding:15px 18px;font-size:16px;border-radius:12px}
  .ux-go[disabled]{opacity:.45;cursor:not-allowed}
  details.ux-more{margin-top:14px}details.ux-more>summary{cursor:pointer;font-weight:700;font-size:13.5px;color:var(--bl);padding:6px 0}
  .ux-chips{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px}
  `;
  document.head.appendChild(st);
})();
const uxSeg = (k, opts, cur) =>
  `<div class="seg" role="group">${opts.map((o) => `<button type="button" data-seg data-k="${k}" data-v="${o[0]}" aria-pressed="${cur === o[0]}">${o[1]}</button>`).join("")}</div>`;
const uxScroll = () =>
  setTimeout(() => {
    const el = document.getElementById("uxResults");
    if (el && el.firstElementChild) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 120);
function uxSetPeople(v) {
  pmState.people = v;
  pmReset();
  anaState.sel = [];
  anaState.multi = null;
  anaState.res = null;
  if (v === "multi" && ROLE === "owner") {
    anaState.pickOn = true;
    if (anaState.file) {
      anaPreview(anaState.prevT);
      return;
    }
  } else {
    anaState.pickOn = false;
    anaState.prev = null;
  }
  draw();
}
function uxSet(k, v) {
  const clr = () => {
    pmState.rep = null;
    pmState.multi = null;
    pmState.saved = null;
    pmState.saveErr = "";
    pmState.ai = "";
  };
  if (k === "anaMode") {
    if (liveState.rec) return toast(T("Selesaikan rekaman dulu", "Finish the recording first"));
    const wasP = anaState.mode === "poomsae";
    anaState.mode = v;
    if ((liveState.active || liveState.starting) && wasP !== (v === "poomsae")) liveOff();
    pmReset();
    anaState.res = null;
    anaState.multi = null;
    draw();
    return;
  }
  if (k === "anaView") {
    pmState.view = ["depan", "samping", "belakang"].includes(v) ? v : "auto";
    window.__anaView = pmState.view;
    try {
      localStorage.setItem("ana_view", pmState.view);
    } catch (e) {}
    draw();
    return;
  }
  if (k === "pmTarget") {
    pmState.free = v === "free";
    pmReset();
    draw();
    return;
  }
  if (k === "uxSource") {
    pmState.source = v;
    liveOff();
    pmReset();
    draw();
    return;
  }
  if (k === "uxPeople") {
    uxSetPeople(v);
    return;
  }
  if (k === "pmCtx") {
    pmState.ctx = v;
    clr();
    draw();
    return;
  }
  if (k === "pmSlow") {
    pmState.slow = v;
    clr();
    draw();
    return;
  }
  if (k === "pmKihapM") {
    pmState.kihapManual = v;
    clr();
    draw();
    return;
  }
}
document.addEventListener(
  "click",
  (e) => {
    const b = e.target.closest("[data-seg]");
    if (!b) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    uxSet(b.dataset.k, b.dataset.v);
  },
  true,
);
function uxMissing() {
  const free = pmState.free,
    multi = uxMulti(),
    m = [];
  if (!anaState.file) m.push(T("Pilih video", "Choose a video"));
  if (multi) {
    if (!(free ? anaState.sel.length : anaCount()))
      m.push(
        free
          ? T("Ketuk orang di gambar video", "Tap people in the video frame")
          : T("Ketuk orang di gambar, lalu pilih muridnya", "Tap people in the frame, then pick their student"),
      );
  } else if (!free && !S.find((x) => x.id === anaState.stu)) m.push(T("Pilih murid", "Choose a student"));
  return m;
}
function uxViewHint(mode, v) {
  const P = mode === "poomsae";
  if (v === "depan")
    return P
      ? T(
          "Paling akurat untuk Poomsae (sama seperti posisi juri).",
          "Most accurate for Poomsae (same as the judges' view).",
        )
      : T(
          "Tinggi tendangan dan guard terbaca jelas. Kedalaman kuda-kuda dihitung dari turunnya pinggul.",
          "Kick height and guard read clearly. Stance depth is measured from how far the hips drop.",
        );
  if (v === "samping")
    return P
      ? T(
          "Arah pandangan tidak dinilai dari samping. Sudut lutut dan kuda-kuda paling akurat.",
          "Gaze direction is not scored from the side. Knee angles and stances are most accurate.",
        )
      : T(
          "Paling akurat untuk sudut lutut, kuda-kuda, dan tinggi tendangan.",
          "Most accurate for knee angle, stances and kick height.",
        );
  if (v === "belakang")
    return P
      ? T(
          "Wajah tidak terlihat, jadi arah pandangan tidak dinilai. Gerakan, keseimbangan, dan tempo tetap terbaca.",
          "The face is not visible, so gaze is not scored. Movement, balance and tempo are still read.",
        )
      : T(
          "Wajah tidak terlihat; tinggi tendangan dan guard tetap terbaca, kedalaman kuda-kuda dihitung dari turunnya pinggul.",
          "Face not visible; kick height and guard are still read, stance depth comes from how far the hips drop.",
        );
  return T(
    "Sudut kamera ditebak dari pose tubuh (depan, samping, atau belakang badan). Pilih manual bila hasilnya keliru.",
    "The camera angle is guessed from the body pose (front, side or behind). Pick it manually if the guess is wrong.",
  );
}
const UX_HELP = {
  poomsae: [
    "Poomsae",
    "Aturan World Taekwondo (Pasal 16): Accuracy 4.00 dan Presentation 6.00, termasuk Kihap dan berhenti ≥3 detik.",
    "World Taekwondo rules (Art. 16): Accuracy 4.00 and Presentation 6.00, including Kihap and stops of 3+ seconds.",
  ],
  kyorugi: [
    "Kyorugi",
    "Mengukur posisi guard, jumlah dan tinggi tendangan saat sparring.",
    "Measures guard position, kick count and kick height in sparring.",
  ],
  umum: [
    "Latihan umum",
    "Mengukur tinggi tendangan (Kelenturan) dan kedalaman kuda-kuda (Kekuatan).",
    "Measures kick height (Flexibility) and stance depth (Strength).",
  ],
};
V.ana = () => {
  const orig = __anaOrig(),
    noPool = !anaPool().length;
  if (orig.indexOf('id="anaMode"') < 0 && !noPool) return orig;
  // belum ada murid dengan izin foto/video: Analisa bebas & kamera live tetap bisa dipakai (hasil tidak disimpan)
  if (noPool) pmState.free = true;
  const pool = anaPool(),
    st = pool.find((x) => x.id === anaState.stu) || pool[0];
  if (st) anaState.stu = st.id;
  const mode = anaState.mode,
    free = pmState.free,
    owner = ROLE === "owner",
    isP = mode === "poomsae",
    live = pmState.source === "live",
    multi = !live && uxMulti();
  if (!live && (liveState.active || liveState.starting)) setTimeout(liveOff, 0);
  const mark = '<div class="sec"><h2>✓',
    ix = orig.indexOf(mark),
    origRes = ix >= 0 ? orig.slice(ix) : "";
  const busy = pmState.busy || anaState.busy,
    msg = pmState.busy ? pmState.msg : anaState.msg,
    err = pmState.err || anaState.err;
  const h = UX_HELP[mode] || UX_HELP.umum,
    kat = pmState.kat || (!free && st && st.b) || "";
  const miss = live ? [] : uxMissing();
  const intro = `<div class="top"><div><h1>🎥 ${T("Analisa Video", "Video Analysis")}</h1><span class="mu">${T("Video diproses di perangkat ini, tidak diunggah. Data teknis anonim (angka titik tubuh, tanpa gambar/nama) dicatat untuk penyetelan otomatis.", "Video is processed on this device, not uploaded. Anonymous technical data (body-point numbers, no images/names) is logged for auto-tuning.")} · ${esc(unitLabel())}</span></div></div>`;
  // 1. apa yang dianalisa
  const s1 = `<div class="sec"><div class="ux-step"><i>1</i>${T("Apa yang dianalisa?", "What to analyze?")}</div>
      <label class="ux-l">${T("JENIS", "TYPE")}</label>${uxSeg(
        "anaMode",
        [
          ["poomsae", "🥋 Poomsae"],
          ["kyorugi", "🥊 Kyorugi"],
          ["umum", "🏃 " + T("Latihan umum", "General")],
        ],
        mode,
      )}
      <p class="mu" style="margin:8px 0 0;font-size:13px">${isEN() ? h[2] : h[1]}</p>
      <label class="ux-l">${T("SUMBER", "SOURCE")}</label>${uxSeg(
        "uxSource",
        [
          ["upload", "📁 " + T("Unggah video", "Upload video")],
          ["live", "📷 " + T("Kamera live", "Live camera")],
        ],
        live ? "live" : "upload",
      )}
      <label class="ux-l">${T("SUDUT KAMERA", "CAMERA ANGLE")}</label>${uxSeg(
        "anaView",
        [
          ["auto", "🔄 " + T("Otomatis", "Auto")],
          ["depan", "🧍 " + T("Depan", "Front")],
          ["samping", "↔️ " + T("Samping", "Side")],
          ["belakang", "🔙 " + T("Belakang", "Behind")],
        ],
        pmState.view,
      )}
      <p class="mu" style="margin:8px 0 0;font-size:13px">${uxViewHint(mode, pmState.view)}</p>
      <label class="ux-l">${T("HASIL UNTUK", "RESULT FOR")}</label>${
        noPool
          ? `<p class="mu" style="margin:0;font-size:13px">🆓 <b>${T("Analisa bebas", "Free analysis")}</b> · ${T("hasil tidak disimpan. Untuk menyimpan ke Penilaian, centang izin foto/video murid di menu Murid.", "results are not saved. To save to Evaluations, tick the student's photo/video consent in the Students menu.")}</p>`
          : uxSeg(
              "pmTarget",
              [
                ["student", "👤 " + T("Murid (masuk Penilaian)", "Student (saved)")],
                ["free", "🆓 " + T("Analisa bebas", "Free (not saved)")],
              ],
              free ? "free" : "student",
            )
      }
      ${
        owner && !live
          ? `<label class="ux-l">${T("JUMLAH ORANG DI VIDEO", "PEOPLE IN VIDEO")}</label>${uxSeg(
              "uxPeople",
              [
                ["one", "👤 " + T("1 orang", "1 person")],
                ["multi", "👥 " + T("Beberapa orang", "Several")],
              ],
              multi ? "multi" : "one",
            )}`
          : ""
      }
    </div>`;
  // 2. video / kamera
  const s2 = live
    ? liveCardHtml()
    : `<div class="sec"><div class="ux-step"><i>2</i>${T("Video", "Video")}</div><label class="upl ${anaState.file ? "on" : ""}" for="anaFile"><span style="font-size:26px">${anaState.file ? "✅" : "📁"}</span><span style="min-width:0"><span style="display:block;overflow-wrap:anywhere">${anaState.file ? esc(anaState.file.name) : T("Ketuk untuk memilih video", "Tap to choose a video")}</span><span class="mu" style="display:block;font-size:12.5px;font-weight:400">${anaState.file ? T("Ketuk untuk mengganti", "Tap to change") : T("Kamera diam, seluruh badan terlihat, 10–30 detik. Rekam dengan suara untuk Kihap.", "Steady camera, full body visible, 10–30 s. Record with sound for Kihap.")}</span></span><input id="anaFile" type="file" accept="video/*"></label></div>`;
  // 3. peserta
  const s3 = live
    ? ""
    : `<div class="sec"><div class="ux-step"><i>3</i>${multi ? T("Pilih orang di video", "Pick people in the video") : T("Peserta", "Participant")}</div>${multi ? uxPickHtml() : free ? `<label class="ux-l">${T("NAMA (OPSIONAL)", "NAME (OPTIONAL)")}</label><input id="pmFname" value="${esc(pmState.fname)}" maxlength="40" placeholder="${T("mis. nama sendiri", "e.g. your own name")}">` : `<label class="ux-l">${T("MURID", "STUDENT")}</label>${anaStuHtml(st)}`}</div>`;
  // 4. pengaturan
  const n4 = live ? 3 : 4;
  const poomsaeSet = `<label class="ux-l">${T("NAMA JURUS", "POOMSAE")}</label><select id="pmJurus">${PM_JURUS.map((j) => `<option ${pmState.jurus === j ? "selected" : ""}>${j}</option>`).join("")}</select>
      <label class="ux-l">${T("KATEGORI / SABUK", "CATEGORY / BELT")}</label><input id="pmKat" value="${esc(kat)}" placeholder="${T("mis. Cadet, Sabuk Hijau", "e.g. Cadet, Green Belt")}">
      <label class="ux-l">${T("KONTEKS", "CONTEXT")}</label>${uxSeg(
        "pmCtx",
        [
          ["UKT", "UKT"],
          ["Simulasi Kejuaraan", T("Simulasi Kejuaraan", "Championship sim")],
        ],
        pmState.ctx === "UKT" ? "UKT" : "Simulasi Kejuaraan",
      )}
      <div class="note" style="margin:12px 0 0">🗣️ <b>${T("Kihap resmi", "Official Kihap")}:</b> ${PM_KIHAP[pmState.jurus] ? esc(pmKihapInfo(pmState.jurus)) + ". " + T("Kurang atau salah momen = −0.3.", "Missing or mistimed = −0.3.") : T("Tidak ada ketentuan resmi untuk jurus ini, Kihap tidak dinilai.", "No official rule for this form; Kihap is not scored.")}</div>
      <details class="ux-more"><summary>⚙️ ${T("Pengaturan lanjutan", "Advanced settings")}</summary>
        <label class="ux-l">${T("GERAKAN LAMBAT DISENGAJA?", "INTENTIONAL SLOW MOVES?")}</label>${uxSeg(
          "pmSlow",
          [
            ["", T("Tidak tahu", "Unknown")],
            ["1", T("Ada", "Yes")],
            ["0", T("Tempo normal", "Normal")],
          ],
          pmState.slow,
        )}
        <p class="mu" style="margin:6px 0 0;font-size:12.5px">${T("Deteksi berhenti 3 detik (−0.3) hanya aktif jika dipilih Tempo normal.", "The 3-second stop check (−0.3) is only active for Normal tempo.")}</p>
        <label class="ux-l">${T("KIHAP TERDENGAR? (KOREKSI MANUAL)", "KIHAP HEARD? (MANUAL)")}</label>${uxSeg(
          "pmKihapM",
          [
            ["", T("Otomatis", "Auto")],
            ["1", T("Ya", "Yes")],
            ["0", T("Tidak ada", "None")],
          ],
          pmState.kihapManual,
        )}
        <p class="mu" style="margin:6px 0 0;font-size:12.5px">${T("Pakai kalau suara tidak terbaca otomatis (video senyap atau ramai). Rentang nilai Presentation UKT/Kejuaraan adalah kalibrasi pelatih, bukan aturan WT.", "Use if the sound is not read automatically (silent or noisy video). Presentation ranges for UKT/Championship are coach calibration, not WT rules.")}</p>
      </details>`;
  const engineSet =
    !isP && !free && !multi && !live
      ? `<details class="ux-more"><summary>⚙️ ${T("Pengaturan lanjutan", "Advanced settings")}</summary><label class="ux-l">${T("MESIN ANALISA", "ENGINE")}</label><select id="anaEngine"><option value="device" ${anaState.engine !== "cloud" ? "selected" : ""}>${T("Di perangkat ini (gratis, paling privat)", "On this device (free, most private)")}</option><option value="cloud" ${anaState.engine === "cloud" ? "selected" : ""}>${T("AI Cloud (cadangan, kirim gambar kecil)", "AI Cloud (backup, sends small frames)")}</option></select></details>`
      : "";
  const s4 = isP
    ? `<div class="sec"><div class="ux-step"><i>${n4}</i>${T("Pengaturan Poomsae", "Poomsae settings")}</div>${poomsaeSet}</div>`
    : engineSet
      ? `<div class="sec">${engineSet}</div>`
      : "";
  // 5. mulai
  const who = free
    ? multi
      ? T("Analisa bebas", "Free analysis")
      : pmState.fname || T("Analisa bebas", "Free analysis")
    : multi
      ? T("Beberapa murid", "Several students")
      : st
        ? st._n
        : "";
  const chips = `<div class="ux-chips"><span class="pill">${esc(h[0])}</span>${isP ? `<span class="pill">${esc(pmState.jurus)}</span><span class="pill">${pmState.ctx === "UKT" ? "UKT" : T("Kejuaraan", "Championship")}</span>` : ""}${who ? `<span class="pill">${esc(who)}</span>` : ""}</div>`;
  const chk = `<ul class="ux-chk"><li>${anaState.file ? "✅" : "⬜"} ${T("Video", "Video")}</li><li>${(multi ? (free ? anaState.sel.length : anaCount()) > 0 : free || !!st) ? "✅" : "⬜"} ${T("Peserta", "Participant")}</li></ul>`;
  const go = live
    ? ""
    : `<div class="sec"><div class="ux-step"><i>${isP ? 5 : 4}</i>${T("Mulai analisa", "Start")}</div>${chips}${chk}<button class="btn ux-go" data-pm="go" ${busy || miss.length ? "disabled" : ""}>${busy ? "⏳ " + esc(msg) : "🎥 " + T("Analisa Sekarang", "Analyze Now")}</button>${miss.length && !busy ? `<p class="mu" style="margin:8px 0 0;font-size:13px;text-align:center">${T("Belum bisa mulai: ", "Can't start yet: ")}${esc(miss.join(", "))}</p>` : ""}${busy && anaState.busy ? `<p style="margin:10px 0 0;text-align:center"><button class="btn ghost dn" data-a="anaCancel">${T("Batal", "Cancel")}</button></p>` : ""}${err ? `<p style="margin:10px 0 0"><span class="pill warn">${esc(err)}</span></p>` : ""}</div>`;
  const liveErr =
    live && pmState.err ? `<div class="sec"><span class="pill warn">${esc(pmState.err)}</span></div>` : "";
  const res =
    vidCardHtml() +
    (!multi && (isP ? pmState.rep : free ? pmState.fk : anaState.res) ? whoHtml() : "") +
    (isP ? pmResultsHtml() : free ? fkHtml() : origRes + anaMultiHtml());
  const ghost =
    res && anaState.lastLogId && anaState.ghostSent !== anaState.lastLogId
      ? `<p class="mu" style="margin:-4px 0 16px;font-size:13px;text-align:center">👻 ${T("Hasil aneh, atau ada kerangka di benda (botol, kursi, bayangan)?", "Odd result, or a skeleton on an object (bottle, chair, shadow)?")} <button class="btn ghost" data-tl="ghost" style="padding:4px 12px;font-size:13px">${T("Laporkan", "Report")}</button></p>`
      : "";
  return need() + intro + s1 + s2 + s3 + s4 + go + liveErr + `<div id="uxResults">${res}</div>` + ghost;
};
// ===== PENILAIAN LIVE: kamera (landscape), beberapa orang, mikrofon untuk Kihap =====
Object.assign(pmState, { source: "upload", view: "auto" });
try {
  const v = localStorage.getItem("ana_view");
  if (["depan", "samping", "belakang"].includes(v)) pmState.view = v;
} catch (e) {}
window.__anaView = pmState.view;
const liveState = {
  active: false,
  starting: false,
  rec: false,
  stream: null,
  video: null,
  cv: null,
  wrap: null,
  lm: null,
  tracks: [],
  nextId: 1,
  sel: {},
  bursts: [],
  t0: 0,
  msg: "",
  err: "",
  hasMic: false,
  mic: { ring: [], on: false, start: 0, last: 0, pk: 0, peak: 0 },
  loopT: 0,
  micT: 0,
  ac: null,
  an: null,
  buf: null,
  wake: null,
  offCount: 0,
};
// ===== Rekam video AR dari kamera live: gambar kamera + kerangka/label + suara (Kihap ikut terekam) =====
// Video hanya disimpan di perangkat ini (unduh / simpan ke galeri), tidak pernah diunggah.
Object.assign(pmState, {
  recVid: (() => {
    try {
      return localStorage.getItem("ana_recvid") !== "0";
    } catch (e) {
      return true;
    }
  })(),
  vid: null,
});
const VR = { rec: null, chunks: [], cs: null, mic: null, raf: 0, t0: 0, done: null, audio: false };
function vrMime(audio) {
  const list = audio
    ? [
        "video/mp4;codecs=avc1,mp4a.40.2",
        'video/mp4;codecs="avc1.42E01E, mp4a.40.2"',
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/mp4",
        "video/webm",
      ]
    : ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
  for (const m of list) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch (e) {}
  }
  return "";
}
function vrClear() {
  const x = pmState.vid;
  if (x && x.url)
    try {
      URL.revokeObjectURL(x.url);
    } catch (e) {}
  pmState.vid = null;
  window.__anaVid = false;
}
async function liveVidStart() {
  const L = liveState,
    v = L.video;
  if (!v || !window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
    toast(
      T(
        "Browser ini tidak bisa merekam video. Pakai Chrome/Safari terbaru.",
        "This browser cannot record video. Use a recent Chrome/Safari.",
      ),
    );
    return;
  }
  vrClear();
  // Poomsae: mikrofon yang sama dengan pendeteksi Kihap. Kyorugi/umum: mikrofon dinyalakan hanya selama merekam.
  let aud = (L.stream ? L.stream.getAudioTracks() : []).filter((t) => t.readyState === "live");
  if (!aud.length) {
    try {
      VR.mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true },
        video: false,
      });
      aud = VR.mic.getAudioTracks();
    } catch (e) {
      VR.mic = null;
    }
  }
  if (!L.rec || !L.video) {
    VR.mic && VR.mic.getTracks().forEach((t) => t.stop());
    VR.mic = null;
    return;
  }
  const w = v.videoWidth || 1280,
    h = v.videoHeight || 720,
    sc = Math.min(1, 1280 / Math.max(w, h));
  const cv = document.createElement("canvas");
  cv.width = Math.round(w * sc);
  cv.height = Math.round(h * sc);
  const cx = cv.getContext("2d");
  const modeLbl =
    (UX_HELP[anaState.mode] || UX_HELP.umum)[0] + (anaState.mode === "poomsae" ? " · " + pmState.jurus : "");
  const paint = () => {
    if (!VR.rec) return;
    try {
      cx.drawImage(v, 0, 0, cv.width, cv.height);
      if (L.cv && L.cv.width) cx.drawImage(L.cv, 0, 0, cv.width, cv.height);
      const fs = Math.max(14, Math.round(cv.height / 30)),
        t = (performance.now() - VR.t0) / 1000,
        txt =
          "🥋 " +
          (window.__CLUB_NAME || "Dojang HQ") +
          " · " +
          modeLbl +
          " · " +
          String(Math.floor(t / 60)).padStart(2, "0") +
          ":" +
          String(Math.floor(t % 60)).padStart(2, "0");
      cx.font = "700 " + fs + "px sans-serif";
      const tw = cx.measureText(txt).width;
      cx.fillStyle = "rgba(0,0,0,.55)";
      cx.fillRect(8, cv.height - fs - 18, tw + 16, fs + 12);
      cx.fillStyle = "#fff";
      cx.textBaseline = "top";
      cx.fillText(txt, 16, cv.height - fs - 12);
    } catch (e) {}
    VR.raf = requestAnimationFrame(paint);
  };
  const cs = cv.captureStream(30),
    mk = (withAud) => {
      const st = withAud ? new MediaStream([...cs.getVideoTracks(), ...aud]) : cs,
        mime = vrMime(withAud),
        o = { videoBitsPerSecond: 25e5, ...(withAud ? { audioBitsPerSecond: 128e3 } : {}) };
      try {
        return new MediaRecorder(st, mime ? { ...o, mimeType: mime } : o);
      } catch (e) {
        return new MediaRecorder(st);
      }
    };
  let withAud = aud.length > 0,
    r = null;
  try {
    r = mk(withAud);
  } catch (e) {
    withAud = false;
    try {
      r = mk(false);
    } catch (e2) {
      cs.getTracks().forEach((t) => t.stop());
      VR.mic && VR.mic.getTracks().forEach((t) => t.stop());
      VR.mic = null;
      toast(T("Video tidak bisa direkam: ", "Could not record video: ") + (e2.message || e2));
      return;
    }
  }
  Object.assign(VR, { rec: r, cs, chunks: [], t0: performance.now(), audio: withAud });
  r.ondataavailable = (e) => {
    if (e.data && e.data.size) VR.chunks.push(e.data);
  };
  VR.done = new Promise((res) => {
    r.onstop = res;
  });
  r.start(1000);
  paint();
  if (!withAud)
    toast(
      T(
        "Mikrofon tidak diizinkan: video direkam tanpa suara. Izinkan mikrofon untuk situs ini di pengaturan browser.",
        "Microphone not allowed: recording without sound. Allow the microphone for this site in browser settings.",
      ),
    );
  draw();
}
// keep=false: buang rekaman (kamera dimatikan / rekaman dibatalkan)
async function liveVidStop(keep) {
  const r = VR.rec;
  if (!r) return null;
  VR.rec = null;
  cancelAnimationFrame(VR.raf);
  const dur = (performance.now() - VR.t0) / 1000;
  try {
    if (r.state !== "inactive") r.stop();
  } catch (e) {}
  await Promise.race([VR.done, new Promise((res) => setTimeout(res, 5000))]);
  try {
    VR.cs && VR.cs.getTracks().forEach((t) => t.stop());
  } catch (e) {}
  try {
    VR.mic && VR.mic.getTracks().forEach((t) => t.stop());
  } catch (e) {}
  VR.mic = null;
  VR.cs = null;
  const chunks = VR.chunks;
  VR.chunks = [];
  if (!keep || !chunks.length) return null;
  const type = r.mimeType || "video/webm",
    blob = new Blob(chunks, { type }),
    d = new Date(),
    z = (n) => String(n).padStart(2, "0");
  const name =
    (anaState.mode || "latihan") +
    "-" +
    d.getFullYear() +
    z(d.getMonth() + 1) +
    z(d.getDate()) +
    "-" +
    z(d.getHours()) +
    z(d.getMinutes()) +
    (type.includes("mp4") ? ".mp4" : ".webm");
  let share = false;
  try {
    share = !!(
      navigator.canShare && navigator.canShare({ files: [new File([blob], name, { type: type.split(";")[0] })] })
    );
  } catch (e) {}
  return { blob, url: URL.createObjectURL(blob), name, type, dur, audio: VR.audio, share };
}
function vidCardHtml() {
  const x = pmState.vid;
  if (!x) return "";
  const mm = String(Math.floor(x.dur / 60)).padStart(2, "0") + ":" + String(Math.floor(x.dur % 60)).padStart(2, "0");
  return `<div class="sec"><h2>🎬 ${T("Video latihan", "Training video")} <span class="pill">${mm} · ${(x.blob.size / 1048576).toFixed(1)} MB · ${x.audio ? "🔊 " + T("dengan suara", "with sound") : "🔇 " + T("tanpa suara", "no sound")}</span></h2><video src="${x.url}" controls playsinline preload="metadata" style="width:100%;max-height:440px;border-radius:10px;background:#000;display:block"></video><p style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 0">${x.share ? `<button class="btn" data-pm="vidShare">📲 ${T("Simpan ke galeri / bagikan", "Save to gallery / share")}</button>` : ""}<button class="btn ${x.share ? "ghost" : ""}" data-pm="vidDl">⬇️ ${T("Unduh", "Download")}</button><button class="btn ghost dn" data-pm="vidDel">🗑 ${T("Hapus", "Delete")}</button></p><p class="mu" style="font-size:12.5px;margin:6px 0 0">${T("Video hanya ada di perangkat ini dan hilang bila halaman ditutup, jadi simpan dulu. Tidak diunggah ke server.", "The video only exists on this device and is lost when the page closes, so save it first. It is not uploaded.")}</p></div>`;
}
const LIVE_SKEL = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
];
const liveEl = (id) => document.getElementById(id);
// Sesuaikan bingkai dengan arah kamera sebenarnya (portrait atau landscape) supaya gambar tidak melar dan kotak orang tepat
function liveFit(W, w, h) {
  if (!W || !w || !h) return;
  W.style.aspectRatio = w + " / " + h;
  W.style.width = "min(100%, calc(68vh * " + (w / h).toFixed(4) + "))";
}
function liveAttach() {
  const L = liveState;
  if (!L.active || !L.wrap) return;
  const h = liveEl("liveHost");
  if (h && L.wrap.parentNode !== h) {
    h.appendChild(L.wrap);
    try {
      L.video.play();
    } catch (e) {}
  }
}
new MutationObserver(() => {
  if (liveState.active && liveState.wrap && !liveState.wrap.isConnected) liveAttach();
}).observe(document.body, { childList: true, subtree: true });
async function liveOn() {
  const L = liveState;
  if (L.active || L.starting) return;
  L.starting = true;
  L.err = "";
  L.msg = T("Meminta izin kamera...", "Requesting camera permission...");
  pmReset();
  draw();
  const say = (m) => {
    L.msg = m;
    const e = liveEl("liveMsg");
    if (e) e.textContent = m;
  };
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
      throw new Error(
        T(
          "Kamera tidak didukung di browser ini. Buka lewat Safari/Chrome terbaru dengan HTTPS.",
          "Camera is not supported in this browser. Use a recent Safari/Chrome over HTTPS.",
        ),
      );
    const vc = { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } };
    let stream;
    const wantMic = anaState.mode === "poomsae";
    try {
      if (!wantMic) throw new Error("nomic");
      stream = await navigator.mediaDevices.getUserMedia({
        video: vc,
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch (e1) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: vc, audio: false });
      } catch (e2) {
        throw new Error(
          e2 && (e2.name === "NotAllowedError" || e2.name === "SecurityError")
            ? T(
                "Izin kamera ditolak. Aktifkan izin kamera untuk situs ini di pengaturan browser, lalu coba lagi.",
                "Camera permission denied. Enable camera access for this site in browser settings, then try again.",
              )
            : T("Kamera tidak bisa dibuka: ", "Cannot open the camera: ") + ((e2 && e2.message) || e2),
        );
      }
    }
    say(T("Memuat model deteksi gerakan...", "Loading motion model..."));
    const lm = await loadPose(say);
    try {
      await lm.setOptions({ numPoses: 6 });
    } catch (e) {}
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.autoplay = true;
    v.srcObject = stream;
    await new Promise((res) => {
      if (v.readyState >= 1) res();
      else v.onloadedmetadata = res;
    });
    try {
      await v.play();
    } catch (e) {}
    const cv = document.createElement("canvas");
    cv.width = v.videoWidth || 1280;
    cv.height = v.videoHeight || 720;
    cv.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;touch-action:manipulation";
    v.style.cssText = "width:100%;height:100%;display:block;object-fit:fill;background:#000";
    const wrap = document.createElement("div");
    wrap.style.cssText =
      "position:relative;line-height:0;background:#000;border-radius:10px;overflow:hidden;margin:0 auto";
    wrap.appendChild(v);
    wrap.appendChild(cv);
    liveFit(wrap, cv.width, cv.height);
    cv.addEventListener("click", (ev) => {
      if (L.rec) return;
      const r = cv.getBoundingClientRect(),
        x = (ev.clientX - r.left) / r.width,
        y = (ev.clientY - r.top) / r.height;
      const hit = L.tracks
        .filter((t) => t.seen && x >= t.b.x && x <= t.b.x + t.b.w && y >= t.b.y && y <= t.b.y + t.b.h)
        .sort((a, b) => a.b.w * a.b.h - b.b.w * b.b.h)[0];
      if (!hit) return;
      if (L.sel[hit.id]) delete L.sel[hit.id];
      else L.sel[hit.id] = { name: "", sid: "" };
      draw();
    });
    Object.assign(L, {
      stream,
      video: v,
      cv,
      wrap,
      lm,
      tracks: [],
      nextId: 1,
      sel: {},
      bursts: [],
      rec: false,
      autoSel: false,
      lastDetT: 0,
      dtAvg: 0,
    });
    L.hasMic = stream.getAudioTracks().length > 0;
    L.mic = { ring: [], on: false, start: 0, last: 0, pk: 0, peak: 0 };
    if (L.hasMic) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext,
          ac = new AC();
        try {
          await ac.resume();
        } catch (e) {}
        const src = ac.createMediaStreamSource(stream),
          hp = ac.createBiquadFilter(),
          lp = ac.createBiquadFilter(),
          an = ac.createAnalyser();
        hp.type = "highpass";
        hp.frequency.value = 300;
        lp.type = "lowpass";
        lp.frequency.value = 3500;
        an.fftSize = 1024;
        src.connect(hp);
        hp.connect(lp);
        lp.connect(an);
        L.ac = ac;
        L.an = an;
        L.buf = new Float32Array(an.fftSize);
        L.micT = setInterval(liveMicTick, 20);
      } catch (e) {
        L.hasMic = false;
      }
    }
    try {
      if (navigator.wakeLock) L.wake = await navigator.wakeLock.request("screen");
    } catch (e) {}
    L.active = true;
    L.starting = false;
    L.msg = "";
    draw();
    liveAttach();
    liveLoop();
  } catch (err) {
    L.starting = false;
    L.msg = "";
    L.err = err.message || String(err);
    liveOff();
    draw();
  }
}
function liveOff() {
  const L = liveState;
  if (VR.rec) liveVidStop(false);
  clearTimeout(L.loopT);
  clearInterval(L.micT);
  try {
    L.stream && L.stream.getTracks().forEach((t) => t.stop());
  } catch (e) {}
  try {
    L.ac && L.ac.close();
  } catch (e) {}
  try {
    L.wake && L.wake.release();
  } catch (e) {}
  try {
    L.wrap && L.wrap.remove();
  } catch (e) {}
  Object.assign(L, {
    active: false,
    starting: false,
    rec: false,
    stream: null,
    video: null,
    cv: null,
    wrap: null,
    tracks: [],
    sel: {},
    ac: null,
    an: null,
    wake: null,
  });
}
function liveMicTick() {
  const L = liveState,
    an = L.an;
  if (!an || !L.active) return;
  an.getFloatTimeDomainData(L.buf);
  let s = 0;
  for (let i = 0; i < L.buf.length; i++) s += L.buf[i] * L.buf[i];
  const rms = Math.sqrt(s / L.buf.length),
    m = L.mic;
  m.peak = Math.max(m.peak, rms);
  m.ring.push(rms);
  if (m.ring.length > 150) m.ring.shift();
  const floor = [...m.ring].sort((a, b) => a - b)[Math.floor(m.ring.length / 2)] || 0,
    thr = Math.max(floor * 5, 0.02),
    now = performance.now() / 1000;
  if (rms >= thr) {
    if (!m.on) {
      m.on = true;
      m.start = now;
      m.pk = 0;
    }
    m.pk = Math.max(m.pk, rms);
    m.last = now;
  } else if (m.on && now - m.last > 0.06) {
    m.on = false;
    const dur = m.last - m.start + 0.02;
    if (L.rec && dur >= 0.06 && dur <= 0.8)
      L.bursts.push({
        t: Math.round((m.start - L.t0) * 100) / 100,
        dur: Math.round(dur * 100) / 100,
        peak: Math.round(m.pk * 1000) / 1000,
      });
  }
  const bar = liveEl("liveMic");
  if (bar) bar.style.width = Math.min(100, Math.round((rms / Math.max(thr, 0.02)) * 50)) + "%";
  const kc = liveEl("liveKihap");
  if (kc) kc.textContent = L.bursts.length;
}
// seen = orang ini sudah sah (8 frame berturut-turut lolos plausible()). Yang belum sah tidak digambar, tidak bisa dipilih, dan tidak direkam.
function liveTrackStep(dets, now) {
  const L = liveState,
    tr = L.tracks,
    pairs = [];
  // HP lambat (mis. AI mode CPU ±1–2 frame/dtk): jeda antar frame bisa > 0.5 dtk, jadi konfirmasi 8 frame tidak pernah tercapai.
  // Batas jeda mengikuti kecepatan AI di HP ini: minimal 0.5 dtk, atau 2.5x jeda rata-rata; batas hilang minimal 1.2 dtk atau 3x.
  if (L.lastDetT) {
    const d = now - L.lastDetT;
    if (d > 0 && d < 5) L.dtAvg = L.dtAvg ? L.dtAvg * 0.8 + d * 0.2 : d;
  }
  L.lastDetT = now;
  const gap = Math.max(PG.confGap, 2.5 * (L.dtAvg || 0)),
    lost = Math.max(PG.lostT, 3 * (L.dtAvg || 0));
  tr.forEach((t, ti) =>
    dets.forEach((d, di) => {
      const dist = Math.hypot(d.b.cx - t.b.cx, d.b.cy - t.b.cy) / Math.max(t.b.h, 0.15),
        gate = 0.9 * (1 + 0.5 * Math.min(t.miss, 4));
      if (dist > gate) return;
      const ratio = d.b.h / Math.max(t.href, 0.01);
      if (ratio < 0.6 || ratio > 1.6) return;
      pairs.push([dist, ti, di]);
    }),
  );
  pairs.sort((a, b) => a[0] - b[0]);
  const ut = new Set(),
    ud = new Set();
  for (const [, ti, di] of pairs) {
    if (ut.has(ti) || ud.has(di)) continue;
    ut.add(ti);
    ud.add(di);
    const t = tr[ti],
      d = dets[di];
    t.pts = d.pts;
    t.b = d.b;
    t.href = 0.85 * t.href + 0.15 * d.b.h;
    t.miss = 0;
    t.seen = t.cf.step(now, true, gap, lost);
  }
  tr.forEach((t, ti) => {
    if (!ut.has(ti)) {
      t.miss++;
      t.cf.step(now, false, gap, lost);
      t.seen = false;
      t.pts = null;
    }
  });
  dets.forEach((d, di) => {
    if (ud.has(di) || tr.length >= 12 || d.b.h < 0.12) return;
    const cf = poseConfirmer();
    tr.push({
      id: L.nextId++,
      b: d.b,
      href: d.b.h,
      miss: 0,
      cf,
      seen: cf.step(now, true, gap, lost),
      pts: d.pts,
      fr: [],
      moveT: 0,
      frozen: false,
    });
  });
  L.tracks = tr.filter((t) => t.miss < 40 || L.sel[t.id]);
}
function liveRecord(t) {
  const L = liveState;
  Object.keys(L.sel).forEach((id) => {
    const tr = L.tracks.find((x) => x.id === +id);
    if (!tr) return;
    const prev = tr.fr.length ? tr.fr[tr.fr.length - 1] : null;
    tr.fr.push({ t, p: tr.seen ? tr.pts : null });
    if (!tr.moveT) tr.moveT = t;
    if (prev && prev.p && tr.seen && tr.pts) {
      const sh = { x: (tr.pts[11].x + tr.pts[12].x) / 2, y: (tr.pts[11].y + tr.pts[12].y) / 2 },
        hp = { x: (tr.pts[23].x + tr.pts[24].x) / 2, y: (tr.pts[23].y + tr.pts[24].y) / 2 },
        tor = Math.hypot(sh.x - hp.x, sh.y - hp.y),
        dt = t - prev.t;
      // gerbang kinematik: hanya titik yang terlihat jelas, kecepatan <= KIN.vMax, dan sudah berpindah >= KIN.dispMove x torso dari titik awal
      if (tor > 8 && dt > 0) {
        const bk = pmState.view === "belakang",
          anc = tr.anc || (tr.anc = {});
        let moved = false;
        [15, 16, 27, 28].forEach((i) => {
          const a = kinPt(tr.pts, i, bk),
            o = kinPt(prev.p, i, bk);
          if (!a) return;
          if (!anc[i]) anc[i] = { x: a.x, y: a.y };
          if (!o) return;
          const s = Math.hypot(a.x - o.x, a.y - o.y) / tor / dt;
          if (s > 0.5 && s <= KIN.vMax && Math.hypot(a.x - anc[i].x, a.y - anc[i].y) / tor >= KIN.dispMove)
            moved = true;
        });
        if (moved) {
          tr.moveT = t;
          tr.anc = {};
          [15, 16, 27, 28].forEach((i) => {
            const a = kinPt(tr.pts, i, bk);
            if (a) tr.anc[i] = { x: a.x, y: a.y };
          });
        }
      }
    }
    tr.frozen = t - tr.moveT >= 3 && t > 3;
  });
}
function liveDraw(w, h) {
  const L = liveState,
    cv = L.cv;
  if (!cv) return;
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
    liveFit(L.wrap, w, h);
  }
  const ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, w, h);
  const fs = Math.max(14, Math.round(w / 50));
  ctx.font = "700 " + fs + "px sans-serif";
  ctx.textBaseline = "top";
  L.tracks.forEach((t) => {
    if (!t.seen) return;
    const sel = L.sel[t.id],
      c = ANA_COL[(t.id - 1) % ANA_COL.length],
      b = t.b;
    ctx.lineWidth = sel ? 5 : 2;
    ctx.strokeStyle = c;
    ctx.setLineDash(sel ? [] : [8, 6]);
    ctx.strokeRect(b.x * w, b.y * h, b.w * w, b.h * h);
    ctx.setLineDash([]);
    if (sel && t.pts) {
      ctx.lineWidth = 3;
      LIVE_SKEL.forEach(([i, j]) => {
        const p = t.pts[i],
          q = t.pts[j];
        if (p.v > 0.4 && q.v > 0.4) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.stroke();
        }
      });
    }
    const nm = sel ? (pmState.free ? sel.name || "" : (S.find((x) => x.id === sel.sid) || {})._n || "") : "";
    const fz = L.rec && sel && t.frozen && anaState.mode === "poomsae",
      label = (sel ? "✓ " : "") + "#" + t.id + (nm ? " " + nm : "") + (fz ? "  ⏸ >3s" : "");
    const tw = ctx.measureText(label).width + 12;
    ctx.fillStyle = fz ? "#C8102E" : c;
    ctx.fillRect(b.x * w, Math.max(0, b.y * h - fs - 8), tw, fs + 8);
    ctx.fillStyle = "#fff";
    ctx.fillText(label, b.x * w + 6, Math.max(0, b.y * h - fs - 8) + 4);
  });
}
async function liveLoop() {
  const L = liveState;
  if (!L.active) return;
  if (!L.wrap.isConnected) {
    if (++L.offCount > 30) {
      liveOff();
      return;
    }
  } else L.offCount = 0;
  const t00 = performance.now();
  try {
    const v = L.video;
    if (v && v.readyState >= 2 && v.videoWidth) {
      const w = v.videoWidth,
        h = v.videoHeight;
      let r = null;
      try {
        r = L.lm.detect(v);
      } catch (e) {}
      const dets = ((r && r.landmarks) || [])
        .filter((Lm) => plausible(Lm, w, h, { view: pmState.view || "auto" }))
        .map((Lm) => {
          const b = poseBox(Lm);
          return b ? { b, pts: Lm.map((p) => ({ x: p.x * w, y: p.y * h, v: p.visibility })) } : null;
        })
        .filter(Boolean);
      liveTrackStep(dets, performance.now() / 1000);
      if (L.rec) {
        const t = performance.now() / 1000 - L.t0;
        liveRecord(t);
        const tm = liveEl("liveTimer");
        if (tm)
          tm.textContent =
            String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(Math.floor(t % 60)).padStart(2, "0");
        if (t > 300) liveFinish();
      }
      if (!L.rec && !L.autoSel && !Object.keys(L.sel).length) {
        const seen = L.tracks.filter((t) => t.seen);
        if (seen.length === 1 && seen[0].miss === 0) {
          L.sel[seen[0].id] = { name: "", sid: "" };
          L.autoSel = true;
          draw();
        }
      }
      liveDraw(w, h);
      const sn = liveEl("liveSeen");
      if (sn) sn.textContent = L.tracks.filter((t) => t.seen).length;
    }
  } catch (e) {}
  if (L.active) L.loopT = setTimeout(liveLoop, Math.max(10, 100 - (performance.now() - t00)));
}
function liveRec() {
  const L = liveState;
  if (!L.active || L.rec) return;
  if (!Object.keys(L.sel).length) {
    // satu orang di layar: otomatis dipilih
    const seen = L.tracks.filter((t) => t.seen);
    if (seen.length === 1) {
      L.sel[seen[0].id] = { name: "", sid: "" };
      if (!pmState.free) {
        draw();
        return toast(
          T(
            "Pilih murid untuk orang ini, lalu tekan Mulai rekam lagi",
            "Choose the student for this person, then press Start again",
          ),
        );
      }
    }
  }
  const ids = Object.keys(L.sel);
  if (!ids.length)
    return toast(
      T(
        "Tidak ada orang terdeteksi. Pastikan seluruh badan terlihat, atau ketuk orang di layar kamera.",
        "No one detected. Make sure the full body is visible, or tap a person on the camera view.",
      ),
    );
  if (!pmState.free) {
    if (ids.some((id) => !L.sel[id].sid))
      return toast(
        T(
          "Pilih murid untuk tiap orang, atau ganti ke Analisa bebas",
          "Choose a student for each person, or switch to Free analysis",
        ),
      );
    if (
      ids.some((id) => {
        const s = S.find((x) => x.id === L.sel[id].sid);
        return !s || !s.foto;
      })
    )
      return toast(T("Ada murid tanpa izin foto/video", "A student has no photo/video consent"));
  }
  pmReset();
  anaState.multi = null;
  anaState.res = null;
  anaState.err = "";
  L.tracks.forEach((t) => {
    t.fr = [];
    t.moveT = 0;
    t.frozen = false;
    t.anc = null;
  });
  L.bursts = [];
  L.t0 = performance.now() / 1000;
  L.rec = true;
  draw();
  if (pmState.recVid) liveVidStart();
}
async function liveFinish() {
  const L = liveState;
  if (!L.rec) return;
  L.rec = false;
  const dur = performance.now() / 1000 - L.t0,
    vidP = liveVidStop(true),
    vidSet = async () => {
      const x = await vidP;
      if (x) {
        pmState.vid = x;
        window.__anaVid = true;
      }
    };
  const picks = Object.keys(L.sel)
    .map((id) => ({ id: +id, tr: L.tracks.find((x) => x.id === +id), cfg: L.sel[id] }))
    .filter((x) => x.tr);
  if (dur < 3 || !picks.length) {
    await vidSet();
    pmState.err = T(
      "Rekaman terlalu pendek (minimal 3 detik) atau peserta hilang dari layar.",
      "Recording too short (at least 3 seconds) or participants left the frame.",
    );
    liveOff();
    draw();
    return;
  }
  const stubOf = (p) =>
    pmState.free
      ? { id: "", _n: String(p.cfg.name || "").trim() || T("Orang #", "Person #") + p.id, b: "" }
      : S.find((x) => x.id === p.cfg.sid);
  if (anaState.mode !== "poomsae") {
    // Kyorugi / Latihan umum: penilaian sama seperti unggah video
    const mode = anaState.mode;
    const out = picks.map((p) => {
      const st = stubOf(p);
      try {
        return {
          st,
          n: p.id,
          result: poseScore(
            p.tr.fr.map((f) => f.p),
            mode,
            st,
            dur,
            pmState.view,
            p.tr.fr.map((f) => f.t),
          ),
        };
      } catch (err) {
        return { st, n: p.id, error: err.message || String(err) };
      }
    });
    liveOff();
    techLog("ana", {
      mode,
      src: "live",
      multi: out.length > 1,
      view: pmState.view,
      dur: Math.round(dur * 10) / 10,
      subs: out.slice(0, 4).map((o) => ({ ok: !o.error, err: o.error ? String(o.error).slice(0, 120) : "" })),
    }).then(tlKeep);
    if (pmState.free) pmState.fk = out.map((o) => ({ name: o.st._n, result: o.result, error: o.error }));
    else {
      try {
        await anaSaveOut(
          out.filter((o) => o.st && o.st.id),
          mode,
        );
      } catch (err) {
        anaState.err = err.message || String(err);
      }
      if (anaState.err) {
        pmState.err = anaState.err;
        anaState.err = "";
      }
    }
    await vidSet();
    draw();
    uxScroll();
    return;
  }
  const first = picks.map((p) => {
    try {
      return pmTelemetry(p.tr.fr, dur, pmOpts(null)).peaksT;
    } catch (e) {
      return [];
    }
  });
  const audio = !L.hasMic
    ? null
    : !L.bursts.length && L.mic.peak < 0.005
      ? { silent: true, bursts: [] }
      : { silent: false, bursts: L.bursts };
  const aud = pmAttribute(audio, first);
  pmState.multi = picks.map((p, i) => {
    const st = stubOf(p);
    try {
      return { st, n: p.id, rep: pmTelemetry(p.tr.fr, dur, pmOpts(aud[i])), ai: "", aiBusy: false, aiErr: "" };
    } catch (err) {
      return { st, n: p.id, error: err.message || String(err) };
    }
  });
  techLog("ana", {
    mode: "poomsae",
    src: "live",
    multi: picks.length > 1,
    view: pmState.view,
    dur: Math.round(dur * 10) / 10,
    subs: pmState.multi
      .slice(0, 4)
      .map((x) => ({ ok: !!x.rep, err: x.rep ? "" : String(x.error || "").slice(0, 120) })),
  }).then(tlKeep);
  liveOff();
  if (!pmState.free)
    await pmAutoSave(pmState.multi.filter((x) => x.rep && x.st && x.st.id).map((x) => ({ st: x.st, rep: x.rep })));
  await vidSet();
  draw();
  uxScroll();
}
function liveCardHtml() {
  const L = liveState,
    free = pmState.free,
    ids = Object.keys(L.sel),
    portrait = false,
    isP = anaState.mode === "poomsae",
    isK = anaState.mode === "kyorugi";
  let b =
    !L.active && !L.starting
      ? `<div class="note" style="margin-bottom:10px">📱 ${T("Portrait cocok untuk 1 orang; untuk beberapa peserta putar HP ke landscape supaya semuanya masuk layar. Taruh kamera diam dan seluruh badan terlihat.", "Portrait works for 1 person; for several participants rotate to landscape so everyone fits. Keep the camera still with full bodies visible.")} ${T("Kamera boleh di depan, samping, atau belakang badan.", "The camera may be in front, at the side, or behind.")}${isK ? " " + T("Sparring: rekam minimal 20 detik supaya jumlah tendangan dan guard terbaca.", "Sparring: record at least 20 seconds so kick count and guard can be read.") : ""}</div>`
      : "";
  if (L.starting) b += `<p class="mu" id="liveMsg" style="margin:0">${esc(L.msg || "...")}</p>`;
  else if (!L.active) {
    if (pmState.multi || pmState.rep) b += "";
    b += `<p class="mu" style="margin:0 0 10px;font-size:13px">${isP ? T("Kamera menilai langsung beberapa peserta sekaligus. Video tidak diunggah: titik gerak tubuh dan suara Kihap dibaca di perangkat ini. Video latihan bisa disimpan di perangkat bila dicentang.", "The camera scores several participants at once. Video is not uploaded: body points and Kihap sound are read on this device. The training video can be saved on the device if ticked.") : T("Kamera menilai langsung beberapa peserta sekaligus (tinggi tendangan, kuda-kuda" + (isK ? ", guard, dan jumlah tendangan" : "") + "). Video tidak diunggah: titik gerak tubuh dibaca di perangkat ini. Video latihan bisa disimpan di perangkat bila dicentang.", "The camera scores several participants at once (kick height, stance" + (isK ? ", guard and kick count" : "") + "). Video is not uploaded: body points are read on this device. The training video can be saved on the device if ticked.")}</p><button class="btn" data-pm="liveOn">📷 ${T("Nyalakan kamera", "Turn on camera")}</button>`;
  } else {
    b += `<div id="liveHost"></div>`;
    b += isP
      ? `<div style="margin:8px 0;height:6px;background:var(--ln);border-radius:4px;overflow:hidden"><div id="liveMic" style="height:100%;width:0;background:#1E7B4F"></div></div><p class="mu" style="margin:0 0 8px;font-size:12.5px">${L.hasMic ? "🎤 " + T("level suara (Kihap dibaca dari sini)", "sound level (Kihap is read from this)") : "⚠ " + T("Mikrofon tidak aktif: Kihap tidak terbaca, pakai koreksi manual di Pengaturan.", "Microphone not active: Kihap not readable, use the manual override in Settings.")} · 👥 <span id="liveSeen">0</span> ${T("terdeteksi", "detected")}${L.rec ? ` · ⏺ <b id="liveTimer">00:00</b> · 🗣️ <b id="liveKihap">0</b> Kihap` : ""}</p>`
      : `<p class="mu" style="margin:8px 0;font-size:12.5px">👥 <span id="liveSeen">0</span> ${T("terdeteksi", "detected")} · 📐 ${T("Sudut", "Angle")}: ${esc(viewLbl(pmState.view))}${L.rec ? ` · ⏺ <b id="liveTimer">00:00</b>` : ""}</p>`;
    b += L.rec
      ? ""
      : `<p class="mu" style="margin:0 0 8px;font-size:13px">${T("Kalau hanya 1 orang di layar, otomatis terpilih. Untuk beberapa orang, ketuk kotak tiap peserta lalu isi namanya.", "If only 1 person is on screen they are selected automatically. For several people, tap each participant's box and fill in their names.")}</p>`;
    b += ids
      .map((id) => {
        const c = ANA_COL[(id - 1) % ANA_COL.length],
          cfg = L.sel[id];
        return `<div class="row" style="gap:8px;flex-wrap:wrap"><span style="display:flex;align-items:center;gap:8px;flex:1;min-width:220px"><b style="color:${c}">#${id}</b>${free ? `<input data-livename="${id}" value="${esc(cfg.name || "")}" maxlength="40" placeholder="${T("Nama peserta (bebas diisi)", "Participant name (free text)")}" style="flex:1" ${L.rec ? "disabled" : ""}>` : `<select data-livesel="${id}" style="flex:1" ${L.rec ? "disabled" : ""}><option value="">— ${T("pilih murid", "choose student")} —</option>${anaOptsHtml(cfg.sid || "")}</select>`}</span>${L.rec ? "" : `<button type="button" class="btn ghost dn" data-pm="liveRm" data-id="${id}">✕</button>`}</div>`;
      })
      .join("");
    b += L.rec
      ? VR.rec
        ? `<p class="mu" style="margin:8px 0 0;font-size:12.5px">🎬 ${T("Video sedang direkam (kerangka + suara)", "Recording video (skeleton + sound)")}</p>`
        : ""
      : `<label style="display:flex;gap:8px;align-items:center;margin:10px 0 0;font-size:13.5px;cursor:pointer"><input type="checkbox" id="liveVidChk" style="width:auto;margin:0" ${pmState.recVid ? "checked" : ""}> 🎬 ${T("Simpan video latihan (kerangka + suara, hanya di perangkat ini)", "Save training video (skeleton + sound, on this device only)")}</label>`;
    b += `<p style="margin:12px 0 0;display:flex;gap:8px;flex-wrap:wrap">${L.rec ? `<button class="btn dn" data-pm="liveFin">⏹ ${T("Selesai & nilai", "Finish & score")}</button>` : `<button class="btn" data-pm="liveRec">⏺ ${T("Mulai rekam", "Start")} ${ids.length ? "(" + ids.length + " " + T("orang", "people") + ")" : ""}</button><button class="btn ghost" data-pm="liveOff">${T("Matikan kamera", "Turn off camera")}</button>`}</p>`;
  }
  if (L.err) b += `<p style="margin:10px 0 0"><span class="pill warn">${esc(L.err)}</span></p>`;
  return `<div class="sec"><div class="ux-step"><i>2</i>📷 ${T("Kamera live", "Live camera")} · ${esc((UX_HELP[anaState.mode] || UX_HELP.umum)[0])}</div>${b}</div>`;
}
document.addEventListener("change", (e) => {
  if (e.target && e.target.id === "liveVidChk") {
    pmState.recVid = e.target.checked;
    try {
      localStorage.setItem("ana_recvid", pmState.recVid ? "1" : "0");
    } catch (x) {}
  }
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.livename !== undefined) {
    const x = liveState.sel[t.dataset.livename];
    if (x) x.name = t.value.slice(0, 40);
  }
});
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.id === "uxSource") {
    pmState.source = t.value;
    liveOff();
    pmReset();
    draw();
    return;
  }
  if (t.dataset && t.dataset.livesel !== undefined) {
    const x = liveState.sel[t.dataset.livesel];
    if (!x) return;
    if (
      t.value &&
      Object.keys(liveState.sel).some((id) => id !== t.dataset.livesel && liveState.sel[id].sid === t.value)
    ) {
      toast(T("Murid itu sudah dipilih untuk orang lain", "That student is already assigned to someone else"));
      t.value = x.sid || "";
      return;
    }
    x.sid = t.value;
  }
});
function pmResultsHtml() {
  const rep = pmState.rep,
    multi = pmState.multi;
  let out = "";
  if (rep)
    out +=
      pmResultHtml(rep, {
        title: (pmState.free && pmState.repName ? pmState.repName + " · " : "") + pmState.jurus,
        ai: pmState.ai,
        aiBusy: pmState.aiBusy,
        aiErr: pmState.aiErr,
        aiAct: "ai",
        i: "",
      }) +
      `<p style="margin:6px 0 0"><button class="btn ghost" data-pm="copy">📋 ${T("Salin prompt + JSON untuk AI", "Copy prompt + JSON for AI")}</button></p>`;
  if (multi) out += pmMultiHtml(multi);
  return pmSavedHtml() + out;
}
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.id === "anaMode") {
    setTimeout(() => {
      pmReset();
      draw();
    }, 0);
    return;
  }
  if (t.id === "pmTarget") {
    pmState.free = t.value === "free";
    pmReset();
    draw();
    return;
  }
  if (t.id === "uxPeople") {
    pmState.people = t.value;
    pmReset();
    anaState.sel = [];
    anaState.multi = null;
    anaState.res = null;
    if (t.value === "multi" && ROLE === "owner") {
      anaState.pickOn = true;
      if (anaState.file) {
        anaPreview(anaState.prevT);
        return;
      }
    } else {
      anaState.pickOn = false;
      anaState.prev = null;
    }
    draw();
    return;
  }
  if (t.id === "anaFile") {
    pmReset();
    pmState.cache = null;
    draw();
    setTimeout(() => {
      if (uxMulti() && anaState.file) {
        anaState.pickOn = true;
        anaPreview(anaState.prevT);
      }
    }, 60);
    return;
  }
  if (t.id === "pmCtx" || t.id === "pmSlow" || t.id === "pmKihapM") {
    if (t.id === "pmCtx") pmState.ctx = t.value;
    else if (t.id === "pmSlow") pmState.slow = t.value;
    else pmState.kihapManual = t.value;
    pmState.rep = null;
    pmState.multi = null;
    pmState.saved = null;
    pmState.saveErr = "";
    pmState.ai = "";
    draw();
    return;
  }
  if (t.id === "pmJurus") {
    pmState.jurus = t.value;
    pmState.rep = null;
    pmState.multi = null;
    pmState.saved = null;
    pmState.saveErr = "";
    pmState.ai = "";
    try {
      localStorage.setItem("pm_jurus", t.value);
    } catch (x) {}
    draw();
    return;
  }
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "pmKat") pmState.kat = t.value.slice(0, 60);
  else if (t.id === "pmFname") pmState.fname = t.value.slice(0, 40);
  else if (t.dataset && t.dataset.pmname !== undefined) {
    const x = anaState.sel.find((y) => y.n === +t.dataset.pmname);
    if (x) x.name = t.value.slice(0, 40);
  }
});
try {
  const j = localStorage.getItem("pm_jurus");
  if (j && PM_JURUS.includes(j)) pmState.jurus = j;
} catch (e) {}
document.addEventListener(
  "click",
  async (e) => {
    const b = e.target.closest("[data-pm]");
    if (!b) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    const a = b.dataset.pm,
      st = S.find((x) => x.id === anaState.stu),
      kat = pmState.kat || (st && st.b) || "";
    if (a === "liveOn") return liveOn();
    if (a === "liveOff") {
      liveOff();
      pmState.err = "";
      liveState.err = "";
      return draw();
    }
    if (a === "liveRec") return liveRec();
    if (a === "liveFin") return liveFinish();
    if (a === "vidDl" && pmState.vid) {
      const x = pmState.vid,
        el = document.createElement("a");
      el.href = x.url;
      el.download = x.name;
      document.body.appendChild(el);
      el.click();
      el.remove();
      return;
    }
    if (a === "vidShare" && pmState.vid) {
      const x = pmState.vid;
      try {
        await navigator.share({ files: [new File([x.blob], x.name, { type: x.type.split(";")[0] })] });
      } catch (err) {
        if (err && err.name !== "AbortError")
          toast(T("Gagal membagikan, pakai tombol Unduh.", "Sharing failed, use Download."));
      }
      return;
    }
    if (a === "vidDel") {
      if (
        confirm(
          T(
            "Hapus video ini dari layar? Video yang belum disimpan akan hilang.",
            "Remove this video? Unsaved video will be lost.",
          ),
        )
      ) {
        vrClear();
        draw();
      }
      return;
    }
    if (a === "liveRm") {
      delete liveState.sel[b.dataset.id];
      return draw();
    }
    if (a === "go") return uxGo();
    if (a === "reload") {
      anaState.pickOn = true;
      anaState.sel = [];
      anaState.multi = null;
      return anaPreview(anaState.prevT);
    }
    if (a === "undo") {
      const sv = pmState.saved;
      if (!sv) return;
      try {
        await pmUndoEval(sv);
        pmState.saved = null;
        toast(T("Penilaian dibatalkan", "Evaluation undone"));
      } catch (err) {
        toast(T("Gagal membatalkan", "Undo failed"));
      }
      draw();
      return;
    }
    if (a === "copyN") {
      const it = pmState.multi && pmState.multi[+b.dataset.i];
      if (!it || !it.rep) return;
      const txt = pmPrompt(pmState.jurus, (it.st && it.st.b) || pmState.kat || "", it.rep.tel, pmState.ctx);
      try {
        await navigator.clipboard.writeText(txt);
        toast(T("Prompt + JSON disalin, tempel ke AI", "Prompt + JSON copied, paste into an AI"));
      } catch (x) {
        prompt(T("Salin teks di bawah ini:", "Copy the text below:"), txt);
      }
      return;
    }
    if (a === "aiN") {
      const it = pmState.multi && pmState.multi[+b.dataset.i];
      if (!it || !it.rep || it.aiBusy) return;
      it.aiBusy = true;
      it.aiErr = "";
      draw();
      try {
        const r = await fetch("/api/analyze", {
          method: "POST",
          headers: __hdr({ "content-type": "application/json" }),
          body: JSON.stringify({
            mode: "poomsae_wt",
            jurus: pmState.jurus,
            kategori: (it.st && it.st.b) || pmState.kat || "",
            konteks: pmState.ctx,
            durRange: PM_DUR,
            telemetry: it.rep.tel,
            lang,
          }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.report) throw new Error(d.error || "HTTP " + r.status);
        it.ai = d.report;
      } catch (err) {
        it.aiErr = err.message || String(err);
      }
      it.aiBusy = false;
      draw();
      return;
    }
    if (a === "copy" && pmState.rep) {
      const txt = pmPrompt(pmState.jurus, kat, pmState.rep.tel, pmState.ctx);
      try {
        await navigator.clipboard.writeText(txt);
        toast(T("Prompt + JSON disalin, tempel ke AI", "Prompt + JSON copied, paste into an AI"));
      } catch (x) {
        prompt(T("Salin teks di bawah ini:", "Copy the text below:"), txt);
      }
      return;
    }
    if (a === "ai" && pmState.rep) {
      if (pmState.aiBusy) return;
      pmState.aiBusy = true;
      pmState.aiErr = "";
      draw();
      try {
        const r = await fetch("/api/analyze", {
          method: "POST",
          headers: __hdr({ "content-type": "application/json" }),
          body: JSON.stringify({
            mode: "poomsae_wt",
            jurus: pmState.jurus,
            kategori: kat,
            konteks: pmState.ctx,
            durRange: PM_DUR,
            telemetry: pmState.rep.tel,
            lang,
          }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.report) throw new Error(d.error || "HTTP " + r.status);
        pmState.ai = d.report;
      } catch (err) {
        pmState.aiErr = err.message || String(err);
      }
      pmState.aiBusy = false;
      draw();
    }
  },
  true,
);

async function anaSaveOut(out, mode) {
  if (!db) throw new Error(T("Masukkan PIN terlebih dahulu", "Enter PIN first"));
  const date = ymd(),
    ex = findEvalDoc(date, AI_COACH),
    docId = ex ? ex.id : date + "__" + slug(AI_COACH),
    ev = { ...((ex && ex.ev) || {}) },
    items = [];
  for (const o of out) {
    if (o.error) {
      items.push(o);
      continue;
    }
    const entry = {};
    SK_EVAL_FIELDS.forEach((f) => {
      const x = Number(o.result[f.key]);
      if (x >= 1 && x <= 5) entry[f.key] = x;
    });
    if (!Object.keys(entry).length) {
      items.push({
        ...o,
        error: T("Tidak ada aspek yang bisa dinilai dari video ini", "No aspect could be scored from this video"),
      });
      continue;
    }
    const st = o.st,
      old = ev[st.id] || null,
      mm = {};
    SK_EVAL_FIELDS.forEach((f) => {
      const a0 = Number(old && old[f.key]),
        b0 = entry[f.key],
        hasA = Number.isFinite(a0) && a0 >= 1;
      if (b0 && hasA) mm[f.key] = Math.round((a0 + b0) / 2);
      else if (b0) mm[f.key] = b0;
      else if (hasA) mm[f.key] = a0;
    });
    const an = Object.assign({ src: "device", m: mode }, o.result.data || {}, anaCtx(st, date, mode));
    an.cnt = old && old.an && old.an.cnt ? old.an.cnt + 1 : old ? 2 : 1;
    mm.an = an;
    mm.n = "🎥 Analisa video";
    ev[st.id] = mm;
    items.push({ ...o, prev: old, an, saved: true });
  }
  if (items.some((i) => i.saved))
    await db
      .collection("evaluations")
      .doc(docId)
      .set({ date, coach: AI_COACH, updatedAt: ymd() + " " + hm(), ev });
  anaState.multi = { docId, date, items };
  items.filter((i) => i.saved).forEach((i) => anaRecentAdd(i.st.id));
  if (!items.some((i) => i.saved)) anaState.err = items.map((i) => i.error).filter(Boolean)[0] || "";
}
async function anaRunMulti() {
  const asg = anaState.sel.filter((s) => s.sid);
  if (!asg.length)
    return toast(T("Pilih murid untuk orang yang diketuk dulu", "Assign a student to the tapped people first"));
  if (!anaState.file || !anaState.prev) return toast(T("Pilih video dulu", "Choose a video first"));
  if (!db) throw new Error(T("Masukkan PIN terlebih dahulu", "Enter PIN first"));
  const people = asg
    .map((s) => ({ n: s.n, st: S.find((x) => x.id === s.sid), box: anaState.prev.people.find((p) => p.n === s.n) }))
    .filter((p) => p.st && p.box);
  if (people.some((p) => !p.st.foto))
    throw new Error(T("Ada murid tanpa izin foto/video", "A student has no photo/video consent"));
  const myId = ++anaState.runId;
  anaState.busy = true;
  anaState.multi = null;
  anaState.res = null;
  anaState.err = "";
  anaState.msg = T("Mengambil gambar dari video...", "Extracting frames...");
  draw();
  try {
    const mode = anaState.mode;
    const out = await poseAnalyzeMulti(anaState.file, mode, people, anaState.prev.t, (m) => {
      if (myId !== anaState.runId) return;
      anaState.msg = m;
      const bt = document.getElementById("anaMultiBtn");
      if (bt) bt.textContent = "⏳ " + m;
    });
    if (myId !== anaState.runId) return;
    await anaSaveOut(out, mode);
  } catch (err) {
    if (myId === anaState.runId) anaState.err = err.message || String(err);
  }
  if (myId === anaState.runId) {
    anaState.busy = false;
    anaState.msg = "";
    draw();
  }
}
const ANA_ACT = new Set([
  "anaPickOn",
  "anaPickOff",
  "anaPickMark",
  "anaPickRm",
  "anaChip",
  "anaRunMulti",
  "anaUndoMulti",
  "anaCancel",
]);
document.addEventListener(
  "click",
  async (e) => {
    if (ROLE !== "owner") return;
    const b = e.target.closest("[data-a]");
    if (!b || !ANA_ACT.has(b.dataset.a)) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    const a = b.dataset.a;
    try {
      if (a === "anaPickOn") {
        if (!anaState.file) return toast(T("Pilih video dulu", "Choose a video first"));
        anaState.pickOn = true;
        anaState.multi = null;
        anaState.res = null;
        anaState.sel = [];
        await anaPreview(anaState.prevT);
        return;
      }
      if (a === "anaCancel") {
        anaState.runId++;
        anaState.busy = false;
        anaState.msg = "";
        anaState.err = "";
        if (!anaState.prev) anaState.pickOn = false;
        toast(T("Dibatalkan", "Cancelled"));
        return draw();
      }
      if (a === "anaPickOff") {
        anaState.pickOn = false;
        anaState.prev = null;
        anaState.sel = [];
        return draw();
      }
      if (a === "anaPickMark") {
        const n = +b.dataset.i,
          k = anaState.sel.findIndex((s) => s.n === n);
        if (k >= 0) anaState.sel.splice(k, 1);
        else anaState.sel.push({ n, sid: "" });
        return draw();
      }
      if (a === "anaPickRm") {
        const n = +b.dataset.i;
        anaState.sel = anaState.sel.filter((s) => s.n !== n);
        return draw();
      }
      if (a === "anaChip") {
        const id = b.dataset.id;
        if (anaState.pickOn && anaState.sel.length) {
          const t = anaState.sel.find((s) => !s.sid);
          if (!t)
            return toast(T("Semua orang yang diketuk sudah punya murid", "Everyone tapped already has a student"));
          if (anaState.sel.some((s) => s.sid === id))
            return toast(
              T("Murid itu sudah dipilih untuk orang lain", "That student is already assigned to someone else"),
            );
          t.sid = id;
        } else {
          anaState.stu = id;
          anaState.res = null;
          anaState.err = "";
        }
        return draw();
      }
      if (a === "anaRunMulti") {
        if (anaState.busy) return;
        await anaRunMulti();
        return;
      }
      if (a === "anaUndoMulti") {
        const mu = anaState.multi;
        if (!mu || !db) return;
        const ex = findEvalDoc(mu.date, AI_COACH),
          ev2 = { ...((ex && ex.ev) || {}) },
          id0 = ex ? ex.id : mu.docId;
        mu.items
          .filter((i) => i.saved)
          .forEach((i) => {
            if (i.prev) ev2[i.st.id] = i.prev;
            else delete ev2[i.st.id];
          });
        if (Object.keys(ev2).length)
          await db
            .collection("evaluations")
            .doc(id0)
            .set({ date: mu.date, coach: AI_COACH, updatedAt: ymd() + " " + hm(), ev: ev2 });
        else await db.collection("evaluations").doc(id0).delete();
        anaState.multi = null;
        anaState.file = null;
        anaState.prev = null;
        anaState.sel = [];
        anaState.pickOn = false;
        toast(T("Penilaian AI dibatalkan", "AI evaluation undone"));
        return draw();
      }
    } catch (err) {
      anaState.err = err.message || String(err);
      anaState.busy = false;
      anaState.msg = "";
      draw();
    }
  },
  true,
);
document.addEventListener(
  "input",
  (e) => {
    if (ROLE !== "owner" || e.target.id !== "anaFind") return;
    anaState.q = e.target.value;
    document.querySelectorAll("#anaStu,select[data-anasel]").forEach((sel) => {
      const cur = sel.value;
      sel.innerHTML =
        (sel.dataset.anasel !== undefined
          ? `<option value="">— ${T("pilih murid", "choose student")} —</option>`
          : "") + anaOptsHtml(cur);
      sel.value = cur;
    });
  },
  true,
);
document.addEventListener(
  "change",
  (e) => {
    if (ROLE !== "owner") return;
    const t = e.target;
    if (t.dataset && t.dataset.anasel !== undefined) {
      e.stopImmediatePropagation();
      const n = +t.dataset.anasel,
        s = anaState.sel.find((x) => x.n === n);
      if (!s) return;
      if (t.value && anaState.sel.some((x) => x.sid === t.value && x.n !== n)) {
        toast(T("Murid itu sudah dipilih untuk orang lain", "That student is already assigned to someone else"));
        t.value = s.sid || "";
        return;
      }
      s.sid = t.value;
      const bt = document.getElementById("anaMultiBtn");
      if (bt) {
        bt.disabled = !anaCount() || anaState.busy;
        bt.textContent = "🎥 " + T("Analisa ", "Analyze ") + anaCount() + " " + T("murid", "student(s)");
      }
      return;
    }
    if (t.id === "anaT") {
      e.stopImmediatePropagation();
      anaState.prevT = (+t.value || 0) / 100;
      anaState.sel = [];
      anaPreview(anaState.prevT);
      return;
    }
    if (t.id === "anaFile") {
      setTimeout(() => {
        anaState.prev = null;
        anaState.sel = [];
        anaState.multi = null;
        anaState.pickOn = false;
        draw();
      }, 0);
    }
  },
  true,
);

function logoSectionHtml() {
  const real = getRealLogoUri(),
    pend = dataLogoPending,
    shown = pend || getLogoUri();
  const status = pend
    ? `<span class="pill warn">${T("Belum disimpan", "Not saved yet")}</span>`
    : real
      ? `<span class="pill ok">✓ ${T("Logo aktif", "Logo active")}</span>`
      : `<span class="pill">${T("Memakai logo bawaan", "Using default logo")}</span>`;
  return `<div class="sec logo-sec"><h2>🖼️ ${T("Logo Dojang", "Dojang Logo")} ${status}</h2><p class="mu" style="margin:0">${T("Upload logo sekali, otomatis tampil di Dashboard, menu samping, layar PIN, Portal Orang Tua, Portal Pelatih, halaman Profil Pelatih, dan ikon tab browser. Tidak perlu GitHub.", "Upload the logo once and it appears on the Dashboard, sidebar, PIN screen, Parent Portal, Coach Portal, Coach Profile page, and browser tab icon. No GitHub needed.")}</p><div class="logo-prev-row"><div class="logo-prev-box" style="background:#0E1430;color:#fff"><img src="${esc(shown)}" style="width:56px;height:56px;border-radius:50%;background:#fff;padding:4px;object-fit:contain" alt=""><div><b>Dojang HQ</b><br><span style="font-size:12px;color:#9AA4D0">${T("Menu samping", "Sidebar")}</span></div></div><div class="logo-prev-box" style="background:linear-gradient(105deg,#13247C 0 63%,#C8102E 63% 100%);color:#fff;border:0"><img src="${esc(shown)}" style="width:64px;height:64px;border-radius:50%;background:#fff;padding:5px;object-fit:contain;box-shadow:0 6px 18px rgba(0,0,0,.3)" alt=""><div><b>${T("Dashboard & Portal", "Dashboard & Portals")}</b><br><span style="font-size:12px;opacity:.85">Hero</span></div></div><div class="logo-prev-box" style="background:#fff;color:#14182B"><img src="${esc(shown)}" style="width:46px;height:46px;border-radius:50%;object-fit:contain;border:1px solid #DCDFE8;padding:3px" alt=""><div><b>${T("Layar PIN", "PIN screen")}</b><br><span style="font-size:12px;color:#5B6177">${T("Ikon tab", "Tab icon")}</span></div></div></div><input id="logoFileData" type="file" accept="image/png,image/jpeg,image/webp"><p class="mu logo-hint">${T("Disarankan PNG berlatar transparan atau logo bulat. Otomatis diperkecil agar ringan.", "PNG with transparent background or a round logo works best. It is resized automatically.")}</p><p style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap"><button class="btn" data-a="saveLogo">💾 ${T("Simpan Logo", "Save Logo")}</button>${real ? `<button class="btn ghost dn" data-a="delLogo">${T("Hapus Logo", "Remove Logo")}</button>` : ""}</p></div>`;
}
V.dat = () => {
  const logoSec = logoSectionHtml();
  const coachRows = CList.map(
    (c) =>
      `<div class="row"><span><b>🥋 ${esc(c.name || c.id)}</b> ${c.dan ? `<span class="pill dan">${esc(c.dan)}</span>` : ""}</span><span style="display:flex;gap:8px"><button class="btn ghost dn" data-a="delCoach" data-id="${c.id}" data-coach="${esc(c.name || c.id)}">${cfCoach === c.id ? T("Yakin hapus pelatih?", "Confirm delete coach?") : T("Hapus Pelatih", "Delete Coach")}</button>${cfCoach === c.id ? `<button class="btn ghost" data-a="batalDelCoach">${T("Batal", "Cancel")}</button>` : ""}</span></div>`,
  ).join("");
  const stuRows = S.map(
    (s) =>
      `<div class="row"><span><span class="dot" style="background:${s.c}"></span><b>${s.n}</b> <span class="pill">${esc(s.unit)}</span> <span class="mu">${s.b}</span></span><span style="display:flex;gap:8px"><button class="btn ghost dn" data-a="del" data-id="${s.id}">${cf == s.id ? T("Yakin hapus murid?", "Confirm delete student?") : T("Hapus Murid", "Delete Student")}</button>${cf == s.id ? `<button class="btn ghost" data-a="cancel">${T("Batal", "Cancel")}</button>` : ""}</span></div>`,
  ).join("");
  return (
    need() +
    `<div class="top"><div><h1>${T("Data & cadangan", "Data & Backup")}</h1><span class="mu">${T("Simpan cadangan data ke file, pulihkan cadangan, atau kelola penghapusan data murid & pelatih.", "Back up data to a file, restore backups, or manage student & coach record deletion.")}</span></div></div>${logoSec}<div class="sec"><h2>📊 ${T("Unduh Excel", "Download Excel")}</h2><p class="mu">${T("Untuk dibaca, dicetak, atau diolah. Isinya murid, iuran, absensi, penilaian, jadwal, pelatih, serta link Portal Orang Tua dan kata sandinya (nama anak) untuk tiap murid. Berisi nomor WhatsApp dan iuran, jadi simpan untuk Anda sendiri.", "To read, print, or work with. Includes students, tuition, attendance, evaluations, schedules, coaches, plus each student's Parent Portal link and password (the child's name). Contains WhatsApp numbers and tuition, so keep it private.")}</p><button class="btn" data-a="expXls">${T("Unduh Excel (.xlsx)", "Download Excel (.xlsx)")}</button></div><div class="sec"><h2>💾 ${T("Cadangan untuk pemulihan", "Restore backup")}</h2><p class="mu">${T("File .json ini tidak perlu dibuka. Simpan saja, lalu pilih di bagian Impor bila data hilang dan perlu dikembalikan. File Excel tidak bisa dipakai untuk memulihkan data.", "You do not need to open this .json file. Keep it, then choose it under Import if data is lost and must be restored. The Excel file cannot restore data.")}</p><button class="btn ghost" data-a="exp">${T("Unduh cadangan (.json)", "Download backup (.json)")}</button></div><div class="sec"><h2>${T("Impor", "Import")}</h2><p class="mu">${T("Data dengan ID yang sama akan diganti. Data lain tetap ada.", "Records with matching IDs will be replaced. Other records remain intact.")}</p><input type="file" id="impf" accept="application/json,.json"></div><details class="danger"${cfCoach || cfReset || (cf && S.some((z) => z.id == cf)) ? " open" : ""}><summary>⚠️ ${T("Zona berbahaya: hapus data pelatih & murid", "Danger zone: delete coach & student records")}</summary><div class="sec"><h2>🗑️ ${T("Hapus Data Pelatih", "Delete Coach Records")} (${CList.length} ${T("terdaftar", "registered")})</h2><p class="mu">${T("Hapus nama pelatih yang sudah tidak aktif dari daftar cepat dan Portal Pelatih.", "Remove inactive coaches from quick-select and the Coach Portal.")}</p>${coachRows || `<p class="mu">${T("Belum ada data pelatih tambahan di database.", "No additional coach records in database.")}</p>`}${CList.length ? `<p style="margin-top:14px"><button class="btn ghost dn" data-a="resetCol" data-col="coaches">${cfReset === "coaches" ? T("⚠️ KLIK LAGI: Hapus SEMUA Pelatih", "⚠️ CLICK AGAIN: Delete ALL Coaches") : T("Hapus Semua Data Pelatih", "Delete All Coach Records")}</button>${cfReset === "coaches" ? ` <button class="btn ghost" data-a="batalReset">${T("Batal", "Cancel")}</button>` : ""}</p>` : ""}</div><div class="sec"><h2>🗑️ ${T("Hapus Data Murid", "Delete Student Records")} (${S.length} total)</h2><p class="mu">${T("Hapus data murid satu per satu atau bersihkan seluruh data murid sekaligus.", "Delete student records individually or clear all student records at once.")}</p>${stuRows || `<p class="mu">${T("Belum ada data murid.", "No student data yet.")}</p>`}${S.length ? `<p style="margin-top:14px"><button class="btn ghost dn" data-a="resetCol" data-col="students">${cfReset === "students" ? T("⚠️ KLIK LAGI: Hapus SEMUA Murid", "⚠️ CLICK AGAIN: Delete ALL Students") : T("Hapus Semua Data Murid", "Delete All Student Records")}</button>${cfReset === "students" ? ` <button class="btn ghost" data-a="batalReset">${T("Batal", "Cancel")}</button>` : ""}</p>` : ""}</div></details>`
  );
};
// Bagian yang jarang dipakai (js/excel.js, js/cetak.js) baru dimuat saat tombolnya ditekan
const __parts = {};
const loadPart = (src) =>
  (__parts[src] =
    __parts[src] ||
    new Promise((ok, no) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = ok;
      s.onerror = () => {
        delete __parts[src];
        no(new Error("gagal memuat " + src));
      };
      document.head.appendChild(s);
    }));
document.addEventListener("click", async (e) => {
  const b = e.target.closest('[data-a="expXls"]');
  if (!b || b.disabled || ROLE !== "owner") return;
  if (!db) return toast(T("Belum terhubung. Tunggu halaman siap.", "Not connected yet. Please wait."));
  b.disabled = true;
  toast(T("Menyiapkan Excel...", "Preparing Excel..."));
  try {
    await loadPart("/js/excel.js?v=2");
    await unduhExcel();
    toast(T("Excel diunduh", "Excel downloaded"));
  } catch (x) {
    console.warn("excel", x);
    toast(T("Gagal membuat Excel. Coba lagi.", "Failed to create the Excel file. Please try again."));
  }
  b.disabled = false;
});
document.addEventListener("click", async (e) => {
  const b = e.target.closest('[data-a="cetakLap"]');
  if (!b) return;
  try {
    await Promise.all([loadPart("/js/pdf.js?v=3"), loadPart("/js/cetak.js?v=7")]);
    bukaCetak(b.dataset.id || "");
  } catch (x) {
    console.warn("cetak", x);
    toast(T("Gagal membuka layar cetak. Coba lagi.", "Failed to open the print view. Please try again."));
  }
});
document.addEventListener("click", async (e) => {
  const b = e.target.closest('[data-a="exp"]');
  if (!b) return;
  if (!db) return toast(T("Belum terhubung. Tunggu halaman siap.", "Not connected yet. Please wait."));
  try {
    const out = { exported: new Date().toISOString(), data: {} };
    for (const c of DCOL) {
      const q = await db.collection(c).get();
      out.data[c] = q.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    await dlFile("dojang-backup-" + ymd() + ".json", JSON.stringify(out, null, 2));
    localStorage.setItem("dojang_last_backup", new Date().toISOString());
    toast(T("Cadangan dibuat", "Backup created"));
  } catch (x) {
    toast(T("Gagal membuat cadangan", "Failed to create backup"));
  }
});
document.addEventListener(
  "change",
  (e) => {
    const t = e.target;
    if (t.id === "scLogoInp") {
      const f = t.files && t.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        const im = new Image();
        im.onload = () => {
          const scale = Math.min(1, 240 / Math.max(im.width, im.height));
          const cv = document.createElement("canvas");
          cv.width = Math.max(1, Math.round(im.width * scale));
          cv.height = Math.max(1, Math.round(im.height * scale));
          cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
          pendingClubLogo = cv.toDataURL("image/png");
          draw();
        };
        im.src = rd.result;
      };
      rd.readAsDataURL(f);
      return;
    }
  },
  true,
);
document.addEventListener("change", async (e) => {
  const r = e.target.closest && e.target.closest("[data-iurrule]");
  if (!r || !db || ROLE !== "owner") return;
  const mode = r.dataset.iurrule === "prorata" ? "prorata" : "separuh";
  try {
    await db.collection("settings").doc("iuran").set({ mode, updatedAt: new Date().toISOString() });
    toast(mode === "prorata" ? T("✓ Iuran sekarang pro-rata per hari", "✓ Tuition is now pro-rated per day") : T("✓ Iuran kembali ke aturan separuh bulan", "✓ Tuition back to the half-month rule"));
  } catch (x) {
    toast(T("Gagal menyimpan aturan iuran", "Failed to save the tuition rule"));
  }
  draw();
});
document.addEventListener("change", async (e) => {
  if (e.target.id != "impf") return;
  const f = e.target.files[0];
  if (!f) return;
  if (!db) return toast(T("Belum terhubung", "Not connected"));
  try {
    const j = JSON.parse(await f.text());
    const dt = j.data || {};
    let n = 0;
    for (const c of DCOL) {
      for (const r of dt[c] || []) {
        const { id, ...rest } = r;
        await db.collection(c).doc(id).set(rest);
        n++;
      }
    }
    toast(T("Impor selesai: ", "Import complete: ") + n + T(" data", " records"));
    draw();
  } catch (x) {
    toast(T("File tidak valid", "Invalid file"));
  }
  e.target.value = "";
});
