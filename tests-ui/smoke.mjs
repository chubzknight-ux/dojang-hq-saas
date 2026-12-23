// Tes asap UI: menjalankan aplikasi ASLI (server contoh + SQLite di memori) di Chromium, mengisi data klub campuran
// (murid 2 unit, cuti, berhenti, murid baru, tarif naik, libur, dll.), lalu membuka SEMUA layar admin (semua unit & tiap unit),
// form, portal orang tua, dan halaman publik. Gagal bila ada: error JavaScript, dialog tak terduga, API 5xx, atau teks rusak
// ("NaN", "undefined", "[object Object]", "Rp-"). Jalankan: node --experimental-sqlite tests-ui/smoke.mjs  (butuh: npm i playwright)
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = process.env.PORT || "8791";
const BASE = "http://localhost:" + PORT;
let chromium;
try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch { ({ chromium } = createRequire(process.env.NODE_PATH ? process.env.NODE_PATH + "/" : "/usr/lib/node_modules/")("playwright")); }

const srv = spawn(process.execPath, ["--experimental-sqlite", path.join(ROOT, "tools-panduan/server.mjs"), ROOT, "saas", PORT], { stdio: ["ignore", "pipe", "pipe"] });
let srvLog = "";
srv.stdout.on("data", (d) => (srvLog += d));
srv.stderr.on("data", (d) => (srvLog += d));
const stop = () => { try { srv.kill(); } catch {} };
process.on("exit", stop);
for (let i = 0; i < 60 && !/siap di/.test(srvLog); i++) await new Promise((r) => setTimeout(r, 250));
if (!/siap di/.test(srvLog)) { console.error("server contoh tidak jalan:\n" + srvLog); process.exit(2); }

