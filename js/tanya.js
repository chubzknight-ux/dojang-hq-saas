// "Tanya Dojang" — tombol chat mengambang + panel percakapan.
// Halaman yang memuat skrip ini mengisi window.__chatCtx = () => ({ role, headers, portal })
//   role: "admin" | "pelatih" | "ortu" | "superadmin" | "tamu"
// Tanpa __chatCtx, chatbot berjalan sebagai "tamu" (hanya panduan cara pakai).
(function () {
  "use strict";
  if (window.__tanyaLoaded) return;
  window.__tanyaLoaded = true;

  const lang = () => { try { return localStorage.getItem("dojang_lang") === "en" ? "en" : "id"; } catch (e) { return "id"; } };
  const T = (a, b) => (lang() === "en" ? b : a);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ctx = () => {
    let c = null;
    try { c = typeof window.__chatCtx === "function" ? window.__chatCtx() : null; } catch (e) { c = null; }
    return c && c.role ? c : { role: "tamu", headers: {} };
  };
  const SUGGEST = {
    admin: [["Siapa yang belum bayar iuran bulan ini?", "Who hasn't paid this month?"], ["Murid mana yang jarang hadir 30 hari terakhir?", "Which students rarely attended in the last 30 days?"], ["Siapa saja yang siap ujian sabuk?", "Who is ready for the belt test?"], ["Ringkas kondisi klub minggu ini", "Summarize the club this week"]],
    pelatih: [["Siapa yang jarang hadir di unit saya?", "Who rarely attends in my unit?"], ["Murid mana yang belum dinilai bulan ini?", "Which students haven't been evaluated this month?"], ["Jadwal latihan saya apa saja?", "What is my training schedule?"]],
    ortu: [["Berapa kali anak saya hadir bulan ini?", "How often did my child attend this month?"], ["Kapan jadwal latihan berikutnya?", "When is the next training?"], ["Apa catatan pelatih untuk anak saya?", "What did the coach note about my child?"], ["Iuran bulan apa yang belum lunas?", "Which months are unpaid?"]],
    superadmin: [["Klien mana yang masa aktifnya habis bulan ini?", "Which clients expire this month?"], ["Klien mana yang paling banyak muridnya?", "Which clients have the most students?"]],
    tamu: [["Bagaimana cara mengisi absensi?", "How do I record attendance?"], ["Bagaimana orang tua membuka portal?", "How do parents open the portal?"], ["Berapa harga paket langganan?", "How much is a subscription?"]]
  };

  const css = `
#tq-btn{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:9000;display:flex;align-items:center;gap:8px;border:0;border-radius:999px;padding:12px 16px;background:var(--bl,#1D3FA6);color:#fff;font:600 15px/1 Barlow,system-ui,sans-serif;box-shadow:0 8px 24px rgba(13,20,48,.28);cursor:pointer}
#tq-btn svg{flex:none}
#tq-btn:hover{filter:brightness(1.08)}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) #tq-btn{color:#0F1220}}
:root[data-theme="dark"] #tq-btn{color:#0F1220}
body.standalone-portal:not(.pg-guide):has(#pgFab) #tq-btn{bottom:calc(64px + env(safe-area-inset-bottom,0px))}
@media (max-width:760px){body:not(.standalone-portal) #tq-btn{bottom:calc(80px + env(safe-area-inset-bottom,0px))}#tq-btn .tq-lbl{display:none}#tq-btn{padding:14px}}
#tq-panel{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:9001;width:min(400px,calc(100vw - 32px));height:min(600px,calc(100dvh - 32px));display:none;flex-direction:column;background:var(--sf,#fff);color:var(--ink,#14182B);border:1px solid var(--ln,#DCDFE8);border-radius:16px;box-shadow:0 18px 50px rgba(13,20,48,.3);overflow:hidden;font:400 15px/1.5 Barlow,system-ui,sans-serif}
#tq-panel.on{display:flex}
@media (max-width:560px){#tq-panel{right:0;left:0;bottom:0;width:100%;height:100dvh;border-radius:0;border:0;padding-top:env(safe-area-inset-top,0px)}}
.tq-head{display:flex;align-items:center;gap:10px;padding:12px 12px 12px 16px;border-bottom:1px solid var(--ln,#DCDFE8)}
.tq-head b{font:700 19px/1.1 "Barlow Condensed",Impact,sans-serif;letter-spacing:.01em}
.tq-head small{display:block;color:var(--mu,#5B6177);font-size:12px}
.tq-head .tq-sp{flex:1}
.tq-x{all:unset;cursor:pointer;width:36px;height:36px;display:grid;place-items:center;border-radius:8px;color:var(--mu,#5B6177)}
.tq-x:hover,.tq-x:focus-visible{background:var(--tint,#E8EDFB);color:var(--ink,#14182B)}
.tq-log{flex:1;overflow-y:auto;padding:14px 14px 6px;display:flex;flex-direction:column;gap:10px;overscroll-behavior:contain}
.tq-m{max-width:88%;padding:9px 12px;border-radius:14px;white-space:pre-wrap;overflow-wrap:anywhere}
.tq-m.u{align-self:flex-end;background:var(--bl,#1D3FA6);color:#fff;border-bottom-right-radius:4px}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .tq-m.u{color:#0F1220}}
:root[data-theme="dark"] .tq-m.u{color:#0F1220}
.tq-m.a{align-self:flex-start;background:var(--tint,#E8EDFB);border-bottom-left-radius:4px}
.tq-m.err{background:transparent;border:1px solid var(--rd,#C8102E);color:var(--rd,#C8102E)}
.tq-m .tq-note{display:block;margin-top:6px;font-size:12px;color:var(--mu,#5B6177)}
.tq-dots span{display:inline-block;width:7px;height:7px;margin:0 2px;border-radius:50%;background:var(--mu,#5B6177);animation:tqb 1s infinite ease-in-out}
.tq-dots span:nth-child(2){animation-delay:.15s}.tq-dots span:nth-child(3){animation-delay:.3s}
@keyframes tqb{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
@media (prefers-reduced-motion:reduce){.tq-dots span{animation:none}}
.tq-intro{color:var(--mu,#5B6177);font-size:14px}
.tq-sug{display:flex;flex-wrap:wrap;gap:6px}
.tq-sug button{all:unset;cursor:pointer;padding:7px 11px;border:1px solid var(--ln,#DCDFE8);border-radius:999px;font-size:13px;color:var(--bl,#1D3FA6);background:var(--sf,#fff)}
.tq-sug button:hover,.tq-sug button:focus-visible{background:var(--tint,#E8EDFB)}
.tq-form{display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px));border-top:1px solid var(--ln,#DCDFE8)}
.tq-form textarea{flex:1;resize:none;min-height:42px;max-height:120px;padding:10px 12px;border:1px solid var(--ln,#DCDFE8);border-radius:10px;background:var(--bg,#F4F5F8);color:inherit;font:inherit}
.tq-form button{border:0;border-radius:10px;padding:0 14px;background:var(--bl,#1D3FA6);color:#fff;font:600 15px Barlow,system-ui,sans-serif;cursor:pointer}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .tq-form button{color:#0F1220}}
:root[data-theme="dark"] .tq-form button{color:#0F1220}
.tq-form button:disabled{opacity:.45;cursor:not-allowed}
.tq-foot{padding:0 14px 8px;font-size:11px;color:var(--mu,#5B6177)}
body.tq-open #appVer{display:none}
body:has([data-tanya]) #tq-btn{display:none}`;

  const ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M9 10h.01M12 10h.01M15 10h.01"/></svg>';
  let log = [], busy = false, lastRole = "", btn, panel;
  const key = r => "tanya_log_" + r;
  const load = r => { try { return JSON.parse(sessionStorage.getItem(key(r)) || "[]") || []; } catch (e) { return []; } };
  const save = () => { try { sessionStorage.setItem(key(lastRole), JSON.stringify(log.slice(-30))); } catch (e) { /* abaikan */ } };

  function mount() {
    if (btn) return;
    const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    btn = document.createElement("button");
    btn.id = "tq-btn"; btn.type = "button";
    btn.setAttribute("aria-haspopup", "dialog");
    btn.innerHTML = ICON + '<span class="tq-lbl"></span>';
    btn.onclick = open;
    panel = document.createElement("div");
    panel.id = "tq-panel"; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-modal", "false");
    document.body.appendChild(btn); document.body.appendChild(panel);
    document.addEventListener("keydown", e => { if (e.key === "Escape" && panel.classList.contains("on")) close(); });
    labels();
  }
  function labels() {
    if (!btn) return;
    btn.querySelector(".tq-lbl").textContent = T("Tanya", "Ask");
    btn.setAttribute("aria-label", T("Buka Tanya Dojang (asisten)", "Open Ask Dojang (assistant)"));
  }
  function open() {
    const c = ctx();
    if (c.role !== lastRole) { lastRole = c.role; log = load(c.role); }
    render();
    panel.classList.add("on"); btn.style.display = "none"; document.body.classList.add("tq-open");
    const ta = panel.querySelector("textarea"); if (ta && !matchMedia("(max-width:560px)").matches) ta.focus();
  }
  function close() { panel.classList.remove("on"); btn.style.display = ""; document.body.classList.remove("tq-open"); const t = document.querySelector("[data-tanya]"); (t || btn).focus(); }

  function sub(role) {
    return ({ admin: T("Data klub Anda · hanya membaca", "Your club data · read-only"), pelatih: T("Murid di unit Anda · hanya membaca", "Students in your units · read-only"), ortu: T("Data anak Anda · hanya membaca", "Your child's data · read-only"), superadmin: T("Data klien platform", "Platform client data"), tamu: T("Bantuan cara pakai aplikasi", "Help using the app") })[role];
  }
  function render() {
    const role = lastRole;
    const intro = log.length ? "" : `<div class="tq-intro">${esc(role === "tamu" ? T("Halo! Saya bisa membantu cara memakai Dojang HQ. Masuk dulu untuk bertanya tentang data klub atau anak Anda.", "Hi! I can help you use Dojang HQ. Sign in to ask about your club or child.") : T("Halo! Tanyakan apa saja tentang data di aplikasi ini. Saya hanya membaca data, tidak mengubahnya.", "Hi! Ask anything about the data in this app. I only read data, never change it."))}</div><div class="tq-sug">${(SUGGEST[role] || SUGGEST.tamu).map(s => `<button type="button" data-q="${esc(T(s[0], s[1]))}">${esc(T(s[0], s[1]))}</button>`).join("")}</div>`;
    panel.setAttribute("aria-label", "Tanya Dojang");
    panel.innerHTML = `<div class="tq-head">${ICON}<div><b>${T("Tanya Dojang", "Ask Dojang")}</b><small>${esc(sub(role))}</small></div><span class="tq-sp"></span>${log.length ? `<button type="button" class="tq-x" data-act="new" title="${T("Percakapan baru", "New chat")}" aria-label="${T("Percakapan baru", "New chat")}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button>` : ""}<button type="button" class="tq-x" data-act="close" aria-label="${T("Tutup", "Close")}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>
<div class="tq-log" aria-live="polite">${intro}${log.map(m => `<div class="tq-m ${m.role === "user" ? "u" : m.err ? "a err" : "a"}">${esc(m.content)}${m.offline ? `<span class="tq-note">${T("Jawaban dari panduan (tanpa AI)", "Answer from the guide (no AI)")}</span>` : ""}</div>`).join("")}${busy ? `<div class="tq-m a tq-dots" aria-label="${T("Sedang menjawab", "Answering")}"><span></span><span></span><span></span></div>` : ""}</div>
<form class="tq-form"><textarea rows="1" maxlength="1500" placeholder="${T("Tulis pertanyaan…", "Type a question…")}" aria-label="${T("Pertanyaan", "Question")}"></textarea><button type="submit" ${busy ? "disabled" : ""}>${T("Kirim", "Send")}</button></form>
<div class="tq-foot">${T("Jawaban AI bisa keliru. Cek lagi di menu terkait sebelum mengambil keputusan.", "AI answers can be wrong. Double-check in the app before deciding.")}</div>`;
    const lg = panel.querySelector(".tq-log"); lg.scrollTop = lg.scrollHeight;
    panel.querySelectorAll("[data-q]").forEach(b => b.onclick = () => send(b.dataset.q));
    panel.querySelector('[data-act="close"]').onclick = close;
    const nb = panel.querySelector('[data-act="new"]'); if (nb) nb.onclick = () => { log = []; save(); render(); };
    const f = panel.querySelector("form"), ta = f.querySelector("textarea");
    ta.addEventListener("input", () => { ta.style.height = "auto"; ta.style.height = Math.min(120, ta.scrollHeight) + "px"; });
    ta.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.requestSubmit(); } });
    f.onsubmit = e => { e.preventDefault(); const q = ta.value.trim(); if (q) send(q); };
  }

  async function send(q) {
    if (busy) return;
    const c = ctx();
    if (c.role !== lastRole) { lastRole = c.role; log = load(c.role); }
    log.push({ role: "user", content: q.slice(0, 1500) });
    busy = true; render();
    let reply = "", err = false, offline = false;
    try {
      const msgs = log.filter(m => !m.err).map(m => ({ role: m.role, content: m.content })).slice(-12);
      const r = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json", ...(c.headers || {}) }, body: JSON.stringify({ messages: msgs, portal: c.portal || "" }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.reply) { reply = d.reply; offline = !!d.offline; }
      else { err = true; reply = d.error || T("Maaf, terjadi kesalahan. Coba lagi.", "Sorry, something went wrong. Please try again."); }
    } catch (e) { err = true; reply = T("Tidak ada sinyal. Coba lagi saat online.", "No connection. Try again when online."); }
    busy = false;
    log.push({ role: "assistant", content: reply, err, offline });
    save(); render();
    const ta = panel.querySelector("textarea"); if (ta && !matchMedia("(max-width:560px)").matches) ta.focus();
  }

  // Tampilkan tombol setelah halaman siap; ikuti perubahan bahasa
  function boot() { mount(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  document.addEventListener("click", e => { if (e.target.closest && e.target.closest("[data-setlang]")) setTimeout(() => { labels(); if (panel && panel.classList.contains("on")) render(); }, 0); });
  // tombol "Tanya" di bar atas halaman (lihat tanyaBtnHtml di js/app-core.js)
  document.addEventListener("click", e => { if (e.target.closest && e.target.closest("[data-tanya]")) { e.preventDefault(); mount(); open(); } });
  window.__tanyaOpen = q => { mount(); open(); if (q) send(q); };
})();
