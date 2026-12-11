import { J, authenticate, getDoc, putDoc, delDoc, PROTECTED, CLUB_COLLS, hashPin, safeImg } from "../../_auth.js";
import { audit } from "../../staff.js";
import { planOfClub, usageOf, wibToday } from "../../_billing.js";
import { withCutiHist } from "../../_libur.js";

// ID "__proto__" / "constructor" / "prototype" ditolak: di kode yang memakai objek biasa (ids[id]) dibaca sebagai properti bawaan JavaScript
const BAD_ID = /^(__proto__|constructor|prototype|hasownproperty|tostring|valueof)$/i;
const valid = p => /^[a-z_]{1,30}$/.test(p.coll) && /^[A-Za-z0-9_-]{1,120}$/.test(p.id) && !BAD_ID.test(p.id) && !BAD_ID.test(p.coll);
const readBody = async request => {
  if (Number(request.headers.get("content-length") || 0) > 2_000_000) return null;
  const b = await request.json().catch(() => null);
  return b && typeof b === "object" && !Array.isArray(b) ? b : null;
};
const MAX_BODY = 2_000_000;
const tooBig = b => JSON.stringify(b).length > MAX_BODY;

class PinError extends Error {}

// Data klub dari Super Admin: PIN baru di-hash dan tidak pernah disimpan sebagai teks.
// Bila PIN tidak diisi, hash lama dipertahankan (aplikasi tidak pernah menerima PIN, jadi tidak bisa mengirim ulang).
async function clubDoc(b, cur) {
  const { adminPin, adminPinHash: _ignored, ...rest } = b;
  if ("logo" in rest) rest.logo = safeImg(rest.logo);
  const pin = String(adminPin || "").trim();
  if (pin && (pin.length < 8 || !/[a-z]/i.test(pin) || !/\d/.test(pin))) throw new PinError("PIN admin minimal 8 karakter, campuran huruf dan angka.");
  if (pin) return { ...rest, adminPinHash: await hashPin(pin) };
  if (cur && cur.adminPinHash) return { ...rest, adminPinHash: cur.adminPinHash };
  if (cur && cur.adminPin) return { ...rest, adminPin: cur.adminPin }; // PIN lama (teks), di-hash saat admin klub masuk
  return rest;
}

// Logo klub (settings/logo): hanya gambar data URI base64, maks ~400 KB
const badLogo = (coll, id, d) => coll === "settings" && id === "logo" && d && d.data != null && d.data !== "" && !safeImg(d.data, 400000);

// Nama yang mudah dibaca untuk Riwayat Aktivitas (murid: n, pelatih/unit: name)
const labelOf = d => { if (!d || typeof d !== "object") return ""; const v = d.n || d.name || d.judul || ""; return typeof v === "string" ? v.slice(0, 80) : ""; };
// Setiap simpan/hapus dari admin dicatat, supaya perubahan data bisa ditelusuri.
// Simpan berulang atas data yang sama dalam 10 menit digabung jadi satu baris.
const log = (env, auth, action, coll, id, d) => {
  const nm = labelOf(d);
  return audit(env, auth.clubId, auth.role === "superadmin" ? "Super Admin" : "Admin", "owner", action, nm ? { coll, id, nm } : { coll, id }, action === "data_simpan" ? 10 : 0);
};

// Mengembalikan pesan galat bila menambah data baru melewati batas paket klub, atau "" bila boleh
async function planLimit(env, auth, coll, body) {
  const plan = await planOfClub(env, auth.club);
  if (!plan) return "";                                   // paket tidak dikenal: tanpa batas
  const u = await usageOf(env, auth.clubId);
  if (coll === "students" && plan.maxStudents > 0 && !isCuti(body) && u.students >= plan.maxStudents)
    return "Paket " + plan.name + " dibatasi " + plan.maxStudents + " murid aktif. Upgrade ke paket lebih tinggi di menu Langganan.";
  if (coll === "units" && plan.maxUnits > 0 && u.units >= plan.maxUnits)
    return "Paket " + plan.name + " dibatasi " + plan.maxUnits + " unit. Upgrade ke paket lebih tinggi di menu Langganan.";
  return "";
}