const problems = [];
const bad = (where, what) => problems.push(where + ": " + what);
// galat jaringan ke luar (font, CDN, model) tidak dihitung: CI tidak selalu punya internet
const IGNORE = /fonts\.(googleapis|gstatic)|jsdelivr|storage\.googleapis|Failed to load resource|net::ERR|favicon|ERR_(INTERNET|NAME|CONNECTION|PROXY|TUNNEL)/i;
const BROKEN = /\bNaN\b|\bundefined\b|\[object Object\]|Rp\s?-\d|Rp\s?NaN|Invalid Date/;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
let where = "awal";
const watch = (p) => {
  p.on("pageerror", (e) => bad(where, "JS error: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !IGNORE.test(m.text() + (m.location().url || ""))) bad(where, "console.error: " + m.text().slice(0, 200)); });
  p.on("dialog", (d) => { bad(where, "dialog: " + d.message().slice(0, 100)); d.dismiss().catch(() => {}); });
  p.on("response", (r) => { if (r.url().startsWith(BASE + "/api/") && r.status() >= 500) bad(where, "API " + r.status() + " " + r.url().replace(BASE, "")); });
};
const page = await ctx.newPage();
watch(page);
await page.goto(BASE + "/?smoke=1");
await page.waitForSelector("#usrInp", { state: "visible" });
await page.fill("#usrInp", "garuda");
await page.fill("#pinInp", "demo1234");
await page.click("#pinBtn");
await page.waitForFunction(() => localStorage.getItem("dojang_atok") && typeof db !== "undefined" && db, null, { timeout: 20000 });
await page.waitForTimeout(800);

// ---- data klub campuran ----
await page.evaluate(async () => {
  const t = ymd(), pm = (m, k) => { const [y, mo] = m.split("-").map(Number), d = new Date(y, mo - 1 - k, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
  const m0 = t.slice(0, 7), m1 = pm(m0, 1), m2 = pm(m0, 2), m3 = pm(m0, 3);
  const set = (c, id, o) => db.collection(c).doc(id).set(o);
  await set("units", "terazza", { name: "Terazza", fee: 300000, feeHist: [{ dari: "0000-00", fee: 250000 }, { dari: m0, fee: 300000 }] });
  await set("units", "chevalier", { name: "Chevalier PIK 2", fee: 250000 });
  await set("units", "sekolah", { name: "SD Harapan", fee: 150000, tipe: "sekolah" });
  const S = (id, o) => set("students", id, { n: id.toUpperCase(), bi: 0, v: 2, unit: "Terazza", daftar: m3 + "-01", wa: "0812000" + id.length, ortu: "Ortu " + id, a: 9, ...o });
  await S("dua", { n: "Edbert Dua Unit", unit2: ["Chevalier PIK 2"], feeU: { "chevalier-pik-2": 0 }, wa: "08120001", ortu: "Ibu Edbert" });
  await S("adik", { n: "Adik Edbert", unit: "Chevalier PIK 2", wa: "08120001", ortu: "Ibu Edbert" });
  await S("baru", { n: "Murid Baru", masuk: t, daftar: t });
  await S("cuti", { n: "Murid Cuti", cuti: true, cutiTgl: m1 + "-10", cutiKet: "Sakit" });
  await S("kel", { n: "Murid Berhenti", cuti: true, keluar: true, keluarTgl: m1 + "-15", cutiTgl: m1 + "-15", keluarKet: "Pindah" });
  await S("khusus", { n: "Tarif Khusus", fee: 100000, lahir: +t.slice(0, 4) - 10 + (t.slice(4) === "-02-29" ? "-02-28" : t.slice(4)) }); // ulang tahun hari ini (kartu 🎂 di Dashboard)
  await S("nol", { n: "Tarif Nol", fee: 0 });
  await S("sek", { n: "Anak Sekolah", unit: "SD Harapan", kls: "5A" });
  await S("tanpa", { n: "Tanpa Data Lengkap", unit: undefined, daftar: undefined, wa: undefined, ortu: undefined });
  await set("classes", "c1", { unit: "Terazza", h: "Senin", j: "16:00", l: "GOR" });
  await set("classes", "c2", { unit: "Chevalier PIK 2", h: "Rabu", j: "17:00" });
  await set("pengumuman", "lib", { judul: "Libur Nataru", isi: "Libur", unit: "Terazza", mulai: m2 + "-01", sampai: pm(m0, -2) + "-28", libur: true, liburDari: m0 + "-20", liburSampai: pm(m0, -1) + "-05", bebasIuran: [m0, pm(m0, -1)] });
  await set("pengumuman", "info", { judul: "Info", isi: "Ujian sabuk bulan depan", unit: "", mulai: m1 + "-01", sampai: pm(m0, -2) + "-28" });
  await set("coaches", "co1", { name: "Sabeum Andi", dan: "DAN 2" });
  await set("leads", "l1", { n: "Calon Murid", unit: "Terazza", a: 8, wa: "0813" });
  for (const m of [m3, m2, m1]) await set("payments", m, { month: m, ids: { dua: true, adik: true, khusus: true }, amt: { dua: { Terazza: 300000 } } });
  for (const d of [m1 + "-03", m1 + "-10", m0 + "-02"]) await set("attendance", d, { date: d, ids: { dua: true, adik: true, khusus: true, cuti: d < m1 + "-10" } });
  await set("evaluations", "e1", { date: m1 + "-10", ev: { dua: { poomsae: 4, kyorugi: 3 } }, coach: "Sabeum Andi" });
  await new Promise((r) => setTimeout(r, 1500));
});

// Analisa Video (js/app-video.js) tidak boleh ikut terunduh saat aplikasi dibuka; setelah dimuat, layar aslinya ikut diuji
where = "muat Analisa Video";
if (await page.evaluate(() => typeof pmState !== "undefined")) bad(where, "app-video.js sudah dimuat sebelum menu Analisa Video dibuka");
await page.evaluate(() => { cur = "ana"; draw(); });
await page.waitForFunction(() => typeof pmState !== "undefined" && /anaMode|Analisa Video|Video Analysis/.test(document.getElementById("app").innerHTML) && !/Memuat Analisa Video/.test(document.getElementById("app").innerHTML), null, { timeout: 15000 }).catch((e) => bad(where, "layar Analisa Video tidak tampil: " + e.message));
const views = await page.evaluate(() => Object.keys(V));
const units = await page.evaluate(() => ["all", ...getUnits()]);
const textBad = async (tag) => {
  const t = (await page.innerText("#app").catch(() => "")) || "";
  const m = t.match(BROKEN);
  if (m) bad(tag, `teks rusak "${m[0]}" ... ${t.slice(Math.max(0, m.index - 50), m.index + 50).replace(/\s+/g, " ")}`);
};
const go = async (v, u, extra = "") => {
  where = `layar ${v} / unit ${u}${extra ? " / " + extra : ""}`;
  const err = await page.evaluate(([v, u, extra]) => { try { curUnit = u; cur = v; if (extra) (0, eval)(extra); draw(); return ""; } catch (e) { return String(e && e.stack || e).slice(0, 300); } }, [v, u, extra]);
  if (err) bad(where, "draw gagal: " + err);
  await page.waitForTimeout(150);
  await textBad(where);
};
for (const v of views) {
  if (["sa", "pay", "upd", "lgn"].includes(v)) continue; // khusus Super Admin / pembayaran: tidak ada di akun klub
  for (const u of units) await go(v, u);
}
// keadaan khusus: form, mode pilih, bulan lain, tampilan berhenti
const ymShift = (k) => `ym = (function(){var d=new Date(); d.setMonth(d.getMonth()+(${k})); return d.toISOString().slice(0,7)})()`;
for (const k of [-3, -2, -1, 0, 1]) for (const v of ["iur", "rkp", "dash"]) await go(v, "all", ymShift(k));
await go("mur", "all", "ed = {}");
await go("mur", "all", "ed = S.find(s => s.id==='dua')");
await go("mur", "all", "ed = S.find(s => s.id==='tanpa')");
await go("mur", "all", "ed = null; cfKel='dua'");
await go("mur", "all", "ed = null; cfKel=null; showKel=true");
await go("mur", "Terazza", "pickMode='cuti'");
await go("mur", "all", "pickMode=''; ed=null");
await go("lap", "all", "ed=null");
await go("umum", "all", "ed=null");
for (const iurF of ["all", "paid", "unpaid"]) await go("iur", "all", `iurF='${iurF}'`);
await go("iur", "Chevalier PIK 2", "iurF='all'");
await go("rkp", "Terazza", ymShift(0));

// ---- unduh Excel: file sah, dan "kata sandi" di lembar Portal Orang Tua benar-benar diterima server ----
where = "unduh Excel";
await page.evaluate(() => { curUnit = "Terazza"; cur = "dat"; draw(); });
{
  const keep = await page.evaluate(() => [curUnit, ym, iurRange].join("|"));
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.click('[data-a="expXls"]')]).catch((e) => [bad(where, "tidak terunduh: " + e.message)]);
  if (dl) {
    const buf = fs.readFileSync(await dl.path());
    if (process.env.XLSX_OUT) fs.writeFileSync(process.env.XLSX_OUT, buf);
    if (!/\.xlsx$/.test(dl.suggestedFilename()) || buf.readUInt32LE(0) !== 0x04034b50) bad(where, "bukan file .xlsx");
  }
  if ((await page.evaluate(() => [curUnit, ym, iurRange].join("|"))) !== keep) bad(where, "pilihan unit / bulan di layar ikut berubah");
  const r = await page.evaluate(async () => {
    const sh = xlsxSheets(), out = [];
    if (/\bNaN\b|\bundefined\b|\[object Object\]/.test(JSON.stringify(sh))) out.push("teks rusak di isi Excel");
    for (const row of sh[1].rows) {
      const id = new URL(row[4]).searchParams.get("portal");
      const x = await fetch("/api/portal", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "verify", id, name: row[5] }) });
      if (!x.ok) out.push("kata sandi portal ditolak untuk " + row[0] + " (" + x.status + ")");
    }
    if (sh[1].rows.length !== S.length) out.push("jumlah murid di lembar portal salah");
    return out;
  });
  r.forEach((x) => bad(where, x));
}

