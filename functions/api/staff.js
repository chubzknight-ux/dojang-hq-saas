// Dojang HQ SaaS - Akun Pelatih (multi user, multi klub)
// Admin klub (Username + PIN) mengelola akun pelatih untuk klubnya sendiri.
// Super Admin juga bisa, lewat header X-Target-Club.
// Semua data pelatih tersimpan di tabel "docs", koleksi "staff", dengan id "<klub>__<username>".

import { J, authenticate, cleanSlug, getDoc, putDoc, clubRows, ensureSchema, rlBump, rlClear, safeImg } from "./_auth.js";
import { unitSesi, unitKeys, hadirDi } from "./_libur.js";

const enc = new TextEncoder();
const ITER = 100000;               // batas maksimum PBKDF2 di Cloudflare Workers
const TOKEN_DAYS = 14;
const MAX_FAILS = 5;
const LOCK_MIN = 15;

const toB64 = u8 => { let s = ""; u8.forEach(b => s += String.fromCharCode(b)); return btoa(s); };
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const toB64u = u8 => toB64(u8).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64u = s => fromB64(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
const rand = n => crypto.getRandomValues(new Uint8Array(n));
const clip = (s, n) => String(s == null ? "" : s).slice(0, n);

async function sha(s) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(String(s))));
}
function same(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i];
  return r === 0;
}
async function pbkdf2(pass, salt) {
  const key = await crypto.subtle.importKey("raw", enc.encode(String(pass)), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITER }, key, 256));
}

