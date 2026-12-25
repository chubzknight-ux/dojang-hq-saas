// Dojang HQ — Penilaian poomsae per gerakan (Taegeuk 1–8) dari kerangka 3D MediaPipe.
// Dimuat sebelum app-video.js (lihat loadVideo di app-admin.js).
// ==WT-MOVES-START== (diuji oleh tests/poomsae-wt.test.js: blok ini tidak boleh memakai variabel dari luar)
// Cara kerja: 1) urutan resmi tiap jurus ada di WT_FORMS; 2) wtAlign() mencocokkan urutan itu ke waktu di video;
// 3) wtJudge() mengukur tiap kuda-kuda, tangan, dan tendangan lalu membandingkan dengan pedoman.
// Sumber angka panjang (telapak kaki) dan beban: WT Poomsae Scoring Guidelines (lampiran Poomsae Competition Rules, 19 Maret 2014).
// Nomor gerakan sama dengan PM_KIHAP (bagan British Taekwondo 2025) sehingga nomor Kihap tetap cocok.
//
// Format satu gerakan: "nomor arah kuda-kuda+kakiDepan tangan+sisi [tendangan+kaki ...]"
//   arah: F depan (arah hadap saat joonbi), L kiri, R kanan, B belakang, dilihat dari pesilat saat joonbi
//   kuda-kuda: s ap seogi, k ap kubi, d dwit kubi, b beom seogi, j juchum seogi, x kkoa seogi, m moa, n naranhi, w wen/oreun seogi
//   tendangan: a ap chagi, y yeop chagi, o dollyo chagi, p pyojeok chagi, u mureup chigi, t dubal dangsang ap chagi
//   Dua teknik tangan dalam satu gerakan: yang dinilai posisi akhirnya (teknik terakhir).
const WT_FORMS = {
  "Taegeuk 1 Jang":
    "1 L sL A.L|2 L sR J.R|3 R sR A.R|4 R sL J.L|5 F kL A.L|6 F kL J.R|7 R sR M.L|8 R sL J.R|9 L sL M.R|10 L sR J.L|11 F kR A.R|12 F kR J.L|13 L sL E.L|14 L sR J.R aR|15 R sR E.R|16 R sL J.L aL|17 B kL A.L|18 B kR J.R",
  "Taegeuk 2 Jang":
    "1 L sL A.L|2 L kR J.R|3 R sR A.R|4 R kL J.L|5 F sL M.R|6 F sR M.L|7 L sL A.L|8 L kR K.R aR|9 R sR A.R|10 R kL K.L aL|11 F sL E.L|12 F sR E.R|13 R sL M.R|14 L sR M.L|15 B sL A.L|16 B sR J.R aR|17 B sL J.L aL|18 B sR J.R aR",
  "Taegeuk 3 Jang":
    "1 L sL A.L|2 L kR J.L aR|3 R sR A.R|4 R kL J.R aL|5 F sL H.R|6 F sR H.L|7 L dL V.L|8 L kL J.R|9 R dR V.R|10 R kR J.L|11 F sL M.R|12 F sR M.L|13 R sL A.L|14 R kR J.L aR|15 L sR A.R|16 L kL J.R aL|17 B sL J.R|18 B sR J.L|19 B sL J.R aL|20 B sR J.L aR",
  "Taegeuk 4 Jang":
    "1 L dL SN.L|2 L kR PS.R|3 R dR SN.R|4 R kL PS.L|5 F kL JB.R|6 F kR J.L aR|7 F - - yL|8 F dR SN.R yR|9 R dL O.L|10 R dL M.R aR|11 L dR O.R|12 L dR M.L aL|13 B kL JB.R|14 B kR C.R aR|15 R sL M.L|16 R sL J.R|17 L sR M.R|18 L sR J.L|19 B kL J.L|20 B kR J.R",
  "Taegeuk 5 Jang":
    "1 L kL A.L|2 L wL MJ.L|3 R kR A.R|4 R wR MJ.R|5 F kL M.R|6 F kR M.L aR|7 F kL M.R aL|8 F kR C.R|9 R dL V.L|10 R kR PD.R|11 L dR V.R|12 L kL PD.L|13 B kL M.R|14 B kR M.L aR|15 R kL E.L|16 R kR PP.L yR|17 L kR E.R|18 L kL PP.R yL|19 B kL M.R|20 B xR C.R aR",
  "Taegeuk 6 Jang":
    "1 L kL A.L|2 L dL O.L aR|3 R kR A.R|4 R dR O.R aL|5 F kL TW.R|6 L kL J.R oR|7 L kR J.L aR|8 R kR J.L|9 R kL J.R aL|10 F n HA.L|11 F kR TW.L|12 L kR A.R oL|13 L dR O.R aL|14 R kL A.L|15 R dL O.L aR|16 F dL SN.L|17 F dR SN.R|18 F kL J.R|19 F kR J.L",
  "Taegeuk 7 Jang":
    "1 L bL M.R|2 L bL M.L aR|3 R bR M.L|4 R bR M.R aL|5 F dL SA.L|6 F dR SA.R|7 L bL GM.R|8 L bL CG.R|9 R bR GM.L|10 R bR CG.L|11 F m BJ.L|12 F kL GW.L|13 F kR GW.R|14 R kL HC.L|15 R xR JC.R uR|16 R kR OA.R|17 L kR HC.R|18 L xL JC.L uL|19 L kL OA.L|20 B sL BC.L|21 B jR PP.R pR|22 B sR BC.R|23 B jL PP.L pL|24 B jL YM.L|25 B jR YJ.R",
  "Taegeuk 8 Jang":
    "1 F dL GB.L|2 F kL J.R|3 F kL J.L tL|4 F kR J.R|5 R zL OS.L|6 R kL DT.R|7 L zR OS.R|8 L kR DT.L|9 F dL SN.L|10 F kL J.R|11 F bR BM.R aR|12 L bL SN.L|13 L kL J.R aL|14 L bL BM.L|15 R bR SN.R|16 R kR J.L aR|17 R bR BM.R|18 B dR GA.R|19 B kR J.R tR|20 L dL V.L|21 L kL PD.R|22 L kL C.R|23 L kL J.L|24 R dR V.R|25 R kR PD.L|26 R kR C.L|27 R kR J.R",
};
const WT_STN = {
  s: "Ap seogi",
  k: "Ap kubi",
  d: "Dwit kubi",
  b: "Beom seogi",
  j: "Juchum seogi",
  x: "Dwikkoa seogi",
  m: "Moa seogi",
  n: "Naranhi seogi",
  w: "Wen/oreun seogi",
  z: "Ap kubi (oe-santeul)",
};
// Teknik tangan: n nama, f batas tinggi pergelangan untuk PENCOCOKAN (0 = garis bahu, 1 = garis pinggul, minus = di atas bahu),
// e batas sudut siku untuk pencocokan, hip = kepalan satunya di pinggang, j = tinggi yang DINILAI, x = siku harus lurus
const WT_HN = {
  A: { n: "arae makki", f: [0.8, 1.7], e: [135, 180], hip: 1, j: [0.7, 9] },
  M: { n: "momtong an makki", f: [-0.2, 0.45], e: [55, 135], hip: 1, j: [-0.45, 0.65] },
  O: { n: "momtong bakkat makki", f: [-0.2, 0.45], e: [55, 135], hip: 1, j: [-0.45, 0.65] },
  V: { n: "han sonnal bakkat makki", f: [-0.2, 0.45], e: [55, 145], hip: 1, j: [-0.45, 0.65] },
  E: { n: "eolgul makki", f: [-3, -0.55], e: [55, 160], hip: 1, j: [-9, -0.4] },
  J: { n: "momtong jireugi", f: [0, 0.6], e: [145, 180], hip: 1, j: [-0.25, 0.8], x: 1 },
  K: { n: "eolgul jireugi", f: [-0.6, 0.05], e: [145, 180], hip: 1, j: [-1, 0.2], x: 1 },
  C: { n: "deungjumeok ap chigi", f: [-0.7, 0.1], e: [60, 145], hip: 1, j: [-1.1, 0.35] },
  H: { n: "han sonnal mok chigi", f: [-0.4, 0.2], e: [100, 175], hip: 1, j: [-0.8, 0.45] },
  BC: { n: "deungjumeok bakkat chigi", f: [-0.6, 0.1], e: [90, 180], hip: 1, j: [-1.1, 0.35] },
  YJ: { n: "momtong yeop jireugi", f: [-0.2, 0.5], e: [140, 180], hip: 1, j: [-0.45, 0.7], x: 1 },
  YM: { n: "han sonnal yeop makki", f: [-0.4, 0.4], e: [100, 180], hip: 1 },
  MJ: { n: "me jumeok naeryo chigi", f: [-0.4, 0.5], e: [100, 180], hip: 1 },
  CG: { n: "deungjumeok ap chigi", f: [-0.7, 0.2], e: [50, 145] },
  GM: { n: "batangson geodeureo makki", f: [-0.2, 0.5], e: [55, 145] },
  BM: { n: "batangson momtong makki", f: [-0.2, 0.5], e: [55, 145], hip: 1, j: [-0.45, 0.7] },
  SN: { n: "sonnal momtong makki", f: [-0.3, 0.4], e: [70, 150] },
  SA: { n: "sonnal arae makki", f: [0.7, 1.6], e: [130, 180] },
  GB: { n: "geodeureo momtong bakkat makki", f: [-0.3, 0.4], e: [60, 145] },
  GA: { n: "geodeureo arae makki", f: [0.7, 1.6], e: [130, 180] },
  PS: { n: "pyeonsonkkeut sewo jjireugi", f: [0, 0.6], e: [140, 180] },
  JB: { n: "jebipoom mok chigi", f: [-0.5, 0.2], e: [100, 180] },
  TW: { n: "han sonnal eolgul biteureo makki", f: [-1.2, -0.1], e: [70, 165] },
  HA: { n: "arae hecho makki", f: [0.8, 1.6], e: [135, 180], two: 1 },
  HC: { n: "momtong hecho makki", f: [-0.3, 0.4], e: [60, 145], two: 1 },
  BJ: { n: "bojumeok", f: [-0.6, 0.3], e: [40, 130], two: 1 },
  GW: { n: "gawi makki", f: [-0.4, 1.6], e: [60, 180] },
  JC: { n: "du jumeok jecho jireugi", f: [0.1, 0.8], e: [70, 150], two: 1 },
  OA: { n: "otgoreo arae makki", f: [0.6, 1.5], e: [125, 180], two: 1 },
  PP: { n: "palkup pyojeok chigi", f: [-0.4, 0.5], e: [20, 100] },
  PD: { n: "palkup dollyo chigi", f: [-0.6, 0.4], e: [20, 100] },
  OS: { n: "oe-santeul makki", f: [0.6, 1.6], e: [120, 180] },
  DT: { n: "dangkyo teok jireugi", f: [-0.7, 0.2], e: [30, 120] },
};
const WT_KN = {
  a: "ap chagi",
  y: "yeop chagi",
  o: "dollyo chagi",
  p: "pyojeok chagi",
  u: "mureup chigi",
  t: "dubal dangsang ap chagi",
};
// Pedoman kuda-kuda. len = panjang tumit belakang ke ujung kaki depan (telapak kaki), wf = beban di kaki depan (%),
// kf/kr = sudut lutut depan/belakang. o = angka resmi WT, u = batas UKT (longgar), s = batas Simulasi Kejuaraan (ketat).
// Sudut lutut: WT hanya menulis "ditekuk/lurus", jadi angkanya patokan aplikasi (w: 0).
const WT_ST = {
  s: {
    len: { o: "3", u: [2.1, 3.9], s: [2.4, 3.5], w: 1 },
    wf: { o: "50", u: [30, 70], s: [36, 64], w: 1 },
    kf: { u: [148, 200], s: [155, 200], w: 0 },
    kr: { u: [148, 200], s: [155, 200], w: 0 },
  },
  k: {
    len: { o: "4–4,5", u: [3.4, 5.3], s: [3.7, 5], w: 1 },
    wf: { o: "70", u: [48, 90], s: [54, 86], w: 1 },
    kf: { u: [85, 145], s: [90, 138], w: 0 },
    kr: { u: [146, 200], s: [153, 200], w: 0 },
  },
  d: {
    len: { o: "3", u: [2.2, 4], s: [2.5, 3.6], w: 1 },
    wf: { o: "30", u: [8, 50], s: [14, 44], w: 1 },
    kr: { u: [60, 152], s: [60, 145], w: 0 },
  },
  b: {
    len: { o: "2", u: [1.2, 2.8], s: [1.4, 2.4], w: 1 },
    wf: { o: "10", u: [-40, 38], s: [-40, 30], w: 1 },
    kr: { u: [60, 154], s: [60, 147], w: 0 },
  },
  j: {
    len: { o: "2", u: [1.3, 2.9], s: [1.55, 2.6], w: 1 },
    wf: { o: "50", u: [32, 68], s: [38, 62], w: 1 },
    kf: { u: [60, 156], s: [60, 150], w: 0 },
    kr: { u: [60, 156], s: [60, 150], w: 0 },
  },
};
const WT_DIR = { F: 0, L: 90, B: 180, R: 270 };
const WT_FACE = { s: 0, k: 0, d: 50, b: 30, j: 90, x: 0, w: 0, z: 90 }; // torso menghadap ke sisi luar arah kuda-kuda (derajat)
const WT_LEN = { s: 2, k: 3.2, d: 2, b: 1, j: 2.3, x: 0.5, m: 0.3, n: 1.2, w: 1, z: 3.2 }; // jarak antar pergelangan kaki (telapak)
const wtMod = (a) => ((a % 360) + 360) % 360,
  wtDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180),
  wtQ = (arr, f) => {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.max(0, Math.round(f * (s.length - 1))))];
  },
  wtOut = (v, lo, hi) => (v < lo ? lo - v : v > hi ? v - hi : 0);