// ---- absensi murid 2 unit: centang per unit, total sesi per unit, rekap = laporan cetak, hapus sesi hanya unit yang dibuka ----
where = "absensi 2 unit";
{
  const r = await page.evaluate(async () => {
    const out = [], tunggu = (ms) => new Promise((r) => setTimeout(r, ms)), hari = "2026-01-06", cv = "Chevalier PIK 2";
    const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) out.push(m + ": " + JSON.stringify(a) + " seharusnya " + JSON.stringify(b)); };
    const buka = (u, tab) => { curUnit = u; cur = "abs"; absTab = tab; ad = hari; ym = hari.slice(0, 7); draw(); };
    const kotak = (id) => document.querySelector('[data-ab="' + id + '"]');
    const klik = async (u, id) => { buka(u, "hari"); kotak(id).click(); await tunggu(500); };
    const sesi = () => document.querySelectorAll(".ses-pill").length;
    await db.collection("students").doc("czz").set({ n: "Cek Chevalier", unit: cv, bi: 0, v: 2, daftar: "2025-12-01" });
    await db.collection("students").doc("tzz").set({ n: "Cek Terazza", unit: "Terazza", bi: 0, v: 2, daftar: "2025-12-01" });
    await tunggu(600);
    await klik("Terazza", "dua"); await klik("Terazza", "tzz");
    eq(A.find((x) => x.id === hari).ids, { dua: "terazza", tzz: true }, "centang di Terazza");
    buka(cv, "hari"); eq(kotak("dua").checked, false, "Terazza tidak ikut tercentang di Chevalier");
    buka(cv, "rekap"); eq(sesi(), 0, "sesi Chevalier");
    buka("Terazza", "rekap"); eq(sesi(), 1, "sesi Terazza");
    await klik(cv, "dua"); await klik(cv, "czz");
    eq(A.find((x) => x.id === hari).ids, { dua: "terazza|chevalier pik 2", tzz: true, czz: true }, "centang di kedua unit");
    await klik("Terazza", "dua");
    eq(A.find((x) => x.id === hari).ids.dua, "chevalier pik 2", "batal di Terazza tidak membatalkan Chevalier");
    buka(cv, "rekap");
    for (let i = 0; i < 2; i++) { document.querySelector('[data-a="delAtt"]').click(); await tunggu(500); }
    eq(A.find((x) => x.id === hari).ids, { dua: false, tzz: true, czz: false }, "hapus sesi Chevalier");
    document.getElementById("undoBtn").click(); await tunggu(600);
    eq(A.find((x) => x.id === hari).ids, { dua: "chevalier pik 2", tzz: true, czz: true }, "batalkan hapus");
    // total & tabel rekap harus cocok dengan hitungan yang dipakai laporan, di semua unit dan bulan yang ada absensinya
    for (const u of ["all", ...getUnits()]) for (const m of [...new Set(A.map((x) => String(x.id).slice(0, 7)))]) {
      buka(u, "rekap"); ym = m; draw();
      const n = sesi(), at = attOf(activeS(), m, u);
      [...document.querySelectorAll(".att-tbl tbody tr")].forEach((tr, i) => {
        const c = [...tr.cells].map((x) => x.textContent.trim()), a = at.get(activeS()[i].id);
        if (+c[1] !== a.h || +c[3] !== a.n || +c[1] + +c[2] !== +c[3]) out.push("tabel rekap " + u + " " + m + " " + c.join(" "));
        if (+c[3] > n) out.push("sesi murid melebihi total " + u + " " + m + " " + c.join(" ") + " / " + n);
      });
    }
    for (const id of ["czz", "tzz"]) await db.collection("students").doc(id).delete();
    await db.collection("attendance").doc(hari).delete(); await tunggu(500);
    return out;
  });
  r.forEach((x) => bad(where, x));
}

