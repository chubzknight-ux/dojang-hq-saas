// Perbaikan hasil analisis mendalam putaran 2: privasi anak, keamanan antar-klub, integritas data, dan hemat baca D1.
// Jalankan: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { HAS_SQLITE, world } = require("./_harness.js");
const opt = { skip: HAS_SQLITE ? false : "butuh Node 22.5+ (node:sqlite)" };

async function setup(extraEnv, wopt) {
  const w = await world(extraEnv, wopt);
  const G = await w.login("garuda", "pin-garuda-1", "1.1.1.1");
  const M = await w.login("macan", "pin-macan-2", "2.2.2.2");
  const pt = async (id, name, ip, self) => {
    const r = await w.call("POST", "/api/portal", { body: { action: "verify", id, name, self }, ip });
    return r.body && r.body.token ? { "X-Portal-Token": r.body.token } : null;
  };
  return { ...w, G, M, pt };
}
const JPG = "data:image/jpeg;base64," + "A".repeat(400);

// ===== Skala: ETag dari nomor revisi klub =====
test("/api/all: 304 selama data klub tidak berubah, 200 lagi setelah ada simpan", opt, async () => {
  const { call, G } = await setup();
  await call("PUT", "/api/docs/students/s1", { headers: G, body: { n: "Satu" } });
  const a = await call("GET", "/api/all", { headers: G });
  const tag = a.headers.get("ETag");
  assert.ok(tag, "ada ETag");
  const b = await call("GET", "/api/all", { headers: { ...G, "If-None-Match": tag } });
  assert.equal(b.status, 304);
  await call("PATCH", "/api/docs/attendance/2026-12-01?merge=ids", { headers: G, body: { ids: { s1: true } } });
  const c = await call("GET", "/api/all", { headers: { ...G, "If-None-Match": tag } });
  assert.equal(c.status, 200, "simpan absensi menaikkan revisi");
  assert.equal(c.body.data.attendance[0].ids.s1, true);
  // hapus juga menaikkan revisi
  const t2 = c.headers.get("ETag");
  await call("DELETE", "/api/docs/students/s1", { headers: G });
  assert.equal((await call("GET", "/api/all", { headers: { ...G, "If-None-Match": t2 } })).status, 200);
});

test("revisi per klub: simpan di klub lain tidak membuat klub ini mengunduh ulang", opt, async () => {
  const { call, G, M } = await setup();
  const tag = (await call("GET", "/api/all", { headers: G })).headers.get("ETag");
  await call("PUT", "/api/docs/students/m1", { headers: M, body: { n: "Macan Satu" } });
  assert.equal((await call("GET", "/api/all", { headers: { ...G, "If-None-Match": tag } })).status, 304);
});

test("portal & pelatih publik: 304 bila data klub belum berubah", opt, async () => {
  const { call, G, pt } = await setup();
  await call("PUT", "/api/docs/students/kid1", { headers: G, body: { n: "Budi Garuda", wa: "08123456789" } });
  const P = await pt("kid1", "Budi Garuda", "5.5.5.5");
  const a = await call("GET", "/api/portal?id=kid1", { headers: P });
  assert.equal(a.status, 200);
  assert.equal((await call("GET", "/api/portal?id=kid1", { headers: { ...P, "If-None-Match": a.headers.get("ETag") } })).status, 304);
  const c = await call("GET", "/api/coach?club=garuda");
  assert.equal((await call("GET", "/api/coach?club=garuda", { headers: { "If-None-Match": c.headers.get("ETag") } })).status, 304);
  // ETag orang tua berbeda dengan publik (nomor WA pelatih hanya untuk orang tua)
  const cp = await call("GET", "/api/coach?club=garuda", { headers: P });
  assert.notEqual(cp.headers.get("ETag"), c.headers.get("ETag"));
});

test("aplikasi pelatih (/api/staff): 304 bila tidak berubah; izin akun yang diubah admin langsung terlihat", opt, async () => {
  const { call, G } = await setup();
  await call("POST", "/api/staff", { headers: G, body: { action: "save", username: "pel-b", name: "Pelatih B", password: "rahasia123", perm: { absen: true } } });
  const C = { "X-Dojang-Token": (await call("POST", "/api/staff", { body: { action: "login", club: "garuda", username: "pel-b", password: "rahasia123" }, ip: "4.4.4.5" })).body.token };
  const a = await call("GET", "/api/staff", { headers: C });
  const tag = a.headers.get("ETag");
  assert.equal((await call("GET", "/api/staff", { headers: { ...C, "If-None-Match": tag } })).status, 304);
  await call("POST", "/api/staff", { headers: G, body: { action: "save", username: "pel-b", name: "Pelatih B", perm: { absen: true, nilai: true } } });
  const b = await call("GET", "/api/staff", { headers: { ...C, "If-None-Match": tag } });
  assert.equal(b.status, 200);
  assert.equal(b.body.user.perm.nilai, true);
});