// Rahasia untuk menandatangani token login pelatih: WAJIB TOKEN_SECRET (teks acak panjang) di Cloudflare.
// Dulu memakai SUPERADMIN_PIN sebagai cadangan, tetapi itu membuat setiap pelatih bisa menebak PIN Super Admin
// secara offline dari token miliknya sendiri. Tanpa TOKEN_SECRET, login pelatih ditolak.
const secretOf = env => String(env.TOKEN_SECRET || "");
async function hmacKey(env) {
  return crypto.subtle.importKey("raw", enc.encode("dojang-staff-v2|" + secretOf(env)), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export const slugName = s => String(s || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
const validSid = id => /^[A-Za-z0-9_-]{1,120}$/.test(id);
const validUser = u => /^[a-z0-9._-]{3,30}$/.test(u);
const permOf = u => ({ absen: !!(u && u.perm && u.perm.absen), nilai: !!(u && u.perm && u.perm.nilai) });
const staffId = (club, username) => club + "__" + username;
const DEF_UNIT = "Utama";

// Cek klub: ada, tidak dinonaktifkan, langganan belum habis
export async function loadClub(env, clubId) {
  const id = cleanSlug(clubId);
  if (!id) return { error: "Klub tidak ditemukan.", status: 404 };
  const row = await env.DB.prepare("SELECT id, data FROM docs WHERE coll='clubs' AND id=?").bind(id).first();
  if (!row) return { error: "Klub tidak ditemukan.", status: 404 };
  const c = JSON.parse(row.data);
  if (c.status === "suspended") return { error: "Akun dojang sedang dinonaktifkan sementara. Hubungi pengelola dojang.", status: 402 };
  if (c.expiresAt) {
    const today = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
    if (String(c.expiresAt) < today) return { error: "Masa aktif langganan dojang telah berakhir. Hubungi pengelola dojang.", status: 402 };
  }
  return { club: { id: row.id, ...c } };
}
// Info klub yang aman dibagikan. Logo: yang diunggah admin klub (koleksi settings/logo) didahulukan, lalu logo dari Super Admin.
export async function clubInfo(env, c) {
  let logo = c.logo || "";
  try {
    const d = await getDoc(env, c.id, "settings", "logo");
    if (d && d.data && typeof d.data.data === "string" && d.data.data) logo = d.data.data;
  } catch (e) { /* pakai logo bawaan klub */ }
  return { id: c.id, name: c.name || c.id, headCoach: c.headCoach || "Kepala Pelatih", logo: safeImg(logo) };
}

// Admin klub (atau Super Admin yang sedang membuka satu klub)
export async function ownerOf(env, request) {
  const a = await authenticate(env, request);
  if (!a.ok) return { ok: false, status: a.status || 403, error: a.error };
  if (!a.clubId) return { ok: false, status: 400, error: "Pilih dojang klien terlebih dahulu." };
  return { ok: true, clubId: a.clubId, role: a.role, who: a.role === "superadmin" ? "Super Admin" : "Admin" };
}

// Validasi lembar penilaian milik pelatih (dipakai juga oleh coach.js)
export function cleanEvalDoc(user, id, d, scope) {
  if (!permOf(user).nilai) return { error: "Akun ini belum diberi izin mengisi penilaian.", status: 403 };
  if (!d || typeof d !== "object" || Array.isArray(d) || !d.ev || typeof d.ev !== "object" || Array.isArray(d.ev))
    return { error: "Data penilaian tidak valid.", status: 400 };
  if (JSON.stringify(d).length > 200000) return { error: "Data terlalu besar.", status: 413 };
  const m = /^(\d{4}-\d{2}-\d{2})__([A-Za-z0-9_-]{1,80})$/.exec(String(id || ""));
  if (!m || m[2] !== slugName(user.name)) return { error: "Anda hanya boleh mengisi lembar penilaian atas nama Anda sendiri.", status: 403 };
  const ev = {};
  for (const [sid, row] of Object.entries(d.ev)) {
    if (!validSid(sid) || !row || typeof row !== "object" || Array.isArray(row)) continue;
    if (scope && !scope.ids.has(sid)) continue;           // murid di luar unit akun ini diabaikan
    const o = {};
    for (const [k, v] of Object.entries(row)) {
      if (k === "n") o.n = clip(v, 600);
      else if (/^[a-z]{1,12}$/.test(k) && v !== "" && v != null) { const x = Number(v); if (x >= 1 && x <= 5) o[k] = Math.round(x); }
    }
    ev[sid] = o;
  }
  if (scope && !Object.keys(ev).length && Object.keys(d.ev).length) return { error: "Murid tersebut di luar unit yang boleh Anda akses.", status: 403 };
  return { clean: { clubId: user.clubId, date: m[1], coach: user.name, updatedAt: clip(d.updatedAt, 20), ev } };
}

// Absensi Latihan TC: id "<program>__<tanggal>", hanya untuk peserta program itu (dan dalam unit akun bila dibatasi)
async function cleanTcAbsen(env, user, id, d, scope) {
  if (!permOf(user).absen) return { error: "Akun ini belum diberi izin mengisi absensi.", status: 403 };
  const m = /^([A-Za-z0-9_-]{1,80})__(\d{4}-\d{2}-\d{2})$/.exec(String(id || ""));
  if (!m) return { error: "Sesi TC tidak valid.", status: 400 };
  if (!d || typeof d !== "object" || !d.ids || typeof d.ids !== "object" || Array.isArray(d.ids)) return { error: "Data absensi tidak valid.", status: 400 };
  const keys = Object.keys(d.ids);
  if (keys.length > 3000) return { error: "Data terlalu besar.", status: 413 };
  const tc = await getDoc(env, user.clubId, "tc", m[1]);
  if (!tc || tc.foreign) return { error: "Program TC tidak ditemukan.", status: 404 };
  const pes = new Set((Array.isArray(tc.data.peserta) ? tc.data.peserta : []).map(String));
  const ids = {};
  for (const k of keys) if (validSid(k) && pes.has(k) && (!scope || scope.ids.has(k))) ids[k] = !!d.ids[k];
  if (keys.length && !Object.keys(ids).length) return { error: "Murid tersebut bukan peserta TC yang boleh Anda akses.", status: 403 };
  return { clean: { clubId: user.clubId, tc: m[1], date: m[2], ids } };
}

function cleanAttendance(user, id, d, scope) {
  if (!permOf(user).absen) return { error: "Akun ini belum diberi izin mengisi absensi.", status: 403 };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(id || ""))) return { error: "Tanggal absensi tidak valid.", status: 400 };
  if (!d || typeof d !== "object" || !d.ids || typeof d.ids !== "object" || Array.isArray(d.ids)) return { error: "Data absensi tidak valid.", status: 400 };
  const keys = Object.keys(d.ids);
  if (keys.length > 3000) return { error: "Data terlalu besar.", status: 413 };
  const ids = {};
  for (const k of keys) if (validSid(k) && (!scope || scope.ids.has(k))) ids[k] = typeof d.ids[k] === "string" ? d.ids[k].trim().slice(0, 200) || false : !!d.ids[k]; // teks = unit tempat murid 2 unit latihan
  if (scope && keys.length && !Object.keys(ids).length) return { error: "Murid tersebut di luar unit yang boleh Anda akses.", status: 403 };
  return { clean: { clubId: user.clubId, date: id, ids } };
}

// ===== Pembatasan unit: akun bisa dibatasi ke unit tertentu (kosong = semua unit) =====
export const wibToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
export const addDaysYmd = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
// Usia dari tanggal lahir (YYYY-MM-DD, tanggal WIB). Kalau kosong/tidak valid pakai angka usia lama.
export function ageOf(lahir, fb) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(lahir || ""));
  if (!m) return fb;
  const t = wibToday();
  let a = +t.slice(0, 4) - +m[1];
  if (t.slice(5) < m[2] + "-" + m[3]) a--;
  return a >= 0 && a < 100 ? a : fb;
}
const unitKey = s => String(s == null ? "" : s).trim().toLowerCase();
export function unitScope(user, studentRows) {
  const us = (user && Array.isArray(user.units) ? user.units : []).map(unitKey).filter(Boolean);
  if (!us.length) return null;
  const units = new Set(us), ids = new Set();
  // murid boleh terdaftar di unit tambahan (unit2), jadi ikut terlihat oleh pelatih unit itu
  for (const r of studentRows) {
    const d = r.data || {};
    const mine = [d.unit || DEF_UNIT, ...(Array.isArray(d.unit2) ? d.unit2 : [])];
    if (mine.some(x => units.has(unitKey(x)))) ids.add(r.id);
  }
  return { units, ids };
}
export async function scopeOf(env, user) {
  if (!user || !Array.isArray(user.units) || !user.units.length) return null;
  const rs = await env.DB.prepare("SELECT id,data FROM docs WHERE coll='students' AND json_extract(data,'$.clubId')=?").bind(user.clubId).all();
  return unitScope(user, rs.results.map(r => { let d = {}; try { d = JSON.parse(r.data); } catch (e) {} return { id: r.id, data: d }; }));
}

