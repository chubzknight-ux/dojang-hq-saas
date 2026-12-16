// Tebak Jurus: API asli (functions/api/jurus.js) + bank soal dari jurus.html. Jalankan: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { HAS_SQLITE, world } = require("./_harness.js");

const html = fs.readFileSync(path.join(__dirname, "..", "js", "jurus-app.js"), "utf8");

test("bank soal: tiap geup menghasilkan 15 soal tanpa istilah dobel, jawaban selalu ada di pilihan", () => {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(html.match(/\/\* ==JURUS-START==[\s\S]*?==JURUS-END== \*\//)[0] + "\nthis.G={pick,question,D};", ctx);
  const { pick, question, D } = ctx.G;
  for (let g = 1; g <= 10; g++) for (let r = 0; r < 50; r++) {
    const deck = pick(g, {});
    assert.equal(deck.length, 15);
    assert.equal(new Set(deck.map(d => d[2])).size, 15);
    assert.ok(deck.every(d => d[0] >= g));
    deck.forEach((d, i) => {
      const q = question(d, i % 4);
      assert.ok(q.options.includes(q.right));
      assert.equal(new Set(q.options).size, q.options.length);
    });
  }
  assert.equal(new Set(D.map(d => d[2])).size, D.length);
});

test("bahasa Inggris: arti lengkap dan soal tidak memakai teks Indonesia", () => {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(html.match(/\/\* ==JURUS-START==[\s\S]*?==JURUS-END== \*\//)[0] + "\nLANG='en';this.G={question,D};", ctx);
  const { question, D } = ctx.G;
  assert.ok(D.every(d => d.length === 5 && d[4]));
  D.forEach(d => [0, 1, 2, 3].forEach(type => {
    const q = question(d, type);
    assert.ok(q.options.includes(q.right));
    assert.equal(new Set(q.options).size, q.options.length);
    assert.doesNotMatch(q.text.join(" "), /Apa arti|Istilah|Benar atau|kelompok/);
  }));
});

test("skrip halaman tidak ada salah sintaks", () => {
  new vm.Script(html);
});

test("API: simpan skor, peringkat, log, dan isolasi antar klub", { skip: !HAS_SQLITE }, async () => {
  const w = await world();
  w.put("students", "g1", { clubId: "garuda", n: "Budi Santoso", bi: 1, unit: "A" });
  w.put("students", "g2", { clubId: "garuda", n: "Citra", bi: 0, unit: "B" });
  w.put("students", "m1", { clubId: "macan", n: "Dodi Lain", bi: 1 });
  const kid = async (id, name) => {
    const r = await w.call("POST", "/api/portal", { body: { action: "verify", id, name, self: true } });
    return { "X-Portal-Token": r.body.token };
  };
  const budi = await kid("g1", "Budi Santoso"), dodi = await kid("m1", "Dodi Lain");
  const send = (h, body) => w.call("POST", "/api/jurus", { headers: h, body });

  assert.equal((await w.call("GET", "/api/jurus?mode=kid")).status, 401);
  assert.equal((await w.call("GET", "/api/jurus?mode=staff")).status >= 400, true);
  const me = await w.call("GET", "/api/jurus?mode=kid", { headers: budi });
  assert.equal(me.body.kids[0].geup, 9);

  assert.equal((await send(budi, { sid: "g1", geup: 9, skor: 80, uid: "ronde001" })).status, 200);
  await send(budi, { sid: "g1", geup: 9, skor: 80, uid: "ronde001" });   // kiriman ulang
  await send(budi, { sid: "g1", geup: 9, skor: 120, uid: "ronde002" });
  await send(dodi, { sid: "m1", geup: 9, skor: 150, uid: "ronde003" });
  assert.equal((await send(budi, { sid: "m1", geup: 9, skor: 10, uid: "ronde004" })).status, 403);
  for (const bad of [{ skor: 155 }, { skor: 15 }, { skor: "80" }, { geup: 11 }, { uid: "x" }])
    assert.equal((await send(budi, { sid: "g1", geup: 9, skor: 80, uid: "ronde005", ...bad })).status, 400);

  const top = await w.call("GET", "/api/jurus?mode=top&geup=9", { headers: budi });
  assert.deepEqual(top.body.top, [{ n: "Budi S.", skor: 120 }]);

  const admin = await w.login("garuda", "pin-garuda-1");
  const log = await w.call("GET", "/api/jurus?mode=staff", { headers: admin });
  assert.equal(log.body.log.length, 2);
  assert.ok(log.body.log.every(x => x.sid === "g1"));
  assert.deepEqual(log.body.belum.map(x => x.n), ["Citra"]);

  // koleksi jurus tidak boleh ditulis lewat API umum
  const put = await w.call("PUT", "/api/docs/jurus/palsu", { headers: admin, body: { data: { skor: 150 } } });
  assert.ok(put.status >= 400);
});

test("API: peringkat seri diurutkan siapa yang LEBIH DULU mencapai skor itu; log memakai nama terbaru; cakupan pelatih", { skip: !HAS_SQLITE }, async () => {
  const w = await world();
  w.put("students", "a1", { clubId: "garuda", n: "Ani Lama", bi: 0, unit: "A" });
  w.put("students", "b1", { clubId: "garuda", n: "Beni Wijaya", bi: 0, unit: "B" });
  const kid = async (id, name) => ({ "X-Portal-Token": (await w.call("POST", "/api/portal", { body: { action: "verify", id, name, self: true } })).body.token });
  const ani = await kid("a1", "Ani Lama"), beni = await kid("b1", "Beni Wijaya");
  const send = (h, sid, skor, uid) => w.call("POST", "/api/jurus", { headers: h, body: { sid, geup: 10, skor, uid } });
  const orig = Date.now;
  let t = 1_800_000_000_000;
  Date.now = () => t;
  try {
    await send(ani, "a1", 50, "ani00001"); t += 60e3;    // Ani main duluan, tapi skornya rendah
    await send(beni, "b1", 150, "beni0001"); t += 60e3;  // Beni duluan mencapai 150
    await send(ani, "a1", 150, "ani00002");
  } finally { Date.now = orig; }
  const top = await w.call("GET", "/api/jurus?mode=top&geup=10", { headers: ani });
  assert.deepEqual(top.body.top.map(x => x.n), ["Beni W.", "Ani L."]);

  // nama murid diganti admin: log pelatih ikut nama terbaru
  w.put("students", "a1", { clubId: "garuda", n: "Ani Baru", bi: 0, unit: "A" });
  const G = await w.login("garuda", "pin-garuda-1");
  const log = await w.call("GET", "/api/jurus?mode=staff", { headers: G });
  assert.ok(log.body.log.filter(x => x.sid === "a1").every(x => x.n === "Ani Baru"));

  // pelatih unit B hanya melihat murid unit B
  await w.call("POST", "/api/staff", { headers: G, body: { action: "save", username: "budi", name: "Budi", password: "rahasia123", units: ["B"] } });
  const lg = await w.call("POST", "/api/staff", { body: { action: "login", club: "garuda", username: "budi", password: "rahasia123" } });
  const cl = await w.call("GET", "/api/jurus?mode=staff", { headers: { "X-Dojang-Token": lg.body.token } });
  assert.equal(cl.status, 200);
  assert.deepEqual([...new Set(cl.body.log.map(x => x.sid))], ["b1"]);

  // Super Admin yang sedang membuka klub garuda
  const S = await w.login("superadmin", "super-test-2026-abc");
  const sa = await w.call("GET", "/api/jurus?mode=staff", { headers: { ...S, "X-Target-Club": "garuda" } });
  assert.equal(sa.status, 200);
  assert.equal(sa.body.log.length, 3);
});

test("cocok nama link kelas: nama lengkap didahulukan, satu kata hanya bila unik", async () => {
  const { findByName } = await import("../functions/api/jurus.js");
  const S = [{ id: "a", n: "Budi Santoso" }, { id: "b", n: "Budi" }, { id: "c", n: "Citra Ayu" }, { id: "d", n: "Ayu Lestari" }, { id: "e", n: "Muhammad Rizki" }];
  assert.equal(findByName(S, "budi").kid.id, "b");              // nama lengkap "Budi" persis
  assert.equal(findByName(S, " BUDI  santoso! ").kid.id, "a");
  assert.equal(findByName(S, "Citra").kid.id, "c");              // satu kata, hanya satu murid
  assert.ok(findByName(S, "Ayu").many);                          // dimiliki dua murid
  assert.ok(findByName(S, "Muhammad").none);                     // kata umum tidak cukup
  assert.equal(findByName(S, "rizki").kid.id, "e");
  assert.ok(findByName(S, "").none);
  assert.ok(findByName(S, "Zaki").none);
});

test("API link kelas: anak masuk dengan nama, skor tercatat atas namanya, token hanya untuk Tebak Jurus", { skip: !HAS_SQLITE }, async () => {
  const w = await world();
  w.put("students", "g1", { clubId: "garuda", n: "Budi Santoso", bi: 1, unit: "A" });
  w.put("students", "g2", { clubId: "garuda", n: "Citra Ayu", bi: 3, unit: "B" });
  w.put("students", "g3", { clubId: "garuda", n: "Ayu Lestari", bi: 0 });
  w.put("students", "g4", { clubId: "garuda", n: "Dedi Keluar", bi: 0, cuti: true, keluar: "2026-01-01" });
  w.put("students", "m1", { clubId: "macan", n: "Eka Macan", bi: 0 });
  const masuk = (club, name) => w.call("POST", "/api/jurus", { body: { action: "masuk", club, name } });

  const info = await w.call("GET", "/api/jurus?mode=klub&club=garuda");
  assert.equal(info.status, 200);
  assert.ok(info.body.club && !info.body.kids && !info.body.students);
  assert.equal((await w.call("GET", "/api/jurus?mode=klub&club=tidak-ada")).status, 404);

  const budi = await masuk("garuda", "budi");                    // satu kata unik
  assert.equal(budi.status, 200);
  assert.deepEqual(budi.body.kid, { id: "g1", n: "Budi Santoso", unit: "A", geup: 9 });
  assert.equal((await masuk("garuda", "Ayu")).status, 409);      // dua murid
  assert.equal((await masuk("garuda", "Citra Ayu")).body.kid.id, "g2");
  assert.equal((await masuk("garuda", "Dedi Keluar")).status, 404);   // sudah berhenti
  assert.equal((await masuk("garuda", "Eka Macan")).status, 404);     // murid klub lain
  assert.equal((await masuk("tidak-ada", "Budi")).status, 404);

  const H = { "X-Jurus-Token": budi.body.token };
  const me = await w.call("GET", "/api/jurus?mode=kid", { headers: H });
  assert.equal(me.status, 200);
  assert.deepEqual(me.body.kids.map(k => k.id), ["g1"]);
  assert.equal((await w.call("POST", "/api/jurus", { headers: H, body: { sid: "g1", geup: 9, skor: 130, uid: "link0001" } })).status, 200);
  assert.equal((await w.call("POST", "/api/jurus", { headers: H, body: { sid: "g2", geup: 7, skor: 10, uid: "link0002" } })).status, 403);
  const top = await w.call("GET", "/api/jurus?mode=top&geup=9", { headers: H });
  assert.deepEqual(top.body.top, [{ n: "Budi S.", skor: 130 }]);

  // tidak membuka Portal Orang Tua / Champion, dan token palsu ditolak
  for (const p of ["/api/portal", "/api/champion?mode=kid"]) {
    const r = await w.call("GET", p, { headers: { "X-Portal-Token": budi.body.token } });
    assert.ok(r.status >= 400, p);
  }
  assert.equal((await w.call("GET", "/api/jurus?mode=kid", { headers: { "X-Jurus-Token": budi.body.token + "x" } })).status, 401);

  // pelatih melihat skor atas nama murid
  const admin = await w.login("garuda", "pin-garuda-1");
  const log = await w.call("GET", "/api/jurus?mode=staff", { headers: admin });
  assert.deepEqual(log.body.log.map(x => [x.sid, x.skor]), [["g1", 130]]);

  // murid berhenti setelah masuk: token tidak berlaku lagi
  w.put("students", "g1", { clubId: "garuda", n: "Budi Santoso", bi: 1, unit: "A", cuti: true, keluar: "2026-12-01" });
  assert.equal((await w.call("GET", "/api/jurus?mode=kid", { headers: H })).status, 401);
});