test("Super Admin: jumlah murid aktif per klub dihitung benar", opt, async () => {
  const { call, G, M, login } = await setup();
  await call("PUT", "/api/docs/students/g1", { headers: G, body: { n: "A" } });
  await call("PUT", "/api/docs/students/g2", { headers: G, body: { n: "B", cuti: true } });
  await call("PUT", "/api/docs/students/m1", { headers: M, body: { n: "C" } });
  const SA = await login("superadmin", "super-test-2026-abc", "9.9.9.9");
  const r = await call("GET", "/api/all", { headers: SA });
  assert.deepEqual(r.body.counts, { garuda: 1, macan: 1 });
});

// ===== Integritas: gabung centang atomik =====
test("absensi: centang admin dan pelatih yang bersamaan tidak saling menimpa", opt, async () => {
  const { call, G } = await setup({}, { slow: true });
  for (const id of ["a", "b", "c", "d"]) await call("PUT", "/api/docs/students/" + id, { headers: G, body: { n: id.toUpperCase() + "nak", unit: "Utama" } });
  await call("POST", "/api/staff", { headers: G, body: { action: "save", username: "pel-a", name: "Pelatih A", password: "rahasia123", perm: { absen: true } } });
  const C = { "X-Dojang-Token": (await call("POST", "/api/staff", { body: { action: "login", club: "garuda", username: "pel-a", password: "rahasia123" }, ip: "4.4.4.4" })).body.token };
  const day = "/api/docs/attendance/2026-12-02?merge=ids";
  await Promise.all([
    call("PATCH", day, { headers: G, body: { ids: { a: true } } }),
    call("PATCH", day, { headers: G, body: { ids: { b: true } } }),
    call("POST", "/api/staff", { headers: C, body: { action: "write", coll: "attendance", id: "2026-12-02", data: { ids: { c: true } }, patch: true } }),
    // aplikasi pelatih versi lama (tanpa patch) juga hanya menggabungkan, tidak menghapus centang lain
    call("POST", "/api/staff", { headers: C, body: { action: "write", coll: "attendance", id: "2026-12-02", data: { ids: { d: true } } } })
  ]);
  const att = (await call("GET", "/api/all", { headers: G })).body.data.attendance.find(x => x.id === "2026-12-02");
  assert.deepEqual(att.ids, { a: true, b: true, c: true, d: true });
  assert.equal(att.clubId, "garuda");
});

test("iuran: nominal per murid diganti utuh, null menghapus, centang lain tetap", opt, async () => {
  const { call, G } = await setup();
  const u = "/api/docs/payments/2026-12?merge=ids";
  await call("PATCH", u, { headers: G, body: { month: "2026-12", ids: { a: true, b: true }, amt: { a: { Utama: 100000, Sekolah: 50000 }, b: { Utama: 1 } } } });
  await call("PATCH", u, { headers: G, body: { ids: { c: true }, amt: { a: { Utama: 90000 }, b: null } } });
  const p = (await call("GET", "/api/all", { headers: G })).body.data.payments.find(x => x.id === "2026-12");
  assert.deepEqual(p.ids, { a: true, b: true, c: true });
  assert.deepEqual(p.amt, { a: { Utama: 90000 } });
  assert.equal(p.month, "2026-12");
});

test("gabung centang: data lama tanpa awalan klub ikut terbawa, dan id klub lain tidak bisa diambil alih", opt, async () => {
  const { call, G, put, dbRow } = await setup();
  put("attendance", "2026-11-30", { clubId: "garuda", ids: { lama: true } });
  await call("PATCH", "/api/docs/attendance/2026-11-30?merge=ids", { headers: G, body: { ids: { baru: true } } });
  assert.deepEqual(dbRow("attendance", "garuda@2026-11-30").ids, { lama: true, baru: true });
  assert.equal(dbRow("attendance", "2026-11-30"), null, "salinan lama dibuang");
  put("attendance", "garuda@2026-11-29", { clubId: "macan", ids: { x: true } });   // baris rusak milik klub lain
  assert.equal((await call("PATCH", "/api/docs/attendance/2026-11-29?merge=ids", { headers: G, body: { ids: { y: true } } })).status, 403);
});