// ===== Riwayat aktivitas (tabel terpisah, tidak ikut terunduh di /api/all) =====
let auditReady = false;
async function auditEnsure(env) {
  if (auditReady) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS audit_log(id INTEGER PRIMARY KEY AUTOINCREMENT,club TEXT,t TEXT NOT NULL,who TEXT,role TEXT,action TEXT,detail TEXT)").run();
  auditReady = true;
}
// mergeMin: bila catatan terakhir klub ini sama persis (orang, aksi, detail) dan baru saja terjadi, cukup perbarui jamnya
// (dipakai untuk simpan otomatis admin, supaya mengetik catatan tidak membuat puluhan baris)
export async function audit(env, clubId, who, role, action, detail, mergeMin) {
  try {
    await auditEnsure(env);
    const t = new Date().toISOString(), w = clip(who, 80), dj = JSON.stringify(detail || {}).slice(0, 1500);
    if (mergeMin) {
      const last = await env.DB.prepare("SELECT id,t,who,action,detail FROM audit_log WHERE club=? ORDER BY id DESC LIMIT 1").bind(clubId).first();
      if (last && last.who === w && last.action === action && last.detail === dj && Date.now() - Date.parse(last.t) < mergeMin * 60000) {
        await env.DB.prepare("UPDATE audit_log SET t=? WHERE id=?").bind(t, last.id).run();
        return;
      }
    }
    await env.DB.prepare("INSERT INTO audit_log(club,t,who,role,action,detail) VALUES(?,?,?,?,?,?)")
      .bind(clubId, t, w, role, action, dj).run();
    if (Math.random() < 0.04) {      // sesekali bersihkan catatan lebih dari 90 hari
      await env.DB.prepare("DELETE FROM audit_log WHERE t < ?").bind(new Date(Date.now() - 90 * 864e5).toISOString()).run();
    }
  } catch (e) { /* mencatat tidak boleh mengganggu pekerjaan utama */ }
}

async function getUser(env, clubId, username) {
  const r = await env.DB.prepare("SELECT data FROM docs WHERE coll='staff' AND id=?").bind(staffId(clubId, username)).first();
  if (!r) return null;
  const u = JSON.parse(r.data);
  return u.clubId === clubId ? u : null;
}
async function putUser(env, clubId, username, data) {
  data.clubId = clubId;
  await env.DB.prepare("INSERT OR REPLACE INTO docs(coll,id,data) VALUES('staff',?,?)").bind(staffId(clubId, username), JSON.stringify(data)).run();
}

// ===== Batas percobaan salah per perangkat (IP): 15x / 15 menit =====
const RL_MAX = 15, RL_WIN = 15 * 60000;
const ipOf = request => request.headers.get("CF-Connecting-IP") || "unknown";
async function rlGet(env, request) {
  const r = await env.DB.prepare("SELECT data FROM docs WHERE coll='staff_rl' AND id=?").bind(ipOf(request)).first();
  return r ? JSON.parse(r.data) : null;
}
// Hitung satu percobaan DULU secara atomik (permintaan paralel tidak bisa lolos bersamaan), lalu bandingkan dengan batas.
// true = sudah melewati batas.
async function rlOver(env, id, max) {
  const n = await rlBump(env, id, RL_WIN);
  await rlSweep(env);
  return n > max;
}
const acctKey = (clubId, username) => "stfu:" + clubId + "__" + username;
export async function rlBlocked(env, request) {
  const d = await rlGet(env, request);
  return !!d && d.n >= RL_MAX && Date.now() - d.t < RL_WIN;
}
export async function rlFail(env, request) {
  await rlBump(env, ipOf(request), RL_WIN);   // atomik: permintaan paralel tidak bisa lolos bersamaan
  await rlSweep(env);
}
// Catatan pembatas yang sudah lewat 1 hari dihapus sesekali, supaya tidak menumpuk di database
async function rlSweep(env) {
  if (Math.random() >= 0.03) return;
  try {
    await env.DB.prepare("DELETE FROM docs WHERE coll='staff_rl' AND CAST(json_extract(data,'$.t') AS INTEGER) < ?").bind(Date.now() - 864e5).run();
  } catch (e) { /* membersihkan tidak boleh mengganggu pekerjaan utama */ }
}
// Pembatas jumlah per IP (atau per kunci lain bila diberikan) untuk aksi publik. true = boleh, false = sudah melewati batas.
export async function hitLimit(env, request, prefix, max, winMs, key) {
  const id = prefix + "|" + (key != null ? String(key) : ipOf(request));
  const n = await rlBump(env, id, winMs);     // atomik: hitung dulu, lalu bandingkan
  await rlSweep(env);
  return n <= max;
}
// Kata sandi: minimal 8 karakter, ada huruf dan angka, tidak memuat nama pengguna
const pwProblem = (pw, username) =>
  pw.length < 8 ? "Kata sandi minimal 8 karakter." :
  !/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw) ? "Kata sandi harus berisi huruf dan angka." :
  username && pw.toLowerCase().includes(username) ? "Kata sandi tidak boleh memuat nama pengguna." : "";
