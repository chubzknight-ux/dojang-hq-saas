// Pesilat tiruan 3D: memperagakan urutan WT_FORMS menurut pedoman, supaya pencocokan dan penilaian bisa diuji tanpa video.
// err: {nomor gerakan: {jenis: nilai}} menyisipkan kesalahan yang jawabannya diketahui.
const THIGH = 0.4, SHANK = 0.42, FOOT = 0.31 * 0.82, TOR = 0.5, UP = 0.28, FORE = 0.25;
const rad = (d) => (d * Math.PI) / 180;
const vec = (deg) => [Math.sin(rad(deg)), 0, -Math.cos(rad(deg))]; // arah hadap -> vektor dunia MediaPipe
const add = (a, ...b) => b.reduce((s, [v, k]) => [s[0] + v[0] * k, s[1] + v[1] * k, s[2] + v[2] * k], a);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(...a);
const DOWN = [0, 1, 0];
function rng(seed) { let s = seed >>> 0 || 1; const u = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); return () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u()); }
// sendi tengah (lutut/siku) dari dua ujung, menekuk ke arah pole
function joint(a, b, l1, l2, pole) {
  let d = sub(b, a), D = Math.min(len(d), l1 + l2 - 1e-4); const n = d.map((x) => x / (len(d) || 1));
  const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const dot = pole.reduce((s, q, i) => s + q * n[i], 0); let p = pole.map((q, i) => q - dot * n[i]); const m = len(p) || 1;
  return add(a, [n, x], [p, h / m]);
}
const HIP = { s: [2, 0.5, 0.774], k: [3.2, 0.62, 0.65], d: [2, 0.27, 0.68], b: [1, 0.06, 0.69], j: [2.35, 0.5, 0.68], x: [0.5, 0.6, 0.74], m: [0.35, 0.5, 0.815], n: [1.25, 0.5, 0.8], w: [1.2, 0.5, 0.8], z: [3.2, 0.5, 0.66] };
const TURN = { d: 45, b: 25, j: 90, z: 90 };
function pose(m, HN, off, e = {}) {
  let [D, w, h] = HIP[m.st || "s"]; if (e.D) D = e.D; if (e.w !== undefined) w = e.w; if (e.h) h = e.h;
  const dir = m.d + off, right = m.ff === "R", lateral = m.st === "m" || m.st === "n" || m.st === "w";
  const fw = lateral ? vec(dir + 90) : vec(dir), lead = lateral ? "L" : right ? "R" : "L";
  const face = dir + (lateral ? 0 : (right ? 1 : -1) * (TURN[m.st] || 0)), f = vec(face), l = vec(face + 90);
  const front = add([0, h, 0], [fw, D * FOOT * (1 - w)]), rear = add([0, h, 0], [fw, -D * FOOT * w]);
  const W = Array.from({ length: 33 }, () => [0, 0, 0]), sh = add([0, 0, 0], [DOWN, -TOR], [f, TOR * Math.tan(rad(e.lean || 0))]);
  W[23] = add([0, 0, 0], [l, 0.09]); W[24] = add([0, 0, 0], [l, -0.09]); W[11] = add(sh, [l, 0.17]); W[12] = add(sh, [l, -0.17]); W[0] = add(sh, [DOWN, -0.2], [f, 0.1]);
  const aL = lead === "L" ? front : rear, aR = lead === "L" ? rear : front;
  [[23, 25, 27, 29, 31, aL, lead === "L"], [24, 26, 28, 30, 32, aR, lead === "R"]].forEach(([H, K, A, E, T, a, fr]) => {
    const toe = lateral || m.st === "j" ? f : fr ? fw : m.st === "d" ? f : vec(dir + (right ? 30 : -30));
    W[A] = a; W[K] = joint(W[H], a, THIGH, SHANK, toe); W[E] = add(a, [toe, -0.05], [DOWN, 0.04]); W[T] = add(a, [toe, 0.16], [DOWN, 0.05]);
  });
  const T = HN[m.hc] || HN.J;
  const arm = (s, spec) => {
    const S = W[s === "L" ? 11 : 12], out = s === "L" ? 1 : -1; let p;
    if (!spec) p = add(W[s === "L" ? 23 : 24], [DOWN, -0.13], [l, 0.09 * out]);
    else {
      const F = (Math.max(-1.1, spec.f[0]) + Math.min(1.35, spec.f[1])) / 2 + (spec.df || 0), ang = rad((spec.e[0] + spec.e[1]) / 2), r = Math.sqrt(UP * UP + FORE * FORE - 2 * UP * FORE * Math.cos(ang));
      const dy = Math.max(-r * 0.98, Math.min(r * 0.98, F * TOR)); p = add(S, [DOWN, dy], [f, Math.sqrt(Math.max(0, r * r - dy * dy))]);
    }
    W[s === "L" ? 15 : 16] = p; W[s === "L" ? 13 : 14] = joint(S, p, UP, FORE, add([0, 0.6, 0], [l, out * 0.5]));
  };
  const s = m.hs || "R", o = s === "L" ? "R" : "L";
  arm(s, { ...T, df: e.df }); arm(o, T.hip ? (e.hip ? { f: [0.2, 0.5], e: [90, 120] } : null) : { ...T });
  return W;
}
function kickPose(base, k, face, off, height) {
  const W = base.map((q) => [...q]), [H, K, A, E, T] = k.leg === "L" ? [23, 25, 27, 29, 31] : [24, 26, 28, 30, 32], f = vec(face + off);
  if (k.k === "u") { W[K] = add(W[H], [f, 0.36], [DOWN, -(height === undefined ? 0.1 : height) * TOR]); W[A] = add(W[K], [DOWN, 0.4], [f, -0.08]); }
  else { const y = (height === undefined ? 0.7 : height) * TOR, r = 0.8; W[A] = add(W[H], [DOWN, -y], [f, Math.sqrt(r * r - y * y)]); W[K] = joint(W[H], W[A], THIGH, SHANK, [0, -1, 0]); }
  W[E] = add(W[A], [f, -0.04]); W[T] = add(W[A], [DOWN, -0.14]);
  return W;
}
const JOON = { st: "n", ff: null, d: 0, hc: "OA", hs: "L" };
function perform(G, jurus, { off = 0, err = {}, seed = 1, noise = 0.012, fps = 8, hold = 0.55, skip = [] } = {}) {
  const moves = G.wtParse(jurus), key = [], truth = []; let t = 0;
  const put = (w, d) => { key.push([t, w]); t += d; key.push([t, w]); };
  put(pose(JOON, G.WT_HN, off), 1); let last = key[0][1];
  moves.forEach((m) => {
    if (skip.includes(m.no)) return;
    const e = err[m.no] || {}; const rec = { no: m.no, k: [] };
    m.ks.forEach((k) => { t += 0.22; rec.k.push(t + 0.05); put(kickPose(last, k, m.d, off, e.kick), 0.1); t += 0.1; });
    if (m.st) { t += m.ks.length ? 0.2 : 0.38; last = pose(m, G.WT_HN, off, e); rec.t0 = t; put(last, e.long || hold); rec.t1 = t; }
    truth.push(rec);
  });
  t += 0.6; put(pose(JOON, G.WT_HN, off), 1);
  const g = rng(seed), fr = [];
  for (let x = 0, i = 0; x < t; x += 1 / fps) {
    while (i + 1 < key.length && key[i + 1][0] < x) i++;
    const [a, A] = key[i], [b, B] = key[Math.min(i + 1, key.length - 1)], u = b > a ? (x - a) / (b - a) : 0;
    const w = A.map((p, k) => [0, 1, 2].map((c) => p[c] + (B[k][c] - p[c]) * u + g() * noise * (c === 2 ? 2 : 1)).concat(0.95));
    fr.push({ t: x, w, p: w.map((q) => ({ x: 320 + q[0] * 250, y: 300 + q[1] * 250, v: 0.95 })) }); // gambar datar 250 px/meter
  }
  return { fr, dur: t, truth };
}
module.exports = { perform };