// ===== Integritas: tagihan =====
async function billWorld(wopt) {
  const w = await setup({}, wopt);
  const SA = await w.login("superadmin", "super-test-2026-abc", "9.9.9.9");
  const inv = (id, extra) => w.put("invoices", id, { clubId: "garuda", plan: "pro", planName: "Pro", months: 1, amount: 100000, total: 100000, method: "manual", status: "pending", createdAt: 1, ...extra });
  return { ...w, SA, inv };
}
test("tagihan: 'sudah transfer' setelah dikonfirmasi tidak mengembalikan status ke menunggu", opt, async () => {
  const { call, SA, inv, dbRow } = await billWorld();
  inv("INV-1");
  await call("POST", "/api/billing", { headers: SA, body: { action: "confirm", invoice: "INV-1" } });
  await call("POST", "/api/billing", { body: { action: "claim", invoice: "INV-1", note: "sudah" }, ip: "7.7.7.7" });
  assert.equal(dbRow("invoices", "INV-1").status, "paid");
  // tolak juga tidak bisa membalik tagihan lunas
  await call("POST", "/api/billing", { headers: SA, body: { action: "reject", invoice: "INV-1" } });
  assert.equal(dbRow("invoices", "INV-1").status, "paid");
});

test("tagihan: dua konfirmasi bersamaan sama-sama memperpanjang; data klub lain tidak tertimpa", opt, async () => {
  const { call, SA, inv, dbRow, sq } = await billWorld({ slow: true });
  sq.prepare("UPDATE docs SET data=json_set(data,'$.expiresAt','2030-01-15','$.logoNote','tetap') WHERE coll='clubs' AND id='garuda'").run();
  inv("INV-A"); inv("INV-B");
  await Promise.all(["INV-A", "INV-B"].map(i => call("POST", "/api/billing", { headers: SA, body: { action: "confirm", invoice: i } })));
  const c = dbRow("clubs", "garuda");
  assert.equal(c.expiresAt, "2030-03-15");
  assert.equal(c.logoNote, "tetap");
  assert.ok(c.adminPinHash, "PIN tidak hilang");
});

test("tagihan: klub yang ditangguhkan tetap ditangguhkan setelah bayar, Super Admin diberi tahu", opt, async () => {
  const { call, SA, inv, dbRow, sq } = await billWorld();
  sq.prepare("UPDATE docs SET data=json_set(data,'$.status','suspended') WHERE coll='clubs' AND id='garuda'").run();
  inv("INV-S");
  const r = await call("POST", "/api/billing", { headers: SA, body: { action: "confirm", invoice: "INV-S" } });
  assert.equal(r.body.suspended, true);
  assert.equal(dbRow("clubs", "garuda").status, "suspended");
  assert.equal(dbRow("invoices", "INV-S").status, "paid");
});

// ===== Keamanan: pencarian murid tidak lintas klub =====
test("ID murid yang hanya beda huruf besar/kecil di dua klub tidak saling membuka", opt, async () => {
  const { call, G, M, pt } = await setup();
  await call("PUT", "/api/docs/students/Alya", { headers: G, body: { n: "Alya Garuda" } });
  await call("PUT", "/api/docs/students/alya", { headers: M, body: { n: "Alya Macan", wa: "0899" } });
  const PG = await pt("Alya", "Alya Garuda", "5.1.1.1");
  assert.ok(PG);
  const r = await call("GET", "/api/portal?id=ALYA", { headers: PG });
  assert.equal(r.status, 200);
  assert.equal(r.body.student.n, "Alya Garuda", "token klub Garuda hanya membuka murid Garuda");
  const m = await call("GET", "/api/portal?id=alya", { headers: PG });
  assert.notEqual(m.status === 200 && m.body.student.n, "Alya Macan");
  // ID dengan huruf berbeda yang cocok di dua klub (tanpa token) tidak ditebak: nama harus untuk ID persisnya
  assert.equal(await pt("ALYA", "Alya Macan", "5.1.1.2"), null);
  // Champion & Jurus memakai klub dari token
  const ch = await call("GET", "/api/champion?mode=kid", { headers: PG });
  assert.deepEqual(ch.body.kids.map(k => k.n), ["Alya Garuda"]);
});

