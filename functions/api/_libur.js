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
// periode cuti: riwayat (cutiHist) + cuti yang sedang berjalan; sama dengan cutiRanges di js/app-core.js
export const cutiRanges = st => [
  ...(Array.isArray(st && st.cutiHist) ? st.cutiHist : []).filter(r => r && isYmd(r.dari) && isYmd(r.sampai)),
  ...(st && st.cuti && st.cuti !== "false" && isYmd(st.cutiTgl) ? [{ dari: st.cutiTgl, sampai: "9999-12-31" }] : [])
];
export const inCuti = (st, d) => cutiRanges(st).some(r => r.dari <= d && d <= r.sampai);
// bulan m bebas iuran karena cuti: cuti menutup minimal separuh hari bulan itu
export function cutiMonth(st, m) {
  const days = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate(), a = m + "-01", b = m + "-" + String(days).padStart(2, "0");
  let n = 0;
  for (const r of cutiRanges(st)) {
    const x = r.dari > a ? r.dari : a, y = r.sampai < b ? r.sampai : b;
    if (x <= y) n += Math.round((Date.parse(y) - Date.parse(x)) / 864e5) + 1;
  }
  return n * 2 >= days;
}
// ===== Iuran saat cuti / libur ===== (sama dengan iuranBulan di js/app-core.js)
// mode "separuh" (bawaan): bulan bebas iuran bila dicentang di pengumuman libur atau cuti >= separuh bulan.
// mode "prorata": dipotong sebanding hari cuti + hari libur (bulan yang dicentang), dibulatkan ke Rp 1.000.
export const daysInM = m => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
export function feeOffDays(list, st, m) {
  const days = daysInM(m), a = m + "-01", b = m + "-" + String(days).padStart(2, "0"), cuti = new Set(), lib = new Set();
  const add = (set, x, y) => {
    x = x > a ? x : a; y = y < b ? y : b;
    for (let d = +x.slice(8, 10); x <= y && d <= +y.slice(8, 10); d++) set.add(d);
  };
  for (const r of cutiRanges(st)) add(cuti, r.dari, r.sampai);
  for (const u of liburOf(list))
    if (Array.isArray(u.bebasIuran) && u.bebasIuran.includes(m) && (!u.unit || low(u.unit) === low((st && st.unit) || "Utama"))) add(lib, u.liburDari, u.liburSampai);
  return { days, off: new Set([...cuti, ...lib]).size, cuti: cuti.size, libur: lib.size };
}
export function iuranBulan(list, st, m, fee, mode) {
  const full = Math.max(0, Number(fee) || 0);
  if (mode === "prorata") {
    const o = feeOffDays(list, st, m);
    if (!o.off) return { amt: full, full, off: 0, days: o.days, why: "" };
    if (o.off >= o.days) return { amt: 0, full, off: o.off, days: o.days, why: o.cuti ? "cuti" : "libur" };
    const amt = full ? Math.max(1000, Math.round(full * (o.days - o.off) / o.days / 1000) * 1000) : 0;
    return { amt: Math.min(full, amt), full, off: o.off, days: o.days, why: "prorata" };
  }
  const why = bebasIuran(list, st && st.unit, m) ? "libur" : cutiMonth(st, m) ? "cuti" : "";
  return { amt: why ? 0 : full, full, off: 0, days: daysInM(m), why };
}
// aturan iuran klub dari dokumen settings/iuran (bawaan: separuh bulan)
export const iuranMode = d => (d && d.mode === "prorata" ? "prorata" : "separuh");
// Tarif bulanan murid: tarif khusus murid, lalu tarif unit utamanya, lalu Rp 500.000 (sama dengan studentFee di js/app-admin.js)
export const FEE_DEFAULT = 500000;
const slugU = x => String(x || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
export function feeOf(st, units) {
  if (st && st.fee !== undefined && st.fee !== null && st.fee !== "" && Number(st.fee) >= 0) return Number(st.fee);
  const k = slugU((st && st.unit) || "Utama");
  const u = (Array.isArray(units) ? units : []).find(x => x && slugU(x.name || x.id) === k);
  const f = u && Number(u.fee);
  return f > 0 ? f : FEE_DEFAULT;
}

// Murid cuti diaktifkan lagi: catat periode cutinya (dari tanggal cuti sampai kemarin) ke cutiHist,
// supaya bulan & tanggal selama cuti tidak dihitung tunggakan / bolos setelah murid aktif lagi.
export function withCutiHist(had, next, today) {
  const was = had && had.cuti && had.cuti !== "false", now = next && next.cuti && next.cuti !== "false";
  if (!was || now) return next;
  const kemarin = new Date(Date.parse(today + "T00:00:00Z") - 864e5).toISOString().slice(0, 10), dari = String(had.cutiTgl || "");
  if (!isYmd(dari) || dari > kemarin) return next;
  const base = (Array.isArray(next.cutiHist) ? next.cutiHist : Array.isArray(had.cutiHist) ? had.cutiHist : []).filter(r => r && isYmd(r.dari) && isYmd(r.sampai));
  return { ...next, cutiHist: [...base, { dari, sampai: kemarin }].slice(-12) };
}
export const unitsOf = st => [st.unit || "Utama", ...(Array.isArray(st.unit2) ? st.unit2 : [])].map(x => String(x || "").trim()).filter(Boolean);

// Sesi kehadiran satu murid: tanggal yang ada murid dari unitnya hadir, kecuali hari libur unit itu,
// sebelum murid mulai (sejak) dan selama murid cuti (sekarang maupun dulu). Hari murid hadir selalu dihitung. Hasil: [{id: tanggal, hadir}] urut tanggal.
export function attSessions(students, attendance, pengumuman, st) {
  const ids = new Map(students.map(s => [String(s.id), unitsOf(s).map(low)]));
  const mine = unitsOf(st).map(low), sid = String(st.id), sidLow = sid.toLowerCase();
  const from = isYmd(st.sejak) ? st.sejak : "";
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
      if ((from && d < from) || inCuti(st, d)) continue;
      if (live.every(u => liburOn(pengumuman, [u], d))) continue;
    }
    out.push({ id: d, hadir });
  }
  return out.sort((x, y) => x.id.localeCompare(y.id));
}
