// Penyamaran nama anak untuk chatbot "Tanya Dojang" bila memakai layanan AI di luar Cloudflare (CHAT_PROVIDER claude / gemini).
// Data yang dikirim ke layanan itu memakai nama samaran ("Murid007"), lalu jawaban AI dikembalikan ke nama asli sebelum
// ditampilkan. Jadi nama anak tidak keluar dari server, tetapi jawaban di layar tetap menyebut nama yang benar.
// Pertanyaan pengguna ikut disamarkan: nama lengkap, atau satu kata dari nama yang hanya dimiliki satu anak (mis. "Budi").
// Yang TIDAK disamarkan: nama pelatih / kepala pelatih (orang dewasa), dan kata nama yang sama dengan nama pelatih.

const PREFIX = "Murid";
// kata umum yang juga sering dipakai sebagai nama: tidak pernah disamarkan sendirian (hanya sebagai bagian nama lengkap)
const STOP = new Set([
  "muhammad", "muhamad", "mohammad", "mohamad", "moh", "muh", "mhd", "putri", "putra", "dewi", "sri", "nur", "siti", "ayu", "indah",
  "bulan", "bintang", "langit", "cahaya", "putih", "kuning", "hijau", "biru", "merah", "hitam", "anak", "murid", "kakak", "adik",
  "the", "and", "dan", "yang", "ini", "itu", "bin", "binti", "kelas", "unit", "sabuk", "hadir", "iuran"
]);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const norm = s => String(s || "").replace(/\s+/g, " ").trim();
// batas kata yang mengenali huruf non-ASCII (é, ñ) sebagai bagian kata
const wordRe = (w, flags) => new RegExp("(?<![\\p{L}\\p{N}])" + esc(w) + "(?![\\p{L}\\p{N}])", flags + "u");

// kids: nama anak; adults: nama orang dewasa (pelatih) yang tidak boleh ikut tersamarkan
export function makeMask(kids, adults) {
  const names = [...new Set((kids || []).map(norm).filter(n => n.length >= 2))].sort((a, b) => b.length - a.length);
  const alias = new Map(), back = new Map();
  names.forEach((n, i) => { const a = PREFIX + String(i + 1).padStart(3, "0"); alias.set(n.toLowerCase(), a); back.set(a, n); });
  // bentuk terpotong (ringkasan data memotong nama di 40 / 60 huruf) ikut dikenali
  const full = [];
  for (const n of names) for (const v of new Set([n, n.slice(0, 60).trim(), n.slice(0, 40).trim()])) full.push([v, alias.get(n.toLowerCase())]);
  full.sort((a, b) => b[0].length - a[0].length);
  // kata nama yang hanya dimiliki satu anak
  const adultWords = new Set((adults || []).flatMap(a => norm(a).toLowerCase().split(" ")));
  const owner = new Map();
  for (const n of names) for (const w of new Set(n.toLowerCase().split(" "))) {
    if (w.length < 3 || STOP.has(w) || adultWords.has(w) || /^\d+$/.test(w)) continue;
    owner.set(w, owner.has(w) && owner.get(w) !== alias.get(n.toLowerCase()) ? null : alias.get(n.toLowerCase()));
  }
  const words = [...owner].filter(([, a]) => a).sort((a, b) => b[0].length - a[0].length);
  const fullRes = full.map(([v, a]) => [wordRe(v, "gi"), a]);
  const wordResI = words.map(([w, a]) => [wordRe(w, "gi"), a]);
  // di data, kata tunggal hanya disamarkan bila ditulis seperti nama (huruf depan kapital), supaya kata biasa tidak ikut
  const wordResCap = words.map(([w, a]) => [wordRe(w[0].toUpperCase() + w.slice(1), "g"), a]);
  const apply = (text, list) => list.reduce((t, [re, a]) => t.replace(re, a), String(text || ""));
  return {
    size: names.length,
    data: text => apply(apply(text, fullRes), wordResCap),
    question: text => apply(apply(text, fullRes), wordResI),
    unmask: text => String(text || "").replace(new RegExp(PREFIX + "(\\d{3})(?!\\d)", "g"), m => back.get(m) || m)
  };
}

// Nama anak & nama dewasa dari data yang sudah diambil chatbot, per peran
export function namesOf(role, raw) {
  if (!raw) return { kids: [], adults: [] };
  if (role === "ortu") {
    const kids = [raw.student && raw.student.n, ...(raw.siblings || []).map(x => x.n)];
    const adults = [raw.club && raw.club.headCoach, ...(raw.evaluations || []).map(e => e.coach), ...(raw.classes || []).map(c => c.p)];
    return { kids, adults };
  }
  const d = role === "pelatih" ? raw : (raw.data || {});
  const kids = (d.students || []).map(x => x.n);
  const adults = [raw.club && raw.club.headCoach, raw.user && raw.user.name, ...(d.coaches || []).map(c => c.name), ...(d.classes || []).map(c => c.p), ...(d.evaluations || []).map(e => e.coach)];
  return { kids, adults };
}
