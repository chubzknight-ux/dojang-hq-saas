// Libur latihan dari pengumuman bertanda libur: {libur:true, liburDari, liburSampai, unit ("" = semua unit), bebasIuran:["YYYY-MM"]}.
// Sama dengan helper di js/app-core.js (liburOn, bebasIuran, attCalc) supaya portal, chatbot dan admin menghitung hal yang sama:
// tanggal libur bukan sesi (kehadiran tidak turun) dan bulan bebasIuran tidak ditagih.
export const isYmd = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ""));
const low = x => String(x || "").trim().toLowerCase();
export const liburOf = list =>
  (Array.isArray(list) ? list : []).filter(u => u && u.libur && isYmd(u.liburDari) && isYmd(u.liburSampai));
// libur pada tanggal d untuk salah satu unit (null = unit mana pun)
export const liburOn = (list, units, d) => {
  const us = units == null ? null : units.map(low);
  return liburOf(list).find(u => u.liburDari <= d && u.liburSampai >= d && (!u.unit || !us || us.includes(low(u.unit)))) || null;
};
export const bebasIuran = (list, unit, m) =>
  liburOf(list).some(u => Array.isArray(u.bebasIuran) && u.bebasIuran.includes(m) && (!u.unit || low(u.unit) === low(unit || "Utama")));
export const unitsOf = st => [st.unit || "Utama", ...(Array.isArray(st.unit2) ? st.unit2 : [])].map(x => String(x || "").trim()).filter(Boolean);

// Sesi kehadiran satu murid: tanggal yang ada murid dari unitnya hadir, kecuali hari libur unit itu,
// sebelum murid mulai (sejak) dan sejak murid cuti. Hari murid hadir selalu dihitung. Hasil: [{id: tanggal, hadir}] urut tanggal.
export function attSessions(students, attendance, pengumuman, st) {
  const ids = new Map(students.map(s => [String(s.id), unitsOf(s).map(low)]));
  const mine = unitsOf(st).map(low), sid = String(st.id), sidLow = sid.toLowerCase();
  const from = isYmd(st.sejak) ? st.sejak : "", to = st.cuti && isYmd(st.cutiTgl) ? st.cutiTgl : "";
  const hit = x => !!x && typeof x === "object" && Object.entries(x).some(([k, v]) => v && k.trim().toLowerCase() === sidLow);
  const out = [];
  for (const a of attendance) {
    if (!a || !a.ids || typeof a.ids !== "object" || Array.isArray(a.ids)) continue;
    const d = String(a.id || "").slice(0, 10), hadir = hit(a.ids);
    if (!hadir) {
      // unit murid yang latihan hari itu
      const us = new Set();
      for (const [k, v] of Object.entries(a.ids)) if (v) for (const u of ids.get(k) || []) us.add(u);
      const live = mine.filter(u => us.has(u));
      if (!live.length) continue;
      if ((from && d < from) || (to && d >= to)) continue;
      if (live.every(u => liburOn(pengumuman, [u], d))) continue;
    }
    out.push({ id: d, hadir });
  }
  return out.sort((x, y) => x.id.localeCompare(y.id));
}