// ---- centang absensi beruntun saat sinyal lambat: centang tidak boleh melompat balik, dan data cukup ditarik sekali ----
where = "absensi centang cepat (sinyal lambat)";
{
  let pulls = 0;
  const slow = async (r) => { pulls++; const res = await r.fetch(); await new Promise((x) => setTimeout(x, 900)); await r.fulfill({ response: res }); };
  const ids = await page.evaluate(async () => {
    const ids = ["q1", "q2", "q3", "q4", "q5", "q6"];
    for (const id of ids) await db.collection("students").doc(id).set({ n: "Cepat " + id, unit: "Utama", bi: 0, v: 2, daftar: "2025-12-01" });
    curUnit = "Utama"; cur = "abs"; absTab = "hari"; ad = "2026-01-07"; draw();
    window.__lompat = new Set(); window.__nyala = new Set();
    window.__pantau = setInterval(() => document.querySelectorAll("[data-ab]").forEach((i) => {
      if (i.checked) window.__nyala.add(i.dataset.ab); else if (window.__nyala.has(i.dataset.ab)) window.__lompat.add(i.dataset.ab);
    }), 20);
    return ids;
  });
  await page.route("**/api/all", slow);
  for (const id of ids) { await page.click(`[data-ab="${id}"]`); await page.waitForTimeout(300); }
  await page.waitForTimeout(3500);
  await page.unroute("**/api/all", slow);
  const r = await page.evaluate(async (ids) => {
    clearInterval(window.__pantau);
    const out = { lompat: [...window.__lompat], salah: ids.filter((id) => !(A.find((x) => x.id === "2026-01-07") || { ids: {} }).ids[id]) };
    for (const id of ids) await db.collection("students").doc(id).delete();
    await db.collection("attendance").doc("2026-01-07").delete();
    return out;
  }, ids);
  if (r.lompat.length) bad(where, "centang sempat mati lagi: " + r.lompat.join(", "));
  if (r.salah.length) bad(where, "centang tidak tersimpan: " + r.salah.join(", "));
  if (pulls > 2) bad(where, `${ids.length} centang memicu ${pulls} unduhan data penuh`);
}

