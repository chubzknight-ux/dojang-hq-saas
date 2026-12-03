// ===== Tebak Jurus: kuis istilah taekwondo per geup + peringkat & log per klub =====
// Anak / orang tua : header X-Portal-Token (sama dengan Portal Orang Tua & Champion)
// Admin klub       : X-Dojang-Admin-Token ; Pelatih: X-Dojang-Token (hanya unit yang diberikan)
// Koleksi "jurus" PROTECTED (tidak ikut sinkron /api/all). Nama & unit selalu diambil dari data murid, bukan dari HP.
import { J } from "./_auth.js";
import { ownerOf, userFromToken, scopeOf, loadClub, clubInfo, hitLimit, wibToday } from "./staff.js";
import { tokenIds } from "./portal.js";

const KEEP_DAYS = 180;
const NOSTORE = { "Cache-Control": "no-store" };
const ok = o => Response.json(o, { headers: NOSTORE });
const dateOf = ts => new Date(ts + 7 * 3600e3).toISOString().slice(0, 10);
// indeks sabuk murid (0 = Putih ... 10 = Hitam) menjadi geup 10..1 (Hitam memakai materi geup 1)
const geupOf = bi => 10 - Math.max(0, Math.min(9, Number(bi) || 0));
const validGeup = g => Number.isInteger(g) && g >= 1 && g <= 10;
// di peringkat hanya nama depan + inisial, supaya nama lengkap anak lain tidak tampil
const shortName = n => { const p = String(n).trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[p.length - 1][0].toUpperCase()}.` : p[0]; };

async function studentsOf(env, clubId) {
  const rs = await env.DB.prepare("SELECT id,data FROM docs WHERE coll='students' AND json_extract(data,'$.clubId')=?").bind(clubId).all();
  const out = new Map();
  for (const r of rs.results) {
    let d; try { d = JSON.parse(r.data); } catch (e) { continue; }
    out.set(String(r.id), { id: r.id, n: d.n || r.id, unit: d.unit || "Utama", geup: geupOf(d.bi), cuti: !!d.cuti });
  }
  return out;
}

async function kidCtx(env, request) {
  const ids = await tokenIds(env, request.headers.get("X-Portal-Token"));
  if (!ids || !ids.length) return { error: "verify", status: 401 };
  const list = ids.slice(0, 20);
  const rs = await env.DB.prepare(`SELECT id,data FROM docs WHERE coll='students' AND lower(id) IN (${list.map(() => "?").join(",")})`).bind(...list).all();
  const kids = [];
  let clubId = "";
  for (const r of rs.results) {
    let d; try { d = JSON.parse(r.data); } catch (e) { continue; }
    if (!d.clubId || (clubId && d.clubId !== clubId)) continue;
    clubId = d.clubId;
    kids.push({ id: r.id, n: d.n || r.id, unit: d.unit || "Utama", geup: geupOf(d.bi) });
  }
  if (!kids.length) return { error: "verify", status: 401 };
  const c = await loadClub(env, clubId);
  if (c.error) return { error: c.error, status: c.status };
  return { clubId, club: c.club, kids };
}

async function staffCtx(env, request) {
  if (request.headers.get("X-Dojang-Token")) {
    const u = await userFromToken(request, env);
    if (!u) return { error: "Sesi pelatih berakhir. Silakan masuk lagi di Dojang HQ.", status: 401 };
    return { clubId: u.clubId, club: u._club, scope: await scopeOf(env, u) };
  }
  const o = await ownerOf(env, request);
  if (!o.ok) return { error: o.error, status: o.status };
  const c = await loadClub(env, o.clubId);
  if (c.error) return { error: c.error, status: c.status };
  return { clubId: o.clubId, club: c.club, scope: null };
}

// 10 besar satu geup di satu klub: skor terbaik tiap murid yang masih terdaftar.
// Skor sama: yang lebih dulu MENCAPAI skor itu di atas (bukan yang lebih dulu main).
async function topOf(env, clubId, geup, students) {
  const rs = await env.DB.prepare(
    "SELECT sid, skor, ts FROM (SELECT json_extract(data,'$.sid') AS sid, json_extract(data,'$.skor') AS skor, json_extract(data,'$.ts') AS ts, " +
    "ROW_NUMBER() OVER (PARTITION BY json_extract(data,'$.sid') ORDER BY json_extract(data,'$.skor') DESC, json_extract(data,'$.ts') ASC) AS rn " +
    "FROM docs WHERE coll='jurus' AND json_extract(data,'$.clubId')=? AND json_extract(data,'$.geup')=?) WHERE rn=1 " +
    "ORDER BY skor DESC, ts ASC"
  ).bind(clubId, geup).all();
  return rs.results.filter(r => students.has(String(r.sid))).slice(0, 10)
    .map(r => ({ n: shortName(students.get(String(r.sid)).n), skor: r.skor }));
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("mode");

  if (mode === "kid" || mode === "top") {
    const k = await kidCtx(env, request);
    if (k.error) return J({ error: k.error }, k.status);
    if (mode === "kid") return ok({ club: await clubInfo(env, k.club), kids: k.kids });
    const geup = Number(url.searchParams.get("geup"));
    if (!validGeup(geup)) return J({ error: "Geup tidak dikenal" }, 400);
    return ok({ top: await topOf(env, k.clubId, geup, await studentsOf(env, k.clubId)) });
  }

  if (mode === "staff") {
    const s = await staffCtx(env, request);
    if (s.error) return J({ error: s.error }, s.status);
    const students = await studentsOf(env, s.clubId);
    const allowed = [...students.values()].filter(x => !s.scope || s.scope.ids.has(x.id));
    const allow = new Set(allowed.map(x => String(x.id)));
    const rs = await env.DB.prepare(
      "SELECT data FROM docs WHERE coll='jurus' AND json_extract(data,'$.clubId')=? ORDER BY json_extract(data,'$.ts') DESC LIMIT 2000"
    ).bind(s.clubId).all();
    const log = [];
    for (const r of rs.results) {
      let d; try { d = JSON.parse(r.data); } catch (e) { continue; }
      // nama & unit terbaru dari data murid (nama bisa sudah diganti admin setelah anak main)
      const st = students.get(String(d.sid));
      if (allow.has(String(d.sid))) log.push({ ts: d.ts, sid: d.sid, n: st ? st.n : d.n, unit: st ? st.unit : d.unit, geup: d.geup, skor: d.skor });
    }
    const played = new Set(log.map(x => String(x.sid)));
    return ok({
      club: await clubInfo(env, s.club),
      log,
      belum: allowed.filter(x => !x.cuti && !played.has(String(x.id))).map(x => ({ n: x.n, unit: x.unit })).sort((a, b) => a.n.localeCompare(b.n))
    });
  }

  return J({ error: "mode tidak dikenal" }, 400);
}

export async function onRequestPost({ request, env }) {
  if (Number(request.headers.get("content-length") || 0) > 2000) return J({ error: "Data terlalu besar" }, 413);
  const b = await request.json().catch(() => null);
  if (!b || typeof b !== "object") return J({ error: "Data tidak valid" }, 400);
  const k = await kidCtx(env, request);
  if (k.error) return J({ error: k.error }, k.status);
  const kid = k.kids.find(x => String(x.id).toLowerCase() === String(b.sid || "").toLowerCase());
  if (!kid) return J({ error: "Murid tidak cocok dengan portal ini." }, 403);
  const geup = b.geup, skor = b.skor, uid = String(b.uid || "");
  if (!validGeup(geup) || !Number.isInteger(skor) || skor < 0 || skor > 150 || skor % 10 || !/^[a-z0-9]{6,24}$/.test(uid))
    return J({ error: "Data tidak valid" }, 400);
  if (!(await hitLimit(env, request, "jrs", 40, 60 * 60000, kid.id)))
    return J({ error: "Terlalu banyak kiriman. Coba lagi nanti." }, 429);
  const ts = Date.now();
  const id = `${k.clubId}__${kid.id}__${uid}`.slice(0, 200);
  const doc = { clubId: k.clubId, sid: kid.id, n: kid.n, unit: kid.unit, geup, skor, ts, date: wibToday() };
  // OR IGNORE: kiriman ulang dari ronde yang sama tidak tercatat dua kali
  await env.DB.prepare("INSERT OR IGNORE INTO docs(coll,id,data) VALUES('jurus',?,?)").bind(id, JSON.stringify(doc)).run();
  if (Math.random() < 0.05)
    await env.DB.prepare("DELETE FROM docs WHERE coll='jurus' AND json_extract(data,'$.clubId')=? AND json_extract(data,'$.date')<?")
      .bind(k.clubId, dateOf(ts - KEEP_DAYS * 864e5)).run();
  return ok({ ok: true });
}