function wtParse(jurus) {
  const src = WT_FORMS[jurus];
  if (!src) return null;
  return src.split("|").map((x) => {
    const [no, d, st, hd, ...ks] = x.split(" "),
      [hc, hs] = hd.split(".");
    return {
      no: +no,
      d: WT_DIR[d],
      dn: d,
      st: st === "-" ? null : st[0],
      ff: st[1] || null, // kaki depan L/R
      hc: hd === "-" ? null : hc,
      hs: hs || null,
      ks: ks.map((k) => ({ k: k[0], leg: k[1] })),
    };
  });
}
// Urutan kejadian: tiap tendangan dan tiap posisi akhir (hold) punya waktunya sendiri
function wtEvents(moves) {
  const ev = [];
  moves.forEach((m, i) => {
    m.ks.forEach((k) => ev.push({ i, kick: k, m }));
    if (m.st) ev.push({ i, m });
  });
  return ev;
}
const wtAng = (a, b, c) => {
  let d = 0,
    m1 = 0,
    m2 = 0;
  for (let k = 0; k < 3; k++) {
    const x = a[k] - b[k],
      y = c[k] - b[k];
    d += x * y;
    m1 += x * x;
    m2 += y * y;
  }
  const m = Math.sqrt(m1 * m2);
  return m ? (Math.acos(Math.max(-1, Math.min(1, d / m))) * 180) / Math.PI : 180;
};
const wtMid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
  wtDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  // arah hadap mendatar: 0 = ke kamera, 90 = kiri pesilat yang menghadap kamera, 180 = membelakangi kamera
  wtHead = (x, z) => wtMod((Math.atan2(x, -z) * 180) / Math.PI);