// ===== Keamanan: ulasan pelatih =====
test("ulasan pelatih: hanya orang tua murid klub itu (token portal), nilai wajib lengkap", opt, async () => {
  const { call, G, M, pt } = await setup();
  await call("PUT", "/api/docs/students/kg", { headers: G, body: { n: "Gilang Garuda" } });
  await call("PUT", "/api/docs/students/km", { headers: M, body: { n: "Maya Macan" } });
  const PG = await pt("kg", "Gilang Garuda", "6.1.1.1"), PM = await pt("km", "Maya Macan", "6.1.1.2");
  const body = { action: "save_eval", clubId: "garuda", data: { type: "coach_eval", targetCoachId: "budi", targetCoachName: "Budi", ratings: { m: 5, t: 4, k: 5, d: 5, w: 3 }, comment: "bagus" } };
  assert.equal((await call("POST", "/api/coach", { body })).status, 401, "tanpa token ditolak");
  assert.equal((await call("POST", "/api/coach", { body, headers: PM })).status, 401, "token klub lain ditolak");
  const ok = await call("POST", "/api/coach", { body, headers: PG });
  assert.equal(ok.status, 200);
  // kirim ulang di hari yang sama memperbarui ulasan keluarga ini (tidak menambah)
  const again = await call("POST", "/api/coach", { body: { ...body, data: { ...body.data, comment: "bagus sekali" } }, headers: PG });
  assert.equal(again.body.id, ok.body.id);
  // beberapa token dipisah koma: yang cocok dengan klub dipakai
  const multi = { ...body, data: { ...body.data, comment: "bagus sekali" } };
  assert.equal((await call("POST", "/api/coach", { body: multi, headers: { "X-Portal-Token": PM["X-Portal-Token"] + "," + PG["X-Portal-Token"] } })).status, 200);
  const bad = { ...body, data: { ...body.data, ratings: { m: 5 } } };
  assert.equal((await call("POST", "/api/coach", { body: bad, headers: PG })).status, 400);
  const pub = await call("GET", "/api/coach?club=garuda");
  assert.equal(pub.body.evaluations.length, 1);
  assert.equal(pub.body.evaluations[0].comment, "bagus sekali");
  assert.deepEqual(pub.body.students, [], "halaman publik tidak memuat murid");
});

test("pelatih publik tanpa login: lembar penilaian murid tidak ikut terkirim", opt, async () => {
  const { call, G } = await setup();
  await call("PUT", "/api/docs/evaluations/2026-12-01__budi", { headers: G, body: { date: "2026-12-01", coach: "Budi", ev: { kg: { poomsae: 4, n: "rahasia" } } } });
  const pub = await call("GET", "/api/coach?club=garuda");
  assert.doesNotMatch(pub.text, /rahasia/);
});

test("pendaftaran pelatih dibatasi per klub, bukan hanya per jaringan", opt, async () => {
  const { call } = await setup();
  let last;
  for (let i = 0; i < 11; i++) last = await call("POST", "/api/staff", { body: { action: "register", club: "garuda", username: "daftar" + i, name: "Orang " + i, password: "rahasia123" }, ip: "8.8." + i + ".1" });
  assert.equal(last.status, 429);
});

// ===== Privasi: foto Champion =====
test("Champion: foto hanya disimpan dengan izin foto orang tua, dan hilang bila izin dicabut", opt, async () => {
  const { call, G, pt, dbRow } = await setup();
  await call("PUT", "/api/docs/students/izin", { headers: G, body: { n: "Ika Izin", foto: true } });
  await call("PUT", "/api/docs/students/tanpa", { headers: G, body: { n: "Tono Tanpa" } });
  const send = async (sid, name, uid) => {
    const P = await pt(sid, name, "7.1.1." + uid.length, true);
    const k = await call("GET", "/api/champion?mode=kid", { headers: P });
    const r = await call("POST", "/api/champion", { headers: P, body: { action: "result", sid, uid, ex: "plank", exName: "Plank", hasil: "30 dtk", skor: 80, bintang: 2, foto: JPG } });
    return { kid: k.body.kids[0], r };
  };
  const a = await send("izin", "Ika Izin", "abcdef1");
  const b = await send("tanpa", "Tono Tanpa", "abcdef22");
  assert.equal(a.kid.foto, true);
  assert.equal(b.kid.foto, false);
  assert.equal(a.r.status, 200);
  assert.equal(b.r.status, 200, "hasil tetap tercatat");
  const day = a.r.body.date;
  assert.ok(dbRow("champion_foto", `garuda__${day}__izin__abcdef1`));
  assert.equal(dbRow("champion_foto", `garuda__${day}__tanpa__abcdef22`), null, "tanpa izin: foto tidak disimpan");
  assert.equal(dbRow("champion", `garuda__${day}__tanpa__abcdef22`).foto, false);
  // izin dicabut: foto tidak ditampilkan lagi dan dihapus
  const fid = `garuda__${day}__izin__abcdef1`;
  assert.equal((await call("GET", "/api/champion?mode=foto&id=" + fid, { headers: G })).body.foto, JPG);
  await call("PATCH", "/api/docs/students/izin", { headers: G, body: { foto: false } });
  const v = await call("GET", "/api/champion?mode=foto&id=" + fid, { headers: G });
  assert.equal(v.body.foto, "");
  assert.equal(v.body.noConsent, true);
  assert.equal(dbRow("champion_foto", fid), null);
});

