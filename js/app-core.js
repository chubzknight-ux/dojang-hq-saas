// Dojang HQ — inti aplikasi: konstanta, bahasa, sabuk, logo, dan fungsi bantu yang dipakai semua halaman.
// Halaman kecil (Panduan, Bayar langganan) ada di sini; bagian lain dimuat dari js/app-<bagian>.js.

const NL = String.fromCharCode(10);
let CLUB_ID = (new URLSearchParams(location.search).get("club") || localStorage.getItem("dojang_club") || "")
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9_-]/g, "");
const LOGO_KEY = () => "dojang_logo_cache_" + (CLUB_ID || "x");
window.__CLUB_NAME = "";
window.__HEAD = "";
const CN = () => window.__CLUB_NAME || "Dojang HQ";
const CNE = () =>
  CN().replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const HEAD = () => window.__HEAD || "Kepala Pelatih";
function setClubCtx(c, logo) {
  if (!c) return;
  if (window.__lastClub !== c.id) {
    window.__lastClub = c.id;
    window.__stfInit = 0;
    try {
      staffState.loaded = false;
      staffState.list = [];
    } catch (e) {}
  }
  CLUB_ID = c.id || CLUB_ID;
  window.__CLUB_NAME = c.name || "";
  window.__HEAD = c.headCoach || "";
  document.title = "Dojang HQ – " + CN();
  const f = document.getElementById("footName");
  if (f) f.textContent = CN() + " · Dojang HQ";
  if (logo === undefined) logo = c.logo || "";
  window.__LOGO_DATA__ = safeImg(logo);
  applyLogoAll();
}
const BT3 = String.fromCharCode(96).repeat(3);
const AI_COACH = "Analisa Video AI";
const DEFAULT_LOGO =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#13247C"/><stop offset=".62" stop-color="#1D3FA6"/><stop offset=".62" stop-color="#C8102E"/><stop offset="1" stop-color="#C8102E"/></linearGradient></defs><circle cx="100" cy="100" r="96" fill="url(#g)"/><circle cx="100" cy="100" r="86" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3"/><text x="100" y="118" text-anchor="middle" font-family="Impact,Arial Narrow,sans-serif" font-size="74" font-weight="700" fill="#fff">HQ</text><rect x="52" y="140" width="96" height="9" rx="4.5" fill="#111"/><rect x="118" y="140" width="30" height="9" rx="4.5" fill="#fff" opacity=".9"/></svg>',
  );
// Gambar dari data (logo, QRIS) hanya diterima sebagai data URI base64 gambar biasa: teks lain bisa keluar dari atribut src
// dan menjalankan skrip di browser orang lain (mis. logo nakal dari satu klub terbuka di layar Super Admin).
const okImg = (u) => typeof u === "string" && u.length < 3000000 && /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(u);
const safeImg = (u) => (okImg(u) ? u : "");
function getRealLogoUri() {
  return safeImg(window.__LOGO_DATA__) || safeImg(localStorage.getItem(LOGO_KEY())) || "";
}
function getLogoUri() {
  return getRealLogoUri() || DEFAULT_LOGO;
}
function applyLogoAll() {
  const u = getLogoUri();
  const favEl = document.getElementById("appFavicon");
  if (favEl) {
    favEl.href = u;
    favEl.type = u.slice(5, u.indexOf(";")) || "image/png";
  }
  document.documentElement.style.setProperty("--logo-wm", 'url("' + u + '")');
  document.querySelectorAll("img.brand-logo,img.hero-logo,img.pin-logo,img.foot-logo").forEach((img) => {
    if (img.getAttribute("src") !== u) img.src = u;
    img.style.display = "block";
  });
}
applyLogoAll();
const GLOBE_SVG =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
const params = new URLSearchParams(location.search);
const portalId = (params.get("portal") || "")
  .trim()
  .replace(/^\/+|\/+$/g, "")
  .replace(/[.,;:!?)\]]+$/, "")
  .trim();
const coachProfileId = (
  params.get("profil_pelatih") ||
  params.get("coach_profile") ||
  params.get("evaluasi_pelatih") ||
  ""
)
  .trim()
  .replace(/^\/+|\/+$/g, "")
  .replace(/[.,;:!?)\]]+$/, "")
  .trim();
const isCoachPortal = params.has("pelatih") || params.has("coach");
let ROLE = localStorage.getItem("dojang_token") && !localStorage.getItem("dojang_pin") ? "pelatih" : "owner",
  WHO = "",
  gateErr = "",
  PERM = {};
const STAFF_VIEWS = ["dash", "mur", "abs", "tc", "pen", "lap", "jad", "pan"];
let __lastAct = Date.now();
["pointerdown", "keydown", "touchstart", "scroll"].forEach((ev) =>
  addEventListener(
    ev,
    () => {
      __lastAct = Date.now();
    },
    { passive: true, capture: true },
  ),
);
// kalau layar terbuka tapi tidak disentuh: tarik data lebih jarang (hemat kuota & baca database)
const __idleEvery = (a, b) => {
  const i = Date.now() - __lastAct;
  return i > 600000 ? b : i > 120000 ? a : 1;
};
let lang = localStorage.getItem("dojang_lang") || (params.get("lang") === "en" ? "en" : "id");
if (lang !== "id" && lang !== "en") lang = "id";
document.documentElement.lang = lang;
const isEN = () => lang === "en";
const T = (a, b) => (isEN() ? b : a);
const mk = (c, t, n) =>
  n == 1
    ? `linear-gradient(90deg,${c} 0 38%,${t} 38% 62%,${c} 62%)`
    : n == 2
      ? `linear-gradient(90deg,${c} 0 28%,${t} 28% 42%,${c} 42% 58%,${t} 58% 72%,${c} 72%)`
      : c;
const BL_ID = [
  ["Putih", mk("#FFFFFF")],
  ["Kuning", mk("#F2C200")],
  ["Kuning strip", mk("#F2C200", "#2E9E5B", 1)],
  ["Hijau", mk("#2E9E5B")],
  ["Hijau strip", mk("#2E9E5B", "#2457C5", 1)],
  ["Biru", mk("#2457C5")],
  ["Biru strip", mk("#2457C5", "#C8102E", 1)],
  ["Merah", mk("#C8102E")],
  ["Merah strip 1", mk("#C8102E", "#111111", 1)],
  ["Merah strip 2", mk("#C8102E", "#111111", 2)],
  ["Hitam", mk("#111111")],
];
const BL_EN = [
  ["White", mk("#FFFFFF")],
  ["Yellow", mk("#F2C200")],
  ["Yellow stripe", mk("#F2C200", "#2E9E5B", 1)],
  ["Green", mk("#2E9E5B")],
  ["Green stripe", mk("#2E9E5B", "#2457C5", 1)],
  ["Blue", mk("#2457C5")],
  ["Blue stripe", mk("#2457C5", "#C8102E", 1)],
  ["Red", mk("#C8102E")],
  ["Red stripe 1", mk("#C8102E", "#111111", 1)],
  ["Red stripe 2", mk("#C8102E", "#111111", 2)],
  ["Black", mk("#111111")],
];
const getBL = () => (isEN() ? BL_EN : BL_ID);
const SK = ["Poomsae", "Kyorugi", "Kekuatan", "Kelenturan", "Disiplin"],
  RP = 500000;
const SK_EVAL_FIELDS = [
  {
    key: "poomsae",
    skill: "Poomsae",
    legacy: "t",
    id: "Poomsae",
    en: "Poomsae",
    shortId: "Poomsae",
    shortEn: "Poomsae",
  },
  {
    key: "kyorugi",
    skill: "Kyorugi",
    legacy: "t",
    id: "Kyorugi",
    en: "Kyorugi",
    shortId: "Kyorugi",
    shortEn: "Kyorugi",
  },
  {
    key: "kekuatan",
    skill: "Kekuatan",
    legacy: "f",
    id: "Kekuatan",
    en: "Strength",
    shortId: "Kekuatan",
    shortEn: "Strength",
  },
  {
    key: "kelenturan",
    skill: "Kelenturan",
    legacy: "f",
    id: "Kelenturan",
    en: "Flexibility",
    shortId: "Kelenturan",
    shortEn: "Flexibility",
  },
  {
    key: "disiplin",
    skill: "Disiplin",
    legacy: "k",
    id: "Disiplin",
    en: "Discipline",
    shortId: "Disiplin",
    shortEn: "Discipline",
  },
];
const DAN_RANKS = [
  "DAN 1 Kukkiwon",
  "DAN 2 Kukkiwon",
  "DAN 3 Kukkiwon",
  "DAN 4 Kukkiwon",
  "DAN 5 Kukkiwon",
  "DAN 6 Kukkiwon",
  "DAN 7 Kukkiwon",
  "Sabuk Hitam (Poom)",
  "Asisten Pelatih",
];
const skLabel = (k) =>
  isEN()
    ? {
        Poomsae: "Poomsae",
        Kyorugi: "Kyorugi",
        Kekuatan: "Strength",
        Kelenturan: "Flexibility",
        Disiplin: "Discipline",
        Mengajar: "Teaching",
        Teknik: "Technique",
        Komunikasi: "Communication",
        Ketepatan: "Punctuality",
      }[k] || k
    : k;
const genderLabel = (g) => (isEN() ? { "Laki-laki": "Male", "Perempuan": "Female" }[g] || g : g);
const DEFAULT_UNITS = [];
const getBeltCats = () => [
  ["all", T("Semua", "All"), "#888"],
  ["putih", T("Putih", "White"), "#FFFFFF"],
  ["kuning", T("Kuning", "Yellow"), "#F2C200"],
  ["hijau", T("Hijau", "Green"), "#2E9E5B"],
  ["biru", T("Biru", "Blue"), "#2457C5"],
  ["merah", T("Merah", "Red"), "#C8102E"],
  ["hitam", T("Hitam", "Black"), "#111111"],
];
const matchBeltCat = (bi, cat) => {
  if (cat === "all") return true;
  if (cat === "putih") return bi === 0;
  if (cat === "kuning") return bi === 1 || bi === 2;
  if (cat === "hijau") return bi === 3 || bi === 4;
  if (cat === "biru") return bi === 5 || bi === 6;
  if (cat === "merah") return bi === 7 || bi === 8 || bi === 9;
  if (cat === "hitam") return bi === 10;
  return true;
};
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>\"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const ymd = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
// Usia dari tanggal lahir (YYYY-MM-DD). Kalau tanggal lahir kosong/tidak valid, pakai angka usia lama (fb).
const ageOf = (lahir, fb) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(lahir || ""));
  if (!m) return fb;
  const t = ymd();
  let a = +t.slice(0, 4) - +m[1];
  if (t.slice(5) < m[2] + "-" + m[3]) a--;
  return a >= 0 && a < 100 ? a : fb;
};
// ==ULTAH-START== (diuji oleh tests/ultah.test.js: blok ini tidak boleh memakai variabel dari luar)
// Murid yang berulang tahun dalam `days` hari ke depan (hari ini = 0), dari tanggal lahir "YYYY-MM-DD".
// Lahir 29 Februari dirayakan 28 Februari di tahun bukan kabisat. Hasil: [{ s, tgl, dalam, usia }] urut terdekat lalu nama.
const ultahList = (list, today, days = 7) => {
  const rx = /^(\d{4})-(\d{2})-(\d{2})$/, t = rx.exec(String(today || ""));
  if (!t) return [];
  const t0 = Date.UTC(+t[1], +t[2] - 1, +t[3]), out = [];
  const onYear = (y, m, d) => {
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return Date.UTC(y, m - 1, Math.min(d, last));
  };
  for (const s of Array.isArray(list) ? list : []) {
    const b = rx.exec(String((s && s.lahir) || ""));
    if (!b || +b[2] < 1 || +b[2] > 12 || +b[3] < 1 || +b[3] > 31) continue;
    let y = +t[1], at = onYear(y, +b[2], +b[3]);
    if (at < t0) at = onYear(++y, +b[2], +b[3]);
    const dalam = Math.round((at - t0) / 864e5), usia = y - +b[1];
    if (dalam <= days && usia > 0 && usia < 100) out.push({ s, tgl: new Date(at).toISOString().slice(0, 10), dalam, usia });
  }
  return out.sort((a, b) => a.dalam - b.dalam || String(a.s._n || a.s.n || "").localeCompare(String(b.s._n || b.s.n || "")));
};
// ==ULTAH-END==
const fmtTgl = (t) => {
  try {
    return new Date(String(t) + "T00:00:00").toLocaleDateString(isEN() ? "en-GB" : "id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch (e) {
    return String(t);
  }
};
const fmtBulan = (m) => {
  try {
    return new Date(String(m) + "-01T00:00:00").toLocaleDateString(isEN() ? "en-GB" : "id-ID", {
      month: "long",
      year: "numeric",
    });
  } catch (e) {
    return String(m);
  }
};
// Pengumuman yang sedang berlaku (mulai <= hari ini <= sampai) untuk unit tertentu ("" = semua unit)
const umActive = (list, unit) => {
  const t = ymd();
  return (Array.isArray(list) ? list : [])
    .filter(
      (u) =>
        u &&
        String(u.mulai || "") <= t &&
        String(u.sampai || "") >= t &&
        (!u.unit || !unit || unit === "all" || u.unit === unit),
    )
    .sort((a, b) => String(b.mulai || "").localeCompare(String(a.mulai || "")));
};
// endBtn: tampilkan tombol "Akhiri" (khusus admin) untuk menurunkan pengumuman sebelum tanggalnya habis
const umBanner = (list, endBtn) =>
  list.length
    ? list
        .map(
          (u) =>
            `<div class="note" role="note" style="border-left-color:#2457C5"><b>📢 ${esc(u.judul || T("Pengumuman", "Announcement"))}</b>${u.unit ? ` <span class="pill">${esc(u.unit)}</span>` : ""}${u.libur ? ` <span class="pill leave">🏖️ ${T("Libur", "Break")} ${esc(fmtRange(u.liburDari, u.liburSampai))}</span>` : ""}${endBtn && u.id ? ` <button type="button" class="btn ghost" style="padding:2px 10px;font-size:12.5px;margin-left:6px" data-a="umEnd" data-id="${esc(u.id)}">${T("Akhiri", "End now")}</button>` : ""}${u.isi ? `<div style="white-space:pre-line;margin-top:4px">${esc(u.isi)}</div>` : ""}</div>`,
        )
        .join("")
    : "";
// ===== Libur latihan ===== (==LIBUR-START== diuji oleh tests/libur.test.js)
// Pengumuman bisa ditandai libur: {libur:true, liburDari, liburSampai, unit ("" = semua unit), bebasIuran:["YYYY-MM", ...]}.
// Tanggal libur tidak dihitung sebagai sesi (kehadiran tidak turun), kelas berikutnya melompati libur,
// dan bulan di bebasIuran tidak ditagih. Jadi murid tidak perlu dicutikan satu per satu saat libur.
const isYmd = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ""));
const liburOf = (list) =>
  (Array.isArray(list) ? list : []).filter((u) => u && u.libur && isYmd(u.liburDari) && isYmd(u.liburSampai));