// Titik berat tubuh dari segmen (perkiraan antropometri: batang+kepala 58%, lengan 5% per sisi, paha 10%, betis+kaki 6%)
function wtCom(w) {
  const sh = wtMid(w[11], w[12]),
    hp = wtMid(w[23], w[24]),
    c = [0, 0, 0],
    add = (p, m) => {
      for (let k = 0; k < 3; k++) c[k] += p[k] * m;
    };
  add([sh[0] * 0.6 + hp[0] * 0.4, sh[1] * 0.6 + hp[1] * 0.4, sh[2] * 0.6 + hp[2] * 0.4], 0.58);
  [
    [11, 13, 15, 23, 25, 27],
    [12, 14, 16, 24, 26, 28],
  ].forEach((g) => {
    add(wtMid(w[g[0]], w[g[1]]), 0.028);
    add(wtMid(w[g[1]], w[g[2]]), 0.022);
    add(wtMid(w[g[3]], w[g[4]]), 0.1);
    add(wtMid(w[g[4]], w[g[5]]), 0.06);
  });
  return c;
}
// Ukuran tubuh: satu telapak kaki = 0.31 x panjang kaki (Drillis & Contini: telapak 0.152 tinggi badan, paha+betis 0.491)
function wtCalib(fr) {
  const legs = [],
    tors = [],
    knees = [];
  fr.forEach((f) => {
    if (!f.w) return;
    const w = f.w;
    [
      [23, 25, 27],
      [24, 26, 28],
    ].forEach((g) => {
      if (w[g[1]][3] < 0.5 || w[g[2]][3] < 0.5) return;
      legs.push(wtDist(w[g[0]], w[g[1]]) + wtDist(w[g[1]], w[g[2]]));
      knees.push(wtAng(w[g[0]], w[g[1]], w[g[2]]));
    });
    tors.push(wtDist(wtMid(w[11], w[12]), wtMid(w[23], w[24])));
  });
  const leg = wtQ(legs, 0.6) || 0.8;
  // lutut lurus terbaca ±160 di model: pakai pembacaan paling lurus orang ini sebagai patokan lurus
  return { leg, foot: 0.31 * leg, tor: wtQ(tors, 0.6) || 0.5, kb: Math.max(152, Math.min(176, wtQ(knees, 0.85))) };
}
const wtKnee = (k, kb) => (k <= 90 ? k : 90 + ((k - 90) * 86) / (kb - 90)); // lurus (kb) -> 176, tekuk 90 tetap
function wtFeat(w, cal) {
  const sh = wtMid(w[11], w[12]),
    hp = wtMid(w[23], w[24]),
    ty = Math.max(0.15, hp[1] - sh[1]),
    dx = w[27][0] - w[28][0],
    dz = w[27][2] - w[28][2],
    hand = (s) => {
      const o = s === "L" ? 0 : 1,
        a = w[15 + o];
      return {
        f: (a[1] - sh[1]) / ty,
        e: wtAng(w[11 + o], w[13 + o], a),
        hip: wtDist(a, w[23 + o]) / cal.tor,
        v: a[3],
      };
    };
  return {
    D: Math.hypot(dx, dz) / cal.foot,
    a: wtHead(dx, dz), // arah dari kaki kanan ke kaki kiri
    face: wtMod(wtHead(w[23][0] - w[24][0] + (w[11][0] - w[12][0]) * 0.5, w[23][2] - w[24][2] + (w[11][2] - w[12][2]) * 0.5) - 90),
    L: hand("L"),
    R: hand("R"),
    // tinggi pergelangan kaki / lutut di atas sendi pinggul (x torso); berdiri biasa ± -1.5
    aL: (hp[1] - w[27][1]) / cal.tor,
    aR: (hp[1] - w[28][1]) / cal.tor,
    nL: (hp[1] - w[25][1]) / cal.tor,
    nR: (hp[1] - w[26][1]) / cal.tor,
  };
}
// Biaya kecocokan satu kejadian di satu frame (0 = persis). off = arah hadap awal terhadap kamera.
function wtCost(ev, x, off, spd) {
  const m = ev.m,
    dir = wtMod(m.d + off);
  if (ev.kick) {
    const l = ev.kick.leg,
      knee = ev.kick.k === "u",
      h = knee ? x["n" + l] + 0.05 : x["a" + l],
      o = x[(knee ? "n" : "a") + (l === "L" ? "R" : "L")];
    return (
      (knee ? 1.6 : 2.4) * Math.max(0, Math.min(1, (0.25 - h) / (knee ? 0.9 : 1.3))) +
      (h < o + (knee ? 0.1 : 0.25) ? 1 : 0) +
      0.5 * Math.min(1, Math.max(0, wtDiff(x.face, dir) - 75) / 90)
    );
  }
  let c = 0.45 * spd;
  const side = m.ff === "R" ? 1 : -1; // kaki depan kanan: torso membuka ke kiri, dan sebaliknya
  c += 0.9 * Math.min(1, Math.max(0, wtDiff(x.face, dir + side * (WT_FACE[m.st] || 0)) - 30) / 80);
  if (m.ff && WT_LEN[m.st] > 0.8 && x.D > 0.45)
    c += 1.1 * Math.min(1, Math.max(0, wtDiff(m.ff === "L" ? x.a : x.a + 180, dir) - 15) / 75);
  else if (m.ff && WT_LEN[m.st] > 0.8) c += 0.8;
  c += 0.7 * Math.min(1, Math.abs(x.D - WT_LEN[m.st]) / 1.8);
  const H = WT_HN[m.hc];
  if (H) {
    const one = (g) =>
      0.8 * Math.min(1, wtOut(g.f, H.f[0], H.f[1]) / 0.6) + 0.4 * Math.min(1, wtOut(g.e, H.e[0], H.e[1]) / 50);
    const g = x[m.hs],
      g2 = x[m.hs === "L" ? "R" : "L"];
    c += H.two ? (one(g) + one(g2)) / 2 : one(g);
    if (H.hip) c += 0.45 * Math.min(1, Math.max(0, g2.hip - 0.5) / 0.6);
  }
  c += 0.5 * Math.min(1, Math.max(0, Math.max(x.aL, x.aR) + 1) / 0.6); // posisi akhir: kedua kaki di lantai
  return c;
}
const WT_SKIP = 1.7; // biaya gerakan yang tidak ditemukan di video
// Pencocokan urutan (pemrograman dinamis): waktu tiap kejadian harus maju terus, kejadian boleh terlewat dengan biaya WT_SKIP.
function wtDP(evs, F, off, step) {
  const X = F.filter((f, i) => f.x && i % step === 0),
    n = X.length,
    M = evs.length;
  if (n < 12) return null;
  const gap = Math.max(0.3, (X[n - 1].t - X[0].t) / (M + 2)),
    tail = 6;
  const best = [],
    prev = [];
  for (let i = 0; i < M; i++) {
    const b = new Float64Array(n).fill(1e9),
      pv = new Array(n).fill(null);
    for (let t = 0; t < n; t++) {
      const c = wtCost(evs[i], X[t].x, off, X[t].s);
      let lo = i * WT_SKIP,
        from = null;
      for (let k = 1; k <= 3 && i - k >= 0; k++) {
        const pb = best[i - k],
          mn = (evs[i].kick ? 0.12 : 0.22) * k,
          mx = gap * k * tail,
          sk = (k - 1) * WT_SKIP;
        for (let u = t - 1; u >= 0; u--) {
          const dt = X[t].t - X[u].t;
          if (dt < mn) continue;
          if (dt > mx) break;
          const v = pb[u] + sk + 0.14 * Math.abs(Math.log(dt / (gap * k)));
          if (v < lo || (from === null && k === 1 && v < lo + 1e-9)) {
            lo = v;
            from = [i - k, u];
          }
        }
      }
      b[t] = lo + c;
      pv[t] = from;
    }
    best.push(b);
    prev.push(pv);
  }
  let end = null,
    tot = M * WT_SKIP;
  for (let i = 0; i < M; i++)
    for (let t = 0; t < n; t++) {
      const v = best[i][t] + (M - 1 - i) * WT_SKIP;
      if (v < tot) {
        tot = v;
        end = [i, t];
      }
    }
  const at = new Array(M).fill(null);
  while (end) {
    at[end[0]] = { t: X[end[1]].t, c: wtCost(evs[end[0]], X[end[1]].x, off, X[end[1]].s) };
    end = prev[end[0]][end[1]];
  }
  return { at, cost: tot / M };
}
// fr: [{t, w, p}] p = titik di gambar (piksel, boleh kosong), w = 33 titik [x,y,z,v] dalam meter, berpusat di pinggul (worldLandmarks), null bila tidak terbaca
function wtPrep(fr) {
  const cal = wtCalib(fr),
    F = fr.map((f) => ({ t: f.t, w: f.w, p: f.p || null, x: f.w ? wtFeat(f.w, cal) : null, s: 1 }));
  const v = F.map((f, i) => {
    const a = F[i - 1];
    if (!f.w || !a || !a.w || !(f.t > a.t)) return null;
    return Math.max(...[15, 16, 27, 28].map((k) => wtDist(f.w[k], a.w[k]))) / (f.t - a.t);
  });
  const p = wtQ(
    v.filter((x) => x !== null),
    0.9,
  );
  F.forEach((f, i) => {
    const l = [v[i], v[i + 1]].filter((x) => x !== null && x !== undefined);
    f.s = l.length ? Math.min(1, Math.max(...l) / Math.max(0.6, p)) : 1;
  });
  return { F, cal };
}
function wtAlign(jurus, P, fast) {
  const moves = wtParse(jurus);
  if (!moves) return null;
  const evs = wtEvents(moves),
    big = Math.max(1, Math.round(P.F.length / (fast ? 80 : 110)));
  let b = null;
  // arah kamera tidak diketahui: coba 8 arah, ambil yang paling cocok, lalu haluskan
  const cand = fast && P.cand ? P.cand : [0, 45, 90, 135, 180, 225, 270, 315];
  cand.forEach((off) => {
    const r = wtDP(evs, P.F, off, big);
    if (r && (!b || r.cost < b.cost)) b = { ...r, off };
  });
  if (!b) return null;
  if (!fast) {
    [-22, 0, 22].forEach((d, i) => {
      const r = wtDP(evs, P.F, b.off0 === undefined ? b.off + d : b.off0 + d, big > 2 ? big - 1 : big);
      if (r && (i === 0 || r.cost < b.fine)) b = { ...b, off0: b.off0 === undefined ? b.off : b.off0, fine: r.cost, best: b.off0 === undefined ? b.off + d : b.off0 + d };
    });
    const off = b.best,
      r = wtDP(evs, P.F, off, P.F.length > 420 ? 2 : 1);
    return { jurus, moves, evs, off: wtMod(off), ...r };
  }
  return { jurus, moves, evs, off: b.off, at: b.at, cost: b.cost };
}
// Jurus lain yang lebih mirip (murid memilih jurus yang salah). Hanya dilaporkan bila selisihnya jelas.
function wtOther(P, al) {
  let o = null;
  // arah hadap awal: dari posisi joonbi di detik-detik pertama, ditambah arah hasil pencocokan tadi
  const j0 = P.F.filter((f) => f.x).slice(0, 8),
    c0 = j0.length ? wtHead(j0.reduce((a, f) => a + Math.sin((f.x.face * Math.PI) / 180), 0), -j0.reduce((a, f) => a + Math.cos((f.x.face * Math.PI) / 180), 0)) : 0,
    Q = { ...P, cand: [c0, al.off] },
    base = wtAlign(al.jurus, Q, true);
  Object.keys(WT_FORMS).forEach((j) => {
    if (j === al.jurus) return;
    const r = wtAlign(j, Q, true);
    if (r && (!o || r.cost < o.cost)) o = { jurus: j, cost: r.cost };
  });
  return o && base && o.cost < base.cost - 0.12 ? o : null;
}
// Kerangka diam di sekitar waktu t: median beberapa frame paling tenang (mengurangi getaran model)
function wtHold(P, t) {
  const near = P.F.filter((f) => f.w && Math.abs(f.t - t) <= 0.3);
  if (!near.length) return null;
  const c = near.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a)),
    set = near.filter((f) => f === c || (f.s <= Math.max(0.35, c.s) && Math.abs(f.t - c.t) <= 0.22));
  const w = c.w.map((q, i) => [0, 1, 2, 3].map((k) => wtQ(set.map((f) => f.w[i][k]), 0.5)));
  const P2 = set.map((f) => f.p).filter((p) => p && p.length === 33),
    p = P2.length ? P2[0].map((q, i) => ["x", "y"].map((k) => wtQ(P2.map((a) => a[i][k]), 0.5))) : null;
  return { w, p, t: c.t, n: set.length };
}
// Ukuran kedua dari gambar datar, hanya sah bila kuda-kuda terlihat dari samping (lat = |sin| arah terhadap kamera).
// Kedalaman 3D model kurang teliti, jadi potongan baru dijatuhkan bila ukuran 3D dan ukuran gambar sama-sama di luar batas.
function wtMeasure2D(m, H, cal, M, lat) {
  const p = H.p,
    w = H.w;
  if (!p || lat < 0.75) return null;
  const y3 = w[27][1] + w[28][1] - w[11][1] - w[12][1],
    sc = (p[27][1] + p[28][1] - p[11][1] - p[12][1]) / y3; // piksel per meter
  if (!(y3 > 0.5) || !(sc > 0)) return null;
  const q = p.map((a) => [a[0], a[1], 0]),
    cf = (q[M.f.e][0] + q[M.f.t][0]) / 2,
    cr = (q[M.r.e][0] + q[M.r.t][0]) / 2;
  return {
    len: Math.abs(q[M.f.a][0] - q[M.r.a][0]) / lat / (cal.foot * sc) + (m.st === "j" ? -0.35 : 1),
    wf: Math.abs(cf - cr) > 0.35 * cal.foot * sc ? ((wtCom(q)[0] - cr) / (cf - cr)) * 100 : null,
    kf: wtAng(q[M.f.h], q[M.f.k], q[M.f.a]),
    kr: wtAng(q[M.r.h], q[M.r.k], q[M.r.a]),
  };
}
// Ukur satu kuda-kuda. axisZ 0..1 = seberapa jauh kuda-kuda memanjang ke arah kamera (kedalaman kurang teliti).
function wtMeasure(m, w, cal) {
  const L = m.ff !== "R",
    f = L ? { h: 23, k: 25, a: 27, e: 29, t: 31 } : { h: 24, k: 26, a: 28, e: 30, t: 32 },
    r = L ? { h: 24, k: 26, a: 28, e: 30, t: 32 } : { h: 23, k: 25, a: 27, e: 29, t: 31 };
  const dx = w[f.a][0] - w[r.a][0],
    dz = w[f.a][2] - w[r.a][2],
    D = Math.hypot(dx, dz),
    cf = wtMid(w[f.e], w[f.t]),
    cr = wtMid(w[r.e], w[r.t]),
    ux = cf[0] - cr[0],
    uz = cf[2] - cr[2],
    uu = ux * ux + uz * uz,
    com = wtCom(w),
    sh = wtMid(w[11], w[12]),
    hp = wtMid(w[23], w[24]);
  return {
    len: D / cal.foot + (m.st === "j" ? -0.35 : 1),
    wf: uu > 1e-6 ? (((com[0] - cr[0]) * ux + (com[2] - cr[2]) * uz) / uu) * 100 : 50,
    kf: wtKnee(wtAng(w[f.h], w[f.k], w[f.a]), cal.kb),
    kr: wtKnee(wtAng(w[r.h], w[r.k], w[r.a]), cal.kb),
    lean: (Math.atan2(Math.hypot(sh[0] - hp[0], sh[2] - hp[2]), Math.max(0.01, hp[1] - sh[1])) * 180) / Math.PI,
    axisZ: D > 1e-6 ? Math.abs(dz) / D : 0,
    vis: Math.min(w[f.k][3], w[r.k][3], w[f.a][3], w[r.a][3]),
    f,
    r,
  };
}
// Menilai semua gerakan. Paling banyak satu potongan kuda-kuda, satu tangan, dan satu per tendangan untuk tiap gerakan.
// kicks (opsional): {indeks kejadian: tinggi puncak} dari pembacaan ulang rapat di sekitar tendangan
function wtJudge(al, P, ctx, kicks) {
  const cal = P.cal,
    strict = ctx === "Simulasi Kejuaraan",
    out = al.moves.map((m) => ({ no: m.no, m, t: null, te: null, q: 0, meas: null, ded: [], note: [], read: false }));
  // yang paling jauh dari pedoman jadi potongan; penyimpangan tipis (di dalam galat pembacaan AI) hanya jadi catatan
  const pick = (o, l) => {
    l.sort((a, b) => b.ex - a.ex);
    if (l.length && l[0].ex >= 0.15) o.ded.push(l.shift());
    o.note.push(...l);
  };
  al.evs.forEach((ev, i) => {
    const a = al.at[i],
      o = out[ev.i],
      m = ev.m;
    if (!a || a.c > WT_SKIP) {
      if (ev.kick) o.missKick = true; // tendangan tidak ketemu (terlewat, atau terlalu rendah): diserahkan ke pelatih
      return;
    }
    if (ev.kick) {
      const h = kicks && kicks[i] !== undefined ? kicks[i] : null,
        f = P.F.find((x) => x.t === a.t),
        l = ev.kick.leg,
        knee = ev.kick.k === "u",
        v = h && h.h !== undefined ? h.h : knee ? f.x["n" + l] : f.x["a" + l],
        t = h && h.t !== undefined ? h.t : a.t,
        lim = knee ? (strict ? 0 : -0.12) : strict ? 0.2 : 0.08;
      o.kick = { h: v, lim, t, k: ev.kick.k, leg: l, ev: i };
      if (o.t === null) o.t = t;
      o.read = true;
      if (v < lim - 0.02)
        o.ded.push({ g: "kick", k: "kick", t, val: v, lo: lim, hi: null, w: 0, ex: (lim - v) / 0.3, pt: l === "L" ? (knee ? 25 : 27) : knee ? 26 : 28 });
      return;
    }
    const H = wtHold(P, a.t);
    if (!H) return;
    o.t = o.te = H.t;
    o.w = H.w;
    o.read = true;
    const S = WT_ST[m.st],
      M = wtMeasure(m, H.w, cal),
      lat = Math.abs(Math.sin(((m.d + al.off) * Math.PI) / 180)),
      M2 = wtMeasure2D(m, H, cal, M, lat);
    o.meas = M;
    o.wfOk = !!(M2 && M2.wf !== null);
    const bad = [];
    if (S && M.vis >= 0.5) {
      // kuda-kuda ke arah kamera: kedalaman kurang teliti, toleransi diperlebar (axisZ)
      ["len", "wf", "kf", "kr"].forEach((k) => {
        if (!S[k]) return;
        const [lo, hi] = strict ? S[k].s : S[k].u;
        const mg = { len: 0.8, wf: 10, kf: 8, kr: 8 }[k] * M.axisZ;
        let v = M[k],
          d = wtOut(v, lo - mg, hi + mg);
        if (M2 && M2[k] !== null) {
          const d2 = wtOut(M2[k], lo, hi);
          if (d2 < d) [v, d] = [M2[k], d2];
        }
        M[k] = v;
        // beban tubuh tidak bisa dibaca dari arah depan/belakang: tidak dinilai
        if (d > 0 && !(k === "wf" && !o.wfOk))
          bad.push({ g: "stance", k, t: H.t, val: v, lo, hi, o: S[k].o || null, w: S[k].w, ex: d / { len: 0.8, wf: 18, kf: 15, kr: 15 }[k], pt: k === "kf" ? M.f.k : k === "kr" ? M.r.k : k === "wf" ? -1 : -2 });
      });
      // kuda-kuda terbaca seperti jenis lain: di pertandingan wasit bisa menilai ini kesalahan besar
      if (m.st === "k" && M.len < 3.1 && M.kf > 154) bad.forEach((b) => (b.like = "s"));
      if (m.st === "s" && M.len > 4.1 && M.kf < 138) bad.forEach((b) => (b.like = "k"));
    }
    const ll = strict ? 16 : 22;
    if (S && M.lean > ll) bad.push({ g: "stance", k: "lean", t: H.t, val: M.lean, lo: 0, hi: ll, w: 0, ex: (M.lean - ll) / 12, pt: -3 });
    pick(o, bad);
    const T = WT_HN[m.hc];
    if (T) {
      const x = wtFeat(H.w, cal),
        g = x[m.hs],
        g2 = x[m.hs === "L" ? "R" : "L"],
        hb = [],
        pw = m.hs === "L" ? 15 : 16,
        p2 = m.hs === "L" ? 16 : 15,
        z = strict ? 0 : 0.1;
      if (T.j && g.v >= 0.6) {
        const d = wtOut(g.f, T.j[0] - z, T.j[1] + z);
        if (d > 0) hb.push({ g: "hand", k: g.f < T.j[0] ? "high" : "low", t: H.t, val: g.f, lo: T.j[0], hi: T.j[1], w: 0, ex: d / 0.3, pt: pw });
      }
      if (T.x && g.v >= 0.6) {
        const lim = strict ? 130 : 118;
        if (g.e < lim) hb.push({ g: "hand", k: "elbow", t: H.t, val: g.e, lo: lim, hi: 180, w: 0, ex: (lim - g.e) / 25, pt: pw - 2 });
      }
      if (T.hip && g2.v >= 0.6) {
        const lim = strict ? 0.65 : 0.8;
        if (g2.hip > lim) hb.push({ g: "hand", k: "hip", t: H.t, val: g2.hip, lo: 0, hi: lim, w: 0, ex: (g2.hip - lim) / 0.3, pt: p2 });
      }
      pick(o, hb);
    }
  });
  let n = 0;
  out.forEach((o) =>
    o.ded.forEach((d) => {
      d.id = n++;
      d.no = o.no;
      d.pts = -0.1;
      d.on = true;
    }),
  );
  const ne = al.evs.length,
    hit = al.evs.filter((e, i) => al.at[i] && al.at[i].c <= WT_SKIP).length;
  return { rows: out, ded: out.flatMap((o) => o.ded), read: out.filter((o) => o.read).length, total: out.length, match: hit / ne, cost: al.cost, off: al.off };
}
// Batas percaya: tanpa ini (atau bila wtOther() menemukan jurus yang lebih mirip) hasil per gerakan tidak dipakai memotong nilai.
// Biaya pesilat tiruan ±0.1; rekaman pesilat sungguhan bermutu rendah ±0.8; jurus yang salah pada rekaman itu 1.3 ke atas.
const wtTrust = (j) => j.match >= 0.7 && j.cost <= 1;
// ==WT-MOVES-END==

