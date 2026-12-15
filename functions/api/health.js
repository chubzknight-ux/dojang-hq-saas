// GET /api/health — cek kesehatan aplikasi.
// - Tanpa login (untuk pemantau uptime seperti UptimeRobot / Better Stack): hanya { ok, db, time }.
//   HTTP 200 bila database bisa dibaca, 503 bila tidak. Tidak menyebut pengaturan apa pun.
// - Super Admin (token login): ditambah daftar pemeriksaan pengaturan Cloudflare (tanpa nilai rahasia), supaya
//   kesalahan setelah deploy (mis. TOKEN_SECRET lupa diisi) langsung terlihat.
import { J, authenticate, ensureSchema } from "./_auth.js";
import { chatProvider } from "./_llm.js";

async function dbOk(env) {
  if (!env.DB) return false;
  try {
    await env.DB.prepare("SELECT 1 AS x").first();
    return true;
  } catch (e) { return false; }
}

// Pemeriksaan pengaturan: { id, ok, wajib, pesan }. Hanya ada/tidaknya & panjang minimal, tidak pernah nilainya.
export function configChecks(env) {
  const len = k => String(env[k] || "").trim().length;
  const ai = env.AI ? "Workers AI" : env.GEMINI_API_KEY ? "Gemini" : env.ANTHROPIC_API_KEY ? "Claude" : "";
  return [
    { id: "DB", ok: !!env.DB, wajib: true, pesan: env.DB ? "Database D1 terhubung." : "Binding D1 dengan nama DB belum dipasang." },
    { id: "TOKEN_SECRET", ok: len("TOKEN_SECRET") >= 32, wajib: true,
      pesan: !len("TOKEN_SECRET") ? "Belum diisi: admin dan pelatih tidak bisa masuk." : len("TOKEN_SECRET") < 32 ? "Terlalu pendek, pakai 32+ karakter acak." : "Terisi." },
    { id: "SUPERADMIN_PIN", ok: len("SUPERADMIN_PIN") >= 12 || len("DOJANG_PIN") >= 12, wajib: true,
      pesan: len("SUPERADMIN_PIN") || len("DOJANG_PIN") ? (len("SUPERADMIN_PIN") >= 12 || len("DOJANG_PIN") >= 12 ? "Terisi." : "Terlalu pendek, pakai 12+ karakter.") : "Belum diisi: Super Admin tidak bisa masuk." },
    { id: "DISABLE_LEGACY_AUTH", ok: String(env.DISABLE_LEGACY_AUTH || "") === "1", wajib: false,
      pesan: String(env.DISABLE_LEGACY_AUTH || "") === "1" ? "Jalur login lama dimatikan." : "Jalur login lama (PIN di tiap permintaan) masih aktif. Isi 1 setelah semua HP admin memakai versi terbaru." },
    { id: "AI_VIDEO", ok: !!ai, wajib: false, pesan: ai ? "Analisa Video AI Cloud memakai " + ai + "." : "Belum ada AI cloud (Analisa Video di perangkat tetap jalan)." },
    { id: "AI_CHAT", ok: !!chatProvider(env), wajib: false, pesan: chatProvider(env) ? "Chatbot Tanya Dojang memakai AI (" + chatProvider(env) + ")." : "Chatbot menjawab dari panduan tanpa AI." },
  ];
}

export async function onRequestGet({ env, request }) {
  const db = await dbOk(env);
  const base = { ok: db, db, time: new Date().toISOString() };
  const hasLogin = request.headers.get("X-Dojang-Admin-Token") || request.headers.get("X-Dojang-Pin");
  if (db && hasLogin) {
    await ensureSchema(env);
    const a = await authenticate(env, request);
    if (a.ok && a.role === "superadmin") {
      const checks = configChecks(env);
      return J({ ...base, ok: checks.every(c => c.ok || !c.wajib), checks }, 200);
    }
  }
  return J(base, db ? 200 : 503);
}