// ---- cetak laporan murid per unit: pratinjau = PDF, jumlah halaman benar, tanpa iuran, layar kembali seperti semula ----
where = "cetak laporan";
await page.evaluate(() => { curUnit = "all"; cur = "lap"; selId = "adik"; draw(); window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
await page.locator('[data-a="cetakLap"][data-id]').click();
await page.waitForSelector("#cetak .ck-pages svg", { timeout: 10000 }).catch(() => bad(where, "layar cetak tidak terbuka"));
if ((await page.inputValue("#ckIsi")) !== "id:adik") bad(where, "tombol di laporan murid tidak langsung memilih murid itu");
for (const u of await page.evaluate(() => ctkUnits())) for (const per of ["1", "12", "0"]) {
  if (await page.locator("#ckUnit").count()) await page.selectOption("#ckUnit", u);
  await page.selectOption("#ckPer", per);
  for (const isi of ["semua", "murid", "rekap"]) {
    await page.selectOption("#ckIsi", isi);
    const r = await page.evaluate((u) => {
      const l = ctkList(u).filter((s) => !s.cuti), ms = ctkMonths(), end = ms[ms.length - 1], d = ctkData(l, ms, u), pg = [...document.querySelectorAll("#cetak .ck-pages svg")], out = [];
      // nilai yang pernah diisi (sampai bulan laporan) tidak boleh tampil kosong
      l.forEach((s) => SK_EVAL_FIELDS.forEach((f, i) => {
        const has = E.some((e) => !isParentCoachEvalDoc(e) && e.ev && e.ev[s.id] && String(e.date || e.id).slice(0, 7) <= end && readEvalFieldScore(e.ev[s.id], f) !== null);
        if (has && d.get(s.id).avg[i] === null) out.push("nilai " + f.id + " " + s._n + " hilang dari laporan");
      }));
      if (pg.some((p) => [...p.querySelectorAll("text,rect,image")].some((t) => { const b = t.getBBox(); return b.x < 30 || b.x + b.width > 566 || b.y < 25 || b.y + b.height > 820; }))) out.push("isi keluar dari kertas");
      if (document.querySelector('#cetak svg [fill="#999999"]')) out.push("warna (mis. sabuk strip) tidak dikenali");
      if (pg.some((p) => !p.querySelector("text").textContent.startsWith(u.slice(0, 8)))) out.push("kepala laporan bukan nama unit");
      return { out, n: l.length, pg: pg.length, t: document.querySelector("#cetak .ck-pages").textContent };
    }, u);
    r.out.forEach((m) => bad(where, u + ": " + m));
    const min = !r.n ? 0 : isi === "semua" ? r.n + 1 : isi === "murid" ? r.n : 1;
    if (r.pg < min || (!r.n && r.pg)) bad(where, `unit ${u} (${isi}): ${r.pg} halaman untuk ${r.n} murid`);
    if (BROKEN.test(r.t) || /Rp\s?\d|iuran/i.test(r.t)) bad(where, "teks rusak / iuran ikut tercetak di unit " + u);
  }
}
await page.selectOption("#ckUnit", "Terazza").catch(() => {});
await page.selectOption("#ckIsi", "semua");
{
  // PDF dibuat sendiri (iPhone Home Screen tidak punya window.print)
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.click('[data-ck="pdf"]')]).catch((e) => [bad(where, "PDF tidak terunduh: " + e.message)]);
  if (dl) {
    const pdf = fs.readFileSync(await dl.path(), "latin1"), n = await page.locator("#cetak .ck-pages svg").count();
    if (!pdf.startsWith("%PDF-") || !/\.pdf$/.test(dl.suggestedFilename())) bad(where, "bukan file PDF");
    if (+(pdf.match(/\/Count (\d+)/) || [])[1] !== n) bad(where, "jumlah halaman PDF beda dengan pratinjau");
  }
}
await page.click('[data-ck="print"]');
if (!(await page.evaluate(() => window.__printed === 1))) bad(where, "tombol cetak tidak jalan");
await page.click('[data-ck="close"]');
if (await page.locator("#cetak, #cetakCss").count()) bad(where, "layar cetak tidak tertutup");

