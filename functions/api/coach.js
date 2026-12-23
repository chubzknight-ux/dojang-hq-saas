import { J, cleanSlug, clubRows, putDoc, getDoc, ensureSchema, revTag, notModified, jsonTagged } from "./_auth.js";
import { clip, hex, sha256, validId } from "./_util.js";
import { userFromToken, ownerOf, cleanEvalDoc, saveEvalDoc, unitScope, scopeOf, audit, loadClub, clubInfo, hitLimit, ageOf } from "./staff.js";
import { tokenData } from "./portal.js";

const isCoachEval = (id, d) => (d && d.type === "coach_eval") || String(id).startsWith("coach_eval__");
const DEF_UNIT = "Utama";
// Ulasan untuk publik: hanya nilai & komentar. Tanpa ID dokumen (ID lama memuat ID murid = kunci portal orang tua),
// tanpa nama orang tua dan tanpa nama murid.
const publicReview = d => ({ type: "coach_eval", targetCoachId: clip(d.targetCoachId, 80), targetCoachName: clip(d.targetCoachName, 120), date: clip(d.date, 10), updatedAt: clip(d.updatedAt, 20), ratings: d.ratings && typeof d.ratings === "object" ? d.ratings : {}, comment: clip(d.comment, 1500) });
async function reviewId(clubId, coachId, date, key) {
  const h = await sha256("dojang-review|" + clubId + "|" + key);
  return "coach_eval__" + coachId + "__" + date + "__" + hex(h.slice(0, 10));
}

