import { b64, unb64, b64u, randBytes, sameStr, pbkdf2, sha256, hex, hmac, signToken, readToken, clubState, ipOf, wibToday } from "./_util.js";

export const J = (d, s = 200) =>
  new Response(JSON.stringify(d), {
    status: s,
    headers: { "content-type": "application/json", "cache-control": "no-store" }
  });

export const cleanSlug = s =>
  String(s || "").trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-|-$/g, "");

// ===== Index database =====
// Hampir semua query mencari "semua dokumen milik klub X" lewat json_extract(data,'$.clubId').
// Tanpa index, D1 membaca SELURUH tabel (semua klub) di setiap sinkron — makin banyak klub, makin lambat & mahal.
// Index ekspresi ini dibuat otomatis sekali per instance worker (IF NOT EXISTS = tanpa biaya bila sudah ada).
let schemaReady = false;
export async function ensureSchema(env) {
  if (schemaReady || !env.DB) return;
  schemaReady = true;
  try {
    await env.DB.prepare("CREATE INDEX IF NOT EXISTS docs_club_coll ON docs(json_extract(data,'$.clubId'), coll)").run();
  } catch (e) { schemaReady = false; /* jangan ganggu permintaan bila gagal; dicoba lagi lain kali */ }
}

// ===== Pembatas percobaan (atomik) =====
// Satu pernyataan SQL menaikkan hitungan sekaligus mengembalikan nilainya, jadi permintaan paralel dari satu IP
// tidak bisa lolos bersamaan (pola "baca lalu tulis" lama bisa dilewati dengan banyak permintaan sekaligus).
// Mengembalikan jumlah percobaan dalam jendela waktu ini (termasuk yang sekarang).
export async function rlBump(env, id, winMs) {
  const now = Date.now();
  const r = await env.DB.prepare(
    "INSERT INTO docs(coll,id,data) VALUES('staff_rl',?1,json_object('n',1,'t',?2)) " +
    "ON CONFLICT(coll,id) DO UPDATE SET data = CASE " +
    "WHEN ?2 - coalesce(json_extract(docs.data,'$.t'),0) >= ?3 THEN json_object('n',1,'t',?2) " +
    "ELSE json_set(docs.data,'$.n', coalesce(json_extract(docs.data,'$.n'),0)+1) END " +
    "RETURNING json_extract(data,'$.n') AS n"
  ).bind(id, now, winMs).first();
  return r ? Number(r.n) : 1;
}
export const rlClear = (env, id) => env.DB.prepare("DELETE FROM docs WHERE coll='staff_rl' AND id=?").bind(id).run();

// ===== PIN admin: hash + token =====
// PIN admin klub disimpan sebagai hash PBKDF2 ("p1$salt$hash"), bukan teks asli. PIN lama (teks) otomatis di-hash saat admin berhasil masuk.
// Setelah masuk, aplikasi memakai token bertanda tangan (X-Dojang-Admin-Token) sehingga PIN tidak disimpan di HP dan tidak dikirim di tiap permintaan.
const ADMIN_TOKEN_MS = { club: 7 * 864e5, superadmin: 12 * 36e5 };

export async function hashPin(pin) {
  const salt = randBytes(16);
  return "p1$" + b64(salt) + "$" + b64(await pbkdf2(String(pin), salt));
}
async function verifyPin(stored, pin) {
  const [v, salt, hash] = String(stored).split("$");
  if (v !== "p1" || !salt || !hash) return false;
  return sameStr(b64(await pbkdf2(String(pin), unb64(salt))), hash);
}
const sha10 = async s => b64u(await sha256(s)).slice(0, 10);
const adminKey = env => String(env.TOKEN_SECRET);
// Versi PIN di dalam token: bila PIN diganti, token lama otomatis tidak berlaku
const clubPv = c => sha10("c|" + (c.adminPinHash || c.adminPin || ""));
// Super Admin tidak punya hash tersimpan, jadi versinya dibuat dengan HMAC (kunci TOKEN_SECRET), bukan hash biasa dari PIN:
// isi token bisa dibaca siapa pun yang memegangnya, dan hash biasa dari PIN bisa ditebak offline sampai ketemu PIN-nya.
const saPv = async env => b64u(await hmac(adminKey(env), "sa-pv|" + String(env.SUPERADMIN_PIN || env.DOJANG_PIN || ""))).slice(0, 16);

export const makeAdminToken = (env, role, user, clubId, pv) =>
  signToken(adminKey(env), { r: role, u: user, c: clubId || "", pv, ex: Date.now() + ADMIN_TOKEN_MS[role] });