// ---- Analisa Video: alur tombol, batal, pindah layar, video tanpa durasi (model deteksi diganti tiruan, jadi tanpa internet) ----
where = "Analisa Video";
{
  await page.evaluate(async () => {
    for (const id of ["dua", "adik"]) await db.collection("students").doc(id).update({ foto: true });
    cur = "ana";
    draw();
  });
  await page.waitForSelector("#anaFile", { state: "attached", timeout: 15000 }).catch(() => bad(where, "layar tidak tampil"));
  const r = await page.evaluate(async () => {
    const out = [], tunggu = (ms) => new Promise((r) => setTimeout(r, ms)), el = (q) => document.querySelector(q), nEv = () => JSON.stringify(E.filter((e) => /analisa-video-ai/.test(e.id)));
    window.techLog = async () => null;
    window.loadPose = async () => ({ setOptions: async () => {}, detect: () => ({ landmarks: [] }) });
    // rekaman WebM buatan browser: durasinya tidak tercantum (Infinity)
    const cv = Object.assign(document.createElement("canvas"), { width: 320, height: 480 }), cx = cv.getContext("2d");
    const mr = new MediaRecorder(cv.captureStream(15), { mimeType: "video/webm" }), bag = [];
    mr.ondataavailable = (e) => bag.push(e.data);
    const iv = setInterval(() => { cx.fillStyle = `hsl(${Date.now() % 360} 80% 50%)`; cx.fillRect(0, 0, 320, 480); }, 50);
    mr.start(1000); // dipotong per detik seperti "Simpan video latihan"
    await tunggu(2700);
    await new Promise((r) => { mr.onstop = r; mr.stop(); });
    clearInterval(iv);
    const file = new File(bag, "latihan.webm", { type: "video/webm" });
    const e1 = await poseAnalyze(file, "umum", S.find((s) => s.id === "dua"), () => {}).then(() => "", (e) => e.message);
    if (/terlalu pendek|rusak/.test(e1)) out.push("rekaman dari aplikasi sendiri ditolak: " + e1);

    // beberapa orang: memilih murid di daftar langsung mengaktifkan tombol
    const px = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
    Object.assign(anaState, { mode: "umum", file, pickOn: true, sel: [{ n: 1, sid: "" }], prev: { t: 0.1, w: 1, h: 1, img: px, people: [{ n: 1, x: 0.2, y: 0.1, w: 0.3, h: 0.7, cx: 0.35, cy: 0.5, thumb: px }] } });
    Object.assign(pmState, { free: false, people: "multi", source: "upload" });
    draw();
    const go = () => el('[data-pm="go"]');
    const pilih = el("select[data-anasel]");
    if (!pilih) out.push("pilihan murid untuk orang yang diketuk tidak ada");
    else {
      pilih.value = "dua";
      pilih.dispatchEvent(new Event("change", { bubbles: true }));
      if (!go() || go().disabled) out.push("tombol Analisa tetap mati setelah murid dipilih");
    }

    // batal di tengah analisa: nilai tidak boleh tersimpan
    Object.assign(anaState, { pickOn: false, sel: [], prev: null, stu: "dua" });
    pmState.people = "one";
    let selesai;
    window.poseAnalyze = () => new Promise((r) => (selesai = () => r({ kekuatan: 5, kelenturan: 5, catatan: "uji", keyakinan: "tinggi" })));
    draw();
    const awal = nEv();
    go().click();
    await tunggu(50);
    if (!el("#anaFile") || !el("#anaFile").disabled) out.push("video masih bisa diganti saat analisa berjalan");
    el('[data-a="anaCancel"]').click();
    selesai();
    await tunggu(900);
    if (nEv() !== awal) out.push("hasil tetap tersimpan setelah Batal");

    // pindah layar saat analisa berjalan: isian di layar lain tidak hilang, nilai tersimpan, lalu bisa dibatalkan
    draw();
    go().click();
    await tunggu(50);
    cur = "mur";
    draw();
    const cari = el("#fSearchInp");
    if (cari) cari.value = "ketikan";
    selesai();
    await tunggu(900);
    if (cari && !(document.contains(cari) || (el("#fSearchInp") || {}).value === "ketikan")) out.push("isian di layar lain hilang saat analisa selesai");
    if (nEv() === awal) out.push("hasil analisa tidak tersimpan");
    cur = "ana";
    draw();
    const undo = el('[data-a="anaUndo"]');
    if (!undo) out.push("hasil analisa tidak tampil");
    else { undo.click(); await tunggu(900); if (nEv() !== awal) out.push("Batalkan penilaian ini tidak mengembalikan nilai"); }

    // kamera dimatikan saat izin / model masih dimuat: kamera harus benar-benar mati
    let beri;
    const st = cv.captureStream(5);
    navigator.mediaDevices.getUserMedia = () => new Promise((r) => (beri = () => r(st)));
    liveOn();
    await tunggu(30);
    liveOff();
    beri();
    await tunggu(300);
    if (st.getTracks().some((t) => t.readyState === "live") || liveState.active || liveState.starting) out.push("kamera tetap menyala setelah dimatikan saat memuat");
    cur = "dash";
    draw();
    return out;
  }).catch((e) => ["tes berhenti: " + e.message]);
  r.forEach((m) => bad(where, m));
}