const TOO_MANY = { error: "Terlalu banyak percobaan dari perangkat ini. Coba lagi beberapa menit lagi." };

// Balasan JSON dengan ETag: kalau data tidak berubah, kirim 304 (hemat kuota)
export async function jsonEtag(request, obj) {
  const body = JSON.stringify(obj);
  const h = await sha(body);
  const tag = '"' + Array.from(h.slice(0, 12), b => b.toString(16).padStart(2, "0")).join("") + '"';
  const inm = (request.headers.get("If-None-Match") || "").replace(/^W\//, "");
  const base = { "cache-control": "no-store", ETag: tag };
  if (inm === tag) return new Response(null, { status: 304, headers: base });
  return new Response(body, { status: 200, headers: { "content-type": "application/json", ...base } });
}

async function makeToken(env, u) {
  const payload = toB64u(enc.encode(JSON.stringify({ c: u.clubId, u: u.username, pv: u.pv, exp: Date.now() + TOKEN_DAYS * 864e5 })));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(env), enc.encode(payload)));
  return payload + "." + toB64u(sig);
}
// Mengembalikan akun pelatih (dengan clubId) bila token sah, klub aktif, dan akun aktif. Kalau tidak: null.
export async function userFromToken(request, env) {
  const t = request.headers.get("X-Dojang-Token") || "";
  const i = t.indexOf(".");
  if (i < 1 || !secretOf(env)) return null;
  await ensureSchema(env);
  try {
    const payload = t.slice(0, i);
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(env), fromB64u(t.slice(i + 1)), enc.encode(payload));
    if (!ok) return null;
    const p = JSON.parse(new TextDecoder().decode(fromB64u(payload)));
    if (!p.exp || p.exp < Date.now() || !p.c) return null;
    const u = await getUser(env, p.c, p.u);
    if (!u || !u.active || u.pv !== p.pv) return null;
    const c = await loadClub(env, p.c);
    if (c.error) return null;
    return { ...u, clubId: p.c, _club: c.club };
  } catch (e) { return null; }
}

