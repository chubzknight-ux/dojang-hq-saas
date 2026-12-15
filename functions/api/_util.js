// Fungsi bantu murni yang dipakai banyak endpoint (tanpa database). File berawalan "_" tidak menjadi rute API.
// Dulu fungsi-fungsi ini disalin di _auth.js, staff.js, portal.js, _billing.js, champion.js, dan jurus.js.

export const enc = new TextEncoder();

// ===== Base64 =====
export const b64 = u8 => { let s = ""; u8.forEach(b => (s += String.fromCharCode(b))); return btoa(s); };
export const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const b64u = u8 => b64(u8).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64u = s => unb64(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
export const randBytes = n => crypto.getRandomValues(new Uint8Array(n));

// ===== Perbandingan waktu-konstan (tidak membocorkan berapa karakter yang cocok) =====
export function sameBytes(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i];
  return r === 0;
}
export const sameStr = (a, b) => sameBytes(enc.encode(String(a)), enc.encode(String(b)));

// ===== Hash =====
export const PBKDF2_ITER = 100000;   // batas maksimum PBKDF2 di Cloudflare Workers
export async function pbkdf2(pass, salt) {
  const k = await crypto.subtle.importKey("raw", enc.encode(String(pass)), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITER }, k, 256));
}
export const sha256 = async s => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(String(s))));
export const hex = u8 => Array.from(u8, b => b.toString(16).padStart(2, "0")).join("");

// ===== Token bertanda tangan "payload.sig" (payload = JSON base64url, sig = HMAC-SHA256 base64url) =====
// keyText membedakan jenis token (admin / pelatih / portal), jadi token satu jenis tidak bisa dipakai di jalur lain.
export const hmacKey = keyText => crypto.subtle.importKey("raw", enc.encode(keyText), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
export const hmac = async (keyText, text) => new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(keyText), enc.encode(text)));
export async function signToken(keyText, obj) {
  const payload = b64u(enc.encode(JSON.stringify(obj)));
  return payload + "." + b64u(await hmac(keyText, payload));
}
// Isi token bila tanda tangannya sah, atau null. Masa berlaku dicek oleh pemanggil (nama kolomnya berbeda per jenis token).
export async function readToken(keyText, tok) {
  const t = String(tok || ""), i = t.indexOf(".");
  if (i < 1) return null;
  try {
    const payload = t.slice(0, i);
    if (!(await crypto.subtle.verify("HMAC", await hmacKey(keyText), unb64u(t.slice(i + 1)), enc.encode(payload)))) return null;
    const p = JSON.parse(new TextDecoder().decode(unb64u(payload)));
    return p && typeof p === "object" ? p : null;
  } catch (e) { return null; }
}

// ===== Tanggal (WIB, UTC+7) =====
export const dateOf = ts => new Date(ts + 7 * 3600e3).toISOString().slice(0, 10);
export const wibToday = () => dateOf(Date.now());
export const addDaysYmd = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const isYmd = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ""));

// ===== Lain-lain =====
export const clip = (v, n) => String(v == null ? "" : v).slice(0, n);
export const NOSTORE = { "Cache-Control": "no-store" };
export const ipOf = request => request.headers.get("CF-Connecting-IP") || "unknown";
export const validId = id => /^[A-Za-z0-9_-]{1,120}$/.test(String(id));

// Kunci keluarga (saudara kandung): nomor WA orang tua, atau nama orang tua bila WA kosong. "" = tidak diketahui.
export const cleanWa = s => String(s || "").replace(/\D/g, "").replace(/^0/, "62");
export function famKey(st) {
  const w = cleanWa(st && st.wa);
  if (w.length >= 9) return "wa:" + w;
  const o = String((st && st.ortu) || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  return o.length >= 3 ? "ortu:" + o : "";
}

// Klub tidak aktif (ditangguhkan / masa aktif habis)? Mengembalikan "suspended" | "expired" | "" (aktif).
export function clubState(c) {
  if (!c) return "";
  if (c.status === "suspended") return "suspended";
  if (c.expiresAt && String(c.expiresAt) < wibToday()) return "expired";
  return "";
}
