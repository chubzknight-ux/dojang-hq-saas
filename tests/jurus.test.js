// Tebak Jurus: API asli (functions/api/jurus.js) + bank soal dari jurus.html. Jalankan: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { HAS_SQLITE, world } = require("./_harness.js");

const html = fs.readFileSync(path.join(__dirname, "..", "jurus.html"), "utf8");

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

test("skrip halaman tidak ada salah sintaks", () => {
  new vm.Script(html.split("<script>")[1].split("</script>")[0]);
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