// ===== GET: data laporan untuk akun pelatih (tanpa iuran, tanpa nomor WA, tanpa tarif) =====
export async function onRequestGet({ request, env }) {
  const u = await userFromToken(request, env);
  if (!u) return J({ error: "unauthorized" }, 401);

  const rows = (await clubRows(env, u.clubId, ["students", "attendance", "evaluations", "classes", "coaches", "units", "pengumuman", "tc", "tc_absen"]))
    .sort((a, b) => (a.coll + a.id).localeCompare(b.coll + b.id));
  const scope = unitScope(u, rows.filter(r => r.coll === "students").map(r => ({ id: r.id, data: r.d })));

  const out = { students: [], attendance: [], evaluations: [], classes: [], coaches: [], units: [], pengumuman: [], tc: [], tc_absen: [] };
  const tcSeen = new Map(), tcAbs = [];
  // akun satu unit tidak menerima murid unit lain, jadi aplikasinya tidak bisa menebak di mana murid 2 unit latihan: diisikan dari sini
  const pick = c => rows.filter(r => r.coll === c).map(r => ({ id: r.id, ...r.d }));
  const stu = scope ? new Map(pick("students").map(s => [s.id, unitKeys(s)])) : null;
  const sesi = scope ? unitSesi(pick("students"), pick("attendance"), pick("pengumuman"), pick("classes")) : null;
  for (const { coll, id, d } of rows) {
    if (coll === "students") {
      if (scope && !scope.ids.has(id)) continue;
      delete d.wa; delete d.fee; delete d.feeU; delete d.paidMonths;
      out.students.push({ id, ...d });
    } else if (coll === "attendance") {
      if (scope) {
        const ids = {};
        for (const k of Object.keys(d.ids || {})) if (scope.ids.has(k)) {
          const us = stu.get(k) || [];
          ids[k] = d.ids[k] && us.length > 1 ? hadirDi(d.ids[k], us, sesi.get(String(id).slice(0, 10))).join("|") || true : d.ids[k];
        }
        if (!Object.keys(ids).length) continue;
        d.ids = ids;
      }
      out.attendance.push({ id, ...d });
    } else if (coll === "evaluations") {
      // ulasan orang tua untuk pelatih tidak ditampilkan ke pelatih
      if (d.type === "coach_eval" || String(id).startsWith("coach_eval__")) continue;
      if (scope) {
        const ev = {};
        for (const k of Object.keys(d.ev || {})) if (scope.ids.has(k)) ev[k] = d.ev[k];
        if (!Object.keys(ev).length) continue;
        d.ev = ev;
      }
      out.evaluations.push({ id, ...d });
    } else if (coll === "classes") {
      if (scope && !scope.units.has(unitKey(d.unit || DEF_UNIT))) continue;
      out.classes.push({ id, ...d });
    } else if (coll === "units") {
      if (scope && !scope.units.has(unitKey(d.name || id))) continue;
      delete d.fee; delete d.feeU;
      out.units.push({ id, ...d });
    } else if (coll === "coaches") {
      delete d.wa; delete d.ratingSummary;
      out.coaches.push({ id, ...d });
    } else if (coll === "pengumuman") {
      // pelatih hanya melihat yang belum berakhir, untuk semua unit atau unit yang diberikan kepadanya.
      // Libur latihan setahun terakhir tetap dikirim (tanpa tampil, karena tanggal tampilnya sudah lewat) supaya
      // persentase kehadiran di aplikasi pelatih juga tidak menghitung hari libur.
      const isLib = !!d.libur && /^\d{4}-\d{2}-\d{2}$/.test(String(d.liburDari || "")) && /^\d{4}-\d{2}-\d{2}$/.test(String(d.liburSampai || ""));
      if (String(d.sampai || "") < wibToday() && !(isLib && String(d.liburSampai) >= addDaysYmd(wibToday(), -400))) continue;
      if (scope && d.unit && !scope.units.has(unitKey(d.unit))) continue;
      out.pengumuman.push({ id, judul: clip(d.judul, 120), isi: clip(d.isi, 1500), unit: clip(d.unit, 40), mulai: clip(d.mulai, 10), sampai: clip(d.sampai, 10), ...(isLib ? { libur: true, liburDari: clip(d.liburDari, 10), liburSampai: clip(d.liburSampai, 10) } : {}) });
    } else if (coll === "tc") {
      // program TC: pelatih yang dibatasi unit hanya melihat peserta dari unitnya
      let pes = Array.isArray(d.peserta) ? d.peserta.map(String) : [];
      if (scope) pes = pes.filter(x => scope.ids.has(x));
      if (scope && !pes.length) continue;
      tcSeen.set(id, new Set(pes));
      out.tc.push({ id, ...d, peserta: pes });
    } else if (coll === "tc_absen") tcAbs.push({ id, d });
  }
  for (const { id, d } of tcAbs) {
    const allow = tcSeen.get(String(d.tc || String(id).split("__")[0]));
    if (!allow) continue;
    const ids = {};
    for (const k of Object.keys(d.ids || {})) if (allow.has(k)) ids[k] = d.ids[k];
    out.tc_absen.push({ id, ...d, ids });
  }
  return jsonEtag(request, {
    club: await clubInfo(env, u._club),
    user: { name: u.name, username: u.username, role: "pelatih", perm: permOf(u), units: Array.isArray(u.units) ? u.units : [], mustChange: !!u.mustChange },
    ...out
  });
}

