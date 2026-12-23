// Dojang HQ SaaS - inti sistem pembayaran langganan
// Koleksi (semua PROTECTED, tidak ikut sinkron /api/all dan tidak bisa diubah lewat API umum):
//   billing_settings/main : paket, harga, diskon durasi, rekening / QRIS untuk transfer manual
//   invoices              : tagihan (id "INV-<klub>-<waktu>"), status pending | paid | rejected
// Pembayaran saat ini lewat transfer bank / QRIS statis yang DIVERIFIKASI MANUAL oleh Super Admin (tanpa payment gateway).

import { safeImg } from "./_auth.js";
import { clip, wibToday, randBytes } from "./_util.js";

export { clip, wibToday };
export const DURATIONS = [1, 3, 6, 12];

export function addMonths(ymd, n) {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
}

// ===== Skema paket bawaan =====
// Batas dipaksakan server (bukan sekadar label): maxStudents = murid aktif (0 = tanpa batas), maxUnits = jumlah unit/cabang
// (0 = tanpa batas), ai = boleh memakai Analisa Video AI Cloud. Super Admin bisa mengubah semuanya di menu Pembayaran.
export const DEFAULT_PLANS = [
  { id: "basic", name: "Basic", price: 59000, note: "Sampai 60 murid · 1 unit", maxStudents: 60, maxUnits: 1, ai: false },
  { id: "pro", name: "Pro", price: 129000, note: "Murid tanpa batas · multi-unit · Analisa Video AI", maxStudents: 0, maxUnits: 0, ai: true }
];
export const DEFAULT_SETTINGS = {
  plans: DEFAULT_PLANS,                        // [{id, name, price (Rp per bulan), note, maxStudents, maxUnits, ai}]
  discounts: { "3": 5, "6": 10, "12": 20 },    // diskon % durasi 3 / 6 / 12 bulan (12 bln = hemat ~2,4 bulan)
  bank: { bank: "", number: "", holder: "" },  // untuk transfer manual
  qrisImage: "",                               // data URI gambar QRIS statis (opsional)
  contactWa: ""                                // nomor WA admin pembayaran (opsional)
};
export const normPlan = p => ({
  id: String(p.id), name: String(p.name || p.id), price: Number(p.price) || 0, note: String(p.note || ""),
  maxStudents: Math.max(0, Math.round(Number(p.maxStudents) || 0)), maxUnits: Math.max(0, Math.round(Number(p.maxUnits) || 0)), ai: !!p.ai
});

export async function loadSettings(env) {
  const row = await env.DB.prepare("SELECT data FROM docs WHERE coll='billing_settings' AND id='main'").first();
  let s = null;
  try { s = row ? JSON.parse(row.data) : null; } catch (e) { s = null; }
  const d = DEFAULT_SETTINGS;
  const plans = s && Array.isArray(s.plans) ? s.plans.filter(p => p && p.id && Number(p.price) > 0).map(normPlan) : d.plans.map(normPlan);
  return {
    plans,
    discounts: { ...d.discounts, ...((s && s.discounts) || {}) },
    bank: { ...d.bank, ...((s && s.bank) || {}) },
    qrisImage: safeImg(s && s.qrisImage, 600000),
    contactWa: clip(s && s.contactWa, 20)
  };
}

// Paket milik klub (dicocokkan dari nama paket di data klub). null = paket tidak dikenal -> tanpa batas (klub lama tidak diblokir).
export async function planOfClub(env, club) {
  const s = await loadSettings(env);
  const key = String((club && club.plan) || "").trim().toLowerCase();
  return s.plans.find(p => p.id === key || p.name.toLowerCase() === key) || null;
}
export async function usageOf(env, clubId) {
  const st = await env.DB.prepare("SELECT COUNT(*) AS n FROM docs WHERE coll='students' AND json_extract(data,'$.clubId')=? AND coalesce(json_extract(data,'$.cuti'),0) IN (0,'false','')").bind(clubId).first();
  const un = await env.DB.prepare("SELECT COUNT(*) AS n FROM docs WHERE coll='units' AND json_extract(data,'$.clubId')=?").bind(clubId).first();
  return { students: (st && st.n) || 0, units: (un && un.n) || 0 };
}

// Harga: price * bulan, dikurangi diskon durasi. Dibulatkan ke Rp 1.000 terdekat supaya angkanya rapi.
export function priceFor(plan, months, settings) {
  const disc = Math.min(90, Math.max(0, Number(settings.discounts[String(months)]) || 0));
  const gross = Number(plan.price) * months;
  return Math.max(1000, Math.round(gross * (100 - disc) / 100 / 1000) * 1000);
}

export async function loadClubRow(env, clubId) {
  const row = await env.DB.prepare("SELECT id, data FROM docs WHERE coll='clubs' AND id=?").bind(clubId).first();
  if (!row) return null;
  try { return { id: row.id, ...JSON.parse(row.data) }; } catch (e) { return null; }
}

