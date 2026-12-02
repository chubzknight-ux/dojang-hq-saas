// Panggilan model bahasa untuk percakapan teks (chatbot "Tanya Dojang").
// Penyedia sama dengan Analisa Video: Workers AI (binding AI), Claude (ANTHROPIC_API_KEY), atau Gemini (GEMINI_API_KEY).
// Pilih paksa dengan CHAT_PROVIDER = cf | claude | gemini (bawaan: ikut ANALYZE_PROVIDER, lalu yang tersedia).

export function chatProvider(env) {
  const p = String(env.CHAT_PROVIDER || env.ANALYZE_PROVIDER || "").trim();
  if (p === "cf" && env.AI) return "cf";
  if (p === "claude" && env.ANTHROPIC_API_KEY) return "claude";
  if (p === "gemini" && env.GEMINI_API_KEY) return "gemini";
  return env.AI ? "cf" : env.ANTHROPIC_API_KEY ? "claude" : env.GEMINI_API_KEY ? "gemini" : "";
}

// messages: [{role:"user"|"assistant", content:"..."}], diawali "user" dan diakhiri "user".
// system: teks instruksi + data (stabil selama percakapan, jadi bisa di-cache oleh Claude).
export async function llmChat(env, { system, messages, max = 1200 }) {
  const prov = chatProvider(env);
  if (prov === "claude") return viaClaude(env, system, messages, max);
  if (prov === "gemini") return viaGemini(env, system, messages, max);
  if (prov === "cf") return viaCF(env, system, messages, max);
  return { err: "nokey" };
}

async function viaClaude(env, system, messages, max) {
  const model = env.CHAT_MODEL || "claude-opus-5-5";
  const body = {
    model,
    // termasuk ruang untuk proses berpikir model; jawaban sendiri dibatasi lewat instruksi
    max_tokens: Math.max(2000, max * 3),
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    messages,
    output_config: { effort: env.CHAT_EFFORT || "low" }
  };
  const headers = { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2026-10-21" };
  // Bila model menolak karena pengaman, coba otomatis di model cadangan (hanya model yang mendukung)
  if (/^claude-(opus-5|sonnet-5-5|fable-5)/.test(model)) {
    body.fallbacks = "default";
    headers["anthropic-beta"] = "server-side-fallback-2026-07-01";
  }
  let res;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers, body: JSON.stringify(body) });
  } catch (e) { return { err: "Gagal menghubungi layanan AI" }; }
  if (!res.ok) {
    return { err: res.status === 401 ? "API key Claude salah atau belum aktif" : res.status === 429 ? "Terlalu banyak permintaan, coba lagi sebentar" : res.status === 529 ? "Layanan AI sedang sibuk, coba lagi" : "Layanan AI error (" + res.status + ")" };
  }
  const data = await res.json().catch(() => null);
  if (!data) return { err: "Jawaban AI tidak terbaca" };
  if (data.stop_reason === "refusal") return { err: "Pertanyaan ini tidak bisa dijawab. Coba tanyakan dengan cara lain." };
  return { text: (data.content || []).filter(b => b.type === "text").map(b => b.text).join("").trim() };
}

async function viaGemini(env, system, messages, max) {
  const model = env.GEMINI_MODEL || "gemini-3.8-flash";
  let res;
  try {
    res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: Math.max(2000, max * 3) }
      })
    });
  } catch (e) { return { err: "Gagal menghubungi layanan AI" }; }
  if (!res.ok) {
    return { err: res.status === 429 ? "Kuota AI habis atau terlalu cepat, coba lagi beberapa menit lagi" : (res.status === 400 || res.status === 403) ? "API key Gemini salah atau belum aktif" : "Layanan AI error (" + res.status + ")" };
  }
  const data = await res.json().catch(() => null);
  const parts = (data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
  return { text: parts.map(p => p.text || "").join("").trim() };
}

async function viaCF(env, system, messages, max) {
  let r;
  try {
    r = await env.AI.run(env.CHAT_CF_MODEL || env.CF_MODEL || "@cf/meta/llama-4-scout-17b-16e-instruct", {
      messages: [{ role: "system", content: system }, ...messages],
      max_tokens: max
    });
  } catch (e) {
    const m = String((e && e.message) || e);
    return { err: /3036|neuron|limit/i.test(m) ? "Kuota gratis Workers AI hari ini habis, coba lagi besok (reset 07.00 WIB)" : "Workers AI error: " + m.slice(0, 160) };
  }
  const raw = typeof r === "string" ? r : (r && (r.response || (r.result && r.result.response) || (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content))) || "";
  return { text: (typeof raw === "string" ? raw : JSON.stringify(raw)).trim() };
}