// ---- layar Super Admin (js/app-sa.js): tidak terunduh oleh admin klub, tampil benar untuk Super Admin ----
where = "Super Admin";
if (await page.evaluate(() => typeof billSt !== "undefined")) bad(where, "app-sa.js ikut dimuat di akun admin klub");
{
  const sa = await ctx.newPage();
  watch(sa);
  await sa.addInitScript(() => localStorage.clear());
  await sa.goto(BASE + "/?smoke=1");
  await sa.waitForSelector("#usrInp", { state: "visible" });
  await sa.fill("#usrInp", "superadmin");
  await sa.fill("#pinInp", "demo-super-2026");
  await sa.click("#pinBtn");
  for (const [v, re] of [["sa", /Panel Super Admin|Super Admin Panel|Daftar Dojang Klien/], ["pay", /Pembayaran Klien|Client Payments/], ["upd", /Update/]]) {
    where = "Super Admin: " + v;
    await sa.evaluate((x) => { cur = x; draw(); }, v).catch((e) => bad(where, e.message));
    await sa.waitForFunction(([r]) => new RegExp(r).test(document.getElementById("app").innerHTML) && !/Memuat layar Super Admin/.test(document.getElementById("app").innerHTML), [re.source], { timeout: 15000 }).catch((e) => bad(where, "layar tidak tampil: " + e.message));
    const t = (await sa.innerText("#app").catch(() => "")) || "", m = t.match(BROKEN);
    if (m) bad(where, `teks rusak "${m[0]}" ... ${t.slice(Math.max(0, m.index - 50), m.index + 50).replace(/\s+/g, " ")}`);
  }
  // ---- alur Super Admin ----
  where = "Super Admin: alur";
  const klub = (id) => sa.evaluate((x) => __saClubs.find((c) => c.id === x) || null, id), jeda = (ms) => sa.waitForTimeout(ms);
  const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await sa.evaluate(async () => { await db.collection("clubs").doc("garuda").update({ plan: "Elite", expiresAt: "2099-01-01" }); cur = "sa"; draw(); });
  await jeda(500);
  const asal = await klub("garuda");
  await sa.click('[data-a="extendClub"][data-id="garuda"][data-days="30"]').catch((e) => bad(where, e.message));
  await jeda(900);
  if ((await klub("garuda")).expiresAt !== "2099-01-31") bad(where, "tombol +1 Bln tidak memperpanjang");
  // formulir klien: isian tetap ada saat logo dipilih / data baru tiba, ID & username yang sudah dipakai ditolak
  await sa.click('[data-a="newClub"]');
  for (const [k, v] of Object.entries({ sc_name: "Klub Uji", sc_id: "garuda", sc_user: "ujiuser", sc_pin: "rahasia88", sc_wa: "0812" })) await sa.fill("#" + k, v);
  await sa.setInputFiles("#scLogoInp", { name: "l.png", mimeType: "image/png", buffer: PNG });
  await jeda(500);
  await sa.focus("#sc_wa");
  if (!(await sa.evaluate(() => { drawKeep(); return document.activeElement.id === "sc_wa"; }).catch(() => false))) bad(where, "kursor hilang dari kolom yang sedang diketik");
  await sa.evaluate(() => { document.activeElement.blur(); return __pullQ(); });
  await jeda(400);
  if ((await sa.inputValue("#sc_name")) !== "Klub Uji" || (await sa.inputValue("#sc_pin")) !== "rahasia88") bad(where, "isian formulir klien hilang saat logo dipilih / data dimuat ulang");
  await sa.click('[data-a="saveClub"]');
  await jeda(700);
  if ((await klub("garuda")).name !== asal.name) bad(where, "dojang lama tertimpa oleh dojang baru dengan ID sama");
  if (await sa.locator("#sc_id").count()) {
    await sa.fill("#sc_id", "klub-uji");
    await sa.fill("#sc_user", asal.adminUser || "garuda");
    await sa.click('[data-a="saveClub"]');
    await jeda(500);
    if (await klub("klub-uji")) bad(where, "username admin yang sudah dipakai diterima");
    await sa.fill("#sc_user", "ujiuser");
    await sa.click('[data-a="saveClub"]');
    await jeda(900);
    if (!(await klub("klub-uji"))) bad(where, "dojang baru tidak tersimpan");
    if (await sa.locator("#sc_name").count()) bad(where, "formulir tidak tertutup setelah tersimpan");
    await sa.evaluate(() => db.collection("clubs").doc("klub-uji").delete());
  }
  // paket di luar daftar tidak berubah hanya karena data lain disimpan
  await sa.evaluate(() => { cur = "sa"; draw(); });
  await sa.click('[data-a="editClub"][data-id="garuda"]').catch((e) => bad(where, e.message));
  await sa.click('[data-a="saveClub"]');
  await jeda(900);
  if ((await klub("garuda")).plan !== "Elite") bad(where, "paket klub berubah sendiri menjadi " + (await klub("garuda")).plan);
  // pembayaran: isian tetap ada saat daftar dimuat ulang, klik ganda hanya sekali memperpanjang, server lambat tidak diunduh berulang
  where = "Super Admin: pembayaran";
  let nList = 0;
  await sa.route("**/api/billing?list=1", async (r) => {
    nList++;
    try { const x = await r.fetch(); await new Promise((z) => setTimeout(z, 1200)); await r.fulfill({ response: x }); } catch (e) { /* halaman sudah ditutup */ }
  });
  await sa.evaluate(() => { billSt.at = 0; cur = "pay"; draw(); });
  await sa.waitForSelector("#bl_wa");
  await sa.fill("#bl_ra", "100000");
  await sa.fill("#bl_rn", "tunai");
  await sa.fill("#bl_an", "Budi");
  await sa.evaluate(() => document.activeElement.blur());
  await jeda(1900);
  const isi = await sa.evaluate(() => ["bl_ra", "bl_rn", "bl_an"].map((i) => document.getElementById(i).value).join("|"));
  if (isi !== "100000|tunai|Budi") bad(where, "isian hilang saat daftar tagihan dimuat ulang: " + isi);
  await sa.selectOption("#bl_rc", "garuda");
  await sa.evaluate(() => { for (let i = 0; i < 2; i++) document.querySelector('[data-bill="record"]').click(); });
  await jeda(2600);
  const habis = (await klub("garuda")).expiresAt;
  if (habis !== "2099-02-28" && habis !== "2099-03-02") bad(where, "klik ganda Catat & perpanjang: aktif sampai " + habis);
  if ((await sa.inputValue("#bl_ra")) !== "") bad(where, "isian catat pembayaran tidak dikosongkan setelah tersimpan");
  nList = 0;
  await sa.evaluate(() => { billSt.at = Date.now() - 5000; const t = Date.now; let geser = 0; Date.now = () => t() + geser; draw(); geser = 6000; draw(); draw(); });
  await jeda(1000);
  if (nList > 1) bad(where, `server lambat: daftar tagihan diunduh ${nList} kali bersamaan`);
  await sa.unrouteAll({ behavior: "ignoreErrors" });
  await sa.evaluate((x) => db.collection("clubs").doc("garuda").update(x), { plan: asal.plan, expiresAt: asal.expiresAt });
  await sa.close();
}