// ===== Bagian layar: membaca ulang tendangan, mengambil frame bukti, dan menampilkan hasil =====
const wtHas = (j) => !!WT_FORMS[j];
// Jumlah frame untuk penilaian per gerakan: 8 per detik (tendangan hanya ±0,5 dtk), maksimal 640 per video
const wtN = (dur) => Math.max(poseN(dur), Math.min(640, Math.round(dur * 8)));
const wtNum = (x, d) => (isEN() ? x.toFixed(d) : x.toFixed(d).replace(".", ","));
const wtSide = (s) => (s === "L" ? T("kiri", "left") : T("kanan", "right"));
function wtName(m) {
  const H = WT_HN[m.hc],
    k = m.ks.map((x) => WT_KN[x.k] + (x.k === "t" ? "" : " " + wtSide(x.leg))).join(" + ");
  if (!m.st) return k;
  const st = WT_STN[m.st] + (m.ff && !"wm".includes(m.st) ? " (" + wtSide(m.ff) + T(" di depan", " leading") + ")" : "");
  return (k ? k + " → " : "") + st + (H ? ", " + H.n + (H.two ? "" : " " + wtSide(m.hs)) : "");
}
// Kalimat untuk satu temuan: g = judul kelompok (dipakai daftar "perbaiki dulu"), s = alasan dengan angka
function wtText(d, m) {
  const n = Math.round,
    f = (g, s) => ({ g, s: s || g });
  if (d.g === "kick")
    return m.ks.some((k) => k.k === "u") && d.pt < 27
      ? f(T("Lutut kurang tinggi saat mureup chigi", "Knee strike too low"), T("Lutut belum setinggi pinggul", "Knee did not reach hip height"))
      : f(T("Tendangan di bawah sabuk", "Kick below the belt"), T("Kaki belum melewati tinggi sabuk", "Foot did not pass belt height"));
  if (d.g === "hand") {
    if (d.k === "hip") return f(T("Kepalan satunya belum di pinggang", "Other fist not pulled back to the hip"));
    if (d.k === "elbow") return f(T("Siku belum lurus saat jireugi", "Elbow not extended on the punch"), T("Sudut siku ", "Elbow angle ") + n(d.val) + "°");
    return d.k === "high"
      ? f(T("Tangan terlalu tinggi", "Hand too high"), T("Posisi akhir " + WT_HN[m.hc].n + " terlalu tinggi", "End position of " + WT_HN[m.hc].n + " is too high"))
      : f(T("Tangan terlalu rendah", "Hand too low"), T("Posisi akhir " + WT_HN[m.hc].n + " terlalu rendah", "End position of " + WT_HN[m.hc].n + " is too low"));
  }
  const lo = d.val < d.lo;
  if (d.k === "lean") return f(T("Badan kurang tegak", "Body not upright"), T("Badan miring " + n(d.val) + "°", "Body leaning " + n(d.val) + "°"));
  if (d.k === "len") {
    const v = wtNum(d.val, 1) + T(" telapak kaki", " foot lengths");
    if (m.st === "j") return lo ? f(T("Kuda-kuda terlalu sempit", "Stance too narrow"), T("Lebar ", "Width ") + v) : f(T("Kuda-kuda terlalu lebar", "Stance too wide"), T("Lebar ", "Width ") + v);
    return lo ? f(T("Kuda-kuda terlalu pendek", "Stance too short"), T("Panjang ", "Length ") + v) : f(T("Kuda-kuda terlalu panjang", "Stance too long"), T("Panjang ", "Length ") + v);
  }
  if (d.k === "wf") {
    const p = Math.max(0, Math.min(100, n(d.val))),
      v = p + T("% beban di kaki depan", "% of weight on the front foot");
    return lo ? f(T("Beban terlalu ke belakang", "Weight too far back"), v) : f(T("Beban terlalu ke depan", "Weight too far forward"), v);
  }
  const fr = d.k === "kf" ? T("depan", "front") : T("belakang", "rear"),
    v = T("Sudut lutut " + fr + " ", (d.k === "kf" ? "Front" : "Rear") + " knee angle ") + n(d.val) + "°";
  return lo
    ? d.lo >= 145
      ? f(T("Lutut " + fr + " kurang lurus", (d.k === "kf" ? "Front" : "Rear") + " knee not straight"), v)
      : f(T("Lutut " + fr + " terlalu menekuk", (d.k === "kf" ? "Front" : "Rear") + " knee bent too much"), v)
    : f(T("Lutut " + fr + " kurang ditekuk", (d.k === "kf" ? "Front" : "Rear") + " knee not bent enough"), v);
}
const wtJenis = (d) => (d.g === "stance" ? (d.k === "wf" ? "weight" : d.k === "lean" ? "lean" : "stance") : d.g);
// Baca ulang rapat (tiap 0,05 dtk) di sekitar tiap tendangan supaya puncaknya tidak terlewat, nilai, lalu ambil frame bukti.
async function wtRun(file, fr, dur, jurus, ctx, progress) {
  const P = wtPrep(fr);
  await new Promise((r) => setTimeout(r, 0));
  const al = wtAlign(jurus, P);
  if (!al) return null;
  let J = wtJudge(al, P, ctx);
  J.jurus = jurus;
  const o = wtOther(P, al);
  if (!wtTrust(J) || o) {
    return { ...J, ded: [], trust: false, other: o && o.jurus, dur };
  }
  const R = await poseReader(progress, 1),
    vid = await anaOpen(file);
  try {
    const kicks = {},
      ks = al.evs.map((e, i) => ({ e, i, a: al.at[i] })).filter((x) => x.e.kick && x.a && x.a.c <= WT_SKIP),
      zs = { n: 60 };
    for (let q = 0; q < ks.length; q++) {
      const { e, i, a } = ks[q],
        l = e.kick.leg,
        key = (e.kick.k === "u" ? "n" : "a") + l;
      let b = { h: P.F.find((f) => f.t === a.t).x[key], t: a.t };
      for (let dt = -0.2; dt <= 0.201; dt += 0.05) {
        const t = Math.max(0, Math.min(dur - 0.03, a.t + dt));
        await vid.grab(t);
        const x = poseReadFrame(await R.detect(vid.cv), vid.w, vid.h, window.__anaView || "auto", R.lm, vid.v, zs, poseDiag());
        if (!x.ok || !x.W) continue;
        const h = wtFeat(x.W, P.cal)[key];
        if (h > b.h) b = { h, t };
      }
      kicks[i] = b;
      progress(T("Memeriksa tendangan ", "Checking kicks ") + (q + 1) + "/" + ks.length);
    }
    J = wtJudge(al, P, ctx, kicks);
    J.jurus = jurus;
    for (let q = 0; q < J.ded.length && q < 24; q++) {
      const d = J.ded[q];
      progress(T("Mengambil frame bukti ", "Capturing evidence frames ") + (q + 1) + "/" + Math.min(24, J.ded.length));
      await vid.grab(d.t);
      const x = poseReadFrame(await R.detect(vid.cv), vid.w, vid.h, window.__anaView || "auto", R.lm, vid.v, zs, poseDiag());
      if (x.ok) d.img = wtShot(vid.v, x.L, d, J.rows.find((r) => r.no === d.no));
    }
  } finally {
    vid.close();
  }
  return { ...J, trust: true, dur };
}
// Potongan gambar di sekitar badan + kerangka + lingkaran di titik yang salah. Gambar hanya ada di memori perangkat ini.
function wtShot(v, L, d, row) {
  try {
    const VW = v.videoWidth,
      VH = v.videoHeight,
      ok = L.filter((q) => q.visibility > 0.3),
      xs = ok.map((q) => q.x * VW),
      ys = ok.map((q) => q.y * VH);
    if (ok.length < 8) return null;
    const s = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 1.22,
      x0 = (Math.max(...xs) + Math.min(...xs) - s) / 2,
      y0 = (Math.max(...ys) + Math.min(...ys) - s) / 2,
      N = 420,
      cv = document.createElement("canvas");
    cv.width = cv.height = N;
    const c = cv.getContext("2d"),
      P = (i) => [((L[i].x * VW - x0) / s) * N, ((L[i].y * VH - y0) / s) * N],
      mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    c.fillStyle = "#10142b";
    c.fillRect(0, 0, N, N);
    c.drawImage(v, x0, y0, s, s, 0, 0, N, N);
    c.lineCap = "round";
    const seg = (l, col) => {
      [
        ["rgba(8,12,34,.55)", 7],
        [col, 3.5],
      ].forEach(([k, w]) => {
        c.strokeStyle = k;
        c.lineWidth = w;
        c.beginPath();
        l.forEach(([a, b]) => {
          if (L[a].visibility < 0.3 || L[b].visibility < 0.3) return;
          c.moveTo(...P(a));
          c.lineTo(...P(b));
        });
        c.stroke();
      });
    };
    seg([[11, 12], [23, 24], [11, 23], [12, 24]], "#ffffff");
    seg([[11, 13], [13, 15], [23, 25], [25, 27], [27, 31]], "#6ea8ff"); // sisi kiri
    seg([[12, 14], [14, 16], [24, 26], [26, 28], [28, 32]], "#ff7f8f"); // sisi kanan
    const M = row.meas;
    let p = d.pt >= 0 ? P(d.pt) : d.pt === -3 ? mid(mid(P(11), P(12)), mid(P(23), P(24))) : mid(P(27), P(28));
    if (d.pt === -1 || d.pt === -2) {
      const a = P(M ? M.r.a : 28),
        b = P(M ? M.f.a : 27),
        y = Math.min(N - 12, Math.max(a[1], b[1]) + 20);
      c.strokeStyle = "#fff";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(a[0], y);
      c.lineTo(b[0], y);
      [a, b].forEach((q) => {
        c.moveTo(q[0], y - 7);
        c.lineTo(q[0], y + 7);
      });
      c.stroke();
      if (d.pt === -1) {
        const u = Math.max(0, Math.min(1, d.val / 100));
        p = [a[0] + (b[0] - a[0]) * u, y];
      } else p = [(a[0] + b[0]) / 2, y];
    }
    const r = d.pt === -1 ? 11 : d.pt === -2 ? 0 : 30;
    if (r) {
      c.lineWidth = 7;
      c.strokeStyle = "rgba(255,255,255,.95)";
      c.beginPath();
      c.arc(p[0], p[1], r, 0, 7);
      c.stroke();
      c.lineWidth = 4;
      c.strokeStyle = "#e0112f";
      c.beginPath();
      c.arc(p[0], p[1], r, 0, 7);
      c.stroke();
    }
    return cv.toDataURL("image/jpeg", 0.78);
  } catch (e) {
    return null;
  }
}
// Garis ukur: pita hijau = batas yang diterima, penanda = hasil murid
function wtGauge(d) {
  if (!["len", "wf", "kf", "kr", "lean"].includes(d.k)) return "";
  const [a, b] = { len: [0, 7], wf: [0, 100], kf: [60, 180], kr: [60, 180], lean: [0, 60] }[d.k],
    pc = (x) => (Math.max(0, Math.min(1, (x - a) / (b - a))) * 100).toFixed(1);
  return `<div class="wt-g" aria-hidden="true"><i style="left:${pc(d.lo)}%;width:${(pc(d.hi) - pc(d.lo)).toFixed(1)}%"></i><b style="left:${pc(d.val)}%"></b></div>`;
}
// Sasaran tangan menurut WT Poomsae Scoring Guidelines
const wtAim = (c) =>
  ({
    A: T("dua kepal di atas paha", "two fists above the thigh"),
    E: T("satu kepal di depan dahi", "one fist from the forehead"),
    J: T("sasaran ulu hati", "target the solar plexus"),
    K: T("sasaran wajah", "target the face"),
    C: T("sasaran bawah hidung", "target the philtrum"),
    ...Object.fromEntries("M O V BM".split(" ").map((k) => [k, T("ujung kepalan setinggi bahu", "fist tip at shoulder height")])),
  })[c];