// GET /api/coach?club=<kode-dojang>
// - Tanpa login (halaman orang tua, layar login): hanya info klub, profil pelatih, jadwal, dan ulasan orang tua.
//   Daftar murid dan nilai murid TIDAK dikirim.
// - Dengan token pelatih yang sah: data lengkap untuk Portal Pelatih (klub diambil dari akun pelatih).
export async function onRequestGet({ env, request }) {
  let user = null;
  if (request.headers.get("X-Dojang-Token")) {
    user = await userFromToken(request, env);
    if (!user) return J({ error: "unauthorized" }, 401);
  }


  let clubId = user ? user.clubId : cleanSlug(new URL(request.url).searchParams.get("club") || "");
  if (!clubId) {
    // belum tahu klub mana: kalau hanya ada satu klub aktif, pakai itu; kalau banyak, minta kode klub.
    // Daftar nama klub TIDAK ditampilkan tanpa login (itu daftar pelanggan platform).
    const rs = await env.DB.prepare("SELECT id, data FROM docs WHERE coll='clubs'").all();
    const clubs = rs.results.map(r => { try { return { id: r.id, ...JSON.parse(r.data) }; } catch (e) { return null; } })
      .filter(c => c && c.status !== "suspended");
    if (clubs.length === 1) clubId = clubs[0].id;
    else return J({ needsClub: true });
  }

  // Nomor WA pelatih hanya dikirim kepada orang tua yang sudah membuka portal dengan nama anak (X-Portal-Token yang sah),
  // dan hanya untuk klub anaknya sendiri, bukan klub lain
  const parentOk = !user && !!clubId && !!(await parentToken(env, request, clubId));
  const c = user ? { club: user._club } : await loadClub(env, clubId);
  if (c.error) return J({ error: c.error }, c.status || 404);

  // Halaman ini dibuka siapa saja dan dimuat ulang berkala oleh Portal Orang Tua: bila data klub belum berubah,
  // balas 304 hanya dengan membaca data klub + nomor revisinya.
  const who = user ? [user.username, user.name, user.perm, user.units, !!user.mustChange] : parentOk ? "ortu" : "publik";
  const { tag, hit } = await revTag(env, request, clubId, ["coach", who, c.club]);
  if (hit) return notModified(tag);

  // Tanpa login: data murid tidak dibaca sama sekali, dan dari penilaian hanya ulasan orang tua untuk pelatih.
  const rows = user ? await clubRows(env, clubId, ["students", "evaluations", "classes", "coaches", "units"])
    : [...await clubRows(env, clubId, ["classes", "coaches", "units"]), ...await publicReviews(env, clubId)];
  const scope = user ? unitScope(user, rows.filter(r => r.coll === "students").map(r => ({ id: r.id, data: r.d }))) : null;
  const uk = x => String(x == null ? "" : x).trim().toLowerCase();
  const students = [], evaluations = [], classes = [], coaches = [], units = [];

  for (const { coll, id, d } of rows) {
    if (coll === "students") {
      if (user && !d.cuti && (!scope || scope.ids.has(id))) students.push({ id, n: d.n, a: ageOf(d.lahir, d.a), bi: d.bi, v: d.v, unit: d.unit || DEF_UNIT });
    } else if (coll === "evaluations") {
      if (user) {
        if (isCoachEval(id, d)) continue;
        if (scope) {
          const ev = {};
          for (const k of Object.keys(d.ev || {})) if (scope.ids.has(k)) ev[k] = d.ev[k];
          if (!Object.keys(ev).length) continue;
          d.ev = ev;
        }
        evaluations.push({ id, ...d });
      } else if (isCoachEval(id, d)) evaluations.push(publicReview(d));
    } else if (coll === "classes") {
      if (!scope || scope.units.has(uk(d.unit || DEF_UNIT))) classes.push({ id, unit: d.unit || DEF_UNIT, ...d });
    } else if (coll === "coaches") { if (!user && !parentOk) delete d.wa; coaches.push({ id, ...d }); }
    else if (coll === "units") {
      if (!scope || scope.units.has(uk(d.name || id))) { const { fee, ...rest } = d; units.push({ id, ...rest }); }   // tarif tidak pernah dikirim lewat jalur ini
    }
  }

  const out = { club: await clubInfo(env, c.club), students, evaluations, classes, coaches, units, waHidden: !user && !parentOk };
  if (user) out.user = { name: user.name, username: user.username, perm: { absen: !!(user.perm && user.perm.absen), nilai: !!(user.perm && user.perm.nilai) }, units: Array.isArray(user.units) ? user.units : [], mustChange: !!user.mustChange };
  return jsonTagged(out, tag);
}
// Ulasan orang tua untuk pelatih saja (bukan lembar penilaian murid), disaring di database
async function publicReviews(env, clubId) {
  await ensureSchema(env);
  const rs = await env.DB.prepare(
    "SELECT id,data FROM docs WHERE json_extract(data,'$.clubId')=? AND coll='evaluations' AND (json_extract(data,'$.type')='coach_eval' OR id LIKE '%coach\\_eval\\_\\_%' ESCAPE '\\')"
  ).bind(clubId).all();
  const out = [];
  for (const r of rs.results) { try { out.push({ coll: "evaluations", id: r.id, d: JSON.parse(r.data) }); } catch (e) { /* lewati data rusak */ } }
  return out;
}

// Token portal orang tua yang sah untuk klub ini. Header boleh berisi beberapa token dipisah koma (HP yang membuka
// portal beberapa anak / klub); yang dipakai adalah yang pertama untuk klub ini.
async function parentToken(env, request, clubId) {
  const list = String(request.headers.get("X-Portal-Token") || "").split(",").map(x => x.trim()).filter(Boolean).slice(0, 5);
  for (const t of list) { const td = await tokenData(env, t); if (td && td.club === clubId && td.ids.length) return td; }
  return null;
}