// Gambar (logo, QRIS) hanya diterima sebagai data URI base64 gambar biasa. Teks lain di atribut src bisa menjalankan skrip
// di browser orang lain (mis. logo nakal dari satu klub yang terbuka di layar Super Admin atau orang tua).
export const safeImg = (u, max = 600000) =>
  typeof u === "string" && u.length < max && /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(u) ? u : "";
// Data klub yang aman dikirim ke aplikasi: tanpa PIN / hash PIN
export const stripSecrets = c => { if (!c) return c; const { adminPin, adminPinHash, ...rest } = c; if ("logo" in rest) rest.logo = safeImg(rest.logo); return rest; };

// Klub tidak aktif (ditangguhkan / kedaluwarsa)? Kembalikan pesan galat, atau null bila aktif.
function clubBlocked(c) {
  const st = clubState(c);
  if (st === "suspended") return "Akun dojang sedang dinonaktifkan sementara. Hubungi penyedia sistem Dojang HQ.";
  if (st === "expired") return "Masa aktif langganan Dojang HQ telah berakhir pada " + c.expiresAt + ". Silakan perpanjang lisensi.";
  return null;
}

async function superadminCtx(env, targetClub) {
  let club = null;
  if (targetClub) {
    const row = await env.DB.prepare("SELECT id, data FROM docs WHERE coll = 'clubs' AND id = ?").bind(targetClub).first();
    if (row) club = { id: row.id, ...JSON.parse(row.data) };
  }
  return { ok: true, role: "superadmin", clubId: club ? club.id : null, club: stripSecrets(club) };
}

// Masuk dengan token admin
async function tokenAuth(env, token, targetClub) {
  const expired = { ok: false, status: 401, error: "Sesi berakhir. Silakan masuk lagi." };
  if (!env.TOKEN_SECRET) return expired;
  try {
    const p = await readToken(adminKey(env), token);
    if (!p || !p.ex || p.ex < Date.now()) return expired;
    if (p.r === "superadmin") {
      const saPin = String(env.SUPERADMIN_PIN || env.DOJANG_PIN || "").trim();
      if (!saPin || p.pv !== (await saPv(env))) return expired;
      return superadminCtx(env, targetClub);
    }
    const row = await env.DB.prepare("SELECT id, data FROM docs WHERE coll='clubs' AND id=?").bind(p.c).first();
    if (!row) return expired;
    const c = JSON.parse(row.data);
    if (p.pv !== (await clubPv(c))) return expired;
    const blocked = clubBlocked(c);
    if (blocked) return { ok: false, status: 402, error: blocked, payClub: row.id };
    return { ok: true, role: "club", clubId: row.id, club: { id: row.id, ...stripSecrets(c) } };
  } catch (e) { return expired; }
}