function wtRule(d, m) {
  if (d.g === "kick") return T("Batas aplikasi: ", "App limit: ") + (d.pt < 27 ? T("lutut setinggi pinggul.", "knee at hip height.") : T("kaki di atas sabuk.", "foot above the belt."));
  if (d.g === "hand" && (d.k === "high" || d.k === "low") && wtAim(m.hc)) return T("Pedoman WT: ", "WT guideline: ") + wtAim(m.hc) + ".";
  if (d.k === "hip") return T("Kepalan yang ditarik menempel di pinggang.", "The pulling fist rests at the hip.");
  const u = { len: T(" telapak kaki", " foot lengths"), wf: T("% di kaki depan", "% on the front foot") }[d.k];
  if (d.w && d.o) return T("Pedoman WT: ", "WT guideline: ") + d.o + u + ".";
  return { kf: 1, kr: 1, lean: 1, elbow: 1 }[d.k]
    ? T("Batas aplikasi: ", "App limit: ") + (d.hi >= 180 ? T("minimal ", "at least ") + d.lo : d.lo <= 60 ? T("maksimal ", "at most ") + d.hi : d.lo + "–" + d.hi) + "°."
    : T("Batas aplikasi.", "App limit.");
}
function wtHtml(rep) {
  const w = rep.wt;
  if (!w)
    return `<div class="note">ℹ️ ${wtHas(pmState.jurus) ? T("Penilaian per gerakan dengan frame bukti tersedia untuk unggah video 1 orang.", "Move-by-move scoring with evidence frames is available for single-person video uploads.") : T("Penilaian per gerakan baru tersedia untuk Taegeuk 1–8. Jurus ini dinilai secara umum.", "Move-by-move scoring currently covers Taegeuk 1–8. This form is scored in general terms.")}</div>`;
  if (!w.trust)
    return `<div class="note">⚠️ <b>${T("Gerakan tidak cocok dengan " + w.jurus + ".", "Movements do not match " + w.jurus + ".")}</b> ${w.other ? T("Videonya lebih mirip " + w.other + ". Ganti nama jurus, lalu analisa lagi.", "The video looks more like " + w.other + ". Change the form name and analyze again.") : T("Pastikan video berisi satu jurus penuh, seluruh badan terlihat, dan kamera diam.", "Make sure the video shows one full form, the whole body, and a still camera.")} ${T("Nilai Accuracy tidak ditampilkan dan hasil ini tidak disimpan ke Penilaian.", "Accuracy is not shown and this result is not saved to Evaluations.")}</div>`;
  const on = w.ded.filter((d) => d.on),
    row = (d) => w.rows.find((r) => r.no === d.no),
    grp = {};
  on.forEach((d) => {
    const g = wtText(d, row(d).m).g;
    (grp[g] = grp[g] || []).push(d);
  });
  const G = Object.entries(grp).sort((a, b) => b[1].length - a[1].length),
    sec = (t) => wtNum(t, 1) + T(" dtk", " s"),
    miss = w.rows.filter((r) => !r.read || r.missKick).map((r) => "#" + r.no + (r.read ? T(" (tendangan)", " (kick)") : ""));
  const pins = w.ded
    .map((d) => `<button type="button" data-pm="wtGo" data-i="${d.id}" class="${d.on ? "" : "off"}" style="left:${((d.t / w.dur) * 100).toFixed(1)}%" aria-label="#${d.no}, ${sec(d.t)}"></button>`)
    .join("");
  const fix = G.length
    ? G.map(([g, l], i) => `<div class="wt-f${i ? "" : " top"}"><b>${l.length}×</b><span>${esc(g)}</span><span class="mu">${l.map((d) => "#" + d.no).join(" ")}</span></div>`).join("")
    : `<p class="mu" style="margin:0">${T("Tidak ada potongan gerakan. Bagus!", "No movement deductions. Well done!")}</p>`;
  const cards = w.ded
    .map((d) => {
      const r = row(d),
        x = wtText(d, r.m);
      return `<div class="wt-c${d.on ? "" : " off"}" id="wt-${d.id}">${d.img ? `<img src="${d.img}" alt="${esc(x.g)}">` : ""}<div class="wt-b"><div class="wt-h"><b>#${d.no}</b><span class="mu">${sec(d.t)}</span><span class="wt-p">${d.on ? "−0,1".replace(",", isEN() ? "." : ",") : T("dicoret", "struck")}</span></div><strong>${esc(x.g)}</strong><div class="mu">${esc(wtName(r.m))}</div>${x.s === x.g ? "" : `<div>${esc(x.s)}</div>`}${wtGauge(d)}<div class="mu">${esc(wtRule(d, r.m))}${d.like ? " " + T("Terbaca seperti " + WT_STN[d.like] + "; wasit bisa menilainya kesalahan besar (−0,3).", "Reads like " + WT_STN[d.like] + "; a judge may call this a major mistake (−0.3).") : ""}</div><button type="button" class="btn ghost" data-pm="wtTog" data-i="${d.id}">${d.on ? T("Coret, AI salah baca", "Strike, AI misread") : T("Pakai lagi", "Restore")}</button></div></div>`;
    })
    .join("");
  const tb = w.rows
    .map((r) => {
      const m = r.meas,
        S = WT_ST[r.m.st];
      return `<tr><td>#${r.no}</td><td>${r.t === null ? "–" : sec(r.t)}</td><td>${esc(wtName(r.m))}</td><td>${!r.read ? T("tidak terbaca", "not read") : [m && S ? wtNum(m.len, 1) + T(" telapak", " ft-len") + ", " + (r.wfOk ? T("beban depan ", "front weight ") + Math.max(0, Math.min(100, Math.round(m.wf))) + "%, " : "") + T("lutut ", "knees ") + Math.round(m.kf) + "°/" + Math.round(m.kr) + "°" : "", r.note.map((d) => wtText(d, r.m).g.toLowerCase()).join(", ")].filter(Boolean).join(" · ") || "✓"}</td></tr>`;
    })
    .join("");
  return `<div class="wt"><h3>${T("Penilaian per gerakan", "Move-by-move scoring")} <span class="pill">${w.read}/${w.total} ${T("gerakan terbaca", "moves read")}</span></h3>
  <div class="wt-t" role="group" aria-label="${T("Letak potongan di video", "Deductions along the video")}">${pins}</div><div class="wt-tl mu"><span>0</span><span>${sec(w.dur)}</span></div>
  <h3>${T("Perbaiki ini dulu", "Fix these first")}</h3>${fix}
  ${miss.length ? `<p class="mu" style="font-size:13px;margin:8px 0 0">${T("Tidak terbaca, tidak dipotong, perlu dicek pelatih: ", "Not read, not deducted, needs a coach's check: ")}${miss.join(", ")}</p>` : ""}
  ${w.ded.length ? `<h3>${T("Setiap potongan dan buktinya", "Every deduction with its frame")}</h3><p class="mu" style="font-size:13px;margin:0 0 8px">${T("Garis biru = sisi kiri, merah = sisi kanan. Coret potongan yang salah baca, nilai langsung dihitung ulang.", "Blue lines = left side, red = right side. Strike any misread deduction and the score updates at once.")}</p><div class="wt-cs">${cards}</div>` : ""}
  ${w.dirty && pmState.saved ? `<p style="margin:12px 0 0"><button class="btn" data-pm="wtSave">💾 ${T("Simpan nilai hasil koreksi", "Save corrected score")}</button></p>` : ""}
  <details class="ux-more"><summary>${T("Lihat semua gerakan dan angkanya", "See every move with its measurements")}</summary><div style="overflow-x:auto"><table style="width:100%;font-size:13px"><tbody>${tb}</tbody></table></div></details></div>`;
}
(() => {
  if (typeof document === "undefined") return;
  const st = document.createElement("style");
  st.textContent = `
  .wt h3{margin:18px 0 8px}
  .wt-t{position:relative;height:44px;border-radius:10px;background:linear-gradient(var(--ln),var(--ln)) center/100% 4px no-repeat;margin:0 16px}
  .wt-t button{all:unset;box-sizing:border-box;position:absolute;top:0;width:32px;height:44px;margin-left:-16px;cursor:pointer}
  .wt-t button::after{content:"";position:absolute;left:10px;top:16px;width:12px;height:12px;border-radius:50%;background:var(--rd);box-shadow:0 0 0 2px var(--sf)}
  .wt-t button.off::after{background:var(--ln)}
  .wt-t button:focus-visible{outline:2px solid var(--bl);border-radius:8px}
  .wt-tl{display:flex;justify-content:space-between;font-size:12px;margin:0 16px}
  .wt-f{display:grid;grid-template-columns:44px 1fr auto;gap:8px;align-items:center;padding:10px 12px;border-top:1px solid var(--ln);font-size:14.5px}
  .wt-f.top{border:1.5px solid var(--rd);border-radius:12px;font-weight:700}
  .wt-f .mu{font-size:12.5px;font-weight:400;text-align:right;max-width:120px}
  .wt-cs{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
  .wt-c{border:1px solid var(--ln);border-radius:14px;overflow:hidden;background:var(--sf);scroll-margin-top:80px}
  .wt-c img{display:block;width:100%;aspect-ratio:1;object-fit:cover}
  .wt-c.off img{filter:grayscale(1);opacity:.5}
  .wt-b{padding:12px;display:grid;gap:5px;font-size:14px}
  .wt-b .mu{font-size:13px}
  .wt-b strong{font-size:16px;line-height:1.25}
  .wt-c.off strong{text-decoration:line-through}
  .wt-h{display:flex;gap:8px;align-items:baseline}
  .wt-p{margin-left:auto;font-weight:700;color:var(--rd)}
  .wt-c.off .wt-p{color:var(--mu)}
  .wt-b .btn{margin-top:6px;justify-self:start}
  .wt-g{position:relative;height:18px;margin:4px 6px;background:linear-gradient(var(--ln),var(--ln)) center/100% 4px no-repeat}
  .wt-g i{position:absolute;top:5px;height:8px;border-radius:4px;background:var(--ok)}
  .wt-g b{position:absolute;top:0;width:4px;height:18px;margin-left:-2px;border-radius:2px;background:var(--rd)}
  `;
  document.head.appendChild(st);
})();