// nama unit dibandingkan tanpa beda huruf besar/kecil dan spasi di tepi (sama dengan server)
const unitEq = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
// libur yang berlaku pada tanggal d untuk salah satu unit di units (null = unit mana pun)
const liburOn = (list, units, d) =>
  liburOf(list).find(
    (u) => u.liburDari <= d && u.liburSampai >= d && (!u.unit || units == null || units.some((x) => unitEq(x, u.unit))),
  ) || null;
// bulan m (YYYY-MM) dibebaskan dari iuran untuk murid dengan unit utama `unit`
const bebasIuran = (list, unit, m) =>
  liburOf(list).some(
    (u) => Array.isArray(u.bebasIuran) && u.bebasIuran.indexOf(m) >= 0 && (!u.unit || unitEq(u.unit, unit || "Utama")),
  );
// Periode cuti murid: riwayat cuti yang sudah selesai (cutiHist, dicatat server saat murid diaktifkan lagi)
// ditambah cuti yang sedang berjalan. Selama cuti murid tidak dihitung bolos dan tidak ditagih.
const cutiRanges = (s) => [
  ...(Array.isArray(s && s.cutiHist) ? s.cutiHist : []).filter((r) => r && isYmd(r.dari) && isYmd(r.sampai)),
  ...(s && s.cuti && isYmd(s.cutiTgl) ? [{ dari: s.cutiTgl, sampai: "9999-12-31" }] : []),
];
const inCuti = (s, d) => cutiRanges(s).some((r) => r.dari <= d && d <= r.sampai);
// bulan m bebas iuran karena cuti: cuti menutup minimal separuh hari bulan itu
const cutiMonth = (s, m) => {
  const days = new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate(),
    a = m + "-01",
    b = m + "-" + String(days).padStart(2, "0");
  let n = 0;
  cutiRanges(s).forEach((r) => {
    const x = r.dari > a ? r.dari : a,
      y = r.sampai < b ? r.sampai : b;
    if (x <= y) n += Math.round((Date.parse(y) - Date.parse(x)) / 864e5) + 1;
  });
  return n * 2 >= days;
};
// bulan-bulan yang tersentuh rentang tanggal [a, b]: [{m:"YYYY-MM", full: seluruh bulan libur}]
const monthsIn = (a, b) => {
  const out = [];
  if (!isYmd(a) || !isYmd(b) || b < a) return out;
  let y = +a.slice(0, 4),
    mo = +a.slice(5, 7);
  for (let i = 0; i < 24; i++) {
    const m = y + "-" + String(mo).padStart(2, "0"),
      last = m + "-" + String(new Date(y, mo, 0).getDate()).padStart(2, "0");
    if (m + "-01" > b) break;
    out.push({ m, full: a <= m + "-01" && b >= last });
    mo++;
    if (mo > 12) ((mo = 1), y++);
  }
  return out;
};
const ymdOf = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const fmtRange = (a, b) => (a === b ? fmtTgl(a) : fmtTgl(a) + " – " + fmtTgl(b));
// Libur unit-unit `units` yang SEDANG berjalan hari ini (tanda di baris murid). Dengan `ahead`, ikut juga libur
// yang sudah diumumkan (tanggal tampil sudah mulai) tapi belum mulai: hanya untuk catatan "akan libur".
// Yang paling dekat lebih dulu; null bila tidak ada.
// Murid yang ikut beberapa unit baru ditandai bila SEMUA unitnya libur bersamaan (masih latihan di unit lain =
// tidak libur); rentangnya irisan libur unit-unit itu.
const liburAktif = (list, units, today, ahead) => {
  const L = liburOf(list).filter(
    (u) => u.liburSampai >= today && (u.liburDari <= today || (ahead && String(u.mulai || "9999") <= today)),
  );
  const one = (x) =>
    L.filter((u) => !u.unit || unitEq(x, u.unit)).sort((a, b) => a.liburDari.localeCompare(b.liburDari))[0] || null;
  const hit = (units && units.length ? units : [""]).map(one);
  if (hit.some((h) => !h)) return null;
  const dari = hit.reduce((m, h) => (h.liburDari > m ? h.liburDari : m), ""),
    base = hit.reduce((m, h) => (h.liburSampai < m.liburSampai ? h : m));
  if (dari > base.liburSampai) return null;
  return dari === base.liburDari ? base : { ...base, liburDari: dari };
};
// Fungsi lompat libur untuk jadwal: (kelas, "YYYY-MM-DD") => true bila tanggal itu libur untuk unit kelas tersebut
let LIBUR_SKIP = null;
const liburSkipFor = (list) => {
  const L = liburOf(list);
  return L.length ? (c, d) => !!liburOn(L, [(c && c.unit) || "Utama"], d) : null;
};
// ===== Iuran saat cuti / libur =====
// Aturan per klub (Iuran > Aturan iuran, disimpan di settings/iuran):
//  - "separuh" (bawaan): bulan bebas iuran bila dicentang di pengumuman libur, atau cuti menutup minimal separuh bulan.
//  - "prorata": iuran dipotong sebanding jumlah hari cuti + hari libur (hanya bulan yang dicentang di pengumuman libur),
//    dibulatkan ke Rp 1.000 terdekat. Seluruh bulan cuti/libur = bebas iuran.
const daysInM = (m) => new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
// Tarif unit yang berlaku di bulan m: riwayat tarif (feeHist [{dari:"YYYY-MM", fee}]) supaya bulan lama tetap
// memakai tarif lama setelah tarif dinaikkan. Tanpa m / tanpa riwayat: tarif sekarang (doc.fee).
const feeAt = (doc, m) => {
  const h = doc && Array.isArray(doc.feeHist) ? doc.feeHist.filter((x) => x && /^\d{4}-\d{2}$/.test(String(x.dari)) && Number(x.fee) > 0) : [];
  if (!m || !h.length) return Number(doc && doc.fee) || 0;
  let f = 0;
  h.slice()
    .sort((a, b) => String(a.dari).localeCompare(String(b.dari)))
    .forEach((x) => {
      if (x.dari <= m || !f) f = Number(x.fee);
    });
  return f;
};
// unit: unit yang dihitung (bawaan unit utama murid); libur unit lain tidak memotong iuran unit ini
const feeOffDays = (list, s, m, unit) => {
  const days = daysInM(m),
    a = m + "-01",
    b = m + "-" + String(days).padStart(2, "0"),
    cuti = new Set(),
    lib = new Set();
  const add = (set, x, y) => {
    x = x > a ? x : a;
    y = y < b ? y : b;
    for (let d = +x.slice(8, 10); x <= y && d <= +y.slice(8, 10); d++) set.add(d);
  };
  cutiRanges(s).forEach((r) => add(cuti, r.dari, r.sampai));
  liburOf(list).forEach((u) => {
    if (Array.isArray(u.bebasIuran) && u.bebasIuran.indexOf(m) >= 0 && (!u.unit || unitEq(u.unit, (unit != null ? unit : s && s.unit) || "Utama")))
      add(lib, u.liburDari, u.liburSampai);
  });
  // murid baru: hari sebelum tanggal masuk (s.masuk) tidak ditagih
  const baru = new Set(),
    mk = s && isYmd(s.masuk) ? s.masuk : "";
  if (mk > a) add(baru, a, mk > b ? b : addDaysYmd(mk, -1));
  const off = new Set([...cuti, ...lib, ...baru]).size;
  return { days, off, cuti: cuti.size, libur: lib.size, baru: baru.size };
};
const addDaysYmd = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
// murid baru (separuh bulan): bulan sebelum masuk, atau masuk setelah pertengahan bulan → bulan itu tidak ditagih
const baruMonth = (s, m) => {
  const mk = s && isYmd(s.masuk) ? s.masuk : "";
  if (!mk || mk <= m + "-01") return false;
  if (mk.slice(0, 7) > m) return true;
  return (+mk.slice(8, 10) - 1) * 2 >= daysInM(m);
};
// {amt: yang ditagih, full: tarif penuh, off: hari dipotong, days, why: "" | "libur" | "cuti" (bebas penuh) | "prorata" (sebagian)}
const iurUnit = (list, s, m, fee, mode, unit) => {
  const full = Math.max(0, Number(fee) || 0);
  if (mode === "prorata") {
    const o = feeOffDays(list, s, m, unit);
    if (!o.off) return { amt: full, full, off: 0, days: o.days, why: "" };
    if (o.off >= o.days)
      return { amt: 0, full, off: o.off, days: o.days, why: o.baru >= o.days ? "baru" : o.cuti ? "cuti" : o.libur ? "libur" : "baru" };
    const amt = full ? Math.max(1000, Math.round((full * (o.days - o.off)) / o.days / 1000) * 1000) : 0;
    return { amt: Math.min(full, amt), full, off: o.off, days: o.days, why: "prorata" };
  }
  const why = bebasIuran(list, unit, m) ? "libur" : baruMonth(s, m) ? "baru" : cutiMonth(s, m) ? "cuti" : "";
  return { amt: why ? 0 : full, full, off: 0, days: daysInM(m), why };
};
// fee: angka (satu tarif, unit utama) atau rincian per unit [{u, fee}] dari feeParts: murid 2 unit membayar
// iuran tiap unit, dan libur unit A hanya menghapus / memotong iuran unit A. parts = rincian per unit (murid >1 unit).
const iuranBulan = (list, s, m, fee, mode) => {
  if (!Array.isArray(fee)) return iurUnit(list, s, m, fee, mode, s && s.unit);
  if (fee.length < 2) return iurUnit(list, s, m, fee[0] ? fee[0].fee : 0, mode, fee[0] ? fee[0].u : s && s.unit);
  const parts = fee.map((p) => ({ u: p.u, ...iurUnit(list, s, m, p.fee, mode, p.u) }));
  const amt = parts.reduce((t, p) => t + p.amt, 0),
    full = parts.reduce((t, p) => t + p.full, 0),
    cut = parts.filter((p) => p.why);
  const why =
    !cut.length || amt === full
      ? ""
      : amt === 0 && parts.every((p) => p.why || !p.full)
        ? cut.every((p) => p.why === cut[0].why)
          ? cut[0].why
          : "libur"
        : "prorata";
  return { amt, full, off: Math.max(...parts.map((p) => p.off)), days: daysInM(m), why, parts };
};
// ==LIBUR-END==
// Riwayat kenaikan sabuk (dicatat sejak fitur ini ada): [{bi, t:"YYYY-MM-DD"}]
function beltHistHtml(s) {
  const BL = getBL(),
    h = (Array.isArray(s && s.sabukHist) ? s.sabukHist : [])
      .filter((x) => x && Number.isFinite(+x.bi) && /^\d{4}-\d{2}-\d{2}$/.test(String(x.t || "")))
      .sort((a, b) => String(a.t).localeCompare(String(b.t)));
  if (!h.length) return "";
  return `<h3 style="margin:16px 0 6px">🥋 ${T("Riwayat kenaikan sabuk", "Belt promotion history")}</h3><div style="display:flex;flex-wrap:wrap;gap:6px">${h
    .map((x) => {
      const b = BL[Math.max(0, Math.min(10, +x.bi))];
      return `<span class="pill"><span class="dot" style="background:${b[1]}"></span>${esc(b[0])} · ${esc(fmtTgl(x.t))}</span>`;
    })
    .join("")}</div>`;
}
const hm = () => new Date().toTimeString().slice(0, 5);
// Urutkan kelas dari yang paling dekat waktunya (hari & jam diketik bebas, mis. "Senin & Rabu", "18.00 – 20.00").
// Kelas yang sedang berlangsung dianggap paling dekat; kelas yang hari/jamnya tidak terbaca ditaruh paling akhir.
// ==CLSNEXT-START==
const DAY_RX = [
  [1, /\b(senin|sen|monday|mon)\b/],
  [2, /\b(selasa|sel|tuesday|tue|tues)\b/],
  [3, /\b(rabu|rab|wednesday|wed)\b/],
  [4, /\b(kamis|kam|thursday|thu|thur|thurs)\b/],
  [5, /\b(jum'?at|jum|friday|fri)\b/],
  [6, /\b(sabtu|sab|saturday|sat)\b/],
  [0, /\b(minggu|ahad|min|sunday|sun)\b/],
];
// Pertemuan berikutnya: {mins: menit dari sekarang, day: 0-6, live: sedang berlangsung}; null bila tidak terbaca
function clsNext(c, now) {
  now = now || new Date();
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
  const st = tm[0],
    en = tm[1] > st ? tm[1] : st + 90,
    cur = now.getDay() * 1440 + now.getHours() * 60 + now.getMinutes();
  let best = null;
  const skip = LIBUR_SKIP;
  days.forEach((d) => {
    let a = d * 1440 + st - cur,
      live = false;
    if (d * 1440 + en - cur <= 0) a += 10080;
    else if (a <= 0) live = true;
    // hari libur dilompati ke minggu berikutnya (paling jauh 26 minggu)
    for (let k = 0; skip && k < 26 && skip(c, ymdOf(new Date(now.getTime() + Math.max(a, 0) * 6e4))); k++) {
      a += 10080;
      live = false;
    }
    const m = Math.max(a, 0);
    if (!best || m < best.mins) best = { mins: m, day: d, live };
  });
  return best;
}
// ==CLSNEXT-END==
function clsMinsAway(c, now) {
  const r = clsNext(c, now);
  return r ? r.mins : Infinity;
}
// Teks hari untuk spanduk: "Sedang berlangsung" / "Hari ini" / "Besok (Jumat)" / "Jumat"; bila tidak terbaca, isi kolom hari apa adanya
const DAY_NAMES_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"],
  DAY_NAMES_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function clsWhen(c) {
  const now = new Date(),
    r = clsNext(c, now);
  if (!r) return esc(c && c.h);
  if (r.live) return T("Sedang berlangsung", "In progress");
  const off = Math.floor((now.getHours() * 60 + now.getMinutes() + r.mins) / 1440),
    dn = (isEN() ? DAY_NAMES_EN : DAY_NAMES_ID)[r.day];
  if (off >= 6) return dn + ", " + fmtTgl(ymdOf(new Date(now.getTime() + r.mins * 6e4)));
  return off === 0 ? T("Hari ini", "Today") : off === 1 ? T("Besok", "Tomorrow") + " (" + dn + ")" : dn;
}
const sortNextCls = (list) => {
  const now = new Date();
  return (list || [])
    .map((c, i) => [c, clsMinsAway(c, now), i])
    .sort((a, b) => a[1] - b[1] || a[2] - b[2])
    .map((x) => x[0]);
};
const rp = (n) => "Rp" + (Number(n) || 0).toLocaleString("id-ID");
const addDays = (dStr, days) => {
  const d = new Date(dStr + "T00:00:00");
  d.setDate(d.getDate() + days);
  return ymdOf(d); // tanggal lokal (toISOString bergeser sehari di zona WIB)
};
const wan = (x) => {
  x = String(x || "").replace(/[^0-9]/g, "");
  return x.startsWith("0") ? "62" + x.slice(1) : x;
};
const slug = (s) =>
  String(s || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "item";
const $ = (s) => document.querySelector(s);
// Pemberitahuan dengan tombol "Batalkan" (tampil 10 detik)
let __undoTimer = 0;
function undoToast(msg, onUndo) {
  const box = document.getElementById("undoToast");
  if (!box) return toast(msg);
  document.getElementById("undoMsg").textContent = msg;
  const b = document.getElementById("undoBtn");
  b.textContent = T("Batalkan", "Undo");
  clearTimeout(__undoTimer);
  box.classList.add("on");
  b.onclick = async () => {
    box.classList.remove("on");
    clearTimeout(__undoTimer);
    try {
      await onUndo();
    } catch (e) {
      toast(T("Gagal membatalkan", "Undo failed"));
    }
  };
  __undoTimer = setTimeout(() => box.classList.remove("on"), 10000);
}
function toast(m) {
  const t = $("#toast");
  if (!t) return;
  t.textContent = m;
  t.classList.add("on");
  setTimeout(() => t.classList.remove("on"), 2500);
}
const SK_STYLE = {
  Poomsae: ["#4F7CFF", "🥋"],
  Kyorugi: ["#FF4D6D", "🥊"],
  Kekuatan: ["#FF9F1C", "💪"],
  Kelenturan: ["#2EC4B6", "🤸"],
  Disiplin: ["#A855F7", "🎯"],
  Mengajar: ["#4F7CFF", "📚"],
  Teknik: ["#FF4D6D", "🥋"],
  Komunikasi: ["#FF9F1C", "💬"],
  Ketepatan: ["#2EC4B6", "⏰"],
};
const SK_EN_REV = {
  Strength: "Kekuatan",
  Flexibility: "Kelenturan",
  Discipline: "Disiplin",
  Teaching: "Mengajar",
  Technique: "Teknik",
  Communication: "Komunikasi",
  Punctuality: "Ketepatan",
};
const skStyle = (k, i) => SK_STYLE[k] || [["#4F7CFF", "#FF4D6D", "#FF9F1C", "#2EC4B6", "#A855F7"][(i || 0) % 5], "⭐"];
const skRank = (v) =>
  v >= 80
    ? T("Juara", "Champion")
    : v >= 60
      ? T("Hebat", "Great")
      : v >= 40
        ? T("Berkembang", "Growing")
        : T("Pemula", "Rookie");
function radar(sk) {
  const safeSk = {};
  const rawKeys = Object.keys(sk || {});
  const k = rawKeys.length >= 3 ? rawKeys : SK;
  k.forEach((x) => {
    const v = Number((sk || {})[x]);
    safeSk[x] = Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 50;
  });
  const c = 110,
    r = 74,
    uid = "rg" + Math.random().toString(36).slice(2, 7);
  const pt = (i, v) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / k.length;
    return [(c + (Math.cos(a) * r * v) / 100).toFixed(1), (c + (Math.sin(a) * r * v) / 100).toFixed(1)];
  };
  const ring = (v) => k.map((_, i) => pt(i, v).join(",")).join(" ");
  const avg = Math.round(k.reduce((a, x) => a + safeSk[x], 0) / k.length);
  const defs = `<defs><linearGradient id="${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4F7CFF"/><stop offset=".5" stop-color="#A855F7"/><stop offset="1" stop-color="#FF4D8D"/></linearGradient><filter id="${uid}g" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
  const rings = [20, 40, 60, 80]
    .map(
      (v, i) =>
        `<polygon points="${ring(v)}" fill="none" stroke="var(--ln)" stroke-width="1" opacity="${(0.5 + i * 0.12).toFixed(2)}"/>`,
    )
    .join("");
  const spokes = k
    .map((_, i) => {
      const [p, q] = pt(i, 100);
      return `<line x1="${c}" y1="${c}" x2="${p}" y2="${q}" stroke="var(--ln)" opacity=".6"/>`;
    })
    .join("");
  const own = k.map((x, i) => pt(i, safeSk[x]).join(",")).join(" ");
  const dots = k
    .map((x, i) => {
      const v = safeSk[x],
        [p, q] = pt(i, v),
        col = skStyle(x, i)[0];
      return `<circle cx="${p}" cy="${q}" r="${v >= 95 ? 6 : 4.5}" fill="${col}" stroke="#fff" stroke-width="2"/>${v >= 95 ? `<text x="${p}" y="${+q - 9}" text-anchor="middle" font-size="12">⭐</text>` : ""}`;
    })
    .join("");
  const lb = k
    .map((x, i) => {
      const [p, q] = pt(i, 126),
        [col, em] = skStyle(x, i);
      return `<text x="${p}" y="${q}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${col}">${em} ${esc(skLabel(x))}</text>`;
    })
    .join("");
  return `<div class="radar-wrap"><svg viewBox="-25 -5 270 235" width="100%" style="max-width:340px" role="img" aria-label="${T("Grafik keterampilan", "Skill chart")}: ${k.map((x) => skLabel(x) + " " + safeSk[x]).join(", ")}">${defs}${rings}${spokes}<polygon points="${ring(100)}" fill="none" stroke="#F5C842" stroke-width="2" stroke-dasharray="4 3"/><polygon class="radar-poly" points="${own}" fill="url(#${uid})" fill-opacity=".55" stroke="url(#${uid})" stroke-width="3" stroke-linejoin="round" filter="url(#${uid}g)"/>${dots}${lb}</svg><div class="radar-cap"><b>⭐ ${T("Rata-rata", "Average")} ${avg}</b> · ${skRank(avg)}<br><span>${T("Isi sampai garis emas untuk jadi MAX!", "Fill up to the gold line to reach MAX!")}</span></div></div>`;
}
function decorateSkills(root) {
  (root || document).querySelectorAll(".sk:not([data-d])").forEach((row, i) => {
    const sp = row.querySelector("span"),
      bv = row.querySelector("b");
    if (!sp) return;
    const raw = sp.textContent.trim(),
      key = SK_STYLE[raw] ? raw : SK_EN_REV[raw],
      st = skStyle(key, i);
    row.dataset.d = "1";
    row.style.setProperty("--c", st[0]);
    sp.textContent = st[1] + " " + raw;
    const v = parseInt((bv && bv.textContent) || "0", 10) || 0;
    if (v >= 95) {
      row.classList.add("top");
      if (bv) bv.textContent = "⭐ " + bv.textContent.trim();
    }
  });
}
{
  const _app = document.getElementById("app");
  if (_app) {
    const _mo = new MutationObserver(() => {
      _mo.disconnect();
      try {
        decorateSkills(_app);
      } finally {
        _mo.observe(_app, { childList: true, subtree: true });
      }
    });
    _mo.observe(_app, { childList: true, subtree: true });
  }
}
// HP: angka/judul besar yang terlalu lebar dikecilkan sampai muat (laptop tidak terpengaruh)
function fitBig() {
  const mob = matchMedia("(max-width:760px)").matches;
  document.querySelectorAll("#app .kpi strong,#app .hr b,#app h1").forEach((el) => {
    if (el.dataset.fs0 === undefined) el.dataset.fs0 = el.style.fontSize || "";
    el.style.fontSize = el.dataset.fs0;
    el.style.overflowWrap = "";
    if (!mob || !el.clientWidth) return;
    let fs = parseFloat(getComputedStyle(el).fontSize) || 0,
      n = 0;
    while (el.scrollWidth > el.clientWidth + 1 && fs > 16 && n++ < 40) {
      fs -= 1;
      el.style.fontSize = fs + "px";
    }
    if (el.scrollWidth > el.clientWidth + 1) el.style.overflowWrap = "anywhere";
  });
}
// Aksesibilitas: kotak isian tanpa label diberi nama untuk pembaca layar dari label di dekatnya atau teks contohnya
function autoLabel() {
  document.querySelectorAll("#app input:not([type=hidden]),#app select,#app textarea").forEach((el) => {
    if (
      el.getAttribute("aria-label") ||
      el.getAttribute("aria-labelledby") ||
      (el.labels && el.labels.length) ||
      el.closest("label")
    )
      return;
    let t = "";
    const pv = el.previousElementSibling;
    if (pv && pv.tagName === "LABEL") t = pv.textContent;
    else if (el.parentElement) {
      const lb = el.parentElement.querySelector(":scope>label");
      if (lb) t = lb.textContent;
    }
    t = String(t || el.placeholder || el.title || "")
      .replace(/^[^\p{L}\p{N}]+/u, "")
      .trim();
    if (t) el.setAttribute("aria-label", t.slice(0, 80));
  });
}
{
  let _fr = 0;
  const _q = () => {
    cancelAnimationFrame(_fr);
    _fr = requestAnimationFrame(() => {
      fitBig();
      autoLabel();
    });
  };
  const _a = document.getElementById("app");
  if (_a) new MutationObserver(_q).observe(_a, { childList: true, subtree: true });
  addEventListener("resize", _q);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(_q);
}
// Penilaian: dropdown 1–5 diganti deretan tombol (dropdown asli tetap ada & tersembunyi, jadi penyimpanan tidak berubah)
function segEnhance(root) {
  (root || document).querySelectorAll(".ev select:not([data-segd])").forEach((sel) => {
    sel.dataset.segd = "1";
    const lb = sel.closest("label"),
      w = document.createElement("span");
    w.className = "rate";
    w.setAttribute("role", "group");
    const nm = lb ? String((lb.firstChild && lb.firstChild.textContent) || "").trim() : "";
    if (nm) w.setAttribute("aria-label", nm);
    [1, 2, 3, 4, 5].forEach((n) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = String(n);
      b.dataset.segv = String(n);
      b.setAttribute("aria-pressed", String(sel.value === String(n)));
      if (nm) b.setAttribute("aria-label", nm + " " + n);
      b.disabled = sel.disabled;
      w.appendChild(b);
    });
    sel.after(w);
    sel.classList.add("seg-src");
    if (lb) lb.classList.add("seg-l");
    const ev = sel.closest(".ev");
    if (ev) ev.classList.add("ev-seg");
  });
}
{
  const _a = document.getElementById("app");
  if (_a) {
    const _m = new MutationObserver(() => segEnhance(_a));
    _m.observe(_a, { childList: true, subtree: true });
    segEnhance(_a);
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest(".rate button[data-segv]");
  if (!b) return;
  e.preventDefault();
  const sel = b.parentElement.previousElementSibling;
  if (!sel || sel.tagName !== "SELECT" || sel.disabled) return;
  const v = b.dataset.segv;
  sel.value = sel.value === v ? "" : v;
  b.parentElement
    .querySelectorAll("button")
    .forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.segv === sel.value)));
  sel.dispatchEvent(new Event("change", { bubbles: true }));
});
const kickLabel = (x) =>
  x < 0.2
    ? T("setinggi pinggang atau lebih rendah", "waist height or lower")
    : x < 0.6
      ? T("sekitar perut hingga dada", "about belly to chest")
      : x < 1
        ? T("sekitar dada hingga bahu", "about chest to shoulder")
        : x < 1.25
          ? T("setinggi bahu hingga wajah", "shoulder to face height")
          : T("setinggi kepala", "head height");
function legacyToAn(n) {
  const segs = n
    .split("|")
    .map((x) => x.replace(/🎥/g, "").trim())
    .filter(Boolean);
  let best = null;
  segs.forEach((sg) => {
    const t = sg.replace(/\((?:Estimasi otomatis|Automatic estimate)[^)]*\)\.?/g, "");
    const a = { src: "device" };
    let hit = 0,
      m;
    if ((m = t.match(/(?:Tendangan tertinggi|Highest kick)\s+(.+?)\s*\((\d+)\s*(?:tendangan|kicks)/i))) {
      a.khTxt = m[1];
      a.kicks = +m[2];
      hit++;
    } else if (/Tidak ada tendangan|No clear kick/i.test(t)) {
      a.kicks = 0;
      hit++;
    }
    if ((m = t.match(/(\d+)\s*°/))) {
      a.knee = +m[1];
      hit++;
    }
    if ((m = t.match(/guard[^0-9]{0,20}(\d+)\s*%/i))) {
      a.guard = +m[1] / 100;
      hit++;
    }
    if ((m = t.match(/(\d+(?:\.\d+)?)\s*(?:tendangan\/menit|kicks\/min)/i))) {
      a.kpm = +m[1];
      a.m = "kyorugi";
      hit++;
    }
    if ((m = t.match(/(?:Saran|Tips):\s*([\s\S]+)$/i)))
      a.tipsTxt = m[1]
        .split(";")
        .map((x) => x.trim())
        .filter((x) => x.length >= 20);
    if (hit) best = a;
  });
  if (!best) return null;
  best.cnt = segs.length;
  if (n.length >= 590 && !/[.!?]\s*$/.test(n) && best.tipsTxt && best.tipsTxt.length) best.tipsTxt.pop();
  return best;
}
const _KW =
  "wajib|penting|harus|segera|prioritas|must|important|priority|footwork|basic kicking drill|reaction drill|kicking drill|poomsae|kyorugi|taegeuk(?:\\s*\\d+)?(?:\\s*jang)?|dollyo chagi|dwi chagi|ap chagi|yeop chagi|naeryeo chagi|momtong|olgul|makki|ap kubi|dwit kubi|speed kicking";
const _BOLD = new RegExp(
  "\\*\\*.+?\\*\\*|\\([^)]{1,40}\\)|\\b(?:" + _KW + ")\\b|\\d+(?:[.,]\\d+)?\\s?(?:x|×|kali|menit|detik|set|rep)",
  "gi",
);
function coachNoteHtml(n) {
  const t = String(n || "")
    .replace(/\r/g, "")
    .trim();
  if (!t) return "";
  const parts = t
    .replace(/([.!?])\s+/g, "$1\n")
    .split(/\n+|;\s*/)
    .map((p) =>
      p
        .replace(/\b(dan|and|atau|or|dengan|with)(?=[A-Z])/g, "$1 ")
        .replace(/\)(?=[A-Za-z])/g, ") ")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean)
    .slice(0, 6);
  const rows = parts
    .map((p) => {
      let cnt = 0;
      const html = esc(p.charAt(0).toUpperCase() + p.slice(1)).replace(_BOLD, (m) => {
        if (m.indexOf("**") === 0) return "<b>" + m.slice(2, -2) + "</b>";
        if (cnt >= 2) return m;
        cnt++;
        return m.charAt(0) === "(" ? "(<b>" + m.slice(1, -1) + "</b>)" : "<b>" + m + "</b>";
      });
      return `<div class="cn-line">${html}</div>`;
    })
    .join("");
  return `<div class="cn-note"><div class="an-head"><span class="cn-tag">🥋 ${T("Catatan Pelatih", "Coach's Note")}</span></div>${rows}</div>`;
}
// ===== Kalimat hasil Analisa Video (mesin di perangkat) =====
// Berbasis aturan, tetapi: memakai nama & sabuk murid, 5 tingkat per ukuran, membandingkan dengan video sebelumnya,
// beberapa variasi kalimat per keadaan (dipilih tetap per video), dan saran latihan sesuai Poomsae/Kyorugi & usia.
const _anaLvl = (x, cuts) => 1 + cuts.filter((c) => x >= c).length;
function _anaSeed(an) {
  const s = [an.nm, an.kicks, an.kh, an.knee, an.guard, an.kpm, an.cnt, an.m].join("|");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function _anaPick(an, slot, list) {
  let h = (_anaSeed(an) ^ Math.imul(slot + 1, 0x9e3779b9)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return list[(h >>> 0) % list.length];
}
const _ANA_MON_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"],
  _ANA_MON_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const _anaDate = (d) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || ""));
  return m ? +m[3] + " " + (isEN() ? _ANA_MON_EN : _ANA_MON_ID)[+m[2] - 1] : "";
};
// set × repetisi dan lama tahan (detik) menurut usia
const _anaReps = (an) => {
  const a = Number(an.age) || 0;
  return a && a <= 8
    ? { s: 2, r: 8, t: 15 }
    : a && a <= 12
      ? { s: 3, r: 10, t: 20 }
      : a
        ? { s: 3, r: 15, t: 30 }
        : { s: 3, r: 10, t: 20 };
};
function anaDeviceText(an) {
  const L = (id, en) => (isEN() ? en : id);
  const nm = String(an.nm || "").trim(),
    R = _anaReps(an),
    kyo = an.m === "kyorugi";
  const BLx = getBL(),
    belt = an.bi != null && BLx[an.bi] ? String(BLx[an.bi][0]).toLowerCase() : "";
  const o = {
    N: nm || L("Murid", "The student"),
    m: nm || L("murid", "the student"),
    ms: nm ? nm + "'s" : "the student's",
    Ms: nm ? nm + "'s" : "The student's",
    bs: belt ? L(" untuk sabuk " + belt, " for a " + belt + " belt") : "",
    s: R.s,
    r: R.r,
    t: R.t,
    pd: an.prev ? _anaDate(an.prev.d) : "",
  };
  const F = (s) => s.replace(/\{(\w+)\}/g, (_, k) => (o[k] == null ? "" : String(o[k])));
  const good = [],
    grow = []; // [prioritas, teks]; angka kecil = ditampilkan lebih dulu
  const say = (arr, pri, slot, variants) => arr.push([pri, F(_anaPick(an, slot, variants))]);
  const P = an.prev || null;

  // ---- tendangan ----
  if (an.kicks > 0 && an.kh != null) {
    o.h = kickLabel(an.kh);
    const tier =
      an.bi != null
        ? _anaLvl(an.kh - (0.35 + 0.075 * (Number(an.bi) || 0)), [-0.35, -0.1, 0.15, 0.4])
        : _anaLvl(an.kh, [0.2, 0.45, 0.75, 1.05]);
    if (tier === 5)
      say(good, 2, 1, [
        L(
          "{N} menendang {h} — jauh di atas target{bs}. Luar biasa!",
          "{N} kicks {h} — well above the target{bs}. Outstanding!",
        ),
        L("Tendangan {m} sudah {h}, melampaui harapan{bs}.", "{Ms} kicks reach {h}, beyond what's expected{bs}."),
        L(
          "Kelenturan {m} terlihat jelas: tendangannya mencapai {h}, jauh di atas rata-rata{bs}.",
          "{Ms} flexibility shows: kicks reach {h}, far above average{bs}.",
        ),
      ]);
    else if (tier === 4)
      say(good, 2, 1, [
        L("{N} sudah menendang {h}, di atas rata-rata{bs}.", "{N} already kicks {h}, above average{bs}."),
        L(
          "Tendangan {m} mencapai {h} — lebih tinggi dari target{bs}.",
          "{Ms} kicks reach {h} — higher than the target{bs}.",
        ),
        L(
          "Tinggi tendangan {m} ({h}) sudah melewati target{bs}.",
          "{Ms} kick height ({h}) is already past the target{bs}.",
        ),
      ]);
    else if (tier === 3) {
      say(good, 3, 1, [
        L("Tinggi tendangan {m} ({h}) sudah sesuai{bs}.", "{Ms} kick height ({h}) is right on track{bs}."),
        L("{N} menendang {h}, pas dengan target{bs}.", "{N} kicks {h}, right on target{bs}."),
        L("Tendangan {m} sudah {h} — sesuai harapan{bs}.", "{Ms} kicks are {h} — as expected{bs}."),
      ]);
      say(
        grow,
        3,
        2,
        kyo
          ? [
              L(
                "Langkah berikutnya untuk tendangan: {s} × {r} dollyo chagi ke mitt yang dipegang sedikit lebih tinggi dari tendangan sekarang.",
                "Next step for kicks: {s} × {r} dollyo chagi to a mitt held slightly above the current kick height.",
              ),
              L(
                "Supaya tendangan makin tinggi: angkat lutut setinggi mungkin sebelum memutar pinggul, {s} × {r} tiap kaki.",
                "To kick higher: lift the knee as high as possible before turning the hip, {s} × {r} per leg.",
              ),
              L(
                "Tambahkan {s} × {r} tendangan ke target setinggi dada, naikkan targetnya sedikit tiap minggu.",
                "Add {s} × {r} kicks to a chest-high target, raising it a little each week.",
              ),
            ]
          : [
              L(
                "Langkah berikutnya: angkat lutut lebih tinggi sebelum menendang. Coba {s} × {r} ap chagi pelan ke target setinggi dada.",
                "Next step: lift the knee higher before kicking. Try {s} × {r} slow ap chagi to a chest-high target.",
              ),
              L(
                "Supaya tendangan di jurus makin tinggi: ayunan kaki (leg swing) depan & samping {s} × {r} tiap kaki sebelum latihan.",
                "For higher kicks in forms: front & side leg swings, {s} × {r} per leg before training.",
              ),
              L(
                "Latih ap chagi sambil berpegangan pada dinding, {s} × {r} tiap kaki, fokus lutut naik dulu baru menendang.",
                "Practise ap chagi holding a wall, {s} × {r} per leg, knee up first, then kick.",
              ),
            ],
      );
    } else if (tier === 2)
      say(grow, 2, 3, [
        L(
          "Tendangan {m} baru {h}, sedikit di bawah target{bs}. Latihan: peregangan pinggul tahan {t} detik × 3, lalu {s} × {r} tendangan pelan ke target yang dinaikkan bertahap.",
          "{Ms} kicks are {h}, a little below the target{bs}. Drill: hip stretches held {t} s × 3, then {s} × {r} slow kicks to a target raised step by step.",
        ),
        L(
          "Tinggi tendangan {m} ({h}) masih bisa naik. Rutin split samping {t} detik × 3 dan {s} × {r} ayunan kaki setiap hari.",
          "{Ms} kick height ({h}) can still go up. Daily side splits {t} s × 3 and {s} × {r} leg swings.",
        ),
        L(
          "{N} menendang {h}; targetnya sedikit lebih tinggi{bs}. Coba latihan kupu-kupu (butterfly) {t} detik × 3 dan {s} × {r} tendangan ke target setinggi perut lalu dada.",
          "{N} kicks {h}; the target is a bit higher{bs}. Try butterfly stretches {t} s × 3 and {s} × {r} kicks to a belly- then chest-high target.",
        ),
      ]);
    else
      say(grow, 1, 3, [
        L(
          "Tendangan {m} masih {h}, jadi kelenturan pinggul perlu jadi fokus utama. Setiap hari: peregangan kupu-kupu dan split tahan {t} detik × 3, lalu {s} × {r} ayunan kaki.",
          "{Ms} kicks are still {h}, so hip flexibility should be the main focus. Daily: butterfly and split stretches held {t} s × 3, then {s} × {r} leg swings.",
        ),
        L(
          "Fokus utama {m}: menaikkan tendangan yang masih {h}. Mulai dengan peregangan {t} detik × 3 setiap pagi dan {s} × {r} tendangan pelan ke target rendah.",
          "{Ms} main focus: raising kicks that are still {h}. Start with {t} s × 3 stretches each morning and {s} × {r} slow kicks to a low target.",
        ),
        L(
          "Tendangan {m} ({h}) perlu ditingkatkan{bs}. Latihan bertahap: angkat lutut setinggi pinggang {s} × {r}, baru kemudian tendang lurus.",
          "{Ms} kicks ({h}) need work{bs}. Step by step: knee lifts to waist height {s} × {r}, then extend the kick.",
        ),
      ]);
  } else if (an.kicks > 0 && an.khTxt) {
    // hasil lama yang hanya menyimpan teks tinggi tendangan
    const strong = /bahu|wajah|kepala|shoulder|face|head/i.test(an.khTxt),
      weak = /pinggang|waist/i.test(an.khTxt);
    if (strong) good.push([2, L("Tendangan sudah tinggi (", "Kicks are already high (") + an.khTxt + ")"]);
    else if (weak)
      grow.push([
        2,
        L(
          "Tinggi tendangan masih bisa ditambah. Peregangan pinggul akan membantu.",
          "Kick height can still grow. Hip stretching will help.",
        ),
      ]);
  } else if (an.kicks === 0 && kyo)
    say(grow, 4, 4, [
      L(
        "Belum ada tendangan yang terlihat jelas. Untuk video berikutnya, rekam dari samping dengan seluruh badan terlihat.",
        "No clear kick was seen. Next time, film from the side with the whole body in frame.",
      ),
      L(
        "Tendangan belum terdeteksi di video ini. Coba rekam saat {m} menendang ke mitt, kamera diam di samping.",
        "No kicks detected in this video. Try filming while {m} kicks a mitt, camera still and to the side.",
      ),
      L(
        "Tidak ada tendangan yang terlihat jelas — pastikan kaki tidak terpotong di tepi layar saat merekam.",
        "No clear kicks were visible — make sure the feet aren't cut off at the edge of the frame.",
      ),
    ]);

  // ---- kuda-kuda (sudut lutut; makin kecil = makin rendah) ----
  if (an.knee != null) {
    const tier = 1 + [170, 160, 150, 135].filter((x) => an.knee < x).length;
    if (tier === 5)
      say(good, 2, 5, [
        L(
          "Kuda-kuda {m} rendah dan kokoh sekali — dasar yang sangat kuat.",
          "{Ms} stance is very low and solid — a really strong base.",
        ),
        L("{N} punya kuda-kuda yang dalam dan stabil. Pertahankan!", "{N} has a deep, stable stance. Keep it up!"),
        L(
          "Kuda-kuda {m} sangat baik: rendah, kokoh, dan seimbang.",
          "{Ms} stance is excellent: low, solid and balanced.",
        ),
      ]);
    else if (tier === 4)
      say(good, 2, 5, [
        L("Kuda-kuda {m} sudah rendah dan stabil.", "{Ms} stance is already low and stable."),
        L(
          "{N} menjaga kuda-kuda dengan baik — lutut tertekuk dan badan seimbang.",
          "{N} holds the stance well — knees bent and body balanced.",
        ),
        L("Kuda-kuda {m} kokoh{bs}.", "{Ms} stance is solid{bs}."),
      ]);
    else if (tier === 3) {
      say(good, 4, 5, [
        L("Kuda-kuda {m} sudah cukup baik.", "{Ms} stance is fairly good."),
        L(
          "{N} sudah menekuk lutut dengan cukup baik saat kuda-kuda.",
          "{N} bends the knees reasonably well in stance.",
        ),
        L("Kuda-kuda {m} cukup stabil{bs}.", "{Ms} stance is fairly stable{bs}."),
      ]);
      say(
        grow,
        3,
        6,
        kyo
          ? [
              L(
                "Supaya lebih kokoh saat tarung: tahan kuda-kuda tarung sambil memantul ringan {t} detik × 3.",
                "For a firmer fighting stance: hold it while bouncing lightly, {t} s × 3.",
              ),
              L(
                "Tekuk lutut sedikit lagi saat bergerak maju-mundur; latih step {s} × {t} detik.",
                "Bend the knees a bit more when stepping in and out; practise steps {s} × {t} s.",
              ),
              L(
                "Latih squat {s} × {r} agar kaki lebih kuat menahan kuda-kuda tarung.",
                "Do {s} × {r} squats so the legs hold the fighting stance better.",
              ),
            ]
          : [
              L(
                "Supaya lebih kokoh, tekuk lutut sedikit lagi. Latihan: tahan ap kubi {t} detik × 3 tiap kaki.",
                "To be more solid, bend the knee a little more. Drill: hold ap kubi {t} s × 3 per leg.",
              ),
              L(
                "Latih perpindahan jurus pelan-pelan sambil menjaga lutut tetap tertekuk, {s} kali satu jurus penuh.",
                "Practise the form slowly keeping the knees bent, {s} full run-throughs.",
              ),
              L(
                "Tahan juchum seogi {t} detik × 3 agar kuda-kuda di jurus makin rendah.",
                "Hold juchum seogi {t} s × 3 to lower the stance in forms.",
              ),
            ],
      );
    } else if (tier === 2)
      say(grow, 2, 6, [
        L(
          "Kuda-kuda {m} masih agak tinggi. Latihan: squat {s} × {r} dan tahan juchum seogi {t} detik × 3.",
          "{Ms} stance is still a bit high. Drill: {s} × {r} squats and hold juchum seogi {t} s × 3.",
        ),
        L(
          "{N} perlu menekuk lutut lebih dalam saat kuda-kuda. Coba tahan ap kubi {t} detik × 3 tiap kaki di depan cermin.",
          "{N} needs to bend the knees deeper in stance. Hold ap kubi {t} s × 3 per leg in front of a mirror.",
        ),
        L(
          "Kuda-kuda {m} bisa lebih rendah. Lompatan squat (squat jump) {s} × {r} akan menguatkan kaki.",
          "{Ms} stance can go lower. {s} × {r} squat jumps will strengthen the legs.",
        ),
      ]);
    else
      say(grow, 1, 6, [
        L(
          "Lutut {m} masih hampir lurus saat kuda-kuda. Mulai dengan juchum seogi {t} detik × 3 dan squat {s} × {r}, sambil dicek di depan cermin.",
          "{Ms} knees are almost straight in stance. Start with juchum seogi {t} s × 3 and {s} × {r} squats, checking in a mirror.",
        ),
        L(
          "Fokus kuda-kuda: {m} masih berdiri terlalu tegak. Latih tekuk lutut sampai tidak terlihat jari kaki, tahan {t} detik × 3.",
          "Stance focus: {m} still stands too upright. Bend until the toes are hidden by the knee, hold {t} s × 3.",
        ),
        L(
          "Kuda-kuda {m} perlu banyak dilatih. Squat {s} × {r} setiap hari akan sangat membantu.",
          "{Ms} stance needs a lot of work. Daily {s} × {r} squats will help a lot.",
        ),
      ]);
  }

  // ---- guard (khusus Kyorugi) ----
  if (an.guard != null) {
    const tier = _anaLvl(an.guard, [0.2, 0.4, 0.6, 0.8]);
    if (tier === 5)
      say(good, 2, 7, [
        L(
          "Tangan {m} hampir selalu di posisi guard — disiplin bertahan yang bagus sekali.",
          "{Ms} hands are almost always in guard — excellent defensive discipline.",
        ),
        L("Guard {m} sangat rapi sepanjang video.", "{Ms} guard stays very tidy throughout."),
        L("{N} tidak lupa menjaga guard, bahkan saat menendang.", "{N} keeps the guard up even while kicking."),
      ]);
    else if (tier === 4)
      say(good, 2, 7, [
        L("Guard {m} terjaga baik sepanjang latihan.", "{Ms} guard is held well throughout."),
        L("{N} menjaga tangan di posisi guard dengan baik.", "{N} keeps the hands in guard well."),
        L("Posisi guard {m} sudah bagus.", "{Ms} guard position is good."),
      ]);
    else if (tier === 3) {
      say(good, 4, 7, [
        L("Guard {m} sudah cukup terjaga.", "{Ms} guard is held fairly well."),
        L("{N} sudah sering menjaga guard.", "{N} keeps the guard up most of the time."),
        L("Tangan {m} cukup sering di posisi guard.", "{Ms} hands are in guard fairly often."),
      ]);
      say(grow, 3, 8, [
        L(
          "Perhatikan tangan setelah menendang — sering turun. Latihan: shadow kyorugi {s} ronde × 1 menit, tangan kembali ke dagu setelah tiap tendangan.",
          "Watch the hands after kicking — they often drop. Drill: {s} rounds × 1 min shadow sparring, hands back to the chin after each kick.",
        ),
        L(
          "Biasakan tangan kembali ke guard setelah menendang: {s} × {r} tendangan dengan tangan tetap di dagu.",
          "Make hands return to guard after kicks: {s} × {r} kicks keeping hands at the chin.",
        ),
        L(
          "Latihan guard: {s} × {t} detik bergerak maju-mundur, pelatih menepuk ringan bila tangan turun.",
          "Guard drill: {s} × {t} s stepping in and out, coach taps lightly whenever hands drop.",
        ),
      ]);
    } else
      say(grow, tier, 8, [
        L(
          "Tangan {m} sering turun saat bergerak dan menendang. Latihan: step maju-mundur {s} × {t} detik dengan tangan menempel di guard, lalu {s} × {r} tendangan sambil menahan guard.",
          "{Ms} hands often drop while moving and kicking. Drill: step in and out {s} × {t} s with hands glued to guard, then {s} × {r} kicks holding the guard.",
        ),
        L(
          'Guard {m} perlu dilatih: ingatkan "tangan di dagu" setiap kali selesai menendang. Shadow kyorugi {s} ronde × 1 menit.',
          '{Ms} guard needs work: remind "hands at chin" after every kick. Shadow sparring {s} rounds × 1 min.',
        ),
        L(
          "{N} masih sering lupa menjaga guard. Latih {s} × {r} tendangan dengan memegang ujung sabuk di dagu agar tangan tidak turun.",
          "{N} often forgets the guard. Practise {s} × {r} kicks holding the belt ends at the chin so the hands stay up.",
        ),
      ]);
  }

  // ---- tempo serangan (khusus Kyorugi) ----
  if (an.kpm != null) {
    const tier = _anaLvl(an.kpm, [0.5, 3, 6, 10]);
    if (tier >= 4)
      say(good, 3, 9, [
        L("{N} aktif menyerang dengan tempo yang bagus.", "{N} attacks actively at a good pace."),
        L("Tempo serangan {m} tinggi dan berani.", "{Ms} attacking pace is high and confident."),
        L("{N} tidak ragu menyerang — temponya bagus.", "{N} doesn't hesitate to attack — good pace."),
      ]);
    else if (tier <= 2)
      say(grow, 3, 9, [
        L(
          "Serangan {m} masih jarang. Latihan: kombinasi 2 tendangan cepat ke mitt {s} × {r}.",
          "{Ms} attacks are still rare. Drill: fast 2-kick combos to a mitt {s} × {r}.",
        ),
        L(
          "Ajak {m} lebih berani menyerang: {s} ronde × 30 detik menendang mitt terus-menerus.",
          "Encourage {m} to attack more: {s} rounds × 30 s of continuous mitt kicks.",
        ),
        L(
          "Tambah tempo: {s} × {r} tendangan cepat bergantian kiri-kanan ke mitt.",
          "Build pace: {s} × {r} fast alternating left-right mitt kicks.",
        ),
      ]);
  }

  // ---- perbandingan dengan video sebelumnya ----
  if (P) {
    if (an.kh != null && P.kh != null && an.kicks > 0) {
      const d = an.kh - P.kh;
      o.ph = kickLabel(P.kh);
      if (d >= 0.1)
        say(
          good,
          1,
          10,
          o.ph !== o.h
            ? [
                L(
                  "Ada kemajuan: tendangan {m} naik dari {ph} ({pd}) menjadi {h}.",
                  "Progress: {ms} kicks rose from {ph} ({pd}) to {h}.",
                ),
                L(
                  "Dibanding video {pd}, tendangan {m} sekarang lebih tinggi ({h}).",
                  "Compared with the {pd} video, {ms} kicks are now higher ({h}).",
                ),
                L(
                  "Kerja keras {m} terlihat: tendangan naik dari {ph} ({pd}) ke {h}.",
                  "{Ms} hard work shows: kicks went from {ph} ({pd}) to {h}.",
                ),
              ]
            : [
                L(
                  "Ada kemajuan: tendangan {m} lebih tinggi dibanding video {pd}.",
                  "Progress: {ms} kicks are higher than in the {pd} video.",
                ),
                L(
                  "Dibanding {pd}, tendangan {m} naik sedikit — terus pertahankan.",
                  "Compared with {pd}, {ms} kicks rose a little — keep it going.",
                ),
                L(
                  "Kerja keras {m} terlihat: tendangan naik sejak {pd}.",
                  "{Ms} hard work shows: kicks are higher than on {pd}.",
                ),
              ],
        );
      else if (d <= -0.15)
        say(grow, 4, 10, [
          L(
            "Tendangan hari ini lebih rendah dibanding {pd} ({ph}). Bisa karena lelah atau sudut kamera — pastikan pemanasan peregangan cukup.",
            "Kicks today are lower than on {pd} ({ph}). Could be tiredness or camera angle — make sure to warm up and stretch.",
          ),
          L(
            "Dibanding video {pd}, tendangan sedikit turun. Coba rekam lagi setelah pemanasan.",
            "Kicks dropped a little since {pd}. Try filming again after a warm-up.",
          ),
          L(
            "Tinggi tendangan turun dari {ph} ({pd}). Ulangi peregangan pinggul sebelum latihan.",
            "Kick height fell from {ph} ({pd}). Repeat hip stretches before training.",
          ),
        ]);
      else if (Math.abs(d) < 0.1 && an.kh - (0.35 + 0.075 * (Number(an.bi) || 0)) >= -0.1)
        say(good, 5, 10, [
          L("Tinggi tendangan {m} konsisten sejak {pd}.", "{Ms} kick height has been consistent since {pd}."),
          L("Tendangan {m} stabil dibanding video {pd}.", "{Ms} kicks are steady compared with {pd}."),
          L("Konsisten: tendangan {m} sama baiknya dengan {pd}.", "Consistent: {ms} kicks are as good as on {pd}."),
        ]);
    }
    if (an.knee != null && P.knee != null) {
      const d = an.knee - P.knee;
      if (d <= -8)
        say(good, 1, 11, [
          L(
            "Kuda-kuda {m} lebih rendah dan kokoh dibanding video {pd}.",
            "{Ms} stance is lower and firmer than in the {pd} video.",
          ),
          L(
            "Ada kemajuan kuda-kuda sejak {pd} — lutut lebih tertekuk.",
            "Stance has improved since {pd} — knees are bending more.",
          ),
          L(
            "Dibanding {pd}, {m} sekarang berdiri lebih rendah di kuda-kuda.",
            "Compared with {pd}, {m} now sits lower in stance.",
          ),
        ]);
      else if (d >= 10)
        say(grow, 4, 11, [
          L(
            "Kuda-kuda hari ini lebih tinggi dibanding {pd}; ingatkan {m} untuk menekuk lutut.",
            "Today's stance is higher than on {pd}; remind {m} to bend the knees.",
          ),
          L(
            "Lutut {m} lebih lurus dibanding video {pd}. Tambahkan latihan tahan kuda-kuda.",
            "{Ms} knees are straighter than in the {pd} video. Add stance-hold drills.",
          ),
          L(
            "Kuda-kuda sedikit naik sejak {pd} — ulangi squat sebelum latihan.",
            "Stance rose a little since {pd} — repeat squats before training.",
          ),
        ]);
    }
    if (an.guard != null && P.guard != null) {
      const d = an.guard - P.guard;
      if (d >= 0.15)
        say(good, 1, 12, [
          L("Guard {m} membaik sejak {pd}.", "{Ms} guard has improved since {pd}."),
          L(
            "Dibanding video {pd}, tangan {m} lebih sering di posisi guard.",
            "Compared with {pd}, {ms} hands stay in guard more often.",
          ),
          L("Kemajuan guard terlihat jelas sejak {pd}.", "Clear guard progress since {pd}."),
        ]);
      else if (d <= -0.2)
        say(grow, 4, 12, [
          L(
            "Guard lebih sering turun dibanding {pd}. Ulangi latihan tangan di dagu.",
            "The guard drops more than on {pd}. Repeat hands-at-chin drills.",
          ),
          L(
            "Tangan {m} lebih sering turun dibanding video {pd}.",
            "{Ms} hands drop more often than in the {pd} video.",
          ),
          L(
            "Guard menurun sejak {pd}; fokuskan lagi di latihan berikutnya.",
            "Guard slipped since {pd}; refocus on it next session.",
          ),
        ]);
    }
  }

  const ord = (a) => a.sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  const g = ord(good).slice(0, 3),
    w = ord(grow).slice(0, 3);
  if (!g.length)
    g.push(
      nm
        ? F(
            _anaPick(an, 13, [
              L(
                "Terima kasih sudah berlatih, {N}! Konsisten berlatih adalah kuncinya 💪",
                "Thanks for training, {N}! Consistency is the key 💪",
              ),
              L(
                "{N}, setiap latihan membawa kemajuan — terus semangat! 💪",
                "{N}, every session brings progress — keep it up! 💪",
              ),
              L(
                "Semangat {N}! Latihan rutin akan membuat tendangan dan kuda-kuda makin kuat 💪",
                "Go {N}! Regular training will make kicks and stances stronger 💪",
              ),
            ]),
          )
        : L("Terus semangat berlatih! 💪", "Keep up the great training! 💪"),
    );
  return { good: g, grow: w };
}
// Label sudut kamera hasil analisa video (dipakai fmtEvalNote: laporan admin, pelatih, dan Portal Orang Tua)
function viewLbl(v) {
  return (
    {
      depan: T("dari depan", "front"),
      samping: T("dari samping", "side"),
      belakang: T("dari belakang badan", "from behind"),
    }[v] || T("otomatis", "auto")
  );
}
function fmtEvalNote(val) {
  if (!val || typeof val !== "object") return "";
  const n = String(val.n || "");
  const isAuto = /Estimasi otomatis|Automatic estimate/.test(n);
  let an = val.an && typeof val.an === "object" ? val.an : null;
  if (!an && isAuto) an = legacyToAn(n);
  if (!an) {
    if (!n) return "";
    return isAuto
      ? `<div class="an-note"><div class="an-head"><span class="an-tag">🎥 ${T("Analisa Video", "Video analysis")}</span></div><div class="soft-l">${esc(n.replace(/\((?:Estimasi otomatis|Automatic estimate)[^)]*\)\.?/g, "").slice(0, 300))}</div></div>`
      : coachNoteHtml(n);
  }
  const mode = { poomsae: "Poomsae", kyorugi: "Kyorugi" }[an.m] || "";
  const good = [],
    grow = [],
    det = [];
  const sec = (cls, ic, title, items) =>
    items.length
      ? `<div class="soft-h ${cls}">${ic} ${title}</div>${items.map((t) => `<div class="soft-l">${esc(t)}</div>`).join("")}`
      : "";
  if (an.src === "cloud") {
    if (an.txt) good.push(an.txt);
    (an.tips || []).forEach((t) => grow.push(t));
  } else {
    const khT = an.khTxt || (an.kh != null ? kickLabel(an.kh) : "");
    {
      const tx = anaDeviceText(an);
      tx.good.forEach((t) => good.push(t));
      tx.grow.forEach((t) => grow.push(t));
    }
    if (!grow.length && an.tipsTxt && an.tipsTxt[0]) grow.push(an.tipsTxt[0]);
    if (an.kicks != null)
      det.push(T("Tendangan terdeteksi: ", "Kicks detected: ") + an.kicks + "×" + (khT ? " (" + khT + ")" : ""));
    if (an.knee != null) det.push(T("Sudut lutut: ", "Knee angle: ") + Math.round(an.knee) + "°");
    if (an.hip != null)
      det.push(
        T("Pinggul turun saat kuda-kuda: ", "Hips lowered in stance: ") +
          Math.max(0, Math.round((1 - an.hip) * 100)) +
          "%",
      );
    if (an.view) det.push(T("Sudut kamera: ", "Camera angle: ") + viewLbl(an.view));
    if (an.guard != null) det.push(T("Guard terjaga: ", "Guard held: ") + Math.round(an.guard * 100) + "%");
    if (an.kpm != null) det.push(T("Tempo: ", "Pace: ") + an.kpm + T(" tendangan/menit", " kicks/min"));
    if (an.wt)
      det.push(
        "Poomsae WT" +
          (an.wt.j ? " (" + an.wt.j + ")" : "") +
          ": Accuracy " +
          an.wt.a +
          "/4, Presentation " +
          an.wt.p +
          "/6, Total " +
          an.wt.t +
          "/10",
      );
  }
  if (!good.length) good.push(T("Terus semangat berlatih! 💪", "Keep up the great training! 💪"));
  return `<div class="an-note"><div class="an-head"><span class="an-tag">🎥 ${T("Analisa Video", "Video analysis")}</span>${mode ? `<span>· ${mode}</span>` : ""}${an.cnt > 1 ? `<span>· ${an.cnt} video</span>` : ""}</div>${sec("soft-good", "🌟", T("Sudah baik", "Doing well"), good)}${sec("soft-grow", "🌱", an.src === "cloud" ? T("Saran latihan", "Training tips") : T("Perlu dilatih", "To work on"), grow)}${det.length ? `<details class="soft-d"><summary>${T("Lihat detail teknis", "See technical details")}</summary><div>${esc(det.join(" · "))}</div></details>` : ""}<div class="an-foot">${T("Estimasi otomatis, bukan penilaian resmi.", "Automatic estimate, not an official assessment.")}</div></div>`;
}
// ===== Ikon garis (SVG) untuk menu: seragam di semua HP, tidak bergantung emoji =====
const IKON = {
  dash: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  abs: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8 12 3 3 5-6"/>',
  tc: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z"/>',
  pen: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 11h6M9 15h4"/>',
  mur: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
  lap: '<path d="M3 21h18M7 17v-5M12 17V6M17 17v-8"/>',
  uji: '<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7"/>',
  ana: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m16 10 6-3v10l-6-3"/>',
  jurus: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>',
  champ: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 13v4M8 21h8M9 17h6"/>',
  iur: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/><path d="M21 9h-5a3 3 0 0 0 0 6h5z"/>',
  rkp: '<path d="m3 17 6-6 4 4 8-8M15 7h6v6"/>',
  jad: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  pel: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 11l2 2 4-4"/>',
  umum: '<path d="M3 11v2a1 1 0 0 0 1 1h3l6 4V6L7 10H4a1 1 0 0 0-1 1zM17 8a5 5 0 0 1 0 8"/>',
  dat: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  lgn: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
  pan: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
  sa: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"/>',
  pay: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
  upd: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>',
  tlg: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3M17 6l3 3M15 8l2 2"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M9 10h.01M12 10h.01M15 10h.01"/>',
};
const ikon = (n, size = 20) =>
  `<svg class="ik" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IKON[n] || ""}</svg>`;
function langBarHtml(inline) {
  const pill = `<div class="lang-pill" role="group" aria-label="Language"><span class="gl">${GLOBE_SVG}</span><button type="button" data-setlang="id" aria-pressed="${!isEN()}">ID</button><button type="button" data-setlang="en" aria-pressed="${isEN()}">EN</button></div>`;
  return inline ? pill : `<div class="top-util">${pill}</div>`;
}

// Token Portal Orang Tua yang tersimpan di HP ini (hasil ketik nama anak), dipisah koma. Dipakai untuk mengirim
// ulasan pelatih: server hanya menerima ulasan dari orang tua murid klub itu.
function parentTokens() {
  let m = {};
  try {
    m = JSON.parse(localStorage.getItem("dojang_portal_tok") || "{}") || {};
  } catch (e) {}
  return [...new Set(Object.values(m).filter((x) => typeof x === "string" && x))].slice(0, 5).join(",");
}
// fetch dengan ETag: kirim If-None-Match dari jawaban sebelumnya; bila server membalas 304 (data belum berubah),
// jawaban lama dipakai lagi, jadi pemuatan ulang berkala tidak mengunduh dan server tidak membaca ulang data klub.
const __etCache = new Map();
async function etFetch(url, init) {
  const h = Object.assign({}, (init && init.headers) || {}),
    key = url + "|" + (h["X-Portal-Token"] || h["X-Dojang-Admin-Token"] || h["X-Dojang-Token"] || ""),
    c = __etCache.get(key);
  if (c) h["If-None-Match"] = c.tag;
  const r = await fetch(url, Object.assign({}, init, { headers: h }));
  if (r.status === 304 && c) return new Response(c.txt, { status: 200, headers: { "content-type": "application/json" } });
  const tag = r.headers.get("ETag");
  if (r.ok && tag) __etCache.set(key, { tag, txt: await r.clone().text() });
  else __etCache.delete(key);
  return r;
}
const isParentCoachEvalDoc = (x) =>
  Boolean(x && (x.type === "coach_eval" || String(x.id || "").startsWith("coach_eval__")));

function readEvalFieldScore(evObj, fieldDef) {
  if (!evObj || typeof evObj !== "object") return null;
  const vDirect = Number(evObj[fieldDef.key]);
  if (Number.isFinite(vDirect) && vDirect >= 1 && vDirect <= 5) return vDirect;
  const vLegacy = Number(evObj[fieldDef.legacy]);
  if (Number.isFinite(vLegacy) && vLegacy >= 1 && vLegacy <= 5) return vLegacy;
  return null;
}

function getAllEvalScoresFromEntry(evObj) {
  if (!evObj || typeof evObj !== "object") return [];
  const out = [];
  SK_EVAL_FIELDS.forEach((f) => {
    const v = readEvalFieldScore(evObj, f);
    if (v !== null) out.push(v);
  });
  return out;
}

function formatEvalEntryScores(evObj) {
  if (!evObj || typeof evObj !== "object") return "";
  const hasNew = SK_EVAL_FIELDS.some((f) => Number.isFinite(Number(evObj[f.key])) && Number(evObj[f.key]) >= 1);
  if (hasNew) {
    const have = SK_EVAL_FIELDS.filter((f) => Number(evObj[f.key]) >= 1);
    const chips = have
      .map((f) => {
        const st = skStyle(f.skill, 0);
        return `<span class="sc" style="--c:${st[0]}">${st[1]} ${isEN() ? f.shortEn : f.shortId} <b>${evObj[f.key]}</b></span>`;
      })
      .join("");
    const avg = have.length >= 2 ? (have.reduce((a, f) => a + Number(evObj[f.key]), 0) / have.length).toFixed(1) : "";
    return (
      chips + (avg ? `<span class="sc avg" style="--c:#F5C842">⭐ ${T("Rata-rata", "Avg")} <b>${avg}</b></span>` : "")
    );
  }
  return `T:${evObj.t || "–"} · ${isEN() ? "A" : "S"}:${evObj.k || "–"} · ${isEN() ? "P" : "F"}:${evObj.f || "–"}`;
}

function computeStudentSkills(rawSk, evalItems) {
  const base = { ...(rawSk && typeof rawSk === "object" ? rawSk : {}) };
  const valid = (Array.isArray(evalItems) ? evalItems : []).filter(
    (x) => x && typeof x === "object" && !isParentCoachEvalDoc(x),
  );
  const out = {};
  SK_EVAL_FIELDS.forEach((f) => {
    const vals = valid.map((x) => readEvalFieldScore(x, f)).filter((v) => v !== null);
    const evVal = vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length) * 20 : null;
    const manual = Number(base[f.skill]);
    const hasManual = Number.isFinite(manual) && manual !== 50;
    let val = 50;
    if (evVal !== null) {
      val = hasManual ? Math.round(manual * 0.3 + evVal * 0.7) : Math.round(evVal);
    } else if (Number.isFinite(manual)) {
      val = Math.round(manual);
    }
    out[f.skill] = Math.max(0, Math.min(100, val));
  });
  return out;
}

function mergeCoachListFromPublic(data) {
  const m = new Map();
  const put = (rawName, extra = {}) => {
    const clean = String(rawName || "").trim();
    if (!clean) return;
    const key = slug(clean);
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
  put(HEAD(), { unit: "Semua Unit" });
  (data.coaches || []).forEach((c) => put(c.name || c.id, c));
  (data.classes || []).forEach((c) =>
    String(c.p || "")
      .split(",")
      .forEach((p) => put(p)),
  );
  (data.evaluations || []).filter((x) => !isParentCoachEvalDoc(x) && x.coach !== AI_COACH).forEach((e) => put(e.coach));
  return [...m.values()].sort((a, b) => String(a.name).localeCompare(String(b.name), "id"));
}

function calcPublicCoachAggregate(cRec, allEvals) {
  const key = cRec.id,
    nSlug = slug(cRec.name);
  const pReviews = (allEvals || [])
    .filter((x) => isParentCoachEvalDoc(x) && (x.targetCoachId === key || slug(x.targetCoachName || "") === nSlug))
    .sort((a, b) =>
      String(b.updatedAt || b.date || b.id || "").localeCompare(String(a.updatedAt || a.date || a.id || "")),
    );
  const rs = cRec.ratingSummary || {};
  const adminSessions = Number(rs.sessions) || 0;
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
    const hasAdmin = adminSessions > 0 && Number(rs[label]) > 0;
    const totWeight = (hasAdmin ? adminSessions : 0) + pVals.length;
    if (totWeight > 0) {
      const weightedSum = (hasAdmin ? Number(rs[label]) * adminSessions : 0) + pVals.reduce((a, b) => a + b, 0);
      sk[label] = Math.round(weightedSum / totWeight);
      sumAll += sk[label];
      cntAll++;
    } else {
      sk[label] = 0;
    }
  });
  const totalEvalCount = adminSessions + pReviews.length;
  const pct = cntAll ? Math.round(sumAll / cntAll) : 0;
  const avg5 = cntAll ? (pct / 20).toFixed(1) : "–";
  const lastNote = pReviews.find((r) => r.comment)?.comment || rs.lastNote || "";
  return { sk, pct, avg5, totalEvalCount, adminSessions, parentCount: pReviews.length, pReviews, lastNote };
}

function renderParentCoachReviewForm(cRec, prefillParent, prefillStudent, savedMsg) {
  const criteria = [
    [
      "m",
      T("Cara Mengajar", "Teaching Method"),
      T("Kejelasan materi & cara melatih", "Clarity of instruction & training"),
    ],
    [
      "t",
      T("Penguasaan Teknik", "Technical Mastery"),
      T("Contoh gerakan & koreksi teknik", "Form demonstration & correction"),
    ],
    [
      "k",
      T("Komunikasi & Sabar", "Communication & Patience"),
      T("Pendekatan ke murid & orang tua", "Approach with kids & parents"),
    ],
    ["d", T("Kedisiplinan", "Discipline"), T("Ketegasan & pembentukan karakter", "Structure & character building")],
    ["w", T("Ketepatan Waktu", "Punctuality"), T("Ketepatan jadwal mulai & selesai", "On-time class start & finish")],
  ];
  const draft = window.__parentCoachDraft || {
    m: 5,
    t: 5,
    k: 5,
    d: 5,
    w: 5,
    parentName: prefillParent || "",
    studentName: prefillStudent || "",
    comment: "",
  };
  return `<div class="sec" id="parentCoachEvalBox" style="border-top:4px solid #F2B600"><h2>✍️ ${T("Berikan Evaluasi & Masukan untuk", "Submit Evaluation & Feedback for")} ${esc(cRec.name)}</h2><p class="mu" style="margin:0 0 14px">${T("Penilaian dan saran Anda membantu meningkatkan kualitas pengajaran di " + CNE() + ". Klik angka 1 (Kurang) sampai 5 (Sangat Baik).", "Your evaluation and feedback help improve coaching quality at " + CNE() + ". Click 1 (Needs Work) to 5 (Excellent).")}</p><div class="f" style="margin-bottom:14px"><div><label>${T("Nama Orang Tua / Wali", "Parent / Guardian Name")}</label><input id="pe_parent" type="text" placeholder="${T("Contoh: Ibu Rina / Orang Tua Murid", "Example: Mrs. Rina / Student Parent")}" value="${esc(draft.parentName)}"></div><div><label>${T("Nama Murid (opsional)", "Student Name (optional)")}</label><input id="pe_student" type="text" placeholder="${T("Contoh: Alya Putri", "Example: Alya Putri")}" value="${esc(draft.studentName)}"></div></div>${criteria
    .map(([k, title, sub]) => {
      const curVal = Number(draft[k]) || 5;
      return `<div class="star-row"><div><b>${title}</b><br><span class="mu" style="font-size:12.5px">${sub}</span></div><div class="star-btns" role="group" aria-label="${title}">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="star-btn ${n <= curVal ? "on" : ""}" data-pstar="${k}" data-val="${n}">${n}</button>`).join("")}</div></div>`;
    })
    .join(
      "",
    )}<div style="margin-top:14px"><label>${T("Saran, Masukan, atau Apresiasi untuk Pelatih", "Suggestions, Feedback, or Appreciation for Coach")}</label><textarea id="pe_comment" rows="3" placeholder="${T("Tulis masukan cara mengajar, komunikasi dengan anak, atau hal yang sudah sangat baik...", "Write feedback on teaching style, communication with kids, or strengths...")}">${esc(draft.comment)}</textarea></div>${savedMsg ? `<div class="note" style="margin-top:12px">✓ ${esc(savedMsg)}</div>` : ""}<p style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap"><button class="btn" data-pa="submitParentCoachEval" data-cid="${esc(cRec.id)}" data-cname="${esc(cRec.name)}">📩 ${T("Kirim Evaluasi Orang Tua", "Submit Parent Evaluation")}</button></p></div>`;
}

// ===== Pembayaran langganan (halaman publik ?bayar=1&club=KODE dan menu Langganan) =====
function payUi(root, clubId, opts) {
  opts = opts || {};
  const S = {
    info: null,
    plan: "",
    months: 1,
    method: "",
    name: "",
    busy: false,
    err: "",
    inv: opts.inv || "",
    paid: null,
    view: null,
    polls: 0,
  };
  const api = (q) => "/api/billing?" + q;
  const post = async (b) => {
    const r = await fetch("/api/billing", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(b),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "HTTP " + r.status);
    return d;
  };
  const price = (pl, m) => {
    const d = Math.min(90, Math.max(0, Number(S.info.discounts[String(m)]) || 0));
    return Math.max(1000, Math.round((pl.price * m * (100 - d)) / 100 / 1000) * 1000);
  };
  const perMonth = (pl, m) => Math.round(price(pl, m) / m / 1000) * 1000;
  async function load() {
    try {
      // token admin (atau token bayar dari login klub yang masa aktifnya habis): detail tagihan & masa aktif hanya untuk admin klub
      let tk = "";
      try { tk = localStorage.getItem("dojang_atok") || sessionStorage.getItem("dojang_paytok") || ""; } catch (e) {}
      const r = await fetch(api("club=" + encodeURIComponent(clubId)), { cache: "no-store", headers: tk ? { "X-Dojang-Admin-Token": tk } : {} });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        S.err = d.error || T("Gagal memuat data pembayaran.", "Could not load payment data.");
        S.info = null;
      } else {
        S.info = d;
        S.err = "";
        if (!d.plans.find((p) => p.id === S.plan)) {
          const cur = String(d.club.plan || "").toLowerCase();
          const m = d.plans.find((p) => p.id === cur || p.name.toLowerCase() === cur);
          S.plan = (m || d.plans[0] || {}).id || "";
        }
        S.method = "manual";
      }
    } catch (e) {
      S.err = T("Tidak ada koneksi internet. Coba lagi.", "No internet connection. Try again.");
    }
    draw();
  }
  async function checkInv() {
    if (!S.inv) return;
    try {
      const r = await fetch(api("invoice=" + encodeURIComponent(S.inv)), { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.invoice) {
        if (d.invoice.status === "paid") {
          S.paid = d.invoice;
          S.paidClub = d.club || null;
          S.inv = "";
          await load();
          return;
        }
        if (d.invoice.status === "pending" && S.polls++ < 30) {
          setTimeout(checkInv, 4000);
          S.checking = true;
          draw();
          return;
        }
        S.checking = false;
        S.inv = "";
        if (d.invoice.status === "expired")
          S.err = T("Tagihan kedaluwarsa. Silakan buat tagihan baru.", "The invoice expired. Please create a new one.");
      }
    } catch (e) {}
    draw();
  }
  const copyBtn = (txt, label) =>
    `<button type="button" class="btn ghost" data-a="copy" data-t="${esc(txt)}" style="padding:5px 10px;font-size:12.5px">${label || T("Salin", "Copy")}</button>`;
  function manualBox(iv) {
    const m = S.info.manual || {},
      b = m.bank || {};
    const total = iv.total || iv.amount;
    return `<div class="sec" style="border-top:4px solid #F2B600"><h2>🏦 ${T("Transfer Manual", "Manual Transfer")}</h2>
      <p class="mu" style="margin:0 0 10px">${T("Transfer tepat sesuai nominal di bawah (termasuk 3 angka unik di belakang) supaya mudah dicocokkan.", "Transfer the exact amount below (including the 3 unique digits) so we can match it.")}</p>
      <div style="font-size:30px;font-weight:800;letter-spacing:.3px;margin:6px 0 2px">${rp(total)}</div>
      <div style="margin-bottom:12px">${copyBtn(String(total), T("Salin nominal", "Copy amount"))}</div>
      ${b.number ? `<div class="row" style="flex-wrap:wrap;gap:10px"><div><b>${esc(b.bank || "Bank")}</b> · <span style="font-size:18px;font-weight:700">${esc(b.number)}</span><br><span class="mu">a.n. ${esc(b.holder || "-")}</span></div>${copyBtn(b.number, T("Salin no. rekening", "Copy account no."))}</div>` : ""}
      ${m.qrisImage ? `<div style="text-align:center;margin:12px 0"><img src="${esc(safeImg(m.qrisImage))}" alt="QRIS" style="max-width:280px;width:100%;border:1px solid var(--ln);border-radius:10px;background:#fff;padding:8px"><div class="mu" style="font-size:12.5px">${T("Scan dengan aplikasi bank / e-wallet apa pun", "Scan with any banking / e-wallet app")}</div></div>` : ""}
      ${
        iv.claimed
          ? `<p style="margin:12px 0 0"><span class="pill leave">⏳ ${T("Menunggu konfirmasi pengelola", "Waiting for confirmation")}</span><br><span class="mu" style="font-size:13px">${T("Masa aktif otomatis diperpanjang setelah pembayaran dikonfirmasi.", "Your subscription is extended once the payment is confirmed.")}</span></p>`
          : `<div style="margin-top:14px"><label>${T("Nama pengirim / catatan (opsional)", "Sender name / note (optional)")}</label><input id="pay_note" type="text" maxlength="100" placeholder="${T("Contoh: a.n. Budi", "e.g. from Budi")}"><button type="button" class="btn" data-a="claim" data-id="${esc(iv.id)}" style="margin-top:10px">✅ ${T("Saya sudah transfer", "I have transferred")}</button></div>`
      }
      ${S.info.contactWa ? `<p style="margin:12px 0 0"><a href="https://wa.me/${esc(S.info.contactWa)}?text=${encodeURIComponent("Halo, saya sudah transfer langganan Dojang HQ untuk " + S.info.club.name + " sebesar " + rp(total) + " (tagihan " + iv.id + "). Mohon dikonfirmasi. Terima kasih.")}" target="_blank" rel="noopener" class="btn ghost">💬 ${T("Kirim bukti via WhatsApp", "Send proof via WhatsApp")}</a></p>` : ""}
    </div>`;
  }
  function draw() {
    if (!root.isConnected) return;
    const I = S.info;
    if (!I) {
      root.innerHTML = `<div class="sec" style="max-width:560px;margin:30px auto"><h2>💳 ${T("Pembayaran Langganan", "Subscription Payment")}</h2><p class="mu">${S.err ? esc(S.err) : T("Memuat…", "Loading…")}</p>${S.err ? `<button class="btn" data-a="retry">${T("Coba lagi", "Retry")}</button>` : ""}</div>`;
      return;
    }
    const c = I.club,
      today = I.today;
    const expired = c.status === "suspended" || (c.expiresAt && c.expiresAt < today);
    const badge = I.full === false
      ? ""
      : expired
      ? `<span class="pill warn">${c.status === "suspended" ? T("Ditangguhkan", "Suspended") : T("Berakhir ", "Expired ") + esc(c.expiresAt)}</span>`
      : `<span class="pill ok">${T("Aktif s/d ", "Active until ")}${esc(c.expiresAt || "∞")}</span>`;
    const pl = I.plans.find((p) => p.id === S.plan);
    let h = `<div style="max-width:620px;margin:0 auto">`;
    h += `<div class="sec" style="display:flex;gap:12px;align-items:center;margin-bottom:16px">${safeImg(c.logo) ? `<img src="${esc(c.logo)}" alt="" style="width:52px;height:52px;border-radius:50%;object-fit:contain;border:1px solid var(--ln);background:#fff;padding:3px">` : ""}<div><h2 style="margin:0">💳 ${T("Langganan", "Subscription")} · ${esc(c.name)}</h2><div style="margin-top:4px">${badge} ${c.plan ? `<span class="pill">${esc(c.plan)}</span>` : ""}${I.limits ? ` <span class="pill">👥 ${I.usage ? I.usage.students : 0}/${I.limits.maxStudents || "∞"} ${T("murid", "students")}</span> <span class="pill">🏢 ${I.usage ? I.usage.units : 0}/${I.limits.maxUnits || "∞"} ${T("unit", "units")}</span>${I.limits.ai ? ` <span class="pill ok">🎥 AI</span>` : ""}` : ""}</div></div></div>`;
    if (S.paid)
      h += `<div class="sec" style="border-top:4px solid var(--ok)"><h2>✅ ${T("Pembayaran diterima!", "Payment received!")}</h2><p style="margin:0 0 6px">${T("Terima kasih. Masa aktif Dojang HQ kini sampai", "Thank you. Your Dojang HQ is now active until")} <b>${esc((S.paidClub || c).expiresAt || "-")}</b>.</p><a class="btn" href="/?club=${encodeURIComponent(c.id)}">🚪 ${T("Masuk ke aplikasi", "Open the app")}</a></div>`;
    else if (S.checking)
      h += `<div class="sec" style="border-top:4px solid #F2B600"><h2>⏳ ${T("Memeriksa pembayaran…", "Checking payment…")}</h2><p class="mu" style="margin:0">${T("Halaman ini otomatis berubah setelah pembayaran terdeteksi (bisa sampai 1–2 menit).", "This page updates automatically once the payment is detected (may take 1–2 minutes).")}</p></div>`;
    if (S.err) h += `<div class="sec" style="color:var(--rd);font-weight:600">${esc(S.err)}</div>`;
    const pend = I.pending || (S.localInv && S.localInv.status === "pending" ? S.localInv : null);
    if (pend && pend.method === "manual") h += manualBox(pend);

    if (!I.plans.length || !I.manual) {
      h += `<div class="sec"><h2>${T("Pembayaran belum tersedia", "Payments not available yet")}</h2><p class="mu">${T("Pengelola belum mengatur paket atau cara bayar. Silakan hubungi pengelola Dojang HQ untuk perpanjang.", "The provider has not set up plans or payment methods yet. Please contact the Dojang HQ provider to renew.")}</p>${I.contactWa ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${esc(I.contactWa)}?text=${encodeURIComponent("Halo, saya ingin memperpanjang langganan Dojang HQ untuk " + c.name)}">💬 WhatsApp</a>` : ""}</div>`;
    } else {
      h += `<div class="sec"><h2>1️⃣ ${T("Pilih paket", "Choose a plan")}</h2><div style="display:grid;gap:8px">${I.plans.map((p) => `<label class="row" style="cursor:pointer;border:2px solid ${p.id === S.plan ? "var(--bl)" : "var(--ln)"};border-radius:10px;padding:10px 12px;gap:10px;align-items:center"><input type="radio" name="pay_plan" value="${esc(p.id)}" ${p.id === S.plan ? "checked" : ""} style="width:auto"><div style="flex:1"><b>${esc(p.name)}</b>${p.note ? `<br><span class="mu" style="font-size:13px">${esc(p.note)}</span>` : ""}</div><div style="text-align:right"><b>${rp(p.price)}</b><br><span class="mu" style="font-size:12px">/${T("bulan", "month")}</span></div></label>`).join("")}</div></div>`;
      h += `<div class="sec"><h2>2️⃣ ${T("Pilih durasi", "Choose duration")}</h2><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px">${I.durations
        .map((m) => {
          const d = Number(I.discounts[String(m)]) || 0;
          return `<button type="button" data-a="months" data-m="${m}" class="row" style="all:unset;cursor:pointer;text-align:center;border:2px solid ${m === S.months ? "var(--bl)" : "var(--ln)"};border-radius:10px;padding:10px 6px;box-sizing:border-box;background:${m === S.months ? "var(--tint)" : "transparent"}"><b>${m} ${T("bulan", "mo")}</b>${d ? `<br><span class="pill ok">${T("Hemat", "Save")} ${d}%</span>` : ""}${pl ? `<br><span class="mu" style="font-size:12.5px">${rp(price(pl, m))}</span>` : ""}</button>`;
        })
        .join("")}</div></div>`;
      h += `<div class="sec"><h2>3️⃣ ${T("Cara bayar", "Payment method")}</h2><div class="row" style="gap:10px;align-items:center;border:2px solid var(--bl);border-radius:10px;padding:10px 12px"><div><b>🏦 ${T("Transfer bank / QRIS", "Bank transfer / QRIS")}</b><br><span class="mu" style="font-size:13px">${T("Transfer sesuai nominal, lalu konfirmasi. Masa aktif bertambah setelah pembayaran dicek pengelola.", "Transfer the exact amount, then confirm. Your subscription extends once the provider verifies the payment.")}</span></div></div>
        <div style="margin-top:12px"><label>${T("Nama pembayar (opsional)", "Payer name (optional)")}</label><input id="pay_name" type="text" maxlength="60" value="${esc(S.name)}" placeholder="${T("Nama Anda", "Your name")}"></div></div>`;
      h += `<div class="sec" style="position:sticky;bottom:8px"><div class="row" style="gap:12px;flex-wrap:wrap;align-items:center;background:var(--sf);border:1px solid var(--ln);border-radius:12px;padding:12px 14px;box-shadow:var(--sh)"><div style="flex:1 1 150px"><span class="mu" style="font-size:12.5px">${T("Total bayar", "Total")}</span><div style="font-size:24px;font-weight:800">${pl ? rp(price(pl, S.months)) : "-"}</div>${pl && S.months > 1 ? `<span class="mu" style="font-size:12px">≈ ${rp(perMonth(pl, S.months))}/${T("bulan", "month")}</span>` : ""}${c.expiresAt && !expired && pl ? `<div class="mu" style="font-size:12px">${T("Perpanjangan menyambung dari ", "Extends from ")}${esc(c.expiresAt)}</div>` : ""}</div><button type="button" class="btn" data-a="pay" ${S.busy || !pl ? "disabled" : ""} style="padding:12px 20px;font-size:16px">${S.busy ? T("Memproses…", "Processing…") : "🏦 " + T("Buat tagihan transfer", "Create transfer invoice")}</button></div></div>`;
    }
    if (I.history && I.history.length)
      h += `<div class="sec"><h2>🧾 ${T("Riwayat pembayaran", "Payment history")}</h2>${I.history.map((x) => `<div class="row" style="justify-content:space-between"><span>${x.paidAt ? esc(new Date(x.paidAt + 7 * 3600e3).toISOString().slice(0, 10)) : ""} · ${esc(x.months)} ${T("bulan", "months")}</span><b>${rp(x.amount)}</b></div>`).join("")}</div>`;
    h += `</div>`;
    root.innerHTML = h;
  }
  root.onclick = async (e) => {
    const b = e.target.closest("[data-a]");
    if (!b) return;
    const a = b.dataset.a;
    if (a === "retry") return load();
    if (a === "months") {
      S.months = Number(b.dataset.m) || 1;
      return draw();
    }
    if (a === "copy") {
      try {
        await navigator.clipboard.writeText(b.dataset.t);
        toast(T("Disalin", "Copied"));
      } catch (x) {
        toast(b.dataset.t);
      }
      return;
    }
    if (a === "claim") {
      const note = (document.getElementById("pay_note") || {}).value || "";
      try {
        await post({ action: "claim", invoice: b.dataset.id, note });
        toast(T("Terima kasih! Menunggu konfirmasi.", "Thanks! Waiting for confirmation."));
        await load();
      } catch (x) {
        S.err = x.message;
        draw();
      }
      return;
    }
    if (a === "pay") {
      if (S.busy) return;
      S.busy = true;
      S.err = "";
      S.name = (document.getElementById("pay_name") || {}).value || S.name;
      draw();
      try {
        const d = await post({ action: "create", club: clubId, plan: S.plan, months: S.months, name: S.name });
        S.localInv = d.invoice;
        S.busy = false;
        await load();
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      } catch (x) {
        S.err = x.message;
      }
      S.busy = false;
      draw();
    }
  };
  root.onchange = (e) => {
    const t = e.target;
    if (t.name === "pay_plan") {
      S.plan = t.value;
      draw();
    } else if (t.name === "pay_m") {
      S.method = t.value;
      draw();
    } else if (t.id === "pay_name") S.name = t.value;
  };
  load().then(() => {
    if (S.inv) checkInv();
  });
}
// ===== Panduan video (halaman ?panduan=1 dan menu Panduan) =====
const GUIDES = [
  {
    k: "01-masuk-dan-dashboard",
    a: "admin",
    ic: "🔑",
    t: ["Masuk & Dashboard", "Sign in & Dashboard"],
    d: [
      "Cara masuk sebagai admin, membaca Dashboard, dan berpindah unit / cabang.",
      "How to sign in as admin, read the Dashboard, and switch units.",
    ],
  },
  {
    k: "02-murid-dan-absensi",
    a: "admin",
    ic: "👥",
    t: ["Murid & Absensi", "Students & Attendance"],
    d: [
      "Menambah murid, menu ⋯ (link Portal/Champion), mengisi absensi (aman saat offline), dan rekap bulanan.",
      "Add students, the ⋯ menu (Portal/Champion links), take attendance (offline-safe), and the monthly recap.",
    ],
  },
  {
    k: "09-penilaian-dan-laporan",
    a: "admin",
    ic: "📝",
    t: ["Penilaian & Laporan murid", "Evaluations & Student report"],
    d: [
      "Menilai 5 aspek dengan tombol 1–5, catatan pelatih, lalu melihat & mengirim laporan murid ke orang tua.",
      "Score 5 skills with 1–5 buttons, add coach notes, then view & send the student report to parents.",
    ],
  },
  {
    k: "10-unit-sekolah-dan-naik-kelas",
    a: "admin",
    ic: "🏫",
    t: ["Unit sekolah & Naik kelas", "School units & Grade promotion"],
    d: [
      "Untuk ekskul di sekolah: tandai unit sekolah, isi kelas murid (5A, IV-B, ...), lalu naikkan kelas sekaligus dan batalkan bila salah.",
      "For school clubs: mark a school unit, record each student's grade (5A, IV-B, ...), promote everyone at once, and undo if needed.",
    ],
  },
  {
    k: "11-latihan-tc",
    a: "admin",
    ic: "🏅",
    t: ["Latihan TC (persiapan kejuaraan)", "TC training (championship prep)"],
    d: [
      "Membuat program latihan tambahan, memilih peserta dari unit mana saja, dan mengabsen tiap sesi secara terpisah.",
      "Create extra training programs, pick participants from any unit, and take attendance per session separately.",
    ],
  },
  {
    k: "03-iuran-pengumuman-ringkasan",
    a: "admin",
    ic: "💳",
    t: ["Iuran, Pengumuman & Ringkasan bulanan", "Tuition, Announcements & Monthly summary"],
    d: [
      "Mencatat iuran, menerbitkan pengumuman untuk orang tua, dan menyalin ringkasan bulanan ke WhatsApp.",
      "Record tuition, publish announcements for parents, and copy the monthly summary to WhatsApp.",
    ],
  },
  {
    k: "06-akun-pelatih",
    a: "admin",
    ic: "🎖️",
    t: ["Akun Pelatih", "Coach accounts"],
    d: [
      "Membuat akun login pelatih, memberi izin absensi / penilaian, dan cara pelatih masuk.",
      "Create coach logins, grant attendance / evaluation permission, and how coaches sign in.",
    ],
  },
  {
    k: "05-champion",
    a: "champion",
    ic: "🏆",
    t: ["Champion: PR latihan di rumah", "Champion: home practice"],
    d: [
      "Pelatih mengatur PR (sama atau acak per anak); anak membuka tautan dan berlatih dengan kamera HP.",
      "Coaches set the homework (same or random per child); kids open the link and train with the phone camera.",
    ],
  },
  {
    k: "04-portal-orang-tua",
    a: "ortu",
    ic: "👨‍👩‍👧",
    t: ["Portal Orang Tua", "Parent Portal"],
    d: [
      "Orang tua membuka tautan, mengetik nama anak, lalu melihat perkembangan, iuran, jadwal, dan pengumuman.",
      "Parents open the link, type the child's name, then see progress, tuition, schedule and announcements.",
    ],
  },
  {
    k: "08-langganan-bayar",
    a: "admin",
    ic: "🧾",
    t: ["Perpanjang Langganan", "Renew subscription"],
    d: [
      "Admin klub memilih paket & durasi, membuat tagihan transfer, lalu konfirmasi pembayaran.",
      "Club admins pick a plan & duration, create a transfer invoice, then confirm payment.",
    ],
  },
  {
    k: "07-super-admin-klien-dan-pembayaran",
    a: "super",
    ic: "👑",
    t: ["Super Admin: klien & pembayaran", "Super Admin: clients & payments"],
    d: [
      "Menambah dojang klien, mengatur paket & rekening, dan memverifikasi pembayaran manual.",
      "Add client dojangs, set plans & bank account, and verify manual payments.",
    ],
  },
];
const GUIDE_GROUPS = [
  ["admin", ["🛠️ Untuk Admin & Pelatih", "🛠️ For Admins & Coaches"]],
  ["champion", ["🏆 Champion", "🏆 Champion"]],
  ["ortu", ["👨‍👩‍👧 Untuk Orang Tua", "👨‍👩‍👧 For Parents"]],
  ["super", ["👑 Untuk Pemilik Platform", "👑 For the Platform Owner"]],
];
function guideHtml(groups) {
  const gs = GUIDE_GROUPS.filter((g) => !groups || groups.includes(g[0]));
  const card = (g) =>
    `<div class="sec" id="g_${esc(g.k)}" style="margin-bottom:18px"><h2 style="margin:0 0 6px">${g.ic} ${esc(T(g.t[0], g.t[1]))}</h2><p class="mu" style="margin:0 0 10px">${esc(T(g.d[0], g.d[1]))}</p><video controls playsinline preload="none" poster="/panduan/${esc(g.k)}.jpg" style="width:100%;max-width:${g.a === "ortu" || g.a === "champion" ? "360" : "860"}px;border-radius:12px;background:#0E1430;display:block;margin:0 auto" aria-label="${esc(T(g.t[0], g.t[1]))}"><source src="/panduan/${esc(g.k)}.webm" type="video/webm">${T("Browser Anda belum bisa memutar video ini.", "Your browser cannot play this video.")}</video></div>`;
  return gs
    .map(([k, lbl]) => {
      const items = GUIDES.filter((g) => g.a === k);
      return items.length
        ? `<h3 style="margin:22px 0 10px">${esc(T(lbl[0], lbl[1]))}</h3>${items.map(card).join("")}`
        : "";
    })
    .join("");
}

if (params.has("panduan")) {
  document.body.classList.add("standalone-portal", "pg-guide");
  $("#app").innerHTML =
    `${langBarHtml()}<div style="max-width:900px;margin:0 auto"><div class="top"><div><h1>📖 ${T("Panduan Penggunaan", "User Guide")}</h1><span class="mu">${T("Video singkat cara memakai tiap fitur.", "Short videos on how to use each feature.")}</span></div></div>${guideHtml()}<p style="text-align:center;margin:24px 0"><a class="btn" href="/">← ${T("Kembali ke aplikasi", "Back to the app")}</a></p></div>`;
  if (location.hash)
    setTimeout(() => {
      const e = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (e) e.scrollIntoView();
    }, 150);
} else if (params.has("bayar")) {
  document.body.classList.add("standalone-portal");
  const pc = (params.get("club") || CLUB_ID || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  $("#app").innerHTML = `${langBarHtml()}<div id="payMount"></div>`;
  if (!pc)
    $("#payMount").innerHTML =
      `<div class="sec" style="max-width:520px;margin:30px auto"><h2>💳 ${T("Pembayaran Langganan", "Subscription Payment")}</h2><p class="mu">${T("Kode dojang tidak ada di tautan. Minta tautan pembayaran dari pengelola, atau buka lewat tombol Bayar di layar masuk.", "The dojang code is missing from the link. Ask the provider for the payment link.")}</p></div>`;
  else payUi($("#payMount"), pc, { inv: (params.get("inv") || "").trim() });
} else {
  // Bagian aplikasi lain ada di file terpisah; index.html memuatnya sesuai nama ini (lihat window.__APP_PART).
  window.__APP_PART = portalId
    ? "portal"
    : coachProfileId
      ? "profil-pelatih"
      : isCoachPortal
        ? "pelatih-publik"
        : "admin";
}

// Tombol "Muat Ulang" di layar galat (tanpa onclick inline, supaya lolos CSP tanpa unsafe-inline)
document.addEventListener("click", e => { if (e.target.closest && e.target.closest("[data-reload]")) location.reload(); });