// Masuk dengan username + PIN (dibatasi 10x salah / 15 menit per IP). Mengembalikan juga info untuk membuat token.
export async function passwordAuth(env, req, user, pin, targetClub) {
  const saUser = String(env.SUPERADMIN_USER || "superadmin").trim().toLowerCase();
  // Tidak ada PIN bawaan: Super Admin baru aktif setelah SUPERADMIN_PIN diisi di Cloudflare (disarankan kalimat sandi panjang)
  const saPin = String(env.SUPERADMIN_PIN || env.DOJANG_PIN || "").trim();

  const ip = ipOf(req);
  const rlKey = "adm:" + ip, rlUser = "admu:" + user.slice(0, 60);
  const RL_WIN = 15 * 60000, RL_MAX = 10, RL_USER_MAX = 20;
  // Setiap percobaan dihitung DULU secara atomik: 10x / 15 menit per IP, dan 20x / 15 menit per username
  // (menahan tebakan PIN dari banyak IP sekaligus). Berhasil masuk = kedua hitungan dihapus.
  // Permintaan tanpa user/PIN (token) tidak dihitung.
  if (user && pin) {
    const tooMany = { ok: false, status: 429, error: "Terlalu banyak percobaan masuk. Coba lagi beberapa menit lagi." };
    if ((await rlBump(env, rlKey, RL_WIN)) > RL_MAX) return tooMany;           // IP yang sudah diblokir tidak ikut menghabiskan jatah akun
    if ((await rlBump(env, rlUser, RL_WIN)) > RL_USER_MAX) return tooMany;
  }
  const fail = async (status, error) => ({ ok: false, status, error });
  const okRl = async () => { if (user && pin) { await rlClear(env, rlKey); await rlClear(env, rlUser); } };

  if (user && pin && saPin && user === saUser && sameStr(pin, saPin)) {
    await okRl();
    return { ...(await superadminCtx(env, targetClub)), tokenInfo: { role: "superadmin", user: saUser, clubId: "", pv: await saPv(env) } };
  }

  if (!user || !pin) return { ok: false, status: 403, error: "Username atau PIN kosong" };

  const rs = await env.DB.prepare(
    "SELECT id, data FROM docs WHERE coll = 'clubs' AND lower(trim(coalesce(nullif(json_extract(data,'$.adminUser'),''), id))) = ?"
  ).bind(user).all();
  for (const r of rs.results) {
    let c = JSON.parse(r.data);
    const cUser = String(c.adminUser || r.id || "").trim().toLowerCase();
    if (cUser !== user) continue;
    let good = false;
    if (c.adminPinHash) good = await verifyPin(c.adminPinHash, pin);
    else if (c.adminPin && sameStr(String(c.adminPin).trim(), pin)) {
      good = true;
      // PIN lama masih teks: ubah jadi hash sekarang
      const { adminPin, ...rest } = c;
      c = { ...rest, adminPinHash: await hashPin(pin) };
      await env.DB.prepare("INSERT OR REPLACE INTO docs(coll,id,data) VALUES('clubs',?,?)").bind(r.id, JSON.stringify(c)).run();
    }
    if (!good) continue;
    const blocked = clubBlocked(c);
    // PIN benar tapi klub tidak aktif: tetap ditolak, tapi diberi token supaya halaman bayar bisa menampilkan detail tagihan klub ini
    if (blocked) { await okRl(); return { ok: false, status: 402, error: blocked, payClub: r.id, tokenInfo: { role: "club", user: cUser, clubId: r.id, pv: await clubPv(c) } }; }
    await okRl();
    return { ok: true, role: "club", clubId: r.id, club: { id: r.id, ...stripSecrets(c) }, tokenInfo: { role: "club", user: cUser, clubId: r.id, pv: await clubPv(c) } };
  }

  return fail(403, "Username atau PIN salah");
}

export async function authenticate(env, req) {
  await ensureSchema(env);
  const targetClub = cleanSlug(req.headers.get("X-Target-Club") || "");
  const token = String(req.headers.get("X-Dojang-Admin-Token") || "").trim();
  if (token) return tokenAuth(env, token, targetClub);
  // Jalur lama (header username + PIN di setiap permintaan) tetap didukung supaya aplikasi versi lama di HP tidak langsung putus.
  // Setelah semua HP memakai versi baru, isi DISABLE_LEGACY_AUTH=1 di Cloudflare untuk mematikannya (PIN tidak lagi dikirim berulang).
  if (String(env.DISABLE_LEGACY_AUTH || "") === "1") return { ok: false, status: 401, error: "Sesi berakhir. Silakan masuk lagi." };
  const user = String(req.headers.get("X-Dojang-User") || "").trim().toLowerCase();
  const pin = String(req.headers.get("X-Dojang-Pin") || "").trim();
  return passwordAuth(env, req, user, pin, targetClub);
}

// ===== Penyimpanan data per klub =====
// Koleksi yang id-nya dibuat dari tanggal / nama (mis. absensi "2026-11-18", unit "utama") bisa sama di dua klub.
// Supaya tidak bentrok, id disimpan dengan awalan klub ("garuda@2026-11-18"). Aplikasi tetap memakai id biasa:
// awalan ditambah saat menyimpan dan dibuang saat membaca. Data lama (tanpa awalan) tetap terbaca.
export const NS = new Set(["attendance", "payments", "evaluations", "units", "coaches", "classes", "settings"]);
export const storeId = (clubId, coll, id) => (NS.has(coll) ? clubId + "@" + id : id);
export const logicalId = (coll, id) => {
  const s = String(id);
  return NS.has(coll) && s.includes("@") ? s.slice(s.indexOf("@") + 1) : s;
};
// Koleksi yang tidak boleh diubah lewat API umum (punya jalur khusus dan berisi kata sandi / catatan internal)
export const PROTECTED = new Set(["staff", "staff_rl", "clubs", "audit_log", "champion", "champion_foto", "champion_pr", "jurus", "invoices", "billing_settings", "ai_usage", "techlog", "pose_cfg", "club_rev", "sa_cache"]);