export async function onRequestPost({ env, request }) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return J({ error: "bad body" }, 400);

  // Mendaftarkan profil pelatih: hanya admin klub / Super Admin (akun pelatih tidak boleh membuat atau menimpa profil pelatih lain)
  if (body.action === "register_coach") {
    const own = await ownerOf(env, request);
    if (!own.ok) return J({ error: "unauthorized" }, 401);
    const clubId = own.clubId;
    const id = String(body.id || "").trim();
    const name = String(body.name || "").trim();
    if (!validId(id) || !name) return J({ error: "invalid coach" }, 400);
    if (!(await getDoc(env, clubId, "coaches", id))) await putDoc(env, clubId, "coaches", id, { name: clip(name, 120), updatedAt: new Date().toISOString() });
    return J({ ok: true });
  }

  if (body.action === "save_eval") {
    const id = String(body.id || "").trim();
    const d = body.data;
    if (!d || typeof d !== "object" || Array.isArray(d) || (d.type !== "coach_eval" && !validId(id))) return J({ error: "invalid eval" }, 400);
    if (JSON.stringify(d).length > 200000) return J({ error: "too large" }, 413);
    let clean, clubId, who = "", role = "pelatih", act = "penilaian";

    if (d.type === "coach_eval") {
      // Ulasan orang tua untuk pelatih: hanya orang tua murid klub itu, yaitu yang sudah membuka Portal Orang Tua dengan
      // nama anak (header X-Portal-Token dari klub yang sama). Dulu cukup tahu kode klub, jadi siapa pun bisa mengisi ulasan palsu.
      // ID ulasan dibuat server dari keluarga di token: satu keluarga = satu ulasan per pelatih per hari (kiriman ulang memperbaruinya).
      const cid = clip(d.targetCoachId, 80);
      if (!validId(cid)) return J({ error: "invalid coach" }, 400);
      const c = await loadClub(env, body.clubId || body.club || "");
      if (c.error) return J({ error: c.error }, c.status || 404);
      clubId = c.club.id;
      const pt = await parentToken(env, request, clubId);
      if (!pt) return J({ error: "Ulasan hanya bisa dikirim orang tua murid. Buka Portal Orang Tua dan ketik nama anak dulu di HP ini, lalu kirim lagi.", verify: true }, 401);
      const key = "fam:" + pt.ids.slice().sort().join(",");
      if (!(await hitLimit(env, request, "rv", 10, 60 * 60000, clubId + "|" + key))) return J({ error: "Terlalu banyak ulasan. Coba lagi nanti." }, 429);
      const r = d.ratings && typeof d.ratings === "object" ? d.ratings : {};
      const rt = {};
      for (const k of ["m", "t", "k", "d", "w"]) { const v = Number(r[k]); if (!(v >= 1 && v <= 5)) return J({ error: "Beri nilai 1-5 untuk semua aspek." }, 400); rt[k] = Math.round(v); }
      const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);   // tanggal WIB
      const rid = await reviewId(clubId, cid, today, key);
      clean = { type: "coach_eval", coach: "", targetCoachId: cid, targetCoachName: clip(d.targetCoachName, 120), parentName: clip(d.parentName, 120), studentName: clip(d.studentName, 120), date: today, updatedAt: clip(d.updatedAt, 20), ratings: rt, comment: clip(d.comment, 1500) };
      await putDoc(env, clubId, "evaluations", rid, clean);
      return J({ ok: true, id: rid });
    } else {
      // penilaian murid: wajib login pelatih yang punya izin, hanya atas nama sendiri
      const user = await userFromToken(request, env);
      if (!user) return J({ error: "Silakan masuk dengan akun pelatih." }, 401);
      const scope = await scopeOf(env, user), r = cleanEvalDoc(user, id, d, scope);
      if (r.error) return J({ error: r.error }, r.status || 400);
      clubId = user.clubId; who = user.name;
      await saveEvalDoc(env, clubId, id, r.clean, scope);
      await audit(env, clubId, who, role, act, { id, n: Object.keys(r.clean.ev).length });
      return J({ ok: true });
    }
    await putDoc(env, clubId, "evaluations", id, clean);
    return J({ ok: true });
  }

  return J({ error: "unknown action" }, 400);
}
