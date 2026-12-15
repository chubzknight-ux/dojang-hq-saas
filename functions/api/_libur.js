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
// unit: unit yang dihitung (bawaan unit utama murid); libur unit lain tidak memotong iuran unit ini
export function feeOffDays(list, st, m, unit) {
  const days = daysInM(m), a = m + "-01", b = m + "-" + String(days).padStart(2, "0"), cuti = new Set(), lib = new Set();
  const add = (set, x, y) => {
    x = x > a ? x : a; y = y < b ? y : b;
    for (let d = +x.slice(8, 10); x <= y && d <= +y.slice(8, 10); d++) set.add(d);
  };
  for (const r of cutiRanges(st)) add(cuti, r.dari, r.sampai);
  for (const u of liburOf(list))
    if (Array.isArray(u.bebasIuran) && u.bebasIuran.includes(m) && (!u.unit || low(u.unit) === low((unit != null ? unit : st && st.unit) || "Utama"))) add(lib, u.liburDari, u.liburSampai);
  // murid baru: hari sebelum tanggal masuk (st.masuk) tidak ditagih
  const baru = new Set(), mk = st && isYmd(st.masuk) ? st.masuk : "";
  if (mk > a) add(baru, a, mk > b ? b : addDaysYmd(mk, -1));
  return { days, off: new Set([...cuti, ...lib, ...baru]).size, cuti: cuti.size, libur: lib.size, baru: baru.size };
}
const addDaysYmd = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
// murid baru (separuh bulan): bulan sebelum masuk, atau masuk setelah pertengahan bulan → bulan itu tidak ditagih
export function baruMonth(st, m) {
  const mk = st && isYmd(st.masuk) ? st.masuk : "";
  if (!mk || mk <= m + "-01") return false;
  if (mk.slice(0, 7) > m) return true;
  return (+mk.slice(8, 10) - 1) * 2 >= daysInM(m);
}
// Iuran satu unit di bulan m
function iurUnit(list, st, m, fee, mode, unit) {
  const full = Math.max(0, Number(fee) || 0);
  if (mode === "prorata") {
    const o = feeOffDays(list, st, m, unit);
    if (!o.off) return { amt: full, full, off: 0, days: o.days, why: "" };
    if (o.off >= o.days) return { amt: 0, full, off: o.off, days: o.days, why: o.baru >= o.days ? "baru" : o.cuti ? "cuti" : o.libur ? "libur" : "baru" };
    const amt = full ? Math.max(1000, Math.round(full * (o.days - o.off) / o.days / 1000) * 1000) : 0;
    return { amt: Math.min(full, amt), full, off: o.off, days: o.days, why: "prorata" };
  }
  const why = bebasIuran(list, unit, m) ? "libur" : baruMonth(st, m) ? "baru" : cutiMonth(st, m) ? "cuti" : "";
  return { amt: why ? 0 : full, full, off: 0, days: daysInM(m), why };
}
// fee: angka (satu tarif, unit utama) atau rincian per unit [{u, fee}] dari feeParts: murid 2 unit membayar
// iuran tiap unit, dan libur unit A hanya menghapus / memotong iuran unit A.
// Hasil: {amt, full, off, days, why, parts?}; why "prorata" = sebagian dipotong, "libur"/"cuti" = bebas penuh.
export function iuranBulan(list, st, m, fee, mode) {
  if (!Array.isArray(fee)) return iurUnit(list, st, m, fee, mode, st && st.unit);
  if (fee.length < 2) return iurUnit(list, st, m, fee[0] ? fee[0].fee : 0, mode, fee[0] ? fee[0].u : st && st.unit);
  const parts = fee.map(p => ({ u: p.u, ...iurUnit(list, st, m, p.fee, mode, p.u) }));
  const amt = parts.reduce((t, p) => t + p.amt, 0), full = parts.reduce((t, p) => t + p.full, 0);
  const cut = parts.filter(p => p.why);
  const why = !cut.length || amt === full ? "" : amt === 0 && parts.every(p => p.why || !p.full) ? (cut.every(p => p.why === cut[0].why) ? cut[0].why : "libur") : "prorata";
  return { amt, full, off: Math.max(...parts.map(p => p.off)), days: daysInM(m), why, parts };
}
// aturan iuran klub dari dokumen settings/iuran (bawaan: separuh bulan)
export const iuranMode = d => (d && d.mode === "prorata" ? "prorata" : "separuh");
// Tarif bulanan murid: tarif khusus murid, lalu tarif unit utamanya, lalu Rp 500.000 (sama dengan studentFee di js/app-admin.js)
export const FEE_DEFAULT = 500000;
const slugU = x => String(x || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
const okFee = v => v !== undefined && v !== null && v !== "" && Number(v) >= 0;
// Tarif unit yang berlaku di bulan m (sama dengan feeAt di js/app-core.js): riwayat tarif feeHist [{dari:"YYYY-MM", fee}]
// supaya bulan lama tetap memakai tarif lama setelah tarif dinaikkan.
export function feeAt(doc, m) {
  const h = doc && Array.isArray(doc.feeHist) ? doc.feeHist.filter(x => x && /^\d{4}-\d{2}$/.test(String(x.dari)) && Number(x.fee) > 0) : [];
  if (!m || !h.length) return Number(doc && doc.fee) || 0;
  let f = 0;
  for (const x of h.slice().sort((a, b) => String(a.dari).localeCompare(String(b.dari)))) if (x.dari <= m || !f) f = Number(x.fee);
  return f;
}
const unitRate = (units, name, m) => {
  const k = slugU(name || "Utama");
  const u = (Array.isArray(units) ? units : []).find(x => x && slugU(x.name || x.id) === k);
  const f = u && feeAt(u, m);
  return f > 0 ? f : FEE_DEFAULT;
};
// Rincian tarif per unit (sama dengan feeParts di js/app-admin.js): unit utama = tarif khusus murid (fee) atau
// tarif unitnya; tiap unit tambahan (unit2) = tarif khusus di feeU[slug unit] (0 = gratis di unit itu) atau tarif unitnya.
// m (opsional): bulan "YYYY-MM", untuk tarif unit yang berlaku di bulan itu
export function feeParts(st, units, m) {
  const h = String((st && st.unit) || "Utama"), fu = st && st.feeU && typeof st.feeU === "object" ? st.feeU : {};
  const seen = new Set([slugU(h)]), out = [{ u: h, fee: okFee(st && st.fee) ? Number(st.fee) : unitRate(units, h, m) }];
  for (const u of Array.isArray(st && st.unit2) ? st.unit2 : []) {
    if (!u || seen.has(slugU(u))) continue;
    seen.add(slugU(u));
    out.push({ u: String(u), fee: okFee(fu[slugU(u)]) ? Number(fu[slugU(u)]) : unitRate(units, u, m) });
  }
  return out;
}
// Tarif bulanan total murid (semua unitnya)
export function feeOf(st, units, m) {
  return feeParts(st, units, m).reduce((t, p) => t + p.fee, 0);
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
// Tanggal mulai latihan: isian "Mulai latihan" (masuk) atau tanggal didaftarkan (daftar). "" = tidak diketahui.
export const joinYmd = st => (isYmd(st && st.masuk) ? st.masuk : isYmd(st && st.daftar) ? st.daftar : "");
export const unitsOf = st => [st.unit || "Utama", ...(Array.isArray(st.unit2) ? st.unit2 : [])].map(x => String(x || "").trim()).filter(Boolean);

// Sesi kehadiran satu murid: tanggal yang ada murid dari unitnya hadir, kecuali hari libur unit itu,
// sebelum murid mulai latihan (masuk / daftar / hadir pertama; bukan "sejak" = tanggal sabuk sekarang) dan selama murid cuti (sekarang maupun dulu). Hari murid hadir selalu dihitung. Hasil: [{id: tanggal, hadir}] urut tanggal.
// Unit yang benar-benar latihan di tiap tanggal: Map tanggal -> Set(unit). Sama dengan unitSesi di js/app-admin.js:
// murid satu unit = bukti pasti; murid 2 unit hanya dipakai bila tidak ada bukti itu, lewat jadwal hari itu lalu unit utamanya.
const DAY_RX = [[1, /\b(senin|sen|monday|mon)\b/], [2, /\b(selasa|sel|tuesday|tue|tues)\b/], [3, /\b(rabu|rab|wednesday|wed)\b/], [4, /\b(kamis|kam|thursday|thu|thur|thurs)\b/], [5, /\b(jum'?at|jum|friday|fri)\b/], [6, /\b(sabtu|sab|saturday|sat)\b/], [0, /\b(minggu|ahad|min|sunday|sun)\b/]];
// isi centang: true, atau nama unit tempat murid 2 unit latihan ("a|b"); sama dengan attUnits & hadirDi di js/app-admin.js
const attUnits = (v, units) => (typeof v === "string" ? v.split("|").map(low).filter(u => units.includes(u)) : []);
export const hadirDi = (v, units, ses) => {
  if (!v) return [];
  const ex = attUnits(v, units);
  return ex.length ? ex : units.length === 1 ? units : units.filter(u => ses && ses.has(u));
};
export const unitKeys = st => [...new Set(unitsOf(st).map(low))];
export function unitSesi(students, attendance, pengumuman, classes) {
  const of = new Map(students.map(s => [String(s.id), unitKeys(s)])), hari = new Map(), out = new Map();
  for (const c of classes || []) {
    const k = low((c && c.unit) || "Utama"), h = String((c && c.h) || "").toLowerCase().replace(/’/g, "'");
    for (const [n, rx] of DAY_RX) if (rx.test(h)) (hari.get(k) || hari.set(k, new Set()).get(k)).add(n);
  }
  for (const a of attendance) {
    if (!a || !a.ids || typeof a.ids !== "object" || Array.isArray(a.ids)) continue;
    const d = String(a.id || a.date || "").slice(0, 10), wd = new Date(d + "T00:00:00Z").getUTCDay();
    const us = [], pasti = new Set();
    for (const k of Object.keys(a.ids)) {
      const u = of.get(k);
      if (!a.ids[k] || !u) continue;
      const ex = u.length === 1 ? u : attUnits(a.ids[k], u);
      if (ex.length) ex.forEach(e => pasti.add(e)); else us.push(u);
    }
    const ses = new Set([...(out.get(d) || []), ...pasti]);
    for (const u of us) {
      if (u.some(k => pasti.has(k))) continue;
      const j = u.filter(k => (hari.get(k) || new Set()).has(wd) && !liburOn(pengumuman, [k], d));
      for (const k of j.length ? j : [u[0]]) ses.add(k);
    }
    out.set(d, ses);
  }
  return out;
}
export function attSessions(students, attendance, pengumuman, st, classes) {
  const sesi = unitSesi(students, attendance, pengumuman, classes);
  const mine = unitsOf(st).map(low), sid = String(st.id), sidLow = sid.toLowerCase();
  const hit = x => !!x && typeof x === "object" && Object.entries(x).some(([k, v]) => v && k.trim().toLowerCase() === sidLow);
  let from = joinYmd(st);
  if (!from) for (const a of attendance) { const d = String((a && a.id) || "").slice(0, 10); if (a && a.ids && typeof a.ids === "object" && hit(a.ids) && (!from || d < from)) from = d; }
  const out = [];
  for (const a of attendance) {
    if (!a || !a.ids || typeof a.ids !== "object" || Array.isArray(a.ids)) continue;
    const d = String(a.id || "").slice(0, 10), hadir = hit(a.ids);
    if (!hadir) {
      // unit murid yang latihan hari itu
      const us = sesi.get(d) || new Set();
      const live = mine.filter(u => us.has(u));
      if (!live.length) continue;
      if ((from && d < from) || inCuti(st, d)) continue;
      if (live.every(u => liburOn(pengumuman, [u], d))) continue;
    }
    out.push({ id: d, hadir });
  }
  return out.sort((x, y) => x.id.localeCompare(y.id));
}