// ---- portal orang tua & halaman publik ----
const token = await page.evaluate(() => localStorage.getItem("dojang_atok"));
// angka yang dilihat orang tua harus sama dengan yang dilihat admin
const admNum = await page.evaluate(async () => {
  await db.collection("students").doc("adik").update({ sejak: ymd().slice(0, 7) + "-01" }); // sudah naik sabuk: progres dihitung sejak itu
  await new Promise((r) => setTimeout(r, 800));
  draw();
  return Object.fromEntries(S.map((s) => [s.id, [s.pct + "%", s.att + "%"]]));
});
for (const url of ["/?portal=dua", "/?portal=adik", "/?portal=baru", "/?portal=cuti", "/?portal=kel", "/?portal=nol", "/?portal=tanpa", "/champion?id=dua", "/jurus?coba=1", "/home", "/en", "/?club=garuda", "/?pelatih=1"]) {
  where = "halaman " + url;
  const p = await ctx.newPage();
  watch(p);
  await p.addInitScript((t) => localStorage.setItem("dojang_atok", t), token);
  await p.goto(BASE + url).catch((e) => bad(where, "gagal dibuka: " + e.message));
  await p.waitForTimeout(1800);
  const t = (await p.innerText("body").catch(() => "")) || "";
  const m = t.match(BROKEN);
  if (m) bad(where, `teks rusak "${m[0]}" ... ${t.slice(Math.max(0, m.index - 50), m.index + 50).replace(/\s+/g, " ")}`);
  for (const x of (url.startsWith("/?portal=") && admNum[url.slice(9)]) || []) if (!t.includes(x)) bad(where, `angka portal beda dengan admin: ${x} tidak ada (yang tampil: ${(t.match(/\d+%/g) || []).join(", ")})`);
  if (url.startsWith("/?portal=") && t.trim().length < 80) bad(where, "portal kosong");
  await p.close();
}

await browser.close();
stop();
const uniq = [...new Set(problems)];
if (uniq.length) {
  console.error(`\n✗ ${uniq.length} masalah:\n` + uniq.slice(0, 40).map((x) => " - " + x).join("\n"));
  process.exit(1);
}
console.log(`✓ tes asap UI lolos: ${views.length} layar x ${units.length} unit, form, bulan lain, portal & halaman publik tanpa error`);