// Perlu cek batas paket? Unit baru, atau murid yang (baru) menjadi aktif: murid baru tidak cuti, atau murid cuti diaktifkan lagi.
// Tanpa cek ini batas bisa dilewati dengan menyimpan murid sebagai cuti lalu mengubahnya jadi aktif.
const isCuti = d => !!(d && d.cuti && d.cuti !== "false");
function needsPlanCheck(auth, coll, existing, next) {
  if (auth.role === "superadmin") return false;
  const had = existing && existing.data;
  if (coll === "units") return !had;
  if (coll === "students") return !isCuti(next) && (!had || isCuti(had));
  return false;
}

// Koleksi khusus (akun pelatih, daftar klub) hanya lewat jalur masing-masing; selain itu hanya koleksi data klub yang dikenal
const blocked = (params, auth) => params.coll !== "clubs" && (PROTECTED.has(params.coll) || !CLUB_COLLS.has(params.coll));

export async function onRequestPut({ params, env, request }) {
  const auth = await authenticate(env, request);
  if (!auth.ok) return J({ error: auth.error }, auth.status);
  if (!valid(params)) return J({ error: "bad id" }, 400);
  if (blocked(params, auth)) return J({ error: "forbidden" }, 403);

  let b = await readBody(request);
  if (!b) return J({ error: "bad body" }, 400);
  if (tooBig(b)) return J({ error: "too large" }, 413);

  if (params.coll === "clubs") {
    if (auth.role !== "superadmin") return J({ error: "forbidden" }, 403);
    const old = await env.DB.prepare("SELECT data FROM docs WHERE coll = 'clubs' AND id = ?").bind(params.id).first();
    let doc;
    try { doc = await clubDoc(b, old ? JSON.parse(old.data) : null); } catch (e) { if (e instanceof PinError) return J({ error: e.message }, 400); throw e; }
    await env.DB.prepare("INSERT OR REPLACE INTO docs(coll, id, data) VALUES('clubs', ?, ?)")
      .bind(params.id, JSON.stringify(doc))
      .run();
    return J({ ok: true });
  }

  if (!auth.clubId) return J({ error: "club context required" }, 400);

  const existing = await getDoc(env, auth.clubId, params.coll, params.id);
  if (existing && existing.foreign) return J({ error: "forbidden cross-tenant" }, 403);

  // Batas paket: hanya untuk data yang BARU dihitung (data lama tidak dihapus bila paket diturunkan) dan tidak untuk Super Admin
  if (needsPlanCheck(auth, params.coll, existing, b)) {
    const lim = await planLimit(env, auth, params.coll, b);
    if (lim) return J({ error: lim, upgrade: true }, 402);
  }

  if (badLogo(params.coll, params.id, b)) return J({ error: "Logo harus berupa gambar PNG / JPG / WEBP." }, 400);
  if (params.coll === "students") b = withCutiHist(existing && existing.data, b, wibToday());
  if (!(await putDoc(env, auth.clubId, params.coll, params.id, b))) return J({ error: "forbidden cross-tenant" }, 403);
  await log(env, auth, "data_simpan", params.coll, params.id, b);
  return J({ ok: true });
}