// ===== Nomor revisi data per klub =====
// Setiap simpan / hapus data klub (putDoc, delDoc, mergeIds) menaikkan satu angka di baris "club_rev/<klub>".
// Sinkron berkala (/api/all, /api/staff, /api/portal, /api/coach) cukup membaca angka ini: bila sama dengan yang dipegang
// aplikasi, server langsung membalas 304 tanpa membaca ratusan baris data klub (hemat kuota baca D1 dan CPU).
// Data yang ditulis di luar jalur ini (mis. lewat konsol D1) tetap terbaca paling lambat REV_TTL kemudian.
const REV_TTL = 10 * 60000;
export async function bumpRev(env, clubId) {
  if (!clubId) return;
  await env.DB.prepare(
    "INSERT INTO docs(coll,id,data) VALUES('club_rev',?1,'{\"r\":1}') " +
    "ON CONFLICT(coll,id) DO UPDATE SET data=json_set(docs.data,'$.r',coalesce(json_extract(docs.data,'$.r'),0)+1)"
  ).bind(clubId).run();
}
export async function clubRev(env, clubId) {
  const r = await env.DB.prepare("SELECT json_extract(data,'$.r') AS r FROM docs WHERE coll='club_rev' AND id=?").bind(clubId || "").first();
  return r ? Number(r.r) || 0 : 0;
}
// ETag dari revisi klub + hal lain yang ikut menentukan isi balasan (data klub, akun, tanggal hari ini).
// Revisi dibaca SEBELUM data, jadi perubahan yang terjadi di tengah jalan selalu terlihat di sinkron berikutnya.
export async function revTag(env, request, clubId, extra) {
  const rev = await clubRev(env, clubId);
  const tag = '"v' + hex((await sha256([rev, Math.floor(Date.now() / REV_TTL), wibToday(), JSON.stringify(extra === undefined ? null : extra)].join("|"))).slice(0, 12)) + '"';
  const inm = (request.headers.get("If-None-Match") || "").replace(/^W\//, "");
  return { tag, hit: inm === tag };
}
export const notModified = (tag, headers) => new Response(null, { status: 304, headers: { "cache-control": "no-store", ETag: tag, ...(headers || {}) } });
export const jsonTagged = (obj, tag, headers) =>
  new Response(JSON.stringify(obj), { status: 200, headers: { "content-type": "application/json", "cache-control": "no-store", ETag: tag, ...(headers || {}) } });

// Koleksi data klub yang boleh ditulis lewat API umum /api/docs (sama dengan yang dipakai aplikasi admin).
// Nama koleksi lain ditolak, supaya API tidak bisa dipakai sebagai tempat simpan data sembarang.
export const CLUB_COLLS = new Set(["students", "attendance", "payments", "leads", "classes", "evaluations", "coach_evaluations", "coaches", "units", "pengumuman", "tc", "tc_absen", "settings"]);

// Baca satu dokumen klub: versi berawalan dulu, lalu versi lama bila memang milik klub ini
export async function getDoc(env, clubId, coll, id) {
  const sid = storeId(clubId, coll, id);
  let row = await env.DB.prepare("SELECT data FROM docs WHERE coll=? AND id=?").bind(coll, sid).first();
  if (row) {
    const d = JSON.parse(row.data);
    // dokumen tanpa clubId bukan milik klub mana pun: diperlakukan sebagai milik pihak lain (tidak bisa dibaca / diklaim)
    return d.clubId !== clubId ? { foreign: true } : { data: d, legacy: false };
  }
  if (sid !== id) {
    row = await env.DB.prepare("SELECT data FROM docs WHERE coll=? AND id=?").bind(coll, id).first();
    if (row) {
      const d = JSON.parse(row.data);
      if (d.clubId === clubId) return { data: d, legacy: true };
    }
  }
  return null;
}
// Simpan satu dokumen. Atomik dan terkunci per klub: bila id yang sama (koleksi tanpa awalan klub, mis. murid) sudah dimiliki
// klub lain, penulisan DITOLAK oleh database itu sendiri, jadi tidak ada celah balapan antara cek dan tulis. Mengembalikan true bila tersimpan.
export async function putDoc(env, clubId, coll, id, obj) {
  const sid = storeId(clubId, coll, id);
  const r = await env.DB.prepare(
    "INSERT INTO docs(coll,id,data) VALUES(?1,?2,?3) ON CONFLICT(coll,id) DO UPDATE SET data=excluded.data " +
    "WHERE json_extract(docs.data,'$.clubId')=?4"
  ).bind(coll, sid, JSON.stringify({ ...obj, clubId }), clubId).run();
  if (r && r.meta && r.meta.changes === 0) return false;
  if (sid !== id) {   // buang salinan lama milik klub ini supaya tidak dobel
    await env.DB.prepare("DELETE FROM docs WHERE coll=? AND id=? AND json_extract(data,'$.clubId')=?").bind(coll, id, clubId).run();
  }
  await bumpRev(env, clubId);
  return true;
}
export async function delDoc(env, clubId, coll, id) {
  const sid = storeId(clubId, coll, id);
  await env.DB.prepare("DELETE FROM docs WHERE coll=? AND id=? AND json_extract(data,'$.clubId')=?").bind(coll, sid, clubId).run();
  if (sid !== id) await env.DB.prepare("DELETE FROM docs WHERE coll=? AND id=? AND json_extract(data,'$.clubId')=?").bind(coll, id, clubId).run();
  await bumpRev(env, clubId);
}

// Gabungkan centang absensi / iuran SECARA ATOMIK di database (satu pernyataan SQL).
// Dulu: baca dokumen, gabungkan di server, tulis ulang. Bila dua pelatih (atau pelatih dan admin) mencentang
// tanggal yang sama hampir bersamaan, salah satu centang bisa hilang. Sekarang database sendiri yang menggabungkan.
//   top : kolom teratas lain (mis. date, month) yang ditimpa
//   ids : {idMurid: nilai} digabung ke data.ids
//   sub : {kolom: {kunci: objek | null}} mis. amt (nominal per murid): tiap kunci diganti utuh, null = dihapus
// Mengembalikan false bila id itu milik klub lain.
export async function mergeIds(env, clubId, coll, id, top, ids, sub) {
  const cur = await getDoc(env, clubId, coll, id);
  if (cur && cur.foreign) return false;
  // data lama tanpa awalan klub: pindahkan dulu ke id berawalan, baru digabung
  if (cur && cur.legacy && !(await putDoc(env, clubId, coll, id, cur.data))) return false;
  const sid = storeId(clubId, coll, id);
  const base = { ...(top || {}), clubId, ids: { ...(ids || {}) } };
  const subs = Object.entries(sub || {});
  for (const [k, v] of subs) base[k] = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null));
  // nilai yang diganti utuh dibuang dulu (null), lalu ditempel: json_patch menggabungkan objek bertingkat
  const drop = {}, put = { ...(top || {}), clubId };
  for (const k of Object.keys(top || {})) if (top[k] && typeof top[k] === "object") drop[k] = null;
  for (const [k, v] of subs) { drop[k] = Object.fromEntries(Object.keys(v).map(x => [x, null])); put[k] = base[k]; }
  const r = await env.DB.prepare(
    "INSERT INTO docs(coll,id,data) VALUES(?1,?2,?3) ON CONFLICT(coll,id) DO UPDATE SET data=" +
    "json_set(json_patch(json_patch(docs.data,?4),?5),'$.ids',json_patch(CASE WHEN json_type(docs.data,'$.ids')='object' THEN json_extract(docs.data,'$.ids') ELSE '{}' END,?6)) " +
    "WHERE json_extract(docs.data,'$.clubId')=?7"
  ).bind(coll, sid, JSON.stringify(base), JSON.stringify(drop), JSON.stringify(put), JSON.stringify(ids || {}), clubId).run();
  if (r && r.meta && r.meta.changes === 0) return false;
  await bumpRev(env, clubId);
  return true;
}
// Ambil semua dokumen satu koleksi (atau beberapa) milik klub, id sudah dibersihkan, versi berawalan menang atas versi lama
// colls = null → semua koleksi klub kecuali yang PROTECTED (satu query saja)
export async function clubRows(env, clubId, colls) {
  await ensureSchema(env);
  let rs;
  if (colls) {
    const ph = colls.map(() => "?").join(",");
    rs = await env.DB.prepare(`SELECT coll,id,data FROM docs WHERE json_extract(data,'$.clubId')=? AND coll IN (${ph})`).bind(clubId, ...colls).all();
  } else {
    // koleksi PROTECTED (termasuk hasil & foto Champion) tidak ikut dibaca, supaya sinkron tetap ringan
    const skip = [...PROTECTED];
    rs = await env.DB.prepare(`SELECT coll,id,data FROM docs WHERE json_extract(data,'$.clubId')=? AND coll NOT IN (${skip.map(() => "?").join(",")})`).bind(clubId, ...skip).all();
  }
  const map = new Map();
  for (const r of rs.results) {
    if (!colls && PROTECTED.has(r.coll)) continue;
    let d; try { d = JSON.parse(r.data); } catch (e) { continue; }
    const id = logicalId(r.coll, r.id), k = r.coll + "\u0000" + id, pre = String(r.id).includes("@") && NS.has(r.coll);
    if (!map.has(k) || pre) map.set(k, { coll: r.coll, id, d });
  }
  return [...map.values()];
}