export async function loadInvoice(env, id) {
  const row = await env.DB.prepare("SELECT data FROM docs WHERE coll='invoices' AND id=?").bind(id).first();
  if (!row) return null;
  try { return { id, ...JSON.parse(row.data) }; } catch (e) { return null; }
}
export async function saveInvoice(env, inv) {
  const { id, ...rest } = inv;
  await env.DB.prepare("INSERT OR REPLACE INTO docs(coll,id,data) VALUES('invoices',?,?)").bind(id, JSON.stringify(rest)).run();
}

// Tandai lunas dan perpanjang masa aktif klub. Aman dipanggil berulang (webhook dobel, klik ganda):
// hanya pemanggil yang berhasil mengubah status "belum lunas" -> "paid" yang memperpanjang.
export async function markPaid(env, invId, via, extra) {
  const inv = await loadInvoice(env, invId);
  if (!inv) return { error: "Tagihan tidak ditemukan." };
  if (inv.status === "paid") return { already: true, invoice: inv };
  const paid = { ...inv, status: "paid", paidAt: Date.now(), paidVia: via, ...(extra || {}) };
  const { id, ...rest } = paid;
  const r = await env.DB.prepare(
    "UPDATE docs SET data=? WHERE coll='invoices' AND id=? AND coalesce(json_extract(data,'$.status'),'') != 'paid'"
  ).bind(JSON.stringify(rest), invId).run();
  const changed = r && r.meta ? r.meta.changes : 1;
  if (!changed) return { already: true, invoice: await loadInvoice(env, invId) };
  // Masa aktif gagal diperpanjang: kembalikan status tagihan, supaya konfirmasi ulang benar-benar memperpanjang
  // (bila tetap "paid", konfirmasi berikutnya hanya menjawab "sudah lunas" dan klub tidak pernah diperpanjang).
  const fail = async error => {
    const { id: _i, ...before } = inv;
    await env.DB.prepare("UPDATE docs SET data=? WHERE coll='invoices' AND id=? AND json_extract(data,'$.paidAt')=?")
      .bind(JSON.stringify(before), invId, paid.paidAt).run();
    return { error, invoice: inv };
  };
  // Perpanjang masa aktif klub. Hanya kolom masa aktif, paket, dan status yang diubah (json_set), dengan syarat masa aktif
  // belum diubah orang lain sejak dibaca: dua tagihan yang dikonfirmasi bersamaan sama-sama memperpanjang, dan suntingan
  // Super Admin lain di data klub (nama, logo, PIN) tidak tertimpa.
  // Klub yang DITANGGUHKAN Super Admin tetap ditangguhkan (pembayaran tidak membatalkan keputusan itu); "suspended": true
  // memberi tahu layar Super Admin supaya mengaktifkannya sendiri bila memang perlu.
  for (let i = 0; i < 5; i++) {
    const club = await loadClubRow(env, inv.clubId);
    if (!club) return fail("Klub tidak ditemukan.");
    const today = wibToday(), was = club.expiresAt == null ? null : String(club.expiresAt);
    const base = was && was > today ? was : today;
    const expiresAt = addMonths(base, inv.months);
    const suspended = club.status === "suspended";
    const r2 = await env.DB.prepare(
      "UPDATE docs SET data=json_set(data,'$.expiresAt',?1,'$.plan',?2,'$.status',?3) WHERE coll='clubs' AND id=?4 AND " +
      "coalesce(json_extract(data,'$.expiresAt'),'') = coalesce(?5,'')"
    ).bind(expiresAt, inv.planName || inv.plan || club.plan || "", suspended ? "suspended" : "active", club.id, was).run();
    if (!r2 || !r2.meta || r2.meta.changes) return { ok: true, invoice: paid, expiresAt, ...(suspended ? { suspended: true } : {}) };
  }
  return fail("Data klub sedang diubah. Coba konfirmasi lagi.");
}

// Ubah beberapa kolom tagihan tanpa menulis ulang seluruhnya, hanya bila statusnya masih salah satu dari "from".
// Dipakai "Saya sudah transfer" dan "Tolak": tidak bisa membalik tagihan yang baru saja dikonfirmasi lunas.
export async function patchInvoice(env, id, from, fields) {
  const args = [], sets = [];
  for (const [k, v] of Object.entries(fields)) { sets.push("'$." + k + "',json(?)"); args.push(JSON.stringify(v)); }
  const r = await env.DB.prepare(
    `UPDATE docs SET data=json_set(data,${sets.join(",")}) WHERE coll='invoices' AND id=? AND coalesce(json_extract(data,'$.status'),'') IN (${from.map(() => "?").join(",")})`
  ).bind(...args, id, ...from).run();
  return !r || !r.meta || r.meta.changes > 0;
}

export const publicInvoice = inv => inv && ({
  id: inv.id, clubId: inv.clubId, plan: inv.plan, months: inv.months, amount: inv.amount, total: inv.total || inv.amount,
  status: inv.status, method: inv.method, url: inv.url || "", createdAt: inv.createdAt, paidAt: inv.paidAt || 0,
  claimed: !!inv.claimed
});

export const randId = n => {
  return Array.from(randBytes(n), b => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
};