export async function onRequestPatch({ params, env, request }) {
  const auth = await authenticate(env, request);
  if (!auth.ok) return J({ error: auth.error }, auth.status);
  if (!valid(params)) return J({ error: "bad id" }, 400);
  if (blocked(params, auth)) return J({ error: "forbidden" }, 403);

  const b = await readBody(request);
  if (!b) return J({ error: "bad body" }, 400);
  if (tooBig(b)) return J({ error: "too large" }, 413);

  if (params.coll === "clubs") {
    if (auth.role !== "superadmin") return J({ error: "forbidden" }, 403);
    const cur = await env.DB.prepare("SELECT data FROM docs WHERE coll = 'clubs' AND id = ?").bind(params.id).first();
    const curD = cur ? JSON.parse(cur.data) : {};
    let merged;
    try { merged = { ...curD, ...(await clubDoc(b, curD)) }; } catch (e) { if (e instanceof PinError) return J({ error: e.message }, 400); throw e; }
    await env.DB.prepare("INSERT OR REPLACE INTO docs(coll, id, data) VALUES('clubs', ?, ?)")
      .bind(params.id, JSON.stringify(merged))
      .run();
    return J({ ok: true });
  }

  if (!auth.clubId) return J({ error: "club context required" }, 400);

  const cur = await getDoc(env, auth.clubId, params.coll, params.id);
  if (cur && cur.foreign) return J({ error: "forbidden cross-tenant" }, 403);

  // PATCH biasa: gabungkan kolom teratas.
  // PATCH ?merge=ids (absensi & iuran): hanya centang yang dikirim yang diubah, centang lain (mis. dari pelatih) tetap.
  const mergeIds = new URL(request.url).searchParams.get("merge") === "ids";
  if (mergeIds && (!b.ids || typeof b.ids !== "object" || Array.isArray(b.ids))) return J({ error: "bad ids" }, 400);
  const old = cur ? cur.data : {};
  let merged = mergeIds ? { ...old, ...b, ids: { ...(old.ids && typeof old.ids === "object" ? old.ids : {}), ...b.ids } } : { ...old, ...b };
  // iuran: nominal per murid saat dicentang lunas ({sid: {unit: Rp}}, null = hapus) digabung seperti ids
  if (mergeIds && params.coll === "payments" && "amt" in b) {
    const amt = { ...(old.amt && typeof old.amt === "object" && !Array.isArray(old.amt) ? old.amt : {}) };
    for (const [k, v] of Object.entries(b.amt && typeof b.amt === "object" && !Array.isArray(b.amt) ? b.amt : {})) {
      if (v && typeof v === "object" && !Array.isArray(v)) {
        const o = {};
        for (const [u, n] of Object.entries(v).slice(0, 10)) if (Number(n) >= 0 && Number(n) < 1e10) o[String(u).slice(0, 60)] = Number(n);
        amt[k] = o;
      } else delete amt[k];
    }
    merged.amt = amt;
  }
  if (badLogo(params.coll, params.id, merged)) return J({ error: "Logo harus berupa gambar PNG / JPG / WEBP." }, 400);
  if (params.coll === "students") merged = withCutiHist(cur && cur.data, merged, wibToday());
  // PATCH juga bisa membuat data baru atau mengaktifkan lagi murid cuti, jadi ikut dicek batas paketnya
  if (needsPlanCheck(auth, params.coll, cur, merged)) {
    const lim = await planLimit(env, auth, params.coll, merged);
    if (lim) return J({ error: lim, upgrade: true }, 402);
  }
  if (!(await putDoc(env, auth.clubId, params.coll, params.id, merged))) return J({ error: "forbidden cross-tenant" }, 403);
  if (mergeIds) await audit(env, auth.clubId, auth.role === "superadmin" ? "Super Admin" : "Admin", "owner", "data_simpan", { coll: params.coll, id: params.id, set: b.ids }, 10);
  else await log(env, auth, "data_simpan", params.coll, params.id, merged);
  return J({ ok: true });
}

export async function onRequestDelete({ params, env, request }) {
  const auth = await authenticate(env, request);
  if (!auth.ok) return J({ error: auth.error }, auth.status);
  if (!valid(params)) return J({ error: "bad id" }, 400);
  if (blocked(params, auth)) return J({ error: "forbidden" }, 403);

  if (params.coll === "clubs") {
    if (auth.role !== "superadmin") return J({ error: "forbidden" }, 403);
    await env.DB.prepare("DELETE FROM docs WHERE coll = 'clubs' AND id = ?").bind(params.id).run();
    return J({ ok: true });
  }

  if (!auth.clubId) return J({ error: "club context required" }, 400);

  const cur = await getDoc(env, auth.clubId, params.coll, params.id);
  if (cur && cur.foreign) return J({ error: "forbidden cross-tenant" }, 403);

  await delDoc(env, auth.clubId, params.coll, params.id);
  if (cur && cur.data) await log(env, auth, "data_hapus", params.coll, params.id, cur.data);
  return J({ ok: true });
}
