import { J, authenticate, clubRows, stripSecrets, revTag, notModified, jsonTagged } from "./_auth.js";
import { jsonEtag } from "./staff.js";

// Jumlah murid aktif per klub untuk layar Super Admin. Menghitungnya berarti membaca data murid SEMUA klub,
// jadi hasilnya disimpan sebentar (COUNT_TTL) di baris sa_cache/counts dan dipakai ulang oleh sinkron berikutnya.
const COUNT_TTL = 10 * 60000;
async function activeCounts(env) {
  const row = await env.DB.prepare("SELECT data FROM docs WHERE coll='sa_cache' AND id='counts'").first();
  if (row) { try { const d = JSON.parse(row.data); if (Date.now() - d.t < COUNT_TTL && d.counts) return d.counts; } catch (e) { /* hitung ulang */ } }
  const rs = await env.DB.prepare(
    "SELECT json_extract(data,'$.clubId') AS c, COUNT(*) AS n FROM docs WHERE coll='students' AND coalesce(json_extract(data,'$.cuti'),0) IN (0,'false','') GROUP BY c"
  ).all();
  const counts = {};
  for (const r of rs.results) if (r.c) counts[r.c] = Number(r.n) || 0;
  await env.DB.prepare("INSERT OR REPLACE INTO docs(coll,id,data) VALUES('sa_cache','counts',?)").bind(JSON.stringify({ t: Date.now(), counts })).run();
  return counts;
}

// GET /api/all — sinkron data admin klub / Super Admin.
// Dipanggil berkala oleh aplikasi; memakai ETag supaya bila data tidak berubah
// server cukup membalas 304 (tanpa isi) dan HP tidak mengunduh ulang semua data + logo.
export async function onRequestGet({ env, request }) {
  const auth = await authenticate(env, request);
  if (!auth.ok) return J({ error: auth.error, payClub: auth.payClub || "" }, auth.status);

  if (auth.role === "superadmin" && !auth.clubId) {
    const clubs = [];
    const counts = {};
    const rs = await env.DB.prepare("SELECT id, data FROM docs WHERE coll='clubs'").all();
    for (const r of rs.results) {
      try { clubs.push({ id: r.id, ...stripSecrets(JSON.parse(r.data)) }); } catch (e) { /* lewati data rusak */ }
    }
    Object.assign(counts, await activeCounts(env));
    clubs.sort((a, b) => String(a.name || a.id).localeCompare(String(b.name || b.id), "id"));
    return jsonEtag(request, { role: "superadmin", clubs, counts });
  }

  // Cek murah dulu: bila revisi data klub (dan data klub / peran) sama dengan sinkron terakhir aplikasi ini,
  // balas 304 tanpa membaca seluruh data klub. Dulu setiap sinkron (tiap 1,5-4 menit per HP) membaca semua baris klub.
  const { tag, hit } = await revTag(env, request, auth.clubId, ["all", auth.role, auth.club]);
  if (hit) return notModified(tag);
  const rows = (await clubRows(env, auth.clubId, null)).sort((a, b) => (a.coll + "\u0000" + a.id).localeCompare(b.coll + "\u0000" + b.id));
  const out = {};
  for (const { coll, id, d } of rows) (out[coll] = out[coll] || []).push({ id, ...d });

  return jsonTagged({ role: auth.role, club: auth.club, data: out }, tag);
}