// ===== POST: login (publik) + kelola akun (hanya admin klub) =====
export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return J({ error: "Permintaan tidak valid" }, 400);

  if (body.action === "login") {
    if (!secretOf(env)) return J({ error: "Server belum siap: isi variabel TOKEN_SECRET di Cloudflare." }, 500);
    const clubId = cleanSlug(body.club || "");
    const username = clip(body.username, 40).trim().toLowerCase();
    const password = clip(body.password, 100);
    const bad = { error: "Kode dojang, nama pengguna, atau kata sandi salah." };
    // Batas atomik (dihitung sebelum kata sandi diperiksa): 15x / 15 menit per IP dan 5x / 15 menit per akun.
    // Berhasil masuk = kedua hitungan dihapus. Pola lama "baca lalu tulis" bisa dilewati dengan banyak permintaan paralel.
    if (await rlOver(env, ipOf(request), RL_MAX)) return J(TOO_MANY, 429);
    const ak = acctKey(clubId, username);
    if (clubId && validUser(username) && (await rlOver(env, ak, MAX_FAILS)))
      return J({ error: "Terlalu banyak percobaan untuk akun ini. Coba lagi dalam " + LOCK_MIN + " menit." }, 429);
    const u = clubId && validUser(username) ? await getUser(env, clubId, username) : null;

    if (!u) { await pbkdf2(password, rand(16)); return J(bad, 401); }   // samakan waktu respons

    if (u.lockUntil && u.lockUntil > Date.now()) {
      const m = Math.ceil((u.lockUntil - Date.now()) / 60000);
      return J({ error: "Terlalu banyak percobaan. Coba lagi dalam " + m + " menit." }, 429);
    }
    const good = same(await pbkdf2(password, fromB64(u.salt)), fromB64(u.hash));
    if (!good) return J(bad, 401);
    await rlClear(env, ipOf(request));
    await rlClear(env, ak);
    const c = await loadClub(env, clubId);
    if (c.error) return J({ error: c.error }, c.status || 403);
    if (u.pending) return J({ error: "Pendaftaran Anda masih menunggu persetujuan pelatih utama." }, 403);
    if (!u.active) return J({ error: "Akun ini dinonaktifkan. Hubungi admin." }, 403);
    u.fails = 0; u.lockUntil = 0; u.lastLogin = new Date().toISOString();
    await putUser(env, clubId, username, u);
    await audit(env, clubId, u.name, "pelatih", "login", {});
    return J({ token: await makeToken(env, { ...u, clubId }), club: await clubInfo(env, c.club), user: { name: u.name, username: u.username, role: "pelatih", perm: permOf(u) }, mustChange: !!u.mustChange });
  }

  // ---- pelatih mendaftar sendiri; akun baru MENUNGGU persetujuan pelatih utama (admin klub) ----
  if (body.action === "register") {
    if (!secretOf(env)) return J({ error: "Server belum siap: isi variabel TOKEN_SECRET di Cloudflare." }, 500);
    if (await rlOver(env, ipOf(request), RL_MAX)) return J(TOO_MANY, 429);   // pendaftaran ikut dibatasi per perangkat (atomik)
    const clubId = cleanSlug(body.club || "");
    const username = clip(body.username, 40).trim().toLowerCase();
    const name = clip(body.name, 80).trim();
    const password = clip(body.password, 100);
    const c = await loadClub(env, clubId);
    if (c.error) return J({ error: "Kode dojang tidak ditemukan." }, 404);
    if (!validUser(username)) return J({ error: "Nama pengguna 3-30 karakter: huruf kecil, angka, titik, strip atau garis bawah." }, 400);
    if (!name) return J({ error: "Nama lengkap wajib diisi." }, 400);
    { const pp = pwProblem(password, username); if (pp) return J({ error: pp }, 400); }
    if (await getUser(env, clubId, username)) return J({ error: "Nama pengguna sudah dipakai. Pilih yang lain." }, 409);
    const cnt = await env.DB.prepare("SELECT COUNT(*) AS n FROM docs WHERE coll='staff' AND json_extract(data,'$.clubId')=? AND json_extract(data,'$.pending')=1").bind(clubId).first();
    if (cnt && cnt.n >= 30) return J({ error: "Terlalu banyak pendaftar yang belum disetujui. Hubungi pelatih utama." }, 429);
    const salt = rand(16);
    await putUser(env, clubId, username, {
      username, name, role: "pelatih", active: false, pending: true, perm: { absen: false, nilai: false }, units: [],
      salt: toB64(salt), hash: toB64(await pbkdf2(password, salt)), pv: toB64u(rand(9)),
      fails: 0, lockUntil: 0, mustChange: false,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    });
    await audit(env, clubId, name, "pelatih", "daftar", { username });
    return J({ ok: true, pending: true });
  }

  // ---- pelatih mengganti kata sandinya sendiri ----
  if (body.action === "change_password") {
    const user = await userFromToken(request, env);
    if (!user) return J({ error: "unauthorized" }, 401);
    const oldp = clip(body.old, 100), next = clip(body.next, 100);
    { const pp = pwProblem(next, user.username); if (pp) return J({ error: pp }, 400); }
    if (user.lockUntil && user.lockUntil > Date.now()) return J({ error: "Terlalu banyak percobaan. Coba lagi nanti." }, 429);
    const ak = acctKey(user.clubId, user.username);
    if (await rlOver(env, ak, MAX_FAILS)) return J({ error: "Terlalu banyak percobaan. Coba lagi nanti." }, 429);
    const good = same(await pbkdf2(oldp, fromB64(user.salt)), fromB64(user.hash));
    const { _club, ...rec } = user;
    if (!good) return J({ error: "Kata sandi lama salah." }, 400);
    await rlClear(env, ak);
    const salt = rand(16);
    rec.salt = toB64(salt);
    rec.hash = toB64(await pbkdf2(next, salt));
    rec.pv = toB64u(rand(9));         // sesi di perangkat lain otomatis keluar
    rec.fails = 0; rec.lockUntil = 0; rec.mustChange = false; rec.updatedAt = new Date().toISOString();
    await putUser(env, user.clubId, user.username, rec);
    await audit(env, user.clubId, user.name, "pelatih", "ganti_sandi", {});
    return J({ ok: true, token: await makeToken(env, rec) });
  }

  // ---- pelatih menyimpan absensi / penilaian (sesuai izin akunnya) ----
  if (body.action === "write") {
    const user = await userFromToken(request, env);
    if (!user) return J({ error: "unauthorized" }, 401);
    const id = clip(body.id, 140);
    let r;
    const scope = await scopeOf(env, user);
    if (body.coll === "attendance" || body.coll === "tc_absen") {
      r = body.coll === "attendance" ? cleanAttendance(user, id, body.data, scope) : await cleanTcAbsen(env, user, id, body.data, scope);
      // gabungkan hanya yang berubah, supaya tidak menimpa centang pelatih lain. Akun yang dibatasi unit SELALU digabung:
      // tanpa itu, kiriman lengkap (aplikasi versi lama) menghapus centang murid unit lain pada tanggal yang sama.
      if (r.clean && (body.patch === true || scope)) {
        const old = await getDoc(env, user.clubId, body.coll, id);
        if (old && old.foreign) return J({ error: "forbidden" }, 403);
        r.clean.ids = { ...((old && old.data.ids) || {}), ...r.clean.ids };
      }
    }
    else if (body.coll === "evaluations") r = cleanEvalDoc(user, id, body.data, scope);
    else return J({ error: "Akun pelatih tidak boleh mengubah data ini." }, 403);
    if (r.error) return J({ error: r.error }, r.status || 400);

    // hanya murid milik klub ini yang boleh dicatat
    const known = new Set((await env.DB.prepare("SELECT id FROM docs WHERE coll='students' AND json_extract(data,'$.clubId')=?").bind(user.clubId).all()).results.map(x => x.id));
    const isEv = body.coll === "evaluations";
    const bag = isEv ? r.clean.ev : r.clean.ids;
    for (const k of Object.keys(bag)) if (!known.has(k)) delete bag[k];
    if (!Object.keys(bag).length && Object.keys(body.data[isEv ? "ev" : "ids"] || {}).length) return J({ error: "Murid tidak ditemukan di dojang ini." }, 403);

    await putDoc(env, user.clubId, body.coll, id, r.clean);
    if (!isEv) await audit(env, user.clubId, user.name, "pelatih", body.coll === "attendance" ? "absensi" : "absensi_tc", { id, set: body.patch === true ? body.data.ids : undefined });
    else await audit(env, user.clubId, user.name, "pelatih", "penilaian", { id, n: Object.keys(r.clean.ev).length });
    return J({ ok: true });
  }

  // ---- semua aksi di bawah ini khusus admin klub / Super Admin ----
  if (await rlBlocked(env, request)) return J(TOO_MANY, 429);
  const own = await ownerOf(env, request);
  if (!own.ok) { await rlFail(env, request); return J({ error: own.error || "Hanya admin dojang yang boleh mengelola akun." }, own.status || 403); }
  const clubId = own.clubId;

  if (body.action === "list") {
    const rs = await env.DB.prepare("SELECT id,data FROM docs WHERE coll='staff' AND json_extract(data,'$.clubId')=?").bind(clubId).all();
    const users = rs.results.map(r => {
      const d = JSON.parse(r.data);
      return { username: d.username || r.id.slice(clubId.length + 2), name: d.name, active: !!d.active, pending: !!d.pending, perm: permOf(d), units: Array.isArray(d.units) ? d.units : [], coachId: d.coachId || "", lastLogin: d.lastLogin || "", createdAt: d.createdAt || "" };
    }).sort((a, b) => String(a.name).localeCompare(String(b.name)));
    return J({ users });
  }

  if (body.action === "save") {
    const username = clip(body.username, 40).trim().toLowerCase();
    const name = clip(body.name, 80).trim();
    const password = body.password == null ? "" : clip(body.password, 100);
    if (!validUser(username)) return J({ error: "Nama pengguna 3-30 karakter: huruf kecil, angka, titik, strip atau garis bawah." }, 400);
    if (!name) return J({ error: "Nama pelatih wajib diisi." }, 400);
    if (password) { const pp = pwProblem(password, username); if (pp) return J({ error: pp }, 400); }

    const old = await getUser(env, clubId, username);
    if (!old && !password) return J({ error: "Akun baru wajib diberi kata sandi (minimal 8 karakter, huruf dan angka)." }, 400);

    const u = old || { username, role: "pelatih", active: true, createdAt: new Date().toISOString() };
    u.name = name;
    if (body.perm && typeof body.perm === "object") u.perm = { absen: !!body.perm.absen, nilai: !!body.perm.nilai };
    if (!u.perm) u.perm = { absen: false, nilai: false };
    if (Array.isArray(body.units)) u.units = [...new Set(body.units.map(x => clip(x, 40).trim()).filter(Boolean))].slice(0, 10);
    if (!Array.isArray(u.units)) u.units = [];
    if (typeof body.coachId === "string" && body.coachId.trim()) u.coachId = clip(body.coachId, 60).trim();   // tautan tetap ke data pelatih (tidak putus saat nama diganti)
    if (password) {
      const salt = rand(16);
      u.salt = toB64(salt);
      u.hash = toB64(await pbkdf2(password, salt));
      u.pv = toB64u(rand(9));          // mengganti ini membuat semua sesi lama otomatis keluar
      u.fails = 0; u.lockUntil = 0;
      await rlClear(env, acctKey(clubId, username));   // sandi baru dari admin: buka kunci percobaan akun ini
      u.mustChange = true;             // sandi dari admin -> pelatih wajib menggantinya saat pertama masuk
    }
    u.updatedAt = new Date().toISOString();
    await putUser(env, clubId, username, u);
    await audit(env, clubId, own.who, "owner", "akun_simpan", { username, created: !old, perm: u.perm, units: u.units, sandi: !!password });
    return J({ ok: true, created: !old });
  }

  if (body.action === "audit") {
    await auditEnsure(env);
    const lim = Math.min(Math.max(parseInt(body.limit, 10) || 100, 1), 300);
    const rs = await env.DB.prepare("SELECT id,t,who,role,action,detail FROM audit_log WHERE club=? ORDER BY id DESC LIMIT ?").bind(clubId, lim).all();
    return J({ rows: rs.results.map(r => { let d = {}; try { d = JSON.parse(r.detail); } catch (e) {} return { id: r.id, t: r.t, who: r.who, role: r.role, action: r.action, detail: d }; }) });
  }

  if (body.action === "bulk_create") {
    // buatkan akun untuk banyak pelatih sekaligus: sandi acak berbeda tiap orang, hanya-lihat, wajib ganti sandi
    const names = Array.isArray(body.names) ? body.names.slice(0, 50) : [];
    const AL = "abcdefghjkmnpqrstuvwxyz23456789";
    const created = [], skipped = [];
    const all = await env.DB.prepare("SELECT id,data FROM docs WHERE coll='staff' AND json_extract(data,'$.clubId')=?").bind(clubId).all();
    const have = new Set(all.results.map(r => slugName(JSON.parse(r.data).name)));   // nama yang sudah punya akun
    for (const raw of names) {
      const name = clip(raw, 80).trim();
      if (!name) continue;
      if (have.has(slugName(name))) { skipped.push(name); continue; }
      let base = slugName(name).slice(0, 24);
      if (base === "item") base = "pelatih";
      if (base.length < 3) base = "pelatih-" + base;
      let username = "", exists = false;
      for (let n = 1; n <= 20; n++) {
        const cand = n === 1 ? base : base + "-" + n;
        const old = await getUser(env, clubId, cand);
        if (!old) { username = cand; break; }
        if (slugName(old.name) === slugName(name)) { exists = true; break; }
      }
      if (exists || !username) { skipped.push(name); continue; }
      let password = "";
      do password = Array.from(rand(10), b => AL[b % AL.length]).join(""); while (pwProblem(password, ""));
      const salt = rand(16);
      await putUser(env, clubId, username, {
        username, name, role: "pelatih", active: true, perm: { absen: false, nilai: false },
        salt: toB64(salt), hash: toB64(await pbkdf2(password, salt)), pv: toB64u(rand(9)),
        fails: 0, lockUntil: 0, mustChange: true,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
      });
      have.add(slugName(name));
      created.push({ name, username, password });
    }
    await audit(env, clubId, own.who, "owner", "akun_massal", { count: created.length });
    return J({ ok: true, created, skipped });
  }

  if (body.action === "approve") {
    const username = clip(body.username, 40).trim().toLowerCase();
    const u = await getUser(env, clubId, username);
    if (!u) return J({ error: "Akun tidak ditemukan." }, 404);
    if (body.approve === false) {                       // tolak = hapus pendaftaran
      await env.DB.prepare("DELETE FROM docs WHERE coll='staff' AND id=?").bind(staffId(clubId, username)).run();
      await audit(env, clubId, own.who, "owner", "akun_tolak", { username });
      return J({ ok: true, rejected: true });
    }
    u.pending = false; u.active = true;
    if (body.perm && typeof body.perm === "object") u.perm = { absen: !!body.perm.absen, nilai: !!body.perm.nilai };
    if (Array.isArray(body.units)) u.units = [...new Set(body.units.map(x => clip(x, 40).trim()).filter(Boolean))].slice(0, 10);
    u.pv = toB64u(rand(9)); u.updatedAt = new Date().toISOString();
    await putUser(env, clubId, username, u);
    await audit(env, clubId, own.who, "owner", "akun_setuju", { username, perm: u.perm, units: u.units });
    return J({ ok: true });
  }

  if (body.action === "toggle") {
    const username = clip(body.username, 40).trim().toLowerCase();
    const u = await getUser(env, clubId, username);
    if (!u) return J({ error: "Akun tidak ditemukan." }, 404);
    u.active = !!body.active;
    u.pv = toB64u(rand(9));            // putus sesi yang sedang berjalan
    await putUser(env, clubId, username, u);
    await audit(env, clubId, own.who, "owner", "akun_aktif", { username, active: u.active });
    return J({ ok: true });
  }

  if (body.action === "delete") {
    const username = clip(body.username, 40).trim().toLowerCase();
    if (!validUser(username)) return J({ error: "Nama pengguna tidak valid." }, 400);
    await env.DB.prepare("DELETE FROM docs WHERE coll='staff' AND id=?").bind(staffId(clubId, username)).run();
    await audit(env, clubId, own.who, "owner", "akun_hapus", { username });
    return J({ ok: true });
  }

  return J({ error: "Aksi tidak dikenal" }, 400);
}