test("Champion: foto lebih dari 60 hari dihapus pasti (sekali sehari), bukan acak", opt, async () => {
  const { call, G, pt, put, dbRow } = await setup();
  put("champion_foto", "garuda__2020-01-01__x__lama", { clubId: "garuda", sid: "x", date: "2020-01-01", foto: JPG });
  put("champion_foto", "macan__2020-01-01__y__lama", { clubId: "macan", sid: "y", date: "2020-01-01", foto: JPG });
  await call("PUT", "/api/docs/students/kc", { headers: G, body: { n: "Kiki Champion" } });
  const P = await pt("kc", "Kiki Champion", "7.2.2.2", true);
  await call("POST", "/api/champion", { headers: P, body: { action: "result", sid: "kc", uid: "zzzzzz1", ex: "plank", skor: 50 } });
  assert.equal(dbRow("champion_foto", "garuda__2020-01-01__x__lama"), null);
  assert.equal(dbRow("champion_foto", "macan__2020-01-01__y__lama"), null, "semua klub ikut dibersihkan");
});

// ===== Privasi: samaran nama anak untuk AI di luar Cloudflare =====
const mask = () => import(pathToFileURL(path.join(__dirname, "..", "functions", "api", "_mask.js")).href);
test("samaran nama: data & pertanyaan disamarkan, jawaban dikembalikan ke nama asli", async () => {
  const { makeMask } = await mask();
  const m = makeMask(["Budi Santoso", "Putri Ayu Lestari", "Alya Putri", "Rafi Budiman"], ["Budi Hartono"]);
  const ctx = "- Budi Santoso · sabuk Putih\n- Putri Ayu Lestari · catatan: kakak Rafi\n- Alya Putri\nPelatih: Budi Hartono";
  const d = m.data(ctx);
  assert.doesNotMatch(d, /Santoso|Lestari|Alya|Rafi/);
  assert.match(d, /Budi Hartono/, "nama pelatih tidak ikut disamarkan");
  assert.match(d, /sabuk Putih/, "kata biasa tidak ikut disamarkan");
  const q = m.question("bagaimana alya dan lestari? budi santoso hadir?");
  assert.doesNotMatch(q, /alya|lestari|santoso/i);
  assert.equal(m.unmask(q), "bagaimana Alya Putri dan Putri Ayu Lestari? Budi Santoso hadir?");
  // "Putri" dimiliki dua anak: tidak ditebak salah satunya
  assert.equal(m.question("putri"), "putri");
});

test("chatbot dengan layanan AI luar: nama anak tidak terkirim, jawaban tetap menyebut nama asli", opt, async () => {
  let sent = "";
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (!String(url).includes("anthropic")) return realFetch(url, init);
    sent = String(init.body);
    const ids = [...sent.matchAll(/Murid\d{3}/g)].map(x => x[0]);
    return new Response(JSON.stringify({ content: [{ type: "text", text: "Yang perlu perhatian: " + (ids[0] || "-") }], stop_reason: "end_turn" }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const { call, G } = await setup({ CHAT_PROVIDER: "claude", ANTHROPIC_API_KEY: "sk-test" });
    await call("PUT", "/api/docs/students/zz", { headers: G, body: { n: "Zahra Kirana", unit: "Utama", note: "Zahra rajin" } });
    const r = await call("POST", "/api/chat", { headers: G, body: { messages: [{ role: "user", content: "ceritakan perkembangan zahra minggu ini secara singkat" }] } });
    assert.equal(r.status, 200);
    assert.ok(sent, "AI dipanggil");
    assert.doesNotMatch(sent, /Zahra|Kirana/i, "nama anak tidak terkirim ke AI");
    assert.match(r.body.reply, /Zahra Kirana/, "jawaban menyebut nama asli");
  } finally { globalThis.fetch = realFetch; }
});
