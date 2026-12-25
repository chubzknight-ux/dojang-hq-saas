// Penilaian poomsae per gerakan (js/poomsae-wt.js) diuji dengan pesilat tiruan 3D yang jawabannya diketahui.
// Jalankan: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const src = require("./_src.js").appSource();
const { perform } = require("./_poomsae-synth.js");
const block = src.match(/\/\/ ==WT-MOVES-START==[\s\S]*?\/\/ ==WT-MOVES-END==/);
assert.ok(block, "blok WT-MOVES tidak ditemukan di js/");
const ctx = {};
vm.createContext(ctx);
vm.runInContext(block[0] + "\nthis.G={WT_FORMS,WT_HN,WT_ST,wtParse,wtPrep,wtAlign,wtJudge,wtOther,wtTrust};", ctx);
const G = ctx.G, ALL = Object.keys(G.WT_FORMS);
const run = (jurus, o = {}, mode = "UKT", pick = jurus) => {
  const p = perform(G, jurus, { seed: 9, ...o }), P = G.wtPrep(p.fr), al = G.wtAlign(pick, P);
  return { p, P, al, r: G.wtJudge(al, P, mode) };
};
const list = (r) => r.ded.map((d) => d.no + ":" + d.g + ":" + d.k);

test("tabel jurus: nomor urut lengkap, kode dikenal, jumlah gerakan sesuai", () => {
  const n = [18, 18, 20, 20, 20, 19, 25, 27];
  ALL.forEach((j, k) => {
    const m = G.wtParse(j);
    assert.equal(m.length, n[k], j);
    m.forEach((x, i) => {
      assert.equal(x.no, i + 1, j);
      assert.ok(x.d !== undefined, j + " arah #" + x.no);
      if (x.hc) assert.ok(G.WT_HN[x.hc], j + " tangan " + x.hc);
      assert.ok(x.st || x.ks.length);
    });
  });
});
test("tendangan Kihap resmi ada di nomor gerakan yang benar", () => {
  const kick = (j, no) => G.wtParse(j)[no - 1].ks.map((k) => k.k + k.leg).join();
  assert.equal(kick("Taegeuk 6 Jang", 12), "oL");
  assert.equal(kick("Taegeuk 8 Jang", 3), "tL");
  assert.equal(kick("Taegeuk 8 Jang", 19), "tR");
});
test("peragaan benar, 4 arah kamera: semua gerakan ketemu di waktunya, maks. 1 potongan keliru", () => {
  for (const j of ALL)
    for (const off of [0, 90, 200, 315]) {
      const { p, r } = run(j, { off });
      assert.ok(G.wtTrust(r), j);
      r.rows.forEach((o, i) => {
        const t = p.truth[i];
        if (t.t0) assert.ok(o.te >= t.t0 - 0.25 && o.te <= t.t1 + 0.25, `${j} #${o.no} arah ${off}: ${o.te} bukan ${t.t0}-${t.t1}`);
      });
      assert.ok(r.ded.length <= 1, j + " " + off + " " + list(r));
    }
});
test("kesalahan yang disisipkan ditemukan di gerakan yang tepat", () => {
  const cek = (j, err, want) => assert.ok(list(run(j, { err }).r).includes(want), j + " " + JSON.stringify(err) + " → " + list(run(j, { err }).r));
  cek("Taegeuk 1 Jang", { 17: { D: 2, h: 0.774 } }, "17:stance:kf");
  cek("Taegeuk 1 Jang", { 2: { hip: 1 } }, "2:hand:hip");
  cek("Taegeuk 1 Jang", { 13: { df: 0.6 } }, "13:hand:low");
  cek("Taegeuk 1 Jang", { 14: { kick: -0.4 } }, "14:kick:kick");
  cek("Taegeuk 4 Jang", { 19: { lean: 35 } }, "19:stance:lean");
  cek("Taegeuk 7 Jang", { 1: { w: 0.55 } }, "1:stance:wf");
  cek("Taegeuk 7 Jang", { 15: { kick: -0.28 } }, "15:kick:kick");
});
test("gerakan yang terlewat tidak menggeser gerakan lain dan tidak dipotong otomatis", () => {
  const { r } = run("Taegeuk 8 Jang", { skip: [13] });
  assert.equal(r.rows[12].read, false);
  assert.ok(r.read >= 25);
  assert.ok(!r.ded.some((d) => d.no === 13));
});
test("beban tidak dinilai dari depan, dan butuh 3D serta gambar yang sepakat", () => {
  const err = { 1: { w: 0.55 } };
  assert.ok(!list(run("Taegeuk 7 Jang", { err, off: 90 }).r).some((x) => /^1:stance:wf/.test(x)), "arah kamera: tidak boleh dipotong");
  const p = perform(G, "Taegeuk 7 Jang", { seed: 9 });
  p.fr.forEach((f) => f.w.forEach((q) => (q[2] *= 0.4))); // kedalaman 3D rusak, gambar tetap benar
  const P = G.wtPrep(p.fr), al = G.wtAlign("Taegeuk 7 Jang", P), r = G.wtJudge(al, P, "UKT");
  assert.ok(!r.ded.some((d) => d.k === "wf"), list(r).join());
});
test("tendangan yang tidak terbaca ditandai untuk dicek pelatih, bukan dipotong", () => {
  const { r } = run("Taegeuk 7 Jang", { err: { 15: { kick: -0.7 } } });
  assert.ok(r.rows[14].missKick);
  assert.ok(!r.ded.some((d) => d.no === 15 && d.g === "kick"));
});
test("salah pilih jurus: jurus yang benar disarankan", () => {
  for (let k = 0; k < ALL.length; k++) {
    const a = ALL[k], b = ALL[(k + 1) % ALL.length];
    const { P, al } = run(a, {}, "UKT", b);
    assert.equal((G.wtOther(P, al) || {}).jurus, a, a + " dinilai sebagai " + b);
  }
});
test("angka resmi WT pada batas: batas aplikasi memuat angka pedoman, kejuaraan tidak lebih longgar dari UKT", () => {
  for (const [st, k, lo, hi] of [["s", "len", 3, 3], ["k", "len", 4, 4.5], ["d", "len", 3, 3], ["j", "len", 2, 2], ["s", "wf", 50, 50], ["k", "wf", 70, 70], ["d", "wf", 30, 30], ["b", "wf", 10, 10]])
    for (const c of ["u", "s"]) assert.ok(G.WT_ST[st][k][c][0] <= lo && G.WT_ST[st][k][c][1] >= hi, st + k + c);
  Object.values(G.WT_ST).forEach((s) => Object.values(s).forEach((x) => assert.ok(x.s[0] >= x.u[0] && x.s[1] <= x.u[1])));
});
