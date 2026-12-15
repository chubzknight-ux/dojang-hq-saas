// Dojang HQ — Analisa Video (kamera / video unggahan, pose AI di perangkat) dan halaman Log Teknis Super Admin.
// Dimuat dari app-admin.js hanya saat menu Analisa Video atau Log Teknis dibuka (lihat loadVideo), supaya admin yang
// tidak memakainya tidak mengunduh ±220 KB kode ini. Memakai variabel & fungsi global dari app-core.js dan app-admin.js.
// ==POSE-GUARD-START== (diuji oleh tests/pose-guard.test.js: blok ini tidak boleh memakai variabel dari luar)
// Penyaring "kerangka hantu": MediaPipe kadang menggambar pose di benda mati (botol, kursi, tas, tiang, bayangan).
// Lapis 1 plausible(): cek anatomi tiap frame. Lapis 2 poseConfirmer(): subjek baru sah setelah 8 frame berturut-turut lolos.
// Lapis 3 KIN/kinPt(): gerbang kinematik sebelum gerakan (tendangan, teknik poomsae) dihitung.
// Disesuaikan untuk Taekwondo (WT): kuda-kuda kyorugi menyamping dan putaran poomsae membuat bahu tampak sempit,
// tendangan samping/belakang (yeop/dwi chagi) membuat badan sangat miring, dan kamera boleh dari belakang badan.
const PG = {
  coreV: 0.5,
  coreVBack: 0.4, // visibility bahu & pinggul (11,12,23,24)
  meanV: 0.6,
  meanVBack: 0.5, // rata-rata visibility titik utama (0, 11-16, 23-28; dari belakang tanpa hidung)
  minTorsoH: 0.06, // torso minimal 6% tinggi frame
  minDrop: 0.3, // pinggul minimal 0.3 x torso di bawah bahu (badan miring s.d. ±72°, cukup untuk yeop/dwi chagi)
  maxShW: 1.8, // lebar bahu maks 1.8 x torso (batas bawah tidak dipakai: posisi menyamping/kyorugi/putaran)
  noseTol: 0.1, // hidung tidak boleh lebih dari 0.1 x torso di bawah garis bahu
  maxArm: 1.4,
  maxLegSeg: 1.7, // panjang tiap segmen lengan / kaki relatif torso
  segV: 0.3, // segmen dicek bila kedua ujungnya visibility > 0.3
  noseV: 0.5, // hidung harus terlihat (kecuali kamera dari belakang)
  legV: 0.5,
  legVBack: 0.4, // kaki lengkap: lutut & pergelangan kaki di atas nilai ini
  minBodyH: 0.2, // tinggi kepala sampai kaki minimal 20% tinggi frame
  minLeg: 0.8, // panjang kaki (paha + betis) minimal 0.8 x torso
  confN: 8,
  confGap: 0.5,
  lostT: 1.2, // konfirmasi: 8 frame berturut-turut, jeda maks 0.5 dtk; hilang > 1.2 dtk = konfirmasi ulang
};
const KIN = {
  distV: 0.5,
  proxV: 0.4, // pergelangan (tangan/kaki) > 0.5 dan siku/lutut > 0.4 supaya dihitung
  distVBack: 0.35,
  proxVBack: 0.3, // dari belakang badan visibility memang lebih rendah
  vMax: 80, // di atas 80 torso/detik = loncatan tracking, dibuang
  dispKick: 0.8, // tendangan: pergelangan kaki pindah minimal 0.8 x torso dari titik awal
  dispMove: 0.5, // teknik poomsae (makki/jireugi dsb.): minimal 0.5 x torso; jireugi dari depan tampak memendek
};
// L = landmark MediaPipe (x,y 0..1, visibility), W/H = ukuran frame dalam piksel, opt.view = auto|depan|samping|belakang
// plausibleWhy(): "" bila lolos, atau penyebab ditolak: vis (titik tubuh kurang jelas), small (badan terlalu kecil),
// legs (kaki tidak utuh), pose (bentuk/posisi tidak wajar). Dipakai juga untuk pesan penyebab bila analisa gagal.
function plausibleWhy(L, W, H, opt) {
  if (!L || L.length < 29 || !(W > 0) || !(H > 0)) return "vis";
  const v = (i) => {
    const q = L[i],
      x = q && (q.visibility !== undefined ? q.visibility : q.v);
    return typeof x === "number" && isFinite(x) ? x : 0;
  };
  const P = (i) => ({ x: L[i].x * W, y: L[i].y * H });
  const view = (opt && opt.view) || "auto";
  // dari belakang badan wajah tidak terlihat: aturan hidung diganti syarat kedua kaki lengkap
  const back = view === "belakang" || (view === "auto" && v(0) < PG.noseV);
  if ([11, 12, 23, 24].some((i) => v(i) < (back ? PG.coreVBack : PG.coreV))) return "vis";
  const ids = back
    ? [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
    : [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  if (ids.reduce((s, i) => s + v(i), 0) / ids.length < (back ? PG.meanVBack : PG.meanV)) return "vis";
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
    mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const sh = mid(P(11), P(12)),
    hp = mid(P(23), P(24)),
    tor = d(sh, hp);
  if (!(tor >= PG.minTorsoH * H)) return "small";
  if (hp.y - sh.y < PG.minDrop * tor) return "pose";
  if (d(P(11), P(12)) > PG.maxShW * tor) return "pose";
  if (!back && v(0) < PG.noseV) return "vis";
  if (!back && P(0).y > sh.y + PG.noseTol * tor) return "pose";
  const long = (a, b, mx) => v(a) > PG.segV && v(b) > PG.segV && d(P(a), P(b)) > mx * tor;
  if (
    [
      [11, 13],
      [13, 15],
      [12, 14],
      [14, 16],
    ].some((s) => long(s[0], s[1], PG.maxArm))
  )
    return "pose";
  if (
    [
      [23, 25],
      [25, 27],
      [24, 26],
      [26, 28],
    ].some((s) => long(s[0], s[1], PG.maxLegSeg))
  )
    return "pose";
  const lv = back ? PG.legVBack : PG.legV,
    legs = [
      [23, 25, 27],
      [24, 26, 28],
    ].filter((g) => v(g[1]) > lv && v(g[2]) > lv);
  if (legs.length < (back ? 2 : 1)) return "legs";
  if (Math.max(...legs.map((g) => d(P(g[0]), P(g[1])) + d(P(g[1]), P(g[2])))) < PG.minLeg * tor) return "legs";
  const top = !back && v(0) >= PG.noseV ? Math.min(P(0).y, sh.y) : sh.y - 0.3 * tor,
    foot = Math.max(...legs.map((g) => P(g[2]).y));
  if (foot - top < PG.minBodyH * H) return "small";
  return "";
}
function plausible(L, W, H, opt) {
  return !plausibleWhy(L, W, H, opt);
}
// Konfirmasi per subjek. step(t detik, ok) -> true bila data frame ini boleh dipakai (subjek sudah sah dan frame lolos).
// gap/lost opsional: kamera live memakai jeda yang menyesuaikan kecepatan AI di HP (lihat liveTrackStep)
function poseConfirmer() {
  let streak = 0,
    lastOk = -1e9,
    conf = false;
  return {
    step(t, ok, gap, lost) {
      const G = gap || PG.confGap,
        LT = lost || PG.lostT;
      if (ok) {
        if (conf && t - lastOk > LT) conf = false;
        streak = !conf && t - lastOk > G ? 1 : streak + 1;
        lastOk = t;
        if (!conf && streak >= PG.confN) conf = true;
        return conf;
      }
      streak = 0;
      if (conf && t - lastOk > LT) conf = false;
      return false;
    },
    get confirmed() {
      return conf;
    },
  };
}
// fr: [{t,p}] urut waktu (p=null bila tidak terdeteksi/tidak lolos plausible). Frame sebelum subjek sah dikosongkan.
// retro=true (video unggahan, dianalisa setelah selesai): setelah subjek sah, 8 frame yang mengesahkannya ikut dipakai.
// Kamera live tetap ketat: data baru dipakai setelah sah.
function poseConfirmSeq(fr, retro) {
  const c = poseConfirmer(),
    out = fr.map((f) => ({ t: f.t, p: c.step(f.t, !!f.p) ? f.p : null }));
  if (retro)
    for (let k = 0; k < out.length; k++)
      if (out[k].p && (k === 0 || !out[k - 1].p))
        for (let j = k - 1; j >= 0 && j > k - PG.confN && fr[j].p && !out[j].p; j--) out[j].p = fr[j].p;
  return out;
}
// Catatan per video: berapa frame terbaca, dan kenapa sisanya ditolak (untuk pesan penyebab)
function poseDiag() {
  return { n: 0, none: 0, ok: 0, rej: { vis: 0, small: 0, legs: 0, pose: 0 } };
}
function poseDiagAdd(dg, Ls, W, H, opt) {
  dg.n++;
  if (!Ls || !Ls.length) {
    dg.none++;
    return;
  }
  const why = Ls.map((L) => plausibleWhy(L, W, H, opt));
  if (why.some((w) => !w)) {
    dg.ok++;
    return;
  }
  const by = Object.keys(dg.rej).sort(
    (a, b) => why.filter((w) => w === b).length - why.filter((w) => w === a).length,
  )[0];
  dg.rej[by]++;
}
// Titik ujung yang boleh dipakai menghitung gerakan: pergelangan tangan 15/16 (siku 13/14), pergelangan kaki 27/28 (lutut 25/26)
const KIN_PROX = { 15: 13, 16: 14, 27: 25, 28: 26 };
function kinPt(p, i, back) {
  const a = p && p[i],
    b = p && p[KIN_PROX[i]];
  return a && b && a.v > (back ? KIN.distVBack : KIN.distV) && b.v > (back ? KIN.proxVBack : KIN.proxV) ? a : null;
}
// Jumlah frame yang diambil dari video unggahan: jeda antar frame dijaga < 0.5 dtk supaya konfirmasi 8 frame tetap bisa jalan di video panjang
function poseN(dur) {
  return Math.max(Math.min(240, Math.max(20, Math.round(dur * 8))), Math.ceil((dur * 0.98) / (PG.confGap * 0.9)) + 1);
}
// ==POSE-ZOOM-START== (diuji oleh tests/pose-zoom.test.js: blok ini tidak boleh memakai variabel dari luar)
// Orang yang jauh: frame penuh dikecilkan ke 640 px, jadi badan hanya puluhan piksel dan model tidak menemukannya.
// Cadangannya: bila frame biasa gagal, cari orang di potongan persegi beresolusi ASLI video (zoom), lalu kunci area
// itu (ROI) untuk frame berikutnya. Landmark dari potongan dipetakan balik ke koordinat frame penuh (0..1).
const ZOOM = {
  px: 512, // sisi kanvas potongan yang dikirim ke model
  minSrc: 96, // tinggi badan minimal di video ASLI (piksel); di bawah ini hasil zoom hanya buram
  maxScans: 10, // batas pencarian ulang per video (video tanpa orang tidak boleh makan waktu tanpa batas)
  roiMul: 1.7, // sisi ROI = 1.7 x sisi terbesar kotak badan
};
// Potongan persegi (piksel video asli) untuk mencari orang, yang paling dekat tengah layar lebih dulu.
function zoomTiles(vw, vh) {
  const base = Math.min(vw, vh),
    out = [],
    seen = new Set();
  [
    [0.55, 0.5],
    [0.3, 0.75],
  ].forEach(([f, st]) => {
    const s = Math.round(Math.min(f * vh, base)),
      step = Math.max(1, Math.round(s * st));
    const xs = [],
      ys = [];
    for (let x = 0; x + s < vw; x += step) xs.push(x);
    xs.push(vw - s);
    for (let y = 0; y + s < vh; y += step) ys.push(y);
    ys.push(vh - s);
    xs.forEach((x) =>
      ys.forEach((y) => {
        const k = x + "," + y + "," + s;
        if (!seen.has(k)) (seen.add(k), out.push({ x, y, s }));
      }),
    );
  });
  const cx = vw / 2,
    cy = vh / 2;
  return out.sort((a, b) => Math.hypot(a.x + a.s / 2 - cx, a.y + a.s / 2 - cy) - Math.hypot(b.x + b.s / 2 - cx, b.y + b.s / 2 - cy));
}
// Landmark potongan r (0..1 di dalam potongan) -> koordinat frame penuh (0..1)
function zoomMap(Lc, r, vw, vh) {
  return Lc.map((p) => ({ ...p, x: (r.x + p.x * r.s) / vw, y: (r.y + p.y * r.s) / vh }));
}
// Tinggi badan (kepala/bahu sampai kaki) di video asli, piksel
function zoomSrcBody(L, vh) {
  const ok = (i) => L[i] && (L[i].visibility === undefined || L[i].visibility > 0.3),
    ys = [27, 28, 29, 30, 31, 32].filter(ok).map((i) => L[i].y),
    top = [0, 11, 12].filter(ok).map((i) => L[i].y);
  if (!ys.length || !top.length) return 0;
  return (Math.max(...ys) - Math.min(...top)) * vh;
}
// Persegi sisi s (maks. sisi pendek frame) berpusat di (cx, cy), digeser supaya tetap di dalam frame
function zoomSquare(cx, cy, s, vw, vh) {
  s = Math.round(Math.min(vw, vh, s));
  return { x: Math.round(Math.max(0, Math.min(vw - s, cx - s / 2))), y: Math.round(Math.max(0, Math.min(vh - s, cy - s / 2))), s };
}
// ROI persegi di sekeliling badan (piksel video asli), tetap di dalam frame
function zoomRoi(L, vw, vh) {
  const pts = L.filter((p) => p && (p.visibility === undefined || p.visibility > 0.3));
  if (!pts.length) return null;
  const x0 = Math.min(...pts.map((p) => p.x)) * vw,
    x1 = Math.max(...pts.map((p) => p.x)) * vw,
    y0 = Math.min(...pts.map((p) => p.y)) * vh,
    y1 = Math.max(...pts.map((p) => p.y)) * vh;
  const base = Math.min(vw, vh);
  return zoomSquare((x0 + x1) / 2, (y0 + y1) / 2, Math.max(0.2 * base, Math.max(x1 - x0, y1 - y0) * ZOOM.roiMul), vw, vh);
}
// ROI diperlebar (mis. orang bergerak cepat ke luar ROI), tetap di dalam frame
function zoomWiden(r, vw, vh, mul) {
  return zoomSquare(r.x + r.s / 2, r.y + r.s / 2, r.s * mul, vw, vh);
}
// ==POSE-ZOOM-END==
// Cari orang yang jauh dengan zoom (lihat ZOOM). zs = keadaan per video: {n: jumlah frame, roi, miss, fail, scans}.
// Mengembalikan landmark dalam koordinat frame penuh (0..1) yang sudah lolos plausible() DI POTONGAN, atau null.
function poseZoom(lm, v, zs, vw) {
  const VW = v.videoWidth,
    VH = v.videoHeight;
  if (!(VW > 0 && VH > 0)) return null;
  if (!zs.cv) {
    zs.cv = document.createElement("canvas");
    zs.cv.width = zs.cv.height = ZOOM.px;
  }
  const cx = zs.cv.getContext("2d");
  const tryRect = (r) => {
    let o;
    try {
      cx.drawImage(v, r.x, r.y, r.s, r.s, 0, 0, ZOOM.px, ZOOM.px);
      o = lm.detect(zs.cv);
    } catch (e) {
      return null;
    }
    const Lc = o && o.landmarks && o.landmarks[0];
    if (!Lc || !plausible(Lc, ZOOM.px, ZOOM.px, { view: vw })) return null;
    const Lf = zoomMap(Lc, r, VW, VH);
    return zoomSrcBody(Lf, VH) < ZOOM.minSrc ? null : { L: Lf, roi: zoomRoi(Lf, VW, VH) };
  };
  if (zs.roi) {
    for (const r of [zs.roi, zoomWiden(zs.roi, VW, VH, 1.5)]) {
      const h = tryRect(r);
      if (h) {
        zs.roi = h.roi || zs.roi;
        zs.miss = 0;
        return h.L;
      }
    }
    if (++zs.miss < 3) return null;
    zs.roi = null; // hilang 3 frame berturut-turut: cari ulang dari awal
  }
  // belum terkunci: pencarian penuh hanya tiap beberapa frame gagal dan dibatasi jumlahnya
  zs.fail = (zs.fail || 0) + 1;
  if ((zs.fail - 1) % Math.max(3, Math.round((zs.n || 30) / ZOOM.maxScans)) !== 0 || (zs.scans || 0) >= ZOOM.maxScans) return null;
  zs.scans = (zs.scans || 0) + 1;
  for (const r of zoomTiles(VW, VH)) {
    const h = tryRect(r);
    if (h) {
      zs.roi = h.roi;
      zs.miss = 0;
      return h.L;
    }
  }
  return null;
}
// Satu frame: hasil model biasa r, atau (bila tidak lolos) hasil zoom. Mengembalikan {L, ok}; mencatat ke dg (diagnosis).
function poseReadFrame(r, w, h, vw, lm, v, zs, dg) {
  let L = r && r.landmarks && r.landmarks[0];
  if (L && plausible(L, w, h, { view: vw })) {
    poseDiagAdd(dg, [L], w, h, { view: vw });
    return { L, ok: true };
  }
  const Z = poseZoom(lm, v, zs, vw);
  if (!Z) {
    poseDiagAdd(dg, L ? [L] : [], w, h, { view: vw });
    return { L, ok: false };
  }
  dg.n++;
  dg.ok++;
  dg.zoom = (dg.zoom || 0) + 1;
  return { L: Z, ok: true };
}
// ---- Penyetelan otomatis dari log teknis ----
// Ambang bawaan + batas aman penyetelan [min, maks, langkah]. Batas sama dengan BOUNDS di functions/api/techlog.js.
// Di luar batas ini penyaring bisa meloloskan kerangka di benda, jadi penyetel otomatis tidak boleh melewatinya.
const PG_DEF = { ...PG };
const PG_BOUNDS = {
  meanV: [0.5, 0.65, 0.025],
  meanVBack: [0.45, 0.55, 0.025],
  coreV: [0.4, 0.55, 0.025],
  legV: [0.4, 0.55, 0.025],
  minTorsoH: [0.04, 0.07, 0.005],
  minBodyH: [0.15, 0.22, 0.01],
  confN: [6, 10, 1],
};
// legV ikut menyetel legVBack dengan selisih yang sama
function poseCfgApply(pg) {
  const o = {};
  Object.keys(PG_BOUNDS).forEach((k) => {
    const b = PG_BOUNDS[k];
    let v = Number(pg && pg[k]);
    if (!Number.isFinite(v)) v = PG_DEF[k];
    if (k === "confN") v = Math.round(v);
    o[k] = Math.min(b[1], Math.max(b[0], v));
  });
  Object.assign(PG, PG_DEF, o, {
    legVBack: Math.max(0.3, PG_DEF.legVBack + (o.legV - PG_DEF.legV)),
    coreVBack: Math.max(0.3, PG_DEF.coreVBack + (o.coreV - PG_DEF.coreV)),
  });
  return o;
}
// Log titik tubuh tanpa gambar: 13 titik (hidung, bahu-pergelangan tangan, pinggul-pergelangan kaki) x (x, y, visibility)
const POSE_LOG_IDS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const q3 = (x) => String(Math.max(0, Math.min(999, Math.round(x * 999)))).padStart(3, "0"),
  q2 = (x) => String(Math.max(0, Math.min(99, Math.round((Number(x) || 0) * 99)))).padStart(2, "0");
function poseEnc(L) {
  return L
    ? POSE_LOG_IDS.map((i) => {
        const p = L[i] || {};
        return q3(p.x || 0) + q3(p.y || 0) + q2(p.visibility !== undefined ? p.visibility : p.v);
      }).join("")
    : "";
}
function poseDec(s) {
  if (!s || s.length !== POSE_LOG_IDS.length * 8) return null;
  const L = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
  POSE_LOG_IDS.forEach((i, k) => {
    const o = k * 8;
    L[i] = { x: +s.slice(o, o + 3) / 999, y: +s.slice(o + 3, o + 6) / 999, visibility: +s.slice(o + 6, o + 8) / 99 };
  });
  return L;
}
// Ulangi satu analisa dari log dengan ambang PG yang sedang aktif. sub = {w,h,view,fr:[string...]}, dt = jeda antar frame (dtk)
// Hasil: bagian frame yang terpakai (lolos plausible, sah, dan titik inti terlihat) seperti syarat 40% di analisa.
function poseSimSub(sub) {
  const dec = sub._dec || (sub._dec = sub.fr.map(poseDec)),
    w = sub.w,
    h = sub.h,
    dt = sub.dt || 0.125,
    th = sub.view === "belakang" ? 0.35 : 0.5;
  const fr = dec.map((L, i) => ({ t: i * dt, p: L && plausible(L, w, h, { view: sub.view || "auto" }) ? L : null }));
  const cf = poseConfirmSeq(fr, true);
  let ok = 0;
  cf.forEach((f) => {
    const L = f.p;
    if (!L) return;
    if (![11, 12, 23, 24, 25, 26, 27, 28].every((i) => L[i].visibility > th)) return;
    if (
      Math.hypot(((L[11].x + L[12].x - L[23].x - L[24].x) / 2) * w, ((L[11].y + L[12].y - L[23].y - L[24].y) / 2) * h) <
      8
    )
      return;
    ok++;
  });
  return dec.length ? ok / dec.length : 0;
}
// Cari ambang terbaik: sebanyak mungkin analisa yang lolos (>= 40% frame terpakai), tapi tiap langkah yang lebih longgar
// dari bawaan "dihukum" 0.3 analisa, jadi ambang hanya dilonggarkan bila benar-benar menyelamatkan analisa nyata.
// Ada laporan kerangka di benda (ghost) → tidak dilonggarkan; semua ambang dikencangkan 1 langkah (maks. sampai bawaan).
function poseTune(subs, cur, ghosts) {
  const keys = Object.keys(PG_BOUNDS),
    saved = { ...PG },
    start = poseCfgApply(cur || {});
  const loose = (pg) =>
    keys.reduce((s, k) => {
      const b = PG_BOUNDS[k],
        d = (PG_DEF[k] - pg[k]) / b[2];
      return s + Math.max(0, Math.round(d * 1000) / 1000);
    }, 0);
  // rekaman yang hasilnya sama di setelan terlonggar maupun terketat tidak terpengaruh ambang: dihitung sekali saja
  const lo = {},
    hi = {};
  keys.forEach((k) => {
    lo[k] = PG_BOUNDS[k][0];
    hi[k] = PG_BOUNDS[k][1];
  });
  poseCfgApply(lo);
  const vLo = subs.map(poseSimSub);
  poseCfgApply(hi);
  const vHi = subs.map(poseSimSub);
  const fixPass = subs.filter((s, i) => vHi[i] >= 0.4).length,
    live = subs.filter((s, i) => vLo[i] >= 0.4 !== vHi[i] >= 0.4);
  const evalPg = (pg) => {
    poseCfgApply(pg);
    let pass = fixPass,
      used = 0;
    live.forEach((s) => {
      const v = poseSimSub(s);
      used += v;
      if (v >= 0.4) pass++;
    });
    return { pass, used, score: pass - 0.3 * loose(pg) };
  };
  try {
    const base = evalPg(start);
    if (ghosts > 0) {
      const pg = { ...start };
      keys.forEach((k) => {
        const b = PG_BOUNDS[k];
        if (pg[k] < PG_DEF[k]) pg[k] = Math.min(PG_DEF[k], +(pg[k] + b[2]).toFixed(4));
      });
      const r = evalPg(pg),
        full = (p) => {
          poseCfgApply(p);
          return subs.reduce((a, s) => a + poseSimSub(s), 0);
        };
      return { pg, before: { ...base, used: full(start) }, after: { ...r, used: full(pg) }, mode: "tighten" };
    }
    let best = { pg: { ...start }, ...base };
    for (let round = 0; round < 2; round++)
      keys.forEach((k) => {
        const b = PG_BOUNDS[k];
        for (let st = -2; st <= 2; st++) {
          if (!st) continue;
          const v = +(best.pg[k] + st * b[2]).toFixed(4);
          if (v < b[0] - 1e-9 || v > b[1] + 1e-9) continue;
          const pg = { ...best.pg, [k]: v },
            r = evalPg(pg);
          if (r.score > best.score + 1e-9 || (Math.abs(r.score - best.score) < 1e-9 && r.used > best.used + 1e-9))
            best = { pg, ...r };
        }
      });
    const full = (pg) => {
      poseCfgApply(pg);
      return subs.reduce((a, s) => a + poseSimSub(s), 0);
    };
    return {
      pg: best.pg,
      before: { ...base, used: full(start) },
      after: { pass: best.pass, used: full(best.pg), score: best.score },
      mode: "search",
      contested: live.length,
    };
  } finally {
    Object.assign(PG, saved);
  }
}
// ==POSE-GUARD-END==
// ===== LOG TEKNIS & PENYETELAN OTOMATIS =====
// Tiap analisa video mengirim log anonim (angka titik tubuh tanpa gambar/nama, penyebab gagal) ke /api/techlog.
// Super Admin menekan satu tombol: log diuji ulang dengan berbagai ambang, ambang terbaik (dalam batas aman) diterapkan
// ke semua klien, dan log yang sudah dipakai dihapus. Gagal kirim log tidak pernah mengganggu pengguna.
(() => {
  try {
    const c = JSON.parse(localStorage.getItem("pose_cfg") || "null");
    if (c) {
      poseCfgApply(c.pg || {});
      poseCfgVer = c.ver || 0;
    }
  } catch (e) {}
  fetch("/api/techlog?cfg=1", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((c) => {
      if (!c || !c.pg) return;
      poseCfgApply(c.pg);
      poseCfgVer = c.ver || 0;
      try {
        localStorage.setItem("pose_cfg", JSON.stringify({ pg: c.pg, ver: c.ver || 0 }));
      } catch (e) {}
    })
    .catch(() => {});
})();
const tlKeep = (id) => {
  if (id) anaState.lastLogId = id;
};
const tlErr = (e) => (e ? (e.lowValid !== undefined || e._low ? "low" : String(e.message || e).slice(0, 120)) : "");
document.addEventListener(
  "click",
  async (e) => {
    const b = e.target.closest("[data-tl]");
    if (!b) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const a = b.dataset.tl;
    if (a === "ghost") {
      const ref = anaState.lastLogId;
      if (!ref) return;
      anaState.ghostSent = ref;
      draw();
      await techLog("ghost", { ref, mode: anaState.mode });
      toast(
        T(
          "Terima kasih! Laporan dipakai saat penyetelan berikutnya.",
          "Thanks! The report will be used in the next tuning.",
        ),
      );
      return;
    }
    if (a === "reload") {
      tlSt.at = Date.now();
      return tlLoad();
    }
    if (a === "tune") return tlTune();
    if (a === "rollback") return tlRollback();
    if (a === "copy") {
      const txt = tlText();
      try {
        await navigator.clipboard.writeText(txt);
        toast(T("Ringkasan disalin", "Summary copied"));
      } catch (x) {
        prompt(T("Salin teks di bawah ini:", "Copy the text below:"), txt);
      }
    }
  },
  true,
);

// ---- halaman Super Admin ----
const tlSt = { at: 0, busy: false, data: null, err: "", msg: "", res: null };
const TL_LBL = {
  meanV: ["Kejelasan rata-rata titik tubuh", "Average body-point clarity"],
  meanVBack: ["Kejelasan rata-rata (kamera dari belakang)", "Average clarity (camera behind)"],
  coreV: ["Kejelasan bahu & pinggul", "Shoulder & hip clarity"],
  legV: ["Kejelasan lutut & pergelangan kaki", "Knee & ankle clarity"],
  minTorsoH: ["Ukuran badan minimal (torso / tinggi layar)", "Minimum body size (torso / frame height)"],
  minBodyH: ["Tinggi badan minimal (kepala–kaki / tinggi layar)", "Minimum body height (head–feet / frame height)"],
  confN: ["Frame berturut-turut untuk konfirmasi", "Consecutive frames to confirm"],
};
const tlFmt = (k, v) =>
  k === "confN"
    ? String(Math.round(v))
    : k === "minTorsoH" || k === "minBodyH"
      ? Math.round(v * 1000) / 10 + "%"
      : (+v).toFixed(3).replace(/0$/, "");
const tlDate = (t) => (t ? new Date(t + 7 * 3600e3).toISOString().slice(0, 16).replace("T", " ") : "–");
async function tlLoad() {
  tlSt.busy = true;
  tlSt.err = "";
  draw();
  try {
    const r = await fetch("/api/techlog", { headers: __hdr(), cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "HTTP " + r.status);
    tlSt.data = d;
  } catch (e) {
    tlSt.err = e.message || String(e);
  }
  tlSt.busy = false;
  draw();
}
function tlSum(d) {
  const logs = (d && d.logs) || [],
    ana = logs.filter((l) => l.kind === "ana"),
    err = logs.filter((l) => l.kind === "err"),
    gh = logs.filter((l) => l.kind === "ghost");
  const subs = [];
  ana.forEach((l) => ((l.rec && l.rec.subs) || []).forEach((s) => subs.push({ l, s })));
  const rej = { vis: 0, small: 0, legs: 0, pose: 0 };
  let fn = 0,
    fnone = 0;
  ana.forEach((l) => {
    const g = l.rec && l.rec.dg;
    if (!g) return;
    fn += g.n || 0;
    fnone += g.none || 0;
    Object.keys(rej).forEach((k) => (rej[k] += (g.rej && g.rej[k]) || 0));
  });
  const byMode = {};
  subs.forEach(({ l, s }) => {
    const k =
      (l.rec.mode || "?") +
      " · " +
      (l.rec.src === "live" ? T("kamera live", "live camera") : T("unggah", "upload")) +
      (l.rec.multi ? " · " + T("banyak orang", "multi") : "");
    const o = byMode[k] || (byMode[k] = { n: 0, f: 0 });
    o.n++;
    if (!s.ok) o.f++;
  });
  const errs = {};
  err.forEach((l) => {
    const k = (l.rec && l.rec.msg) || "?";
    const o = errs[k] || (errs[k] = { n: 0, last: 0, src: l.rec.src, view: l.rec.view, clubs: new Set() });
    o.n++;
    o.last = Math.max(o.last, l.t);
    o.clubs.add(l.clubId);
  });
  const tune = [];
  ana.slice(0, 150).forEach((l) =>
    ((l.rec && l.rec.subs) || []).forEach((s) => {
      if (s.fr && s.fr.length && l.rec.w && l.rec.h)
        tune.push({ w: l.rec.w, h: l.rec.h, view: l.rec.view, dt: l.rec.dt, fr: s.fr });
    }),
  );
  return { logs, ana, err, gh, subs, fail: subs.filter((x) => !x.s.ok), rej, fn, fnone, byMode, errs, tune };
}
async function tlTune() {
  const d = tlSt.data;
  if (!d || tlSt.busy) return;
  const S = tlSum(d);
  if (S.tune.length < 5)
    return toast(
      T(
        "Data belum cukup: minimal 5 rekaman analisa video unggahan.",
        "Not enough data: at least 5 uploaded-video analyses.",
      ),
    );
  tlSt.busy = true;
  tlSt.err = "";
  tlSt.msg = T(
    "Menguji ulang " + S.tune.length + " rekaman dengan berbagai ambang... (jangan tutup halaman)",
    "Re-testing " + S.tune.length + " recordings with different thresholds... (keep this page open)",
  );
  draw();
  await new Promise((r) => setTimeout(r, 60));
  try {
    const cur = (d.cfg && d.cfg.pg) || {},
      t = poseTune(S.tune, cur, S.gh.length);
    const curFull = {};
    Object.keys(PG_BOUNDS).forEach((k) => (curFull[k] = k in cur ? cur[k] : PG_DEF[k]));
    const changes = Object.keys(PG_BOUNDS)
      .filter((k) => Math.abs(curFull[k] - t.pg[k]) > 1e-9)
      .map((k) => ({ k, from: curFull[k], to: t.pg[k] }));
    const errTop = Object.entries(S.errs)
      .sort((a, b) => b[1].n - a[1].n)
      .slice(0, 10)
      .map(([msg, o]) => ({ msg, n: o.n, src: o.src, view: o.view }));
    const report = {
      subs: S.tune.length,
      ghosts: S.gh.length,
      mode: t.mode,
      before: { pass: t.before.pass, used: Math.round((t.before.used / S.tune.length) * 100) },
      after: { pass: t.after.pass, used: Math.round((t.after.used / S.tune.length) * 100) },
      changes,
      rej: S.rej,
      frames: S.fn,
      errTop,
      logs: S.logs.length,
    };
    const before = Math.max(...S.logs.map((l) => l.t || 0));
    const r = await fetch("/api/techlog", {
      method: "POST",
      headers: __hdr({ "content-type": "application/json" }),
      body: JSON.stringify({ action: "apply", pg: t.pg, before, report }),
    });
    const o = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(o.error || "HTTP " + r.status);
    poseCfgApply(o.cfg.pg);
    poseCfgVer = o.cfg.ver;
    try {
      localStorage.setItem("pose_cfg", JSON.stringify({ pg: o.cfg.pg, ver: o.cfg.ver }));
    } catch (x) {}
    tlSt.res = { ...report, deleted: o.deleted, ver: o.cfg.ver };
    toast(T("✓ Penyetelan selesai & diterapkan ke semua klien", "✓ Tuning done & applied to all clients"));
  } catch (e) {
    tlSt.err = e.message || String(e);
  }
  tlSt.busy = false;
  tlSt.msg = "";
  tlSt.at = Date.now();
  await tlLoad();
}
async function tlRollback() {
  if (tlSt.busy || !confirm(T("Kembalikan ambang ke setelan sebelumnya?", "Restore the previous thresholds?"))) return;
  tlSt.busy = true;
  draw();
  try {
    const r = await fetch("/api/techlog", {
      method: "POST",
      headers: __hdr({ "content-type": "application/json" }),
      body: JSON.stringify({ action: "rollback" }),
    });
    const o = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(o.error || "HTTP " + r.status);
    poseCfgApply(o.cfg.pg || {});
    poseCfgVer = o.cfg.ver;
    try {
      localStorage.setItem("pose_cfg", JSON.stringify({ pg: o.cfg.pg || {}, ver: o.cfg.ver }));
    } catch (x) {}
    tlSt.res = null;
    toast(T("Setelan sebelumnya dipulihkan", "Previous settings restored"));
  } catch (e) {
    tlSt.err = e.message || String(e);
  }
  tlSt.busy = false;
  tlSt.at = Date.now();
  await tlLoad();
}
function tlText() {
  const d = tlSt.data || {},
    S = tlSum(d),
    cfg = d.cfg || {},
    pg = cfg.pg || {},
    L = [];
  L.push("RINGKASAN LOG TEKNIS DOJANG HQ (" + tlDate(Date.now()) + ")");
  L.push(
    "Analisa tercatat: " +
      S.subs.length +
      " (gagal " +
      S.fail.length +
      "), laporan kerangka di benda: " +
      S.gh.length +
      ", error aplikasi: " +
      S.err.length,
  );
  L.push(
    "Per jenis: " +
      Object.entries(S.byMode)
        .map(([k, o]) => k + " " + o.f + "/" + o.n + " gagal")
        .join("; "),
  );
  if (S.fn)
    L.push(
      "Frame ditolak penyaring (dari " +
        S.fn +
        " frame): " +
        Object.entries(S.rej)
          .map(([k, v]) => k + " " + Math.round((v / S.fn) * 100) + "%")
          .join(", ") +
        ", tanpa orang " +
        Math.round((S.fnone / S.fn) * 100) +
        "%",
    );
  L.push(
    "Ambang aktif v" +
      (cfg.ver || 0) +
      ": " +
      Object.keys(PG_BOUNDS)
        .map((k) => k + "=" + (k in pg ? pg[k] : PG_DEF[k]))
        .join(", "),
  );
  const top = Object.entries(S.errs)
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, 10);
  if (top.length) {
    L.push("Error aplikasi teratas:");
    top.forEach(([m, o]) =>
      L.push("- (" + o.n + "x, " + o.clubs.size + " klub, menu " + (o.view || "?") + ", " + (o.src || "?") + ") " + m),
    );
  }
  const ex = S.err.find((l) => l.rec && l.rec.stack);
  if (ex) L.push("Contoh stack: " + ex.rec.stack.slice(0, 500));
  return L.join("\n");
}
V.tlg = () => {
  if (__role !== "superadmin" || __club) return V.dash();
  if (!tlSt.busy && (!tlSt.at || Date.now() - tlSt.at > 30000)) {
    tlSt.at = Date.now();
    setTimeout(tlLoad, 0);
  }
  const d = tlSt.data,
    S = tlSum(d),
    cfg = (d && d.cfg) || { pg: {} },
    pg = cfg.pg || {},
    hist = (d && d.history) || [];
  const kpi = (v, l) => `<div class="kpi"><strong>${v}</strong>${l}</div>`;
  const pct = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "–");
  let h = `${langBarHtml()}<div class="top"><div><h1>🧠 ${T("Log Teknis & Penyetelan Otomatis", "Tech Log & Auto-Tuning")}</h1><span class="mu">${T("Log Analisa Video dari semua dojang (angka titik tubuh tanpa gambar/nama). Disimpan maks. 60 hari, dihapus setelah dipakai menyetel.", "Video Analysis logs from all dojangs (body-point numbers, no images/names). Kept up to 60 days, deleted after tuning.")}</span></div></div>`;
  if (tlSt.err) h += `<div class="sec"><span class="pill warn">${esc(tlSt.err)}</span></div>`;
  if (!d) {
    return h + `<div class="sec"><p class="mu">${tlSt.busy ? T("Memuat log...", "Loading logs...") : ""}</p></div>`;
  }
  h += `<div class="kpis" style="margin:0 0 16px;grid-template-columns:repeat(auto-fit,minmax(140px,1fr))">${kpi(S.subs.length, T("Analisa tercatat", "Analyses logged"))}${kpi(S.fail.length + ` <small style="font-size:14px">(${pct(S.fail.length, S.subs.length)})</small>`, T("Gagal terbaca", "Failed to read"))}${kpi(S.gh.length, T("Laporan kerangka di benda", "Skeleton-on-object reports"))}${kpi(S.err.length, T("Error aplikasi", "App errors"))}</div>`;
  // tombol utama
  const can = S.tune.length >= 5 && !tlSt.busy;
  h += `<div class="sec"><h2>⚙️ ${T("Penyetelan otomatis", "Auto-tuning")}</h2><p class="mu" style="margin:0 0 10px;font-size:13.5px">${T("Satu klik: semua rekaman di log diuji ulang dengan berbagai ambang penyaring. Ambang dilonggarkan hanya bila menyelamatkan analisa yang gagal, tidak pernah melewati batas aman (supaya kerangka di benda tetap tertolak). Ada laporan kerangka di benda → ambang dikencangkan kembali. Hasil langsung berlaku untuk semua klien, log yang dipakai dihapus.", "One click: every logged recording is re-tested with different filter thresholds. Thresholds are loosened only when that rescues failed analyses, never beyond safe limits (so skeletons on objects stay rejected). Skeleton-on-object reports → thresholds are tightened back. Applies to all clients immediately; used logs are deleted.")}</p>
      <p style="display:flex;gap:8px;flex-wrap:wrap;margin:0"><button class="btn" data-tl="tune" ${can ? "" : "disabled"}>🧠 ${tlSt.busy && tlSt.msg ? esc(tlSt.msg) : T("Pelajari log & setel otomatis", "Learn from logs & auto-tune")}</button><button class="btn ghost" data-tl="copy">📋 ${T("Salin ringkasan untuk Claude", "Copy summary for Claude")}</button><button class="btn ghost" data-tl="reload" ${tlSt.busy ? "disabled" : ""}>🔄 ${T("Muat ulang", "Reload")}</button>${hist.length ? `<button class="btn ghost dn" data-tl="rollback" ${tlSt.busy ? "disabled" : ""}>↩️ ${T("Kembalikan setelan sebelumnya", "Restore previous settings")}</button>` : ""}</p>
      ${S.tune.length < 5 ? `<p class="mu" style="margin:8px 0 0;font-size:12.5px">${T("Butuh minimal 5 rekaman analisa video unggahan (sekarang " + S.tune.length + ").", "Needs at least 5 uploaded-video analyses (now " + S.tune.length + ").")}</p>` : ""}</div>`;
  const R = tlSt.res;
  if (R)
    h += `<div class="sec" style="border-top:4px solid var(--ok)"><h2>✓ ${T("Hasil penyetelan", "Tuning result")} (v${R.ver})</h2><p style="margin:0 0 8px">${T("Diuji pada " + R.subs + " rekaman. Analisa lolos: ", "Tested on " + R.subs + " recordings. Analyses passing: ")}<b>${R.before.pass} → ${R.after.pass}</b> · ${T("frame terpakai rata-rata", "average frames used")}: <b>${R.before.used}% → ${R.after.used}%</b></p>${R.mode === "tighten" ? `<div class="note">👻 ${T("Ada " + R.ghosts + " laporan kerangka di benda, jadi ambang dikencangkan kembali ke arah bawaan.", "There were " + R.ghosts + " skeleton-on-object reports, so thresholds were tightened back toward the defaults.")}</div>` : ""}${R.changes.length ? `<div style="overflow-x:auto"><table style="width:100%;font-size:13.5px"><thead><tr><th align="left">${T("Ambang", "Threshold")}</th><th align="left">${T("Sebelum", "Before")}</th><th align="left">${T("Sesudah", "After")}</th></tr></thead><tbody>${R.changes.map((c) => `<tr><td>${esc(T(...TL_LBL[c.k]))}</td><td>${tlFmt(c.k, c.from)}</td><td><b>${tlFmt(c.k, c.to)}</b></td></tr>`).join("")}</tbody></table></div>` : `<p class="mu" style="margin:0">${T("Tidak ada ambang yang perlu diubah: setelan sekarang sudah yang terbaik untuk data ini.", "No threshold needed changing: the current settings are already best for this data.")}</p>`}<p class="mu" style="margin:8px 0 0;font-size:12.5px">${T(R.deleted + " log yang sudah dipakai dihapus.", R.deleted + " used logs deleted.")}</p></div>`;
  // ambang aktif
  h += `<div class="sec"><h2>🎚️ ${T("Ambang aktif", "Active thresholds")} <span class="pill">v${cfg.ver || 0}${cfg.at ? " · " + tlDate(cfg.at) : ""}</span></h2><div style="overflow-x:auto"><table style="width:100%;font-size:13.5px"><thead><tr><th align="left">${T("Ambang", "Threshold")}</th><th align="left">${T("Bawaan", "Default")}</th><th align="left">${T("Aktif", "Active")}</th><th align="left">${T("Batas aman", "Safe range")}</th></tr></thead><tbody>${Object.keys(
    PG_BOUNDS,
  )
    .map((k) => {
      const v = k in pg ? pg[k] : PG_DEF[k],
        b = PG_BOUNDS[k];
      return `<tr><td>${esc(T(...TL_LBL[k]))}</td><td>${tlFmt(k, PG_DEF[k])}</td><td>${Math.abs(v - PG_DEF[k]) > 1e-9 ? "<b>" + tlFmt(k, v) + "</b>" : tlFmt(k, v)}</td><td class="mu">${tlFmt(k, b[0])}–${tlFmt(k, b[1])}</td></tr>`;
    })
    .join("")}</tbody></table></div></div>`;
  // penyebab gagal & per jenis
  const RJ = {
    vis: T("Titik tubuh kurang jelas (buram/cepat/gelap)", "Unclear body points (blur/fast/dark)"),
    small: T("Badan terlalu kecil", "Body too small"),
    legs: T("Kaki tidak utuh", "Legs not fully visible"),
    pose: T("Bentuk badan tidak wajar", "Implausible body shape"),
  };
  h += `<div class="sec"><h2>🔎 ${T("Penyebab frame ditolak", "Why frames were rejected")}</h2>${
    S.fn
      ? Object.keys(RJ)
          .map(
            (k) =>
              `<div class="row" style="justify-content:space-between"><span>${RJ[k]}</span><b>${pct(S.rej[k], S.fn)}</b></div>`,
          )
          .join("") +
        `<div class="row" style="justify-content:space-between"><span>${T("Tidak ada orang terdeteksi", "No person detected")}</span><b>${pct(S.fnone, S.fn)}</b></div><p class="mu" style="margin:8px 0 0;font-size:12.5px">${T("Persen dari " + S.fn + " frame yang dianalisa.", "Percent of " + S.fn + " analyzed frames.")}</p>`
      : `<p class="mu" style="margin:0">${T("Belum ada data.", "No data yet.")}</p>`
  }</div>`;
  const bm = Object.entries(S.byMode);
  if (bm.length)
    h += `<div class="sec"><h2>📊 ${T("Per jenis analisa", "By analysis type")}</h2>${bm.map(([k, o]) => `<div class="row" style="justify-content:space-between"><span>${esc(k)}</span><span><b>${o.f}</b> / ${o.n} ${T("gagal", "failed")} (${pct(o.f, o.n)})</span></div>`).join("")}</div>`;
  const top = Object.entries(S.errs)
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, 10);
  h += `<div class="sec"><h2>🐞 ${T("Error aplikasi", "App errors")}</h2>${top.length ? top.map(([m, o]) => `<div style="border-top:1px solid var(--ln);padding:8px 0"><b>${o.n}×</b> <span class="mu" style="font-size:12.5px">${o.clubs.size} ${T("klub", "club(s)")} · ${T("menu", "menu")} ${esc(o.view || "?")} · ${esc(o.src || "")} · ${tlDate(o.last)}</span><div style="font-family:ui-monospace,monospace;font-size:12.5px;overflow-wrap:anywhere">${esc(m)}</div></div>`).join("") + `<p class="mu" style="margin:8px 0 0;font-size:12.5px">${T("Error kode tidak bisa diperbaiki otomatis. Tekan “Salin ringkasan untuk Claude”, lalu tempel ke sesi Claude untuk diperbaiki.", "Code errors can't be fixed automatically. Press “Copy summary for Claude” and paste it into a Claude session to get them fixed.")}</p>` : `<p class="mu" style="margin:0">${T("Tidak ada error tercatat. 🎉", "No errors logged. 🎉")}</p>`}</div>`;
  return h;
};
const MP_MODEL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task";
let _poseLm = null,
  _poseCPU = false;
const _isIOS = () =>
  /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const _tmo = (p, ms, msg) =>
  new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error(msg)), ms);
    Promise.resolve(p).then(
      (v) => {
        clearTimeout(t);
        res(v);
      },
      (e) => {
        clearTimeout(t);
        rej(e);
      },
    );
  });
let _poseLoading = null;
async function loadPose(progress) {
  if (_poseLm) return _poseLm;
  const say = (m) => {
    try {
      progress && progress(m);
    } catch (e) {}
  };
  if (_poseLoading) {
    say(T("Memuat model deteksi gerakan...", "Loading motion model..."));
    return _poseLoading;
  }
  _poseLoading = (async () => {
    try {
      say(
        T("Memuat model deteksi gerakan (sekali saja, ±5–20 detik)...", "Loading motion model (one time, ~5–20 s)..."),
      );
      let mod = null,
        base = "";
      // hanya versi yang dikunci: ini kode yang dijalankan di halaman admin (token login ada di sini), jadi tidak boleh ikut "latest"
      for (const ver of ["0.10.14"]) {
        try {
          base = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@" + ver;
          mod = await _tmo(import(base + "/vision_bundle.mjs"), 20000, "timeout");
          break;
        } catch (e) {
          mod = null;
        }
      }
      if (!mod)
        throw new Error(
          T(
            "Model deteksi gerakan gagal dimuat dari internet (cdn.jsdelivr.net). Periksa koneksi, VPN, atau pemblokir iklan, lalu coba lagi.",
            "The motion model failed to load from the internet (cdn.jsdelivr.net). Check your connection, VPN or ad-blocker, then try again.",
          ),
        );
      const fs = await _tmo(
        mod.FilesetResolver.forVisionTasks(base + "/wasm"),
        25000,
        T(
          "Mesin deteksi gerakan tidak selesai dimuat. Periksa koneksi internet lalu coba lagi.",
          "The motion engine did not finish loading. Check your connection and try again.",
        ),
      );
      const mk = (d) =>
        mod.PoseLandmarker.createFromOptions(fs, {
          baseOptions: { modelAssetPath: MP_MODEL, delegate: d },
          runningMode: "IMAGE",
          numPoses: 1,
        });
      const first = _isIOS() || _poseCPU ? "CPU" : "GPU";
      try {
        _poseLm = await _tmo(mk(first), first === "GPU" ? 30000 : 60000, "timeout");
      } catch (e) {
        if (first === "CPU")
          throw new Error(
            T(
              "Model deteksi gerakan tidak selesai dimuat (storage.googleapis.com). Periksa koneksi internet lalu coba lagi.",
              "The motion model did not finish loading (storage.googleapis.com). Check your connection and try again.",
            ),
          );
        _poseCPU = true;
        say(T("Mencoba mode kompatibel (CPU)...", "Trying compatibility mode (CPU)..."));
        _poseLm = await _tmo(
          mk("CPU"),
          60000,
          T(
            "Model deteksi gerakan tidak selesai dimuat (storage.googleapis.com). Periksa koneksi internet lalu coba lagi.",
            "The motion model did not finish loading (storage.googleapis.com). Check your connection and try again.",
          ),
        );
      }
      return _poseLm;
    } finally {
      _poseLoading = null;
    }
  })();
  return _poseLoading;
}
// Foto "orang yang dianalisa": satu frame tengah dengan kotak + kerangka di orang yang dibaca AI,
// supaya pelatih tahu siapa yang dianalisa saat ada lebih dari satu orang di video.
async function poseWho(v, w, h, fr) {
  try {
    const ok = fr.filter((f) => f.p);
    if (!ok.length) return null;
    const f = ok[Math.floor(ok.length / 2)];
    if (Math.abs(v.currentTime - f.t) > 0.02)
      await new Promise((res) => {
        const tm = setTimeout(res, 4000);
        v.onseeked = () => {
          clearTimeout(tm);
          res();
        };
        v.currentTime = f.t;
      });
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const c = cv.getContext("2d");
    c.drawImage(v, 0, 0, w, h);
    const q = f.p,
      vis = q.filter((p) => p.v > 0.3);
    if (vis.length < 6) return null;
    const pad = Math.max(6, w / 80),
      x0 = Math.min(...vis.map((p) => p.x)) - pad,
      x1 = Math.max(...vis.map((p) => p.x)) + pad,
      y0 = Math.min(...vis.map((p) => p.y)) - pad,
      y1 = Math.max(...vis.map((p) => p.y)) + pad;
    c.lineWidth = Math.max(3, w / 160);
    c.strokeStyle = c.fillStyle = "#00e676";
    c.strokeRect(x0, y0, x1 - x0, y1 - y0);
    c.beginPath();
    LIVE_SKEL.forEach(([a, b]) => {
      if (q[a] && q[b] && q[a].v > 0.3 && q[b].v > 0.3) {
        c.moveTo(q[a].x, q[a].y);
        c.lineTo(q[b].x, q[b].y);
      }
    });
    c.stroke();
    const fs = Math.max(13, Math.round(w / 38));
    c.font = "700 " + fs + "px sans-serif";
    const lb = T("Dianalisa", "Analyzed"),
      lw = c.measureText(lb).width + 12;
    c.fillRect(x0, Math.max(0, y0 - fs - 8), lw, fs + 8);
    c.fillStyle = "#000";
    c.fillText(lb, x0 + 6, Math.max(0, y0 - fs - 8) + fs);
    return cv.toDataURL("image/jpeg", 0.8);
  } catch (e) {
    return null;
  }
}
function whoHtml() {
  const x = anaState.who;
  if (!x || x.file !== anaState.file || !x.url) return "";
  return `<div class="sec"><h2>👤 ${T("Orang yang dianalisa", "Person analyzed")}</h2><img src="${x.url}" alt="" style="max-width:100%;max-height:340px;border-radius:10px;display:block"><p class="mu" style="font-size:13px;margin:8px 0 0">${T("Kotak hijau = orang yang dibaca AI.", "Green box = the person the AI read.")} ${ROLE === "owner" ? T("Kalau salah orang (ada lebih dari satu di video), pilih “Banyak orang” supaya bisa memilih sendiri.", "If it is the wrong person (more than one in the video), choose “Several people” to pick yourself.") : T("Kalau salah orang, rekam ulang dengan satu orang di layar.", "If it is the wrong person, record again with only one person in view.")}</p></div>`;
}
async function poseAnalyze(file, mode, st, progress) {
  progress(T("Memuat model deteksi gerakan (sekali saja)...", "Loading motion model (one time)..."));
  let lm = await loadPose(progress);
  try {
    await lm.setOptions({ numPoses: 1 });
  } catch (e) {}
  const url = URL.createObjectURL(file),
    v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  try {
    await new Promise((res, rej) => {
      v.onloadedmetadata = res;
      v.onerror = () =>
        rej(new Error(T("Video tidak bisa dibaca (coba format MP4)", "Cannot read the video (try MP4)")));
    });
    try {
      await v.play();
      v.pause();
    } catch (e) {}
    const dur = v.duration;
    if (!isFinite(dur) || dur < 2) throw new Error(T("Video terlalu pendek atau rusak", "Video too short or broken"));
    const n = poseN(dur);
    const sc = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)),
      w = Math.round(v.videoWidth * sc),
      h = Math.round(v.videoHeight * sc);
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext("2d"),
      pts = [],
      ts = [],
      vw = window.__anaView || "auto",
      dg = poseDiag(),
      zs = { n },
      encs = [];
    for (let i = 0; i < n; i++) {
      const tt = dur * (0.02 + (0.96 * i) / (n - 1));
      await new Promise((res) => {
        const tm = setTimeout(res, 6000);
        v.onseeked = () => {
          clearTimeout(tm);
          res();
        };
        v.currentTime = tt;
      });
      ctx.drawImage(v, 0, 0, w, h);
      let r;
      try {
        r = lm.detect(cv);
      } catch (e) {
        if (_poseCPU) throw e;
        _poseCPU = true;
        _poseLm = null;
        lm = await loadPose();
        r = lm.detect(cv);
      }
      // frame biasa gagal (orang jauh / kecil): poseReadFrame mencari dengan zoom di resolusi asli
      const { L, ok: okF } = poseReadFrame(r, w, h, vw, lm, v, zs, dg);
      encs.push(poseEnc(L));
      pts.push(okF ? L.map((p) => ({ x: p.x * w, y: p.y * h, v: p.visibility })) : null);
      ts.push(tt);
      if (i % 5 === 0) progress(T("Menganalisa gerakan ", "Analyzing motion ") + Math.round((i / n) * 100) + "%");
    }
    // subjek baru sah setelah 8 frame berturut-turut lolos plausible(); frame sebelum itu tidak dipakai
    const cf = poseConfirmSeq(
      pts.map((p, i) => ({ t: ts[i], p })),
      true,
    );
    anaState.who = null;
    const whoUrl = await poseWho(v, w, h, cf);
    const lg = (ok, e, valid) =>
      techLog("ana", {
        mode,
        src: "upload",
        multi: false,
        view: vw,
        dur: Math.round(dur * 10) / 10,
        n,
        w,
        h,
        dt: +((dur * 0.96) / (n - 1)).toFixed(4),
        dg,
        subs: [{ ok, err: tlErr(e), valid, fr: encs.slice(0, 240) }],
      }).then(tlKeep);
    try {
      const res = poseScore(
        cf.map((f) => f.p),
        mode,
        st,
        dur,
        null,
        ts,
      );
      lg(true, null, res.data && res.data.conf / 100);
      anaState.who = { url: whoUrl, file };
      return res;
    } catch (e) {
      lg(false, e, e.lowValid);
      if (e.lowValid !== undefined) e.message = poseDiagMsg(dg, e.lowValid);
      throw e;
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}
// Pesan bila badan kurang terbaca: sebut penyebab utamanya supaya pelatih tahu harus memperbaiki apa.
// dg = poseDiag(), valid = bagian frame yang terbaca (0..1), trk = {seen, ok, n} untuk mode banyak orang (opsional)
function poseDiagMsg(dg, valid, trk) {
  const pc = (x) => Math.round(x * 100) + "%",
    out = [
      T(
        "Hanya " + pc(valid) + " bagian video yang tubuhnya terbaca jelas (minimal 40%).",
        "Only " + pc(valid) + " of the video had a clearly readable body (at least 40% needed).",
      ),
    ];
  if (dg && dg.n) {
    const R = dg.rej,
      top = Object.keys(R).sort((a, b) => R[b] - R[a])[0],
      sh = R[top] / dg.n;
    if (dg.none / dg.n >= 0.3)
      out.push(
        T(
          "Di " +
            pc(dg.none / dg.n) +
            " frame tidak ada orang yang terdeteksi sama sekali: cek cahaya, dan pastikan badan tidak terpotong tepi layar.",
          "In " +
            pc(dg.none / dg.n) +
            " of frames no person was detected at all: check lighting and keep bodies inside the frame.",
        ),
      );
    if (sh >= 0.15)
      out.push(
        {
          vis: T(
            "Di " +
              pc(sh) +
              " frame titik tubuh kurang jelas. Penyebab paling sering: video buram, gerakan sangat cepat, atau cahaya kurang. Rekam ulang dengan HP diam (tidak digenggam sambil jalan), tempat terang, dan kalau bisa 60 fps.",
            "In " +
              pc(sh) +
              " of frames body points were unclear. Most common causes: blurry video, very fast motion or poor light. Re-record with the phone held still, bright light and 60 fps if possible.",
          ),
          small: T(
            "Di " +
              pc(sh) +
              " frame badan terlalu kecil di layar: dekatkan kamera atau zoom sampai tinggi badan minimal ±1/4 layar. Aplikasi sudah mencoba zoom otomatis, tapi di video asli badan kurang dari ±100 piksel (terlalu jauh atau resolusi rendah): rekam ulang lebih dekat atau pakai resolusi 1080p.",
            "In " +
              pc(sh) +
              " of frames the body was too small: move closer or zoom until the body is at least about 1/4 of the screen height. Auto-zoom was tried, but the body was under ~100 pixels in the original video (too far or low resolution): re-record closer or at 1080p.",
          ),
          legs: T(
            "Di " + pc(sh) + " frame kaki tidak terlihat utuh: pastikan kepala sampai kaki masuk layar.",
            "In " + pc(sh) + " of frames the legs were not fully visible: keep head to feet inside the frame.",
          ),
          pose: T(
            "Di " + pc(sh) + " frame bentuk badan terbaca tidak wajar, sering karena tertutup lawan atau orang lain.",
            "In " +
              pc(sh) +
              " of frames the body shape read as implausible, often because it was blocked by the opponent or someone else.",
          ),
        }[top],
      );
  }
  if (trk && trk.n) {
    if (trk.seen / trk.n < 0.5 && (!dg || !dg.n || dg.ok / dg.n >= 0.6))
      out.push(
        T(
          "Orang ini hanya terlacak di " +
            pc(trk.seen / trk.n) +
            " video: sering tertutup lawan, keluar layar, atau tertukar dengan orang lain. Coba pilih titik video saat posisi keduanya jelas terpisah.",
          "This person was only tracked in " +
            pc(trk.seen / trk.n) +
            " of the video: often hidden by the opponent, out of frame or swapped. Try picking a moment where both are clearly apart.",
        ),
      );
    else if (trk.ok < trk.seen * 0.6)
      out.push(
        T(
          "Badan terbaca terputus-putus (jarang 8 frame berturut-turut), biasanya karena video buram.",
          "The body was read only intermittently (rarely 8 frames in a row), usually because of blur.",
        ),
      );
  }
  if (out.length === 1)
    out.push(
      T(
        "Pastikan seluruh badan terlihat dan kamera diam.",
        "Make sure the whole body is visible and the camera is steady.",
      ),
    );
  return out.join(" ");
}
// Haluskan getaran deteksi: median 3 frame per titik tubuh (membuang lonjakan 1 frame)
function poseSmooth(pts) {
  return pts.map((p, i) => {
    const a = pts[i - 1],
      b = pts[i + 1];
    if (!p || !a || !b || a.length !== p.length || b.length !== p.length) return p;
    const med = (x, y, z) => (x > y ? (y > z ? y : x > z ? z : x) : x > z ? x : y > z ? z : y);
    return p.map((q, k) => ({ x: med(a[k].x, q.x, b[k].x), y: med(a[k].y, q.y, b[k].y), v: q.v }));
  });
}
function poseSmoothFr(fr) {
  const sm = poseSmooth(fr.map((f) => f.p));
  return fr.map((f, i) => ({ t: f.t, p: sm[i] }));
}
// Sudut kamera: dari depan / samping / belakang badan. "auto" = ditebak dari pose:
// bahu tampak sempit = samping; wajah (hidung) tidak terlihat atau bahu kiri-kanan terbalik = belakang.
// (viewLbl ada di app-core.js: dipakai juga laporan & Portal Orang Tua)
function poseView(pts) {
  let n = 0,
    side = 0,
    rev = 0;
  const nv = [];
  for (const p of pts || []) {
    if (!p || !p[11] || !p[12] || !p[23] || !p[24]) continue;
    if (Math.min(p[11].v, p[12].v, p[23].v, p[24].v) < 0.35) continue;
    const sh = { x: (p[11].x + p[12].x) / 2, y: (p[11].y + p[12].y) / 2 },
      hp = { x: (p[23].x + p[24].x) / 2, y: (p[23].y + p[24].y) / 2 },
      tor = Math.hypot(sh.x - hp.x, sh.y - hp.y);
    if (tor < 8) continue;
    n++;
    const sw = (p[11].x - p[12].x) / tor;
    if (Math.abs(sw) < 0.35) side++;
    else if (sw < 0) rev++;
    if (p[0]) nv.push(Number(p[0].v) || 0);
  }
  if (n < 5) return "depan";
  if (side / n > 0.5) return "samping";
  nv.sort((a, b) => a - b);
  const nose = nv.length ? nv[Math.floor(nv.length / 2)] : 1;
  return nose < 0.5 || (rev / n > 0.7 && nose < 0.8) ? "belakang" : "depan";
}
function poseScore(pts, mode, st, dur, view, ts) {
  pts = poseSmooth(pts);
  const tAt = (i) => (ts && Number.isFinite(ts[i]) ? ts[i] : (dur * i) / Math.max(1, pts.length - 1));
  const vSel = view || (typeof window !== "undefined" && window.__anaView) || "auto",
    vw = vSel !== "auto" ? vSel : poseView(pts),
    back = vw === "belakang";
  const th = back ? 0.35 : 0.5,
    ok = (p, i) => p[i] && p[i].v > th,
    okW = (p, i) => p[i] && p[i].v > (back ? 0.25 : 0.5),
    d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const ang = (a, b, c) => {
    const x1 = a.x - b.x,
      y1 = a.y - b.y,
      x2 = c.x - b.x,
      y2 = c.y - b.y,
      m = Math.hypot(x1, y1) * Math.hypot(x2, y2);
    return m ? (Math.acos(Math.max(-1, Math.min(1, (x1 * x2 + y1 * y2) / m))) * 180) / Math.PI : 180;
  };
  const rows0 = [];
  pts.forEach((p, i) => {
    if (!p || ![11, 12, 23, 24, 25, 26, 27, 28].every((i) => ok(p, i))) return;
    const sh = { x: (p[11].x + p[12].x) / 2, y: (p[11].y + p[12].y) / 2 },
      hp = { x: (p[23].x + p[24].x) / 2, y: (p[23].y + p[24].y) / 2 },
      tor = d2(sh, hp);
    if (tor < 8) return;
    const kL = (p[26].y - p[27].y) / tor > 0.15,
      kR = (p[25].y - p[28].y) / tor > 0.15,
      hL = (hp.y - p[27].y) / tor,
      hR = (hp.y - p[28].y) / tor,
      both = okW(p, 15) && okW(p, 16);
    rows0.push({
      t: tAt(i),
      tor,
      an: [kinPt(p, 27, back), kinPt(p, 28, back)],
      kL,
      kR,
      hL,
      hR,
      knee: (ang(p[23], p[25], p[27]) + ang(p[24], p[26], p[28])) / 2,
      leg: ((p[27].y + p[28].y) / 2 - hp.y) / tor,
      guard: both ? (hp.y - p[15].y) / tor > 0.35 && (hp.y - p[16].y) / tor > 0.35 : null,
    });
  });
  // Gerbang kinematik (lapis 3): pergelangan kaki yang meloncat > KIN.vMax torso/dtk dibuang sebagai loncatan tracking
  const rows = [];
  let lastA = null;
  rows0.forEach((r) => {
    if (lastA) {
      const dt = r.t - lastA.t;
      if (
        dt > 0 &&
        dt <= PG.confGap &&
        [0, 1].some((s) => r.an[s] && lastA.an[s] && d2(r.an[s], lastA.an[s]) / r.tor / dt > KIN.vMax)
      )
        return;
    }
    rows.push(r);
    lastA = r;
  });
  // tendangan baru dihitung bila pergelangan kaki yang menendang (pergelangan > 0.5, lutut > 0.4) berpindah minimal KIN.dispKick x torso
  // dari titik awalnya; getaran di tempat tidak dihitung. Tinggi tendangan hanya diklasifikasi dari tendangan yang lolos gerbang ini.
  const kk = (r) => (r.kL && !!r.an[0]) || (r.kR && !!r.an[1]);
  for (let a = 0; a < rows.length; ) {
    if (!kk(rows[a])) {
      rows[a].kick = false;
      rows[a].kh = null;
      a++;
      continue;
    }
    let b = a;
    while (b + 1 < rows.length && kk(rows[b + 1])) b++;
    const o = rows[a - 1] || rows[a];
    let pass = false;
    [0, 1].forEach((s) => {
      const s0 = o.an[s] || rows[a].an[s];
      if (!s0) return;
      for (let j = a; j <= b; j++) {
        const r = rows[j];
        if ((s ? r.kR : r.kL) && r.an[s] && d2(r.an[s], s0) / r.tor >= KIN.dispKick) pass = true;
      }
    });
    for (let j = a; j <= b; j++) {
      const r = rows[j],
        gL = pass && r.kL && !!r.an[0],
        gR = pass && r.kR && !!r.an[1];
      r.kick = gL || gR;
      r.kh = gL && gR ? Math.max(r.hL, r.hR) : gL ? r.hL : gR ? r.hR : null;
    }
    a = b + 1;
  }
  const valid = rows.length / pts.length;
  if (valid < 0.4)
    throw Object.assign(
      new Error(
        T(
          "Tubuh murid kurang terdeteksi. Pastikan seluruh badan terlihat, kamera diam, dan hanya ada satu murid di layar.",
          "The student's body was poorly detected. Make sure the whole body is visible, the camera is steady, and only one student is on screen.",
        ),
      ),
      { lowValid: valid },
    );
  const q = (arr, f) => {
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.max(0, Math.floor(f * (s.length - 1))))];
  };
  const lvl = (x, cuts) => 1 + cuts.filter((c) => x >= c).length;
  const kicks = (() => {
    let c = 0,
      run = 0;
    rows.forEach((r) => {
      if (r.kick) run++;
      else {
        if (run >= 2) c++;
        run = 0;
      }
    });
    if (run >= 2) c++;
    return c;
  })();
  const kf = rows.filter((r) => r.kick && r.kh !== null).map((r) => r.kh),
    stand = rows.filter((r) => !r.kick).map((r) => r.knee);
  const expect = 0.35 + 0.075 * (Number(st && st.bi) || 0);
  const kmax = kf.length >= 2 ? q(kf, 0.9) : null,
    k25 = stand.length >= 8 ? q(stand, 0.25) : null;
  const kel = kmax !== null ? lvl(kmax - expect, [-0.35, -0.1, 0.15, 0.4]) : null;
  // dari depan/belakang, tekukan lutut kuda-kuda terlihat memendek -> pakai juga turunnya pinggul (tinggi pinggul saat kuda-kuda dibanding saat berdiri)
  // patokan = saat berdiri tegak; kalau sepanjang rekaman tidak pernah berdiri (atau tidak pernah kuda-kuda), ukuran ini dilewati
  const legs = rows.filter((r) => r.leg > 0.3).map((r) => r.leg),
    legMax = legs.length >= 8 && q(legs, 0.95) - q(legs, 0.1) >= 0.08 ? q(legs, 0.95) : null;
  const hipR = legMax ? rows.filter((r) => !r.kick && r.leg > 0.3).map((r) => r.leg / legMax) : [],
    h25 = hipR.length >= 8 ? q(hipR, 0.25) : null;
  const kekKnee = k25 !== null ? 1 + [170, 160, 150, 135].filter((t) => k25 < t).length : null,
    kekHip = h25 !== null ? 1 + [0.985, 0.965, 0.94, 0.9].filter((c) => h25 < c).length : null;
  const kek =
    vw === "samping" ? kekKnee : kekKnee === null ? kekHip : kekHip === null ? kekKnee : Math.max(kekKnee, kekHip);
  let kyo = null,
    gr = null,
    kpm = null;
  if (mode === "kyorugi") {
    const g = rows.filter((r) => r.guard !== null);
    gr = g.length >= 5 ? g.filter((r) => r.guard).length / g.length : null;
    kpm = kicks / (dur / 60);
    const gs = gr !== null ? lvl(gr, [0.2, 0.4, 0.6, 0.8]) : null,
      ks = lvl(kpm, [0.5, 3, 6, 10]);
    kyo = gs !== null ? Math.round((gs + ks) / 2) : ks;
  }
  const hl = (x) =>
    x < 0.2
      ? T("setinggi pinggang atau lebih rendah", "waist height or lower")
      : x < 0.6
        ? T("sekitar perut hingga dada", "about belly to chest")
        : x < 1
          ? T("sekitar dada hingga bahu", "about chest to shoulder")
          : x < 1.25
            ? T("setinggi bahu hingga wajah", "shoulder to face height")
            : T("setinggi kepala", "head height");
  const notes = [];
  notes.push(
    kmax !== null
      ? T("Tendangan tertinggi ", "Highest kick ") +
          hl(kmax) +
          " (" +
          kicks +
          " " +
          T("tendangan terdeteksi", "kicks detected") +
          ")."
      : T("Tidak ada tendangan yang terlihat jelas.", "No clear kick was visible."),
  );
  if (k25 !== null && vw === "samping")
    notes.push(
      T("Sudut lutut saat kuda-kuda/berdiri sekitar ", "Knee angle in stance about ") + Math.round(k25) + "°.",
    );
  else if (h25 !== null)
    notes.push(
      T("Pinggul turun sekitar ", "Hips lowered about ") +
        Math.max(0, Math.round((1 - h25) * 100)) +
        T("% saat kuda-kuda.", "% in stance."),
    );
  else if (k25 !== null)
    notes.push(
      T("Sudut lutut saat kuda-kuda/berdiri sekitar ", "Knee angle in stance about ") +
        Math.round(k25) +
        "° " +
        T(
          "(dari depan/belakang, lutut bisa tampak lebih lurus dari aslinya).",
          "(from the front/behind, knees can look straighter than they are).",
        ),
    );
  if (gr !== null)
    notes.push(T("Posisi guard terjaga ", "Guard held ") + Math.round(gr * 100) + T("% waktu.", "% of the time."));
  if (kpm !== null) notes.push(Math.round(kpm * 10) / 10 + " " + T("tendangan/menit.", "kicks/min."));
  notes.push(
    T("Sudut kamera: ", "Camera angle: ") +
      viewLbl(vw) +
      (vSel === "auto" ? T(" (terdeteksi otomatis)", " (auto-detected)") : "") +
      ".",
  );
  notes.push(
    T(
      "(Estimasi otomatis dari pose tubuh, bukan penilaian resmi.)",
      "(Automatic estimate from body pose, not an official assessment.)",
    ),
  );
  const saran = [];
  if (kel !== null && kel <= 2)
    saran.push(
      T(
        "Perbanyak peregangan pinggul dan latihan tendangan bertahap untuk menambah tinggi tendangan.",
        "More hip stretching and gradual kicking drills to raise kick height.",
      ),
    );
  if (kek !== null && kek <= 2)
    saran.push(
      T(
        "Latihan kuda-kuda lebih rendah dan squat untuk menguatkan kaki.",
        "Practice deeper stances and squats to build leg strength.",
      ),
    );
  if (gr !== null && gr < 0.4)
    saran.push(
      T(
        "Biasakan tangan tetap di posisi guard saat bergerak dan menendang.",
        "Keep hands in guard position when moving and kicking.",
      ),
    );
  return {
    poomsae: null,
    kyorugi: kyo,
    kekuatan: kek,
    kelenturan: kel,
    disiplin: null,
    catatan: notes.join(" "),
    saran,
    data: {
      kicks,
      kh: kmax,
      knee: k25,
      hip: h25 === null ? null : Math.round(h25 * 100) / 100,
      view: vw,
      guard: gr,
      kpm: kpm === null ? null : Math.round(kpm * 10) / 10,
      conf: Math.round(valid * 100),
      saran: [
        kel !== null && kel <= 2 ? "kel" : "",
        kek !== null && kek <= 2 ? "kek" : "",
        gr !== null && gr < 0.4 ? "grd" : "",
      ].filter(Boolean),
    },
    keyakinan: valid >= 0.8 ? "tinggi" : valid >= 0.6 ? "sedang" : "rendah",
  };
}

function anaFrames(file, n) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file),
      v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    const fail = (m) => {
      URL.revokeObjectURL(url);
      reject(new Error(m));
    };
    v.onerror = () => fail(T("Video tidak bisa dibaca di browser ini", "This browser cannot read the video"));
    v.onloadedmetadata = async () => {
      try {
        const dur = v.duration;
        if (!v.videoWidth || !isFinite(dur) || dur <= 0)
          return fail(T("Video tidak bisa dibaca di browser ini", "This browser cannot read the video"));
        if (dur > 300) return fail(T("Video terlalu panjang (maks 5 menit)", "Video too long (max 5 minutes)"));
        const sc = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)),
          w = Math.round(v.videoWidth * sc),
          h = Math.round(v.videoHeight * sc);
        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        const cx = cv.getContext("2d"),
          out = [];
        for (let i = 0; i < n; i++) {
          await new Promise((r) => {
            const to = setTimeout(r, 8000);
            v.onseeked = () => {
              clearTimeout(to);
              r();
            };
            v.currentTime = Math.min(dur - 0.05, (dur * (i + 0.5)) / n);
          });
          cx.drawImage(v, 0, 0, w, h);
          out.push(cv.toDataURL("image/jpeg", 0.72).split(",")[1]);
        }
        URL.revokeObjectURL(url);
        resolve(out);
      } catch (e) {
        fail(e.message);
      }
    };
    v.src = url;
  });
}
V.ana = () => {
  const act = activeS(),
    pool = act.filter((x) => x.foto),
    hidden = act.length - pool.length;
  const st = pool.find((x) => x.id === anaState.stu) || pool[0];
  if (st) anaState.stu = st.id;
  const modes = [
    ["poomsae", "Poomsae"],
    ["kyorugi", "Kyorugi (sparring)"],
    ["umum", T("Latihan umum", "General training")],
  ];
  const res = anaState.res;
  const intro = `<div class="top"><div><h1>${T("Analisa Video", "Video Analysis")}</h1><span class="mu">${T("Unggah video latihan, AI menilai 5 aspek dan hasilnya langsung masuk ke Penilaian & Grafik Keterampilan.", "Upload a training video; AI scores 5 aspects and the result goes straight into Evaluations & the Skill Chart.")} · ${esc(unitLabel())}</span></div></div>`;
  if (!pool.length)
    return (
      need() +
      intro +
      `<div class="sec"><p class="mu">${T("Belum ada murid aktif dengan izin foto/video orang tua. Centang izin di menu Murid.", "No active students with parental photo/video consent yet. Tick the consent in the Students menu.")}</p></div>`
    );
  const form = `<div class="sec"><div class="f"><div><label>${T("Murid", "Student")}</label><select id="anaStu">${pool.map((x) => `<option value="${x.id}" ${x.id === st.id ? "selected" : ""}>${esc(x._n)} (${esc(x.unit)})</option>`).join("")}</select></div><div><label>${T("Jenis video", "Video type")}</label><select id="anaMode">${modes.map((m) => `<option value="${m[0]}" ${anaState.mode === m[0] ? "selected" : ""}>${m[1]}</option>`).join("")}</select></div><div><label>${T("Mesin analisa", "Analysis engine")}</label><select id="anaEngine"><option value="device" ${anaState.engine !== "cloud" ? "selected" : ""}>${T("Di perangkat ini (gratis, paling privat)", "On this device (free, most private)")}</option><option value="cloud" ${anaState.engine === "cloud" ? "selected" : ""}>${T("AI Cloud (cadangan, kirim gambar kecil)", "AI Cloud (backup, sends small frames)")}</option></select></div></div><div style="margin-top:12px"><label>${T("Video latihan (maks 5 menit, tidak diunggah/disimpan)", "Training video (max 5 min, not uploaded/stored)")}</label><input id="anaFile" type="file" accept="video/*">${anaState.file ? `<p class="mu" style="margin:6px 0 0;font-size:13px">🎞️ ${esc(anaState.file.name)}</p>` : ""}</div>${hidden ? `<p class="mu" style="font-size:12.5px;margin:10px 0 0">${hidden} ${T("murid tidak tampil karena belum ada izin foto/video.", "students hidden: no photo/video consent.")}</p>` : ""}<p style="margin-top:14px"><button class="btn" data-a="anaRun" ${anaState.busy ? "disabled" : ""}>${anaState.busy ? "⏳ " + esc(anaState.msg) : "🎥 " + T("Analisa Sekarang", "Analyze Now")}</button></p>${anaState.err ? `<span class="pill warn">${esc(anaState.err)}</span>` : ""}<p class="mu" style="font-size:12.5px;margin:10px 0 0">${anaState.engine === "cloud" ? T("Yang dikirim ke AI hanya beberapa gambar kecil dari video, plus usia dan sabuk. Nama murid tidak dikirim.", "Only a few small still frames plus age and belt are sent to the AI. The student's name is not sent.") : T("Video diproses langsung di perangkat ini dan tidak dikirim ke mana pun. Yang terukur: tinggi tendangan (Kelenturan), kedalaman kuda-kuda (Kekuatan), dan untuk sparring posisi guard serta jumlah tendangan (Kyorugi). Poomsae dan Disiplin tetap diisi pelatih. Tips: kamera diam, seluruh badan terlihat, satu murid, 10–30 detik.", "The video is processed on this device and sent nowhere. Measured: kick height (Flexibility), stance depth (Strength), and for sparring guard position and kick count (Kyorugi). Poomsae and Discipline are still filled in by the coach. Tips: steady camera, full body visible, one student, 10–30 seconds.")}</p></div>`;
  let out = "";
  if (res) {
    out = `<div class="sec"><h2>✓ ${T("Sudah masuk ke Penilaian & Grafik Keterampilan", "Saved to Evaluations & Skill Chart")} <span class="pill">${T("Keyakinan AI", "AI confidence")}: ${esc(res.keyakinan || "-")}</span></h2><div class="kpis" style="margin:12px 0;grid-template-columns:repeat(auto-fit,minmax(95px,1fr))">${SK_EVAL_FIELDS.map((f) => `<div class="kpi"><strong>${res[f.key] || "–"}</strong>${isEN() ? f.en : f.id}</div>`).join("")}</div>${anaState.saved && anaState.saved.an ? fmtEvalNote({ an: anaState.saved.an }) : `<p style="margin:0 0 8px">${esc(res.catatan || "")}</p>`}<div class="note">${T('Hasil ini estimasi otomatis dan dicatat atas nama "Analisa Video AI". Bisa dibatalkan di sini atau dihapus di menu Penilaian.', 'This is an automatic estimate recorded as "Analisa Video AI". You can undo it here or delete it in Evaluations.')}</div><p style="margin-top:12px"><button class="btn ghost dn" data-a="anaUndo">↩️ ${T("Batalkan penilaian ini", "Undo this evaluation")}</button></p></div>`;
  }
  return need() + intro + form + out;
};

// ===== ANALISA VIDEO: pilih orang di video, banyak murid sekaligus, pilih murid lebih cepat =====
Object.assign(anaState, { pickOn: false, prev: null, prevT: 0.25, sel: [], q: "", multi: null, runId: 0 });
const anaRecent = () => {
  try {
    return JSON.parse(localStorage.getItem("ana_recent") || "[]");
  } catch (e) {
    return [];
  }
};
function anaRecentAdd(id) {
  try {
    localStorage.setItem("ana_recent", JSON.stringify([id, ...anaRecent().filter((x) => x !== id)].slice(0, 6)));
  } catch (e) {}
}
const anaPool = () => activeS().filter((x) => x.foto);
function anaOptsHtml(selId) {
  const pool = anaPool(),
    q = String(anaState.q || "")
      .trim()
      .toLowerCase(),
    rec = anaRecent();
  const list = q
    ? pool.filter(
        (x) =>
          String(x._n || x.n || "")
            .toLowerCase()
            .includes(q) || x.id === selId,
      )
    : pool;
  const rs = list.filter((x) => rec.includes(x.id)).sort((a, b) => rec.indexOf(a.id) - rec.indexOf(b.id)),
    others = list.filter((x) => !rec.includes(x.id));
  const o = (x) =>
    `<option value="${esc(x.id)}" ${x.id === selId ? "selected" : ""}>${esc(x._n)} (${esc(x.unit)})</option>`;
  return (
    (rs.length
      ? `<optgroup label="${T("Terakhir dianalisa", "Recently analyzed")}">${rs.map(o).join("")}</optgroup>`
      : "") +
    (others.length ? `<optgroup label="${T("Semua murid", "All students")}">${others.map(o).join("")}</optgroup>` : "")
  );
}
function anaStuHtml(st) {
  const pool = anaPool(),
    chips = anaRecent()
      .map((id) => pool.find((x) => x.id === id))
      .filter(Boolean)
      .slice(0, 5);
  return `<input id="anaFind" type="search" value="${esc(anaState.q)}" placeholder="🔎 ${T("Cari nama murid...", "Search student name...")}" style="margin-bottom:6px"><select id="anaStu">${anaOptsHtml(st ? st.id : "")}</select>${chips.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${chips.map((x) => `<button type="button" class="btn ghost" data-a="anaChip" data-id="${esc(x.id)}" style="padding:4px 10px;font-size:12.5px">${esc(x._n)}</button>`).join("")}</div>` : ""}`;
}
function poseBox(L) {
  const vis = L.filter((p) => (p.visibility === undefined || p.visibility > 0.3) && p.x > -0.1 && p.x < 1.1);
  if (vis.length < 6) return null;
  const xs = vis.map((p) => p.x),
    ys = vis.map((p) => p.y);
  const x0 = Math.max(0, Math.min(...xs)),
    x1 = Math.min(1, Math.max(...xs)),
    y0 = Math.max(0, Math.min(...ys)),
    y1 = Math.min(1, Math.max(...ys));
  const okp = (i) => L[i] && (L[i].visibility === undefined || L[i].visibility > 0.3);
  const hp =
    okp(23) && okp(24)
      ? { x: (L[23].x + L[24].x) / 2, y: (L[23].y + L[24].y) / 2 }
      : { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, cx: hp.x, cy: hp.y };
}
const anaVideoReady = (v, ms) =>
  new Promise((res, rej) => {
    if (v.readyState >= 1) return res();
    const t = setTimeout(
      () =>
        rej(
          new Error(
            T(
              "Video tidak bisa dibuka (terlalu lama). Coba video lain, sebaiknya MP4 (H.264).",
              "Could not open the video (timed out). Try another video, preferably MP4 (H.264).",
            ),
          ),
        ),
      ms || 20000,
    );
    v.onloadedmetadata = () => {
      clearTimeout(t);
      res();
    };
    v.onerror = () => {
      clearTimeout(t);
      rej(new Error(T("Video tidak bisa dibaca (coba format MP4)", "Cannot read the video (try MP4)")));
    };
  });
async function anaPreview(tr) {
  const file = anaState.file;
  if (!file) return;
  const myId = ++anaState.runId;
  const say = (m) => {
    if (myId !== anaState.runId) return;
    anaState.msg = m;
    const el = document.getElementById("anaPickMsg");
    if (el) el.textContent = m;
  };
  anaState.busy = true;
  anaState.err = "";
  anaState.prev = null;
  say(T("Menyiapkan...", "Preparing..."));
  draw();
  let url = "";
  try {
    const lm = await loadPose(say);
    if (myId !== anaState.runId) return;
    say(T("Membaca video...", "Reading the video..."));
    url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.src = url;
    await anaVideoReady(v);
    try {
      await _tmo(v.play(), 3000, "x");
      v.pause();
    } catch (e) {}
    const dur = v.duration;
    if (!isFinite(dur) || dur < 2) throw new Error(T("Video terlalu pendek atau rusak", "Video too short or broken"));
    say(T("Mencari orang di video...", "Finding people in the video..."));
    const sc = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)),
      w = Math.round(v.videoWidth * sc),
      h = Math.round(v.videoHeight * sc);
    await new Promise((res) => {
      const tm = setTimeout(res, 6000);
      v.onseeked = () => {
        clearTimeout(tm);
        res();
      };
      v.currentTime = dur * (0.02 + 0.96 * tr);
    });
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    cv.getContext("2d").drawImage(v, 0, 0, w, h);
    try {
      await _tmo(lm.setOptions({ numPoses: 6 }), 8000, "x");
    } catch (e) {}
    const r = lm.detect(cv);
    if (myId !== anaState.runId) return;
    const people = ((r && r.landmarks) || [])
      .filter((L) => plausible(L, w, h, { view: window.__anaView || "auto" }))
      .map(poseBox)
      .filter(Boolean)
      .sort((a, b) => a.cx - b.cx);
    people.forEach((p, i) => (p.n = i + 1));
    anaState.prev = { url: cv.toDataURL("image/jpeg", 0.72), w, h, people, t: tr };
  } catch (err) {
    if (myId === anaState.runId) anaState.err = err.message || String(err);
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
  if (myId === anaState.runId) {
    anaState.busy = false;
    anaState.msg = "";
    draw();
  }
}
// Pelacakan beberapa orang antar-bagian video (koordinat 0..1). Jarak diukur relatif terhadap tinggi badan.
// Bila seseorang sempat tidak ditemukan, area pencarian diperlebar bertahap (sampai 3x setelah 4 bagian hilang),
// Selalu hanya menerima orang dengan tinggi badan serupa (0.6-1.6x rata-rata tinggi orang itu) agar tidak tertukar dengan orang lain/pelatih.
function anaTrack(dets, people, iSel) {
  const n = dets.length,
    GATE = 0.9;
  const tracks = people.map((p) => ({
    n: p.n,
    st: p.st,
    cx: p.box.cx,
    cy: p.box.cy,
    h: p.box.h,
    href: p.box.h,
    miss: 0,
    pts: new Array(n).fill(null),
  }));
  const init = tracks.map((t) => ({ cx: t.cx, cy: t.cy, h: t.h, href: t.href }));
  const step = (i) => {
    const ds = dets[i] || [],
      pairs = [];
    tracks.forEach((t, ti) =>
      ds.forEach((d, di) => {
        const dist = Math.hypot(d.b.cx - t.cx, d.b.cy - t.cy) / Math.max(t.h, 0.15),
          gate = GATE * (1 + 0.5 * Math.min(t.miss, 4));
        if (dist > gate) return;
        const r = d.b.h / Math.max(t.href, 0.01);
        if (r < 0.6 || r > 1.6) return;
        pairs.push([dist, ti, di]);
      }),
    );
    pairs.sort((a, b) => a[0] - b[0]);
    const ut = new Set(),
      ud = new Set();
    for (const [, ti, di] of pairs) {
      if (ut.has(ti) || ud.has(di)) continue;
      ut.add(ti);
      ud.add(di);
      const t = tracks[ti],
        d = ds[di];
      t.pts[i] = d.pts;
      t.cx = d.b.cx;
      t.cy = d.b.cy;
      t.h = d.b.h;
      t.href = 0.85 * t.href + 0.15 * d.b.h;
      t.miss = 0;
    }
    tracks.forEach((t, ti) => {
      if (!ut.has(ti)) t.miss++;
    });
  };
  for (let i = iSel; i < n; i++) step(i);
  tracks.forEach((t, k) => {
    t.cx = init[k].cx;
    t.cy = init[k].cy;
    t.h = init[k].h;
    t.href = init[k].href;
    t.miss = 0;
  });
  for (let i = iSel - 1; i >= 0; i--) step(i);
  return tracks;
}
async function poseAnalyzeMulti(file, mode, people, tr, progress) {
  progress(T("Memuat model deteksi gerakan (sekali saja)...", "Loading motion model (one time)..."));
  let lm = await loadPose(progress);
  const setN = async () => {
    try {
      await lm.setOptions({ numPoses: Math.min(6, Math.max(3, people.length + 2)) });
    } catch (e) {}
  };
  await setN();
  const url = URL.createObjectURL(file),
    v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  try {
    await new Promise((res, rej) => {
      v.onloadedmetadata = res;
      v.onerror = () =>
        rej(new Error(T("Video tidak bisa dibaca (coba format MP4)", "Cannot read the video (try MP4)")));
    });
    try {
      await v.play();
      v.pause();
    } catch (e) {}
    const dur = v.duration;
    if (!isFinite(dur) || dur < 2) throw new Error(T("Video terlalu pendek atau rusak", "Video too short or broken"));
    const raw = mode === "__raw",
      n = poseN(dur),
      vw = window.__anaView || "auto",
      dg = poseDiag(),
      rawF = [],
      srcL = new WeakMap(),
      ts = Array.from({ length: n }, (_, i) => dur * (0.02 + (0.96 * i) / (n - 1)));
    const sc = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)),
      w = Math.round(v.videoWidth * sc),
      h = Math.round(v.videoHeight * sc);
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext("2d"),
      dets = [];
    for (let i = 0; i < n; i++) {
      await new Promise((res) => {
        const tm = setTimeout(res, 6000);
        v.onseeked = () => {
          clearTimeout(tm);
          res();
        };
        v.currentTime = dur * (0.02 + (0.96 * i) / (n - 1));
      });
      ctx.drawImage(v, 0, 0, w, h);
      let r;
      try {
        r = lm.detect(cv);
      } catch (e) {
        if (_poseCPU) throw e;
        _poseCPU = true;
        _poseLm = null;
        lm = await loadPose();
        await setN();
        r = lm.detect(cv);
      }
      poseDiagAdd(dg, (r && r.landmarks) || [], w, h, { view: vw });
      rawF.push((r && r.landmarks) || []);
      dets.push(
        ((r && r.landmarks) || [])
          .filter((L) => plausible(L, w, h, { view: vw }))
          .map((L) => {
            const b = poseBox(L);
            if (!b) return null;
            const pts = L.map((p) => ({ x: p.x * w, y: p.y * h, v: p.visibility }));
            srcL.set(pts, L);
            return { b, pts };
          })
          .filter(Boolean),
      );
      if (i % 4 === 0) progress(T("Menganalisa gerakan ", "Analyzing motion ") + Math.round((i / n) * 100) + "%");
    }
    // pelacakan: ikuti tiap orang yang diketuk dari titik pilihan ke depan dan ke belakang
    const iSel = Math.max(0, Math.min(n - 1, Math.round(tr * (n - 1))));
    const tracks = anaTrack(dets, people, iSel);
    // tiap orang baru sah setelah 8 frame berturut-turut lolos plausible(); hilang > 1.2 dtk = konfirmasi ulang
    // log teknis per orang: titik yang terlacak; saat tidak terlacak, deteksi mentah terdekat dari posisi terakhirnya (untuk penyetelan)
    tracks.forEach((t) => {
      let last = null;
      t.enc = t.pts.slice(0, 240).map((p, i) => {
        if (p) {
          const L = srcL.get(p),
            b = L && poseBox(L);
          if (b) last = b;
          return poseEnc(L);
        }
        if (!last) return "";
        let best = null,
          bd = 0.9;
        (rawF[i] || []).forEach((L) => {
          const b = poseBox(L);
          if (!b) return;
          const dd = Math.hypot(b.cx - last.cx, b.cy - last.cy) / Math.max(last.h, 0.15);
          if (dd < bd) {
            bd = dd;
            best = L;
          }
        });
        return poseEnc(best);
      });
    });
    const tlog = {
      mode,
      src: "upload",
      multi: true,
      view: vw,
      dur: Math.round(dur * 10) / 10,
      n,
      w,
      h,
      dt: +((dur * 0.96) / (n - 1)).toFixed(4),
      dg,
    };
    tracks.forEach((t) => {
      const seen = t.pts.filter(Boolean).length;
      t.pts = poseConfirmSeq(
        ts.map((tt, i) => ({ t: tt, p: t.pts[i] })),
        true,
      ).map((f) => f.p);
      t.diag = { dg, trk: { n, seen, ok: t.pts.filter(Boolean).length } };
    });
    // dua orang sering sangat berdekatan -> pelacakan bisa tertukar
    let close = 0;
    if (tracks.length > 1) {
      for (let i = 0; i < n; i++) {
        const ps = dets[i];
        if (ps.length < 2) continue;
        let c = false;
        for (let a = 0; a < ps.length && !c; a++)
          for (let b2 = a + 1; b2 < ps.length; b2++) {
            if (
              Math.hypot(ps[a].b.cx - ps[b2].b.cx, ps[a].b.cy - ps[b2].b.cy) / Math.max(ps[a].b.h, ps[b2].b.h, 0.15) <
              0.5
            ) {
              c = true;
              break;
            }
          }
        if (c) close++;
      }
    }
    const swapRisk = close / n > 0.25;
    if (raw) return { tracks, dur, ts, warn: swapRisk, tlog };
    const out = tracks.map((t) => {
      try {
        const result = poseScore(t.pts, mode, t.st, dur, null, ts);
        return { st: t.st, n: t.n, result, warn: swapRisk, _v: result.data && result.data.conf / 100 };
      } catch (e) {
        return {
          st: t.st,
          n: t.n,
          error: e.lowValid !== undefined ? poseDiagMsg(t.diag.dg, e.lowValid, t.diag.trk) : e.message || String(e),
          warn: swapRisk,
          _v: e.lowValid,
          _low: e.lowValid !== undefined,
        };
      }
    });
    techLog("ana", {
      ...tlog,
      subs: out
        .slice(0, 4)
        .map((o, k) => ({
          ok: !o.error,
          err: o.error ? (o._low ? "low" : String(o.error).slice(0, 120)) : "",
          valid: o._v,
          fr: tracks[k].enc,
        })),
    }).then(tlKeep);
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}
const ANA_COL = ["#C8102E", "#1D3FA6", "#1E7B4F", "#B7791F", "#6B2FA6", "#0E8A8A"];
const anaCount = () => anaState.sel.filter((s) => s.sid).length;
function anaMultiHtml() {
  const mu = anaState.multi;
  if (!mu) return "";
  const nOk = mu.items.filter((i) => i.saved).length;
  const cards = mu.items
    .map(
      (i) =>
        `<div style="border-top:1px solid var(--ln);padding:12px 0"><b>${esc(i.st._n)}</b> <span class="pill">#${i.n}</span>${i.error ? ` <span class="pill warn">${esc(i.error)}</span>` : `<div class="kpis" style="margin:10px 0;grid-template-columns:repeat(auto-fit,minmax(88px,1fr))">${SK_EVAL_FIELDS.map((f) => `<div class="kpi"><strong>${i.result[f.key] || "–"}</strong>${isEN() ? f.en : f.id}</div>`).join("")}</div>${fmtEvalNote({ an: i.an })}`}</div>`,
    )
    .join("");
  return `<div class="sec"><h2>${nOk ? "✓ " : ""}${nOk} ${T("murid masuk ke Penilaian & Grafik Keterampilan", "students saved to Evaluations & Skill Chart")}</h2>${mu.items.some((i) => i.warn) ? `<div class="note">⚠️ ${T("Ada dua orang yang sering sangat berdekatan, jadi pelacakan bisa tertukar. Cek apakah angkanya masuk akal untuk tiap murid.", "Two people were often very close together, so tracking may have swapped them. Check that each student's numbers look right.")}</div>` : ""}${cards}<div class="note">${T('Hasil ini estimasi otomatis dan dicatat atas nama "Analisa Video AI". Bisa dibatalkan di sini atau dihapus di menu Penilaian.', 'This is an automatic estimate recorded as "Analisa Video AI". You can undo it here or delete it in Evaluations.')}</div>${nOk ? `<p style="margin-top:12px"><button class="btn ghost dn" data-a="anaUndoMulti">↩️ ${T("Batalkan semua penilaian ini", "Undo all of these evaluations")}</button></p>` : ""}</div>`;
}
const __anaOrig = V.ana;
// ===== ANALISA POOMSAE (standar penilaian World Taekwondo) =====
// Telemetri sudut sendi, tempo, dan keseimbangan diekstrak di perangkat; video tidak diunggah.
const PM_JURUS = [
  "Gibon 1 Jang",
  "Gibon 2 Jang",
  "Gibon 3 Jang",
  "Taegeuk 1 Jang",
  "Taegeuk 2 Jang",
  "Taegeuk 3 Jang",
  "Taegeuk 4 Jang",
  "Taegeuk 5 Jang",
  "Taegeuk 6 Jang",
  "Taegeuk 7 Jang",
  "Taegeuk 8 Jang",
  "Koryo",
  "Keumgang",
  "Taebaek",
  "Pyongwon",
  "Sipjin",
  "Jitae",
  "Chonkwon",
  "Hansu",
  "Ilyeo",
];
// Kihap resmi per jurus (jumlah dan nomor gerakan). Sumber: "Stomps and Shouts" chart, British Taekwondo Poomsae Referee Department
// (BT Poomsae Competition Rules June 2025, bagian 34), mengacu aturan WT. Gibon bukan poomsae WT, jadi tidak ada ketentuan resmi.
const PM_KIHAP = {
  "Taegeuk 1 Jang": { n: 1, at: [18], t: "tinju terakhir" },
  "Taegeuk 2 Jang": { n: 1, at: [18], t: "tinju terakhir" },
  "Taegeuk 3 Jang": { n: 1, at: [20], t: "tinju terakhir" },
  "Taegeuk 4 Jang": { n: 1, at: [20], t: "tinju terakhir" },
  "Taegeuk 5 Jang": { n: 1, at: [20], t: "pukulan dwi-jumeok (back fist)" },
  "Taegeuk 6 Jang": { n: 1, at: [12], t: "tendangan putar ke-2" },
  "Taegeuk 7 Jang": { n: 1, at: [25], t: "tinju samping terakhir" },
  "Taegeuk 8 Jang": { n: 2, at: [3, 19], t: "tendangan ke-2 pada tendangan ganda" },
  "Koryo": { n: 2, at: [11, 30], t: "tusukan busur (arc thrust)" },
  "Keumgang": { n: 2, at: [11, 21], t: "hentakan kaki ke-1 dan ke-3" },
  "Taebaek": { n: 2, at: [8, 22], t: "pukulan" },
  "Pyongwon": { n: 2, at: [9, 17], t: "pukulan dwi-jumeok pertama tiap set" },
  "Sipjin": { n: 3, at: [5, 10, 23], t: "pukulan samping dan back fist" },
  "Jitae": { n: 2, at: [], t: "hammer punch ke telapak tangan dan pukulan (nomor gerakan tidak tercantum)" },
  "Chonkwon": { n: 1, at: [8], t: "tendangan samping" },
  "Hansu": { n: 2, at: [16, 25], t: "back fist" },
  "Ilyeo": { n: 2, at: [6, 13], t: "pyonsonkkeut kiri dan kanan" },
};
const pmKihapInfo = (j) => {
  const k = PM_KIHAP[j];
  return k ? k.n + "× " + (k.at.length ? "pada gerakan " + k.at.join(" & ") + " " : "") + "(" + k.t + ")" : "";
};
const PM_DUR = [5, 8];
const pmState = {
  fname: "",
  free: false,
  saved: null,
  saveErr: "",
  multi: null,
  jurus: "Taegeuk 1 Jang",
  kat: "",
  ctx: "UKT",
  slow: "",
  busy: false,
  msg: "",
  err: "",
  tel: null,
  rep: null,
  ai: "",
  aiBusy: false,
  aiErr: "",
};
const pmPrompt = (jurus, kat, tel, konteks) => `PERAN & KONTEKS:
Anda adalah Wasit Internasional World Taekwondo (WT) dan Pelatih Kepala Poomsae Kukkiwon. Anda akan menerima data telemetri biomekanik dalam format JSON yang diekstrak secara lokal dari video penampilan Poomsae (tanpa lampiran video).

DATA JURUS:
- Nama Jurus: ${jurus}
- Kategori / Sabuk: ${kat || "-"}
- Konteks: ${konteks || "UKT"}

TUGAS ANDA:
1. Analisa seluruh log (jenis, tingkat, potongan, timestamp), ringkasan, dan parameter pada data JSON di bawah.
2. Nilai menurut aturan World Taekwondo (Poomsae Competition Rules and Interpretation, Pasal 16):
   - Accuracy (basis 4.00): -0.1 untuk setiap kesalahan kecil pada gerakan (kuda-kuda atau gerakan tangan menyimpang dari pedoman penilaian); -0.3 untuk setiap kesalahan besar (gerakan salah atau tidak ada di pedoman, Kihap tidak dibuat atau salah momen, berhenti sementara 3 detik atau lebih, pandangan tidak mengikuti arah gerakan, kaki yang terangkat menyentuh lantai pada Hakdari-seogi, Jireugi tanpa tenaga dan suara, napas terlalu keras); -0.6 jika poomsae diulang dari awal.
   - Presentation (basis 6.00): TIDAK dipotong per kesalahan, dinilai dari keseluruhan penampilan: Speed & Power (0-2.00), Rhythm & Tempo (0-2.00; kontrol kekuatan, kecepatan, dan ritme; kecepatan, tenaga, dan ritme yang seragam dari awal sampai akhir dikurangi), Expression of Energy (0-2.00; ukuran gerakan, konsentrasi, pandangan, Kihap, sikap, percaya diri).
3. Buat tabel Log Kesalahan per Timestamp berisi: Timestamp, Urutan Gerakan, Kesalahan (sebutkan angka dari data), dan Potongan Poin.
4. Susun 3 Program Drill Korektif paling prioritas (Nama Drill, Target Otot/Sendi, Langkah Eksekusi, dan Set/Repetisi) untuk memperbaiki kesalahan terbesar pada data tersebut.

PARAMETER TAMBAHAN (OPSIONAL DI JSON):
- head_yaw_aligned: Boolean, apakah arah hadap wajah/pandangan mata (gaze) mengarah tepat ke sasaran sebelum gerakan dikunci.
- kihap_detected: Boolean, apakah Kihap terbaca sesuai jumlah wajib jurus tersebut.
- is_slow_motion: Boolean; true jika ada gerakan lambat yang disengaja (misal Taegeuk 6-8 atau poomsae sabuk hitam), maka deteksi berhenti 3 detik dinonaktifkan.

ATURAN GUARDRAIL:
1. Null-Safe (Anti-Halusinasi): Jika ada parameter yang bernilai null atau tidak tercantum di JSON, ABAIKAN parameter tersebut. Jangan mengarang angka atau memberi potongan poin.
2. Potongan resmi hanya berasal dari entri log bertingkat "major" atau "minor" yang potongannya bukan 0 (Kihap dan berhenti sementara). Entri bertingkat "observasi" (potongan 0) adalah catatan biomekanik perkiraan: WT tidak menetapkan angka sudut atau jarak, jadi jangan beri potongan dan jangan sebut itu kesalahan resmi; jadikan saran perbaikan. Kesalahan kuda-kuda dan gerakan tangan menurut pedoman resmi tidak bisa dinilai dari data ini karena nama dan urutan gerakan tidak tersedia.
3. Durasi: jangan memberi potongan karena durasi klip. Angka 5-8 detik pada tabel referee hanya untuk gerakan lambat tertentu per gerakan, bukan seluruh klip.
4. Penilaian Gaze & Kihap: gunakan head_yaw_aligned dan kihap_detected (jika tersedia) sebagai dasar utama menilai Expression of Energy (0.00 - 2.00).
5. Jangkar angka Presentation (kalibrasi pelatih, bukan aturan WT; wajib dipatuhi agar skor realistis):
   - Jika Konteks = UKT: rentang normal total Presentation adalah 4.20 - 5.10 (tiap sub-kriteria di kisaran 1.40 - 1.70).
   - Jika Konteks = Simulasi Kejuaraan: gunakan standar ketat di kisaran 3.60 - 4.70. Skor total Presentation di atas 4.80 HANYA boleh diberikan jika peak_velocity konsisten tinggi hingga step terakhir, hip_wobble hampir nol, dan head_yaw_aligned selalu true.
6. Kihap (aturan WT): Kihap tidak dibuat atau salah momen adalah kesalahan besar (-0.3) pada Accuracy dan ikut menentukan Expression of Energy. Pakai kihap_wajib_jumlah dan kihap_wajib_gerakan dari JSON; jangan mengarang jumlah atau titik Kihap sendiri.

DATA TELEMETRI JSON LOKAL:
${JSON.stringify(tel)}`;
const pmDrills = {
  stance: {
    n: "Hold Kuda-kuda Rendah (Ap Kubi / Dwit Kubi)",
    t: "Quadriceps, glute, pinggul",
    s: [
      "Ambil kuda-kuda target, turunkan pinggul sampai lutut depan ±110–125°.",
      "Tahan 20–30 detik, berat badan 60/40 (depan/belakang), punggung tegak.",
      "Ganti sisi, ulangi dengan cermin atau rekam video untuk cek sudut lutut.",
    ],
    r: "3 set × 20–30 detik per sisi",
  },
  lean: {
    n: "Postur Tegak dengan Tongkat",
    t: "Core, erector spinae, glute",
    s: [
      "Letakkan tongkat di punggung (kepala, tulang belikat, bokong menempel).",
      "Lakukan Taegeuk perlahan dengan kuda-kuda target tanpa tongkat lepas dari tiga titik itu.",
      "Pandangan lurus ke depan, bahu rileks, dada terbuka.",
    ],
    r: "3 set × 1 jurus lambat",
  },
  sway: {
    n: "Balance Hold Satu Kaki + Transisi Lambat",
    t: "Otot stabilizer pergelangan kaki, glute medius, core",
    s: [
      "Berdiri satu kaki, lutut lain terangkat setinggi pinggang, tahan 10 detik.",
      "Dari posisi itu turun ke kuda-kuda target tanpa langkah tambahan atau goyang.",
      "Latih transisi jurus dalam 3 hitungan, berhenti 1 detik di setiap kuda-kuda.",
    ],
    r: "3 set × 8 pengulangan per sisi",
  },
  asym: {
    n: "Cermin Simetri Lutut",
    t: "Adduktor, glute medius, lutut",
    s: [
      "Berdiri di depan cermin/kamera dari depan dalam kuda-kuda lebar.",
      "Pastikan kedua lutut searah dengan ujung kaki dan bertekuk sama.",
      "Tahan 15 detik, koreksi, ulangi.",
    ],
    r: "3 set × 15 detik",
  },
  tempo: {
    n: "Latihan Metronom Poomsae",
    t: "Koordinasi, ritme pernapasan",
    s: [
      "Pasang metronom, satu gerakan = satu ketukan (60–70 bpm).",
      "Berhenti tegas di akhir setiap teknik 0,3 detik, lalu lanjut tanpa ragu.",
      "Naikkan tempo bertahap sampai total jurus masuk standar durasi.",
    ],
    r: "4 set × 1 jurus penuh",
  },
  speed: {
    n: "Snap Teknik + Hoshinsul Ringan",
    t: "Bahu, tricep, pinggul (rotasi), betis",
    s: [
      "Latih satu teknik (mis. momtong makki) dengan fokus mulai pelan, ledakan di ujung gerakan.",
      "Gunakan karet resistensi ringan 10 repetisi, lalu tanpa karet 10 repetisi secepat mungkin.",
      "Gabungkan ke 3 gerakan berurutan dengan kontras lambat-cepat.",
    ],
    r: "4 set × 10 repetisi per teknik",
  },
  freeze: {
    n: "Hafalan Urutan Tanpa Jeda",
    t: "Memori gerak, konsentrasi",
    s: [
      "Pecah jurus jadi 3–4 bagian dan hafalkan satu per satu sambil menyebut nama tekniknya.",
      "Latih tiap bagian berulang sampai lancar, lalu sambung dua bagian tanpa berhenti.",
      "Jalankan jurus penuh tanpa jeda lebih dari 2 detik; bila lupa, lanjutkan dari bagian berikutnya, jangan berhenti (jeda 3 detik atau lebih dipotong 0.3).",
    ],
    r: "5 percobaan × 1 jurus penuh",
  },
  kihap: {
    n: "Latihan Kihap Tepat Momen",
    t: "Diafragma, otot perut (core), pernapasan",
    s: [
      "Hafalkan gerakan tempat Kihap (lihat info resmi jurus) dan tandai di video latihan.",
      "Latih Kihap dari perut (diafragma), pendek dan tegas, tepat saat teknik mencapai titik akhir (bersamaan dengan hentakan/pukulan).",
      "Rekam dengan suara dan cek: jumlah Kihap sesuai aturan dan selaras dengan puncak gerakan.",
    ],
    r: "5 set × 1 jurus penuh, fokus Kihap",
  },
  dur: {
    n: "Pacing Durasi Jurus",
    t: "Kontrol tempo, kondisi aerobik",
    s: [
      "Rekam satu segmen jurus dan ukur durasinya.",
      "Targetkan " + PM_DUR[0] + "–" + PM_DUR[1] + " detik; sesuaikan jeda antar gerakan, bukan kecepatan teknik.",
      "Ulangi sampai tiga percobaan berturut-turut masuk target.",
    ],
    r: "5 percobaan × 1 segmen",
  },
};
// Deteksi Kihap dari audio video: ledakan suara pendek (0.08–0.7 dtk) jauh di atas kebisingan latar
function pmDetectBursts(d, sr) {
  const win = Math.max(1, Math.round(sr * 0.02)),
    n = Math.floor(d.length / win),
    env = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let a = 0;
    for (let j = i * win; j < (i + 1) * win; j++) a += d[j] * d[j];
    env[i] = Math.sqrt(a / win);
  }
  if (n < 10) return null;
  const s = [...env].sort((a, b) => a - b),
    med = s[Math.floor(n * 0.5)],
    p99 = s[Math.floor(n * 0.99)];
  if (p99 < 0.0025) return { silent: true, bursts: [] };
  const thr = Math.max(med * 5, p99 * 0.35, 0.006),
    gap = 3,
    bursts = [];
  let i = 0;
  while (i < n) {
    if (env[i] < thr) {
      i++;
      continue;
    }
    let j = i,
      last = i;
    while (j + 1 < n && j - last <= gap) {
      j++;
      if (env[j] >= thr) last = j;
    }
    const dur = (last - i + 1) * 0.02;
    let pk = 0;
    for (let k = i; k <= last; k++) pk = Math.max(pk, env[k]);
    if (dur >= 0.06 && dur <= 0.8)
      bursts.push({
        t: Math.round(i * 0.02 * 100) / 100,
        dur: Math.round(dur * 100) / 100,
        peak: Math.round(pk * 1000) / 1000,
      });
    i = last + 1;
  }
  return { silent: false, bursts };
}
async function pmAudio(file) {
  try {
    if (!file || file.size > 200e6) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC(),
      ab = await file.arrayBuffer();
    const buf = await new Promise((res, rej) => {
      const r = ctx.decodeAudioData(ab, res, rej);
      if (r && r.then) r.then(res, rej);
    });
    try {
      ctx.close && ctx.close();
    } catch (e) {}
    let d = buf.getChannelData(0);
    if (buf.numberOfChannels > 1) {
      const e2 = buf.getChannelData(1),
        m = new Float32Array(d.length);
      for (let i = 0; i < m.length; i++) m[i] = (d[i] + e2[i]) / 2;
      d = m;
    }
    try {
      // saring pita suara manusia (300–3500 Hz) supaya dentuman/musik bass tidak dikira Kihap
      const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (OC) {
        const oc = new OC(1, d.length, buf.sampleRate),
          b2 = oc.createBuffer(1, d.length, buf.sampleRate);
        b2.copyToChannel(d, 0);
        const src = oc.createBufferSource();
        src.buffer = b2;
        const hp = oc.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 300;
        const lp = oc.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 3500;
        src.connect(hp);
        hp.connect(lp);
        lp.connect(oc.destination);
        src.start();
        const r = await oc.startRendering();
        d = r.getChannelData(0);
      }
    } catch (e) {}
    return pmDetectBursts(d, buf.sampleRate);
  } catch (e) {
    return null;
  }
}
async function pmExtract(file, progress) {
  progress(T("Memuat model deteksi gerakan (sekali saja)...", "Loading motion model (one time)..."));
  let lm = await loadPose(progress);
  try {
    await lm.setOptions({ numPoses: 1 });
  } catch (e) {}
  const url = URL.createObjectURL(file),
    v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  try {
    await new Promise((res, rej) => {
      v.onloadedmetadata = res;
      v.onerror = () =>
        rej(new Error(T("Video tidak bisa dibaca (coba format MP4)", "Cannot read the video (try MP4)")));
    });
    try {
      await v.play();
      v.pause();
    } catch (e) {}
    const dur = v.duration;
    if (!isFinite(dur) || dur < 2) throw new Error(T("Video terlalu pendek atau rusak", "Video too short or broken"));
    const n = poseN(dur);
    const sc = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)),
      w = Math.round(v.videoWidth * sc),
      h = Math.round(v.videoHeight * sc);
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext("2d"),
      fr = [],
      vw = window.__anaView || "auto",
      dg = poseDiag(),
      zs = { n },
      encs = [];
    for (let i = 0; i < n; i++) {
      const t = dur * (0.01 + (0.98 * i) / (n - 1));
      await new Promise((res) => {
        const tm = setTimeout(res, 6000);
        v.onseeked = () => {
          clearTimeout(tm);
          res();
        };
        v.currentTime = t;
      });
      ctx.drawImage(v, 0, 0, w, h);
      let r;
      try {
        r = lm.detect(cv);
      } catch (e) {
        if (_poseCPU) throw e;
        _poseCPU = true;
        _poseLm = null;
        lm = await loadPose();
        r = lm.detect(cv);
      }
      const { L, ok: okF } = poseReadFrame(r, w, h, vw, lm, v, zs, dg);
      encs.push(poseEnc(L));
      fr.push({
        t,
        p: okF ? L.map((q) => ({ x: q.x * w, y: q.y * h, v: q.visibility })) : null,
      });
      if (i % 5 === 0) progress(T("Mengukur gerakan ", "Measuring motion ") + Math.round((i / n) * 100) + "%");
    }
    const frc = poseConfirmSeq(fr, true);
    anaState.who = { url: await poseWho(v, w, h, frc), file };
    return {
      fr: frc,
      dur,
      dg,
      tlog: {
        mode: "poomsae",
        src: "upload",
        multi: false,
        view: vw,
        dur: Math.round(dur * 10) / 10,
        n,
        w,
        h,
        dt: +((dur * 0.98) / (n - 1)).toFixed(4),
        dg,
        enc: encs.slice(0, 240),
      },
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
function pmTelemetry(fr, dur, opt) {
  fr = poseSmoothFr(fr);
  opt = opt || {};
  const slow = opt.slow === true || opt.slow === false ? opt.slow : null,
    ctx = opt.ctx === "Simulasi Kejuaraan" ? "Simulasi Kejuaraan" : "UKT";
  const vw = opt.view && opt.view !== "auto" ? opt.view : poseView(fr.map((f) => f.p)),
    noYaw = vw === "belakang" || opt.view === "samping";
  const ok = (p, i) => p[i] && p[i].v > 0.5,
    d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const ang = (a, b, c) => {
    const x1 = a.x - b.x,
      y1 = a.y - b.y,
      x2 = c.x - b.x,
      y2 = c.y - b.y,
      m = Math.hypot(x1, y1) * Math.hypot(x2, y2);
    return m ? (Math.acos(Math.max(-1, Math.min(1, (x1 * x2 + y1 * y2) / m))) * 180) / Math.PI : 180;
  };
  const q = (arr, f) => {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.max(0, Math.floor(f * (s.length - 1))))];
  };
  const rows = [];
  fr.forEach((f) => {
    const p = f.p;
    if (!p || ![11, 12, 23, 24, 25, 26, 27, 28].every((i) => ok(p, i))) return;
    const sh = { x: (p[11].x + p[12].x) / 2, y: (p[11].y + p[12].y) / 2 },
      hp = { x: (p[23].x + p[24].x) / 2, y: (p[23].y + p[24].y) / 2 },
      tor = d2(sh, hp);
    if (tor < 8) return;
    const yaw =
      !noYaw && ok(p, 0) && ok(p, 7) && ok(p, 8) && Math.abs(p[7].x - p[8].x) > 4
        ? (p[0].x - (p[7].x + p[8].x) / 2) / Math.abs(p[7].x - p[8].x)
        : null;
    rows.push({
      t: f.t,
      tor,
      hp,
      sh,
      yaw,
      kL: ang(p[23], p[25], p[27]),
      kR: ang(p[24], p[26], p[28]),
      lean: (Math.atan2(Math.abs(sh.x - hp.x), Math.max(1, hp.y - sh.y)) * 180) / Math.PI,
      ex: [15, 16, 27, 28].map((i) => (ok(p, i) ? { x: p[i].x, y: p[i].y } : null)),
      mx: [15, 16, 27, 28].map((i) => {
        const a = kinPt(p, i, false);
        return a ? { x: a.x, y: a.y } : null;
      }),
    });
  });
  const valid = rows.length / fr.length;
  if (valid < 0.4)
    throw Object.assign(
      new Error(
        opt.diag
          ? poseDiagMsg(opt.diag.dg, valid, opt.diag.trk)
          : T(
              "Tubuh murid kurang terdeteksi. Pastikan seluruh badan terlihat, kamera diam, dan hanya ada satu murid di layar.",
              "The student's body was poorly detected. Make sure the whole body is visible, the camera is steady, and only one student is on screen.",
            ),
      ),
      { lowValid: valid },
    );
  const tor0 = q(
    rows.map((r) => r.tor),
    0.5,
  );
  // kecepatan ekstremitas (panjang torso per detik)
  // gerbang kinematik: pergelangan > 0.5 & siku/lutut > 0.4; kecepatan > KIN.vMax torso/dtk = loncatan tracking, titiknya dibuang
  rows.forEach((r, i) => {
    let m = 0;
    if (i > 0) {
      const a = rows[i - 1],
        dt = r.t - a.t;
      if (dt > 0)
        r.mx.forEach((e, k) => {
          const o = a.mx[k];
          if (!e || !o) return;
          const s = Math.hypot(e.x - o.x, e.y - o.y) / tor0 / dt;
          if (s > KIN.vMax) r.mx[k] = null;
          else m = Math.max(m, s);
        });
    }
    r.sp = m;
  });
  rows.forEach((r, i) => {
    const a = rows[i - 1] || r,
      b = rows[i + 1] || r;
    r.ms = (a.sp + r.sp + b.sp) / 3;
  });
  const p90 = q(
      rows.map((r) => r.ms),
      0.9,
    ),
    thr = Math.max(0.8, 0.35 * p90),
    still = 0.5 * thr;
  const pk0 = [];
  rows.forEach((r, i) => {
    if (r.ms < thr) return;
    const a = rows[i - 1],
      b = rows[i + 1];
    if ((!a || r.ms >= a.ms) && (!b || r.ms >= b.ms)) {
      const last = pk0[pk0.length - 1];
      if (last && r.t - last.t < 0.4) {
        if (r.ms > last.ms) {
          last.t = r.t;
          last.ms = r.ms;
          last.i = i;
        }
      } else pk0.push({ t: r.t, ms: r.ms, i });
    }
  });
  // gerakan baru dihitung bila salah satu titik ujung berpindah minimal KIN.dispMove x torso dari titik awal gerakan (getaran di tempat tidak dihitung)
  const peaks = pk0.filter((pk) => {
    let s = pk.i,
      e = pk.i;
    while (s > 0 && rows[s].ms >= still) s--;
    while (e < rows.length - 1 && rows[e].ms >= still) e++;
    for (let k = 0; k < 4; k++) {
      let o = null;
      for (let j = s; j <= pk.i && !o; j++) o = rows[j].mx[k];
      if (!o) continue;
      for (let j = s; j <= e; j++) {
        const c = rows[j].mx[k];
        if (c && Math.hypot(c.x - o.x, c.y - o.y) / tor0 >= KIN.dispMove) return true;
      }
    }
    return false;
  });
  const moveAt = (t) => 1 + peaks.filter((p) => p.t < t - 0.05).length;
  const evs = [],
    add = (t, type, sev, detail, ded, val) =>
      evs.push({
        t: Math.round(t * 10) / 10,
        gerakan: moveAt(t),
        jenis: type,
        tingkat: sev,
        detail,
        potongan: ded,
        nilai: val,
      });
  // stabilitas per jendela diam
  let i = 0;
  const yawFlags = [];
  while (i < rows.length) {
    if (rows[i].ms >= still) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < rows.length && rows[j + 1].ms < still) j++;
    const seg = rows.slice(i, j + 1);
    if (seg.length >= 3 && seg[seg.length - 1].t - seg[0].t >= 0.35) {
      const mid = seg[Math.floor(seg.length / 2)],
        kmin = Math.min(mid.kL, mid.kR),
        kmax = Math.max(mid.kL, mid.kR);
      const lean = q(
          seg.map((r) => r.lean),
          0.5,
        ),
        ys0 = seg.map((r) => r.yaw).filter((y) => y !== null);
      if (ys0.length >= 2) yawFlags.push(Math.abs(q(ys0, 0.5)) < 0.3);
      const xs = seg.map((r) => r.hp.x / tor0),
        ys = seg.map((r) => r.hp.y / tor0),
        sway = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      if (kmin < 150 && kmin >= 125)
        add(
          mid.t,
          "stance",
          "minor",
          `Kuda-kuda kurang rendah: sudut lutut ${Math.round(kmin)}° (target ≤125°)`,
          -0.1,
          Math.round(kmin),
        );
      if (kmin < 150 && kmax - kmin >= 25)
        add(
          mid.t,
          "asym",
          "minor",
          `Lutut tidak simetris: selisih ${Math.round(kmax - kmin)}° (kiri ${Math.round(mid.kL)}°, kanan ${Math.round(mid.kR)}°)`,
          -0.1,
          Math.round(kmax - kmin),
        );
      if (lean > 18)
        add(
          mid.t,
          "lean",
          "major",
          `Badan miring ${Math.round(lean)}° dari vertikal saat kuda-kuda (batas 10°)`,
          -0.3,
          Math.round(lean),
        );
      else if (lean > 10)
        add(
          mid.t,
          "lean",
          "minor",
          `Badan miring ${Math.round(lean)}° dari vertikal (batas 10°)`,
          -0.1,
          Math.round(lean),
        );
      if (sway > 0.3)
        add(
          mid.t,
          "sway",
          "major",
          `Keseimbangan goyang berat: pinggul bergeser ${sway.toFixed(2)}× panjang torso saat diam (batas 0.30)`,
          -0.3,
          Math.round(sway * 100) / 100,
        );
      else if (sway > 0.15)
        add(
          mid.t,
          "sway",
          "minor",
          `Goyang ringan: pinggul bergeser ${sway.toFixed(2)}× panjang torso (batas 0.15)`,
          -0.1,
          Math.round(sway * 100) / 100,
        );
      const span = seg[seg.length - 1].t - seg[0].t; // aturan WT: berhenti sementara 3 detik atau lebih = kesalahan besar (-0.3). Hanya dinilai jika diketahui TIDAK ada gerakan lambat disengaja.
      if (
        slow === false &&
        span >= 3 &&
        seg.length >= span * 4 &&
        seg[0].t > dur * 0.06 &&
        seg[seg.length - 1].t < dur * 0.94
      )
        add(
          mid.t,
          "freeze",
          "major",
          `Berhenti sementara ${span.toFixed(1)} dtk di tengah penampilan (aturan WT: 3 dtk atau lebih = kesalahan besar)`,
          -0.3,
          Math.round(span * 10) / 10,
        );
    }
    i = j + 1;
  }
  // tempo
  const gaps = [];
  for (let k = 1; k < peaks.length; k++) gaps.push(peaks[k].t - peaks[k - 1].t);
  const mg = q(gaps, 0.5);
  for (let k = 1; k < peaks.length; k++) {
    const g = gaps[k - 1];
    if (mg && g > 1.6 * mg && g > 1.2)
      add(
        peaks[k].t,
        "tempo",
        "minor",
        `Jeda terlalu lama ${g.toFixed(1)} dtk (median ${mg.toFixed(1)} dtk)`,
        -0.1,
        Math.round(g * 10) / 10,
      );
    else if (mg && g < 0.5 * mg && g < 0.45)
      add(
        peaks[k].t,
        "tempo",
        "minor",
        `Gerakan terburu-buru: jeda ${g.toFixed(1)} dtk (median ${mg.toFixed(1)} dtk)`,
        -0.1,
        Math.round(g * 10) / 10,
      );
  }
  // rapikan: maks 1 temuan per jenis per 1 detik, urut waktu
  evs.forEach((e) => {
    if (e.jenis !== "freeze") {
      e.tingkat = "observasi";
      e.potongan = 0;
    }
  }); // WT tidak menetapkan angka sudut/jarak: hanya catatan, tanpa potongan
  evs.sort((a, b) => a.t - b.t);
  const log = [];
  evs.forEach((e) => {
    const o = log.find((x) => x.jenis === e.jenis && Math.abs(x.t - e.t) < 1);
    if (!o) log.push(e);
    else if (e.potongan < o.potongan) Object.assign(o, e);
  });
  const kneeMin = Math.round(
      q(
        rows.map((r) => Math.min(r.kL, r.kR)),
        0.1,
      ),
    ),
    leanMed =
      Math.round(
        q(
          rows.map((r) => r.lean),
          0.5,
        ) * 10,
      ) / 10;
  const stillRows = rows.filter((r) => r.ms < still),
    pv = q(
      rows.map((r) => r.ms),
      0.95,
    ),
    cv =
      gaps.length >= 2
        ? (() => {
            const m = gaps.reduce((a, b) => a + b, 0) / gaps.length;
            return Math.sqrt(gaps.reduce((a, b) => a + (b - m) ** 2, 0) / gaps.length) / m;
          })()
        : null;
  const cl = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const r2 = (x) => Math.round(x * 100) / 100;
  const swayN = log.filter((e) => e.jenis === "sway").length;
  const stab =
    1 -
    cl(
      q(
        stillRows.map((r) => r.lean),
        0.5,
      ) / 20,
      0,
      1,
    ) *
      0.5 -
    cl(swayN / 4, 0, 1) * 0.5;
  const contrast = cl(
    (pv -
      q(
        rows.map((r) => r.ms),
        0.3,
      )) /
      Math.max(1, pv),
    0,
    1,
  );
  const aud = opt.audio && !opt.audio.silent && Array.isArray(opt.audio.bursts) ? opt.audio.bursts : null;
  const req = Number.isFinite(opt.kihapReq) && opt.kihapReq > 0 ? Math.round(opt.kihapReq) : null;
  const synced = aud ? aud.filter((b) => peaks.some((p) => Math.abs(p.t - b.t) <= 0.4)).length : null;
  const man = opt.kihapManual === "1" ? true : opt.kihapManual === "0" ? false : null;
  let kihapOk = aud && req !== null ? aud.length >= req && synced >= req : null;
  let kq = aud && req !== null ? Math.min(1, synced / req) : null;
  if (man !== null) {
    kihapOk = man;
    kq = man ? 1 : 0;
  }
  if (req !== null && kihapOk === false) {
    // aturan WT: Kihap tidak dibuat / salah momen = kesalahan mayor (-0.3) di Accuracy
    const miss = man === false ? req : Math.max(1, req - Math.min(synced || 0, req));
    log.push({
      t: Math.round(dur * 10) / 10,
      gerakan: moveAt(dur),
      jenis: "kihap",
      tingkat: "major",
      detail:
        "Kihap kurang/salah momen: " +
        (man === false ? "tidak ada" : "selaras " + (synced || 0) + " dari " + req + " wajib") +
        (opt.kihapAt && opt.kihapAt.length ? " (resmi: gerakan " + opt.kihapAt.join(" & ") + ")" : ""),
      potongan: -0.3 * miss,
      nilai: miss,
    });
  }
  const accuracy = r2(Math.max(0, 4 + log.reduce((s, e) => s + e.potongan, 0)));
  // Rhythm & Tempo (WT): perubahan kecepatan/tenaga + ritme teratur; seragam dari awal sampai akhir dikurangi
  const mvv = rows.filter((r) => r.ms >= thr).map((r) => r.ms),
    mvm = mvv.length ? mvv.reduce((a, b) => a + b, 0) / mvv.length : 0;
  const varQ =
    mvv.length >= 4 && mvm > 0
      ? cl(Math.sqrt(mvv.reduce((a, b) => a + (b - mvm) ** 2, 0) / mvv.length) / mvm / 0.6, 0, 1)
      : 0.5;
  const regQ = cv === null ? 0.5 : 1 - cl(cv / 0.8, 0, 1);
  const tq = 0.5 * varQ + 0.5 * regQ;
  // ukuran gerakan (Expression of Energy): jangkauan pergelangan tangan relatif panjang torso
  const wd = [];
  rows.forEach((r) =>
    [0, 1].forEach((k) => {
      const e = r.ex[k];
      if (e) wd.push(Math.hypot(e.x - r.hp.x, e.y - r.hp.y) / tor0);
    }),
  );
  const sizeQ = wd.length ? cl(q(wd, 0.9) / 1.0, 0, 1) : 0.5;
  const headOk = yawFlags.length >= 2 ? yawFlags.filter(Boolean).length / yawFlags.length : null;
  // Expression of Energy (WT): pandangan + Kihap (jika terbaca) jadi dasar utama, ditambah ukuran gerakan, konsentrasi/kestabilan, dan kontras tenaga
  const posture = (stab + contrast + sizeQ) / 3,
    comps = [headOk, kq].filter((x) => x !== null),
    eq = comps.length ? 0.7 * (comps.reduce((a, b) => a + b, 0) / comps.length) + 0.3 * posture : posture;
  const sq = cl(pv / 5, 0, 1);
  const wob = (() => {
    const xs = stillRows.map((r) => r.hp.x / tor0);
    return xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
  })();
  const lastPk = peaks.slice(-3).map((p) => p.ms),
    medPk = q(
      peaks.map((p) => p.ms),
      0.5,
    );
  const velConsistent = peaks.length >= 4 && Math.min(...lastPk) >= 0.7 * medPk && medPk >= 2.5;
  const elite = ctx === "Simulasi Kejuaraan" && velConsistent && swayN === 0 && headOk === 1 && kihapOk !== false;
  // Jangkar skor Presentation: UKT tiap sub 1.40–1.70 (total 4.20–5.10); Simulasi 3.60–4.70 (total >4.80 hanya jika elite)
  const anc = (qv) => (ctx === "UKT" ? cl(0.8 + qv, 0.5, 1.7) : cl(0.6 + qv, 0.4, elite ? 1.9 : 1.57));
  const pres = { speedPower: r2(anc(sq)), rhythmTempo: r2(anc(tq)), expression: r2(anc(eq)) };
  const presentation = r2(pres.speedPower + pres.rhythmTempo + pres.expression);
  const tel = {
    konteks: ctx,
    durasi_detik: Math.round(dur * 10) / 10,
    frame_terdeteksi_persen: Math.round(valid * 100),
    jumlah_gerakan_terdeteksi: peaks.length,
    is_slow_motion: slow,
    sudut_kamera: vw,
    head_yaw_aligned: headOk === null ? null : headOk === 1,
    head_yaw_aligned_persen: headOk === null ? null : Math.round(headOk * 100),
    kihap_detected: kihapOk,
    kihap_sumber: man !== null ? "manual" : aud ? "otomatis" : null,
    kihap_wajib_jumlah: req,
    kihap_wajib_gerakan: opt.kihapAt && opt.kihapAt.length ? opt.kihapAt : null,
    kihap_aturan: req !== null ? "WT: Kihap tidak dibuat atau salah momen = kesalahan mayor -0.3 (Accuracy)" : null,
    kihap_terdeteksi_jumlah: aud ? aud.length : null,
    kihap_waktu_detik: aud && aud.length ? aud.map((b) => Math.round(b.t * 10) / 10) : null,
    kihap_sinkron_dengan_gerakan: synced,
    aturan_penilaian: "WT Poomsae Competition Rules and Interpretation (Sept 2024) Pasal 16",
    urutan_gerakan: "tidak diverifikasi (hanya kecepatan, bukan nama teknik)",
    ringkasan: {
      sudut_lutut_terendah_deg: kneeMin,
      kemiringan_badan_median_deg: leanMed,
      peak_velocity_torso_per_dtk: Math.round(pv * 10) / 10,
      peak_velocity_konsisten_hingga_akhir: velConsistent,
      hip_wobble: Math.round(wob * 100) / 100,
      konsistensi_jeda_cv: cv === null ? null : Math.round(cv * 100) / 100,
      median_jeda_dtk: Math.round(mg * 10) / 10,
    },
    log_penyimpangan: log.map((e) => ({
      t: e.t,
      gerakan_ke: e.gerakan,
      jenis: e.jenis,
      tingkat: e.tingkat,
      detail: e.detail,
      potongan: e.potongan,
    })),
  };
  // null-safe: buang parameter null supaya tidak dikarang AI
  const clean = (o) => {
    if (Array.isArray(o)) return o.map(clean);
    if (o && typeof o === "object") {
      const r = {};
      Object.keys(o).forEach((k) => {
        if (o[k] !== null && o[k] !== undefined) r[k] = clean(o[k]);
      });
      return r;
    }
    return o;
  };
  const telc = clean(tel);
  return {
    tel: telc,
    log,
    accuracy,
    pres,
    presentation,
    total: r2(accuracy + presentation),
    ctx,
    conf: valid >= 0.8 ? "tinggi" : valid >= 0.6 ? "sedang" : "rendah",
    peaksT: peaks.map((p) => p.t),
    kihap: {
      man,
      aud: aud ? aud.length : null,
      silent: !!(opt.audio && opt.audio.silent),
      req,
      synced,
      t: aud ? aud.map((b) => Math.round(b.t * 10) / 10) : [],
      ok: kihapOk,
    },
  };
}
function pmKihapLine(k) {
  const chip = (c, t) => `<span class="pill ${c}">${t}</span>`;
  if (k.man !== null && k.man !== undefined)
    return chip(
      k.man ? "ok" : "warn",
      (k.man ? "✓ " : "✗ ") +
        T("Kihap (koreksi manual): ", "Kihap (manual): ") +
        (k.man ? T("terdengar", "heard") : T("tidak ada", "none")),
    );
  if (k.silent)
    return chip(
      "warn",
      "⚠ " +
        T(
          "Kihap TIDAK TERBACA: audio senyap atau terlalu pelan. Gunakan koreksi manual atau rekam ulang dengan suara.",
          "Kihap NOT READ: audio silent or too quiet. Use manual override or re-record with sound.",
        ),
    );
  if (k.aud === null)
    return chip(
      "warn",
      "⚠ " +
        T(
          "Kihap TIDAK TERBACA: audio tidak bisa dibaca dari video ini. Gunakan koreksi manual.",
          "Kihap NOT READ: audio could not be read from this video. Use manual override.",
        ),
    );
  const w = k.aud
    ? T("terdeteksi ", "detected ") +
      k.aud +
      "× (" +
      k.t.map((x) => x.toFixed(1) + "s").join(", ") +
      "), " +
      k.synced +
      T(" selaras dengan gerakan", " in sync with movement")
    : T("tidak terdeteksi", "none detected");
  if (k.req === null)
    return (
      chip(k.aud ? "ok" : "warn", (k.aud ? "✓ " : "⚠ ") + w) +
      ' <span class="mu" style="font-size:12px">' +
      T("tidak ada ketentuan resmi, tidak memengaruhi skor", "no official rule, does not affect the score") +
      "</span>"
    );
  return chip(k.ok ? "ok" : "warn", (k.ok ? "✓ " : "✗ ") + w + " · " + T("wajib ", "required ") + k.req);
}
function pmPickDrills(rep) {
  const sum = {};
  rep.log.forEach((e) => {
    sum[e.jenis] = (sum[e.jenis] || 0) + Math.max(0.1, -e.potongan);
  });
  const lis = Object.keys(sum)
    .sort((a, b) => sum[b] - sum[a])
    .filter((k) => pmDrills[k]);
  if (rep.pres.speedPower < 1.2 && !lis.includes("speed")) lis.push("speed");
  if (rep.pres.rhythmTempo < 1.2 && !lis.includes("tempo")) lis.push("tempo");
  ["stance", "sway", "lean", "tempo", "speed"].forEach((k) => {
    if (!lis.includes(k)) lis.push(k);
  });
  return lis.slice(0, 3).map((k) => pmDrills[k]);
}
const PM_TYPE = {
  freeze: "Berhenti",
  kihap: "Kihap",
  stance: "Kuda-kuda",
  asym: "Simetri",
  lean: "Postur",
  sway: "Keseimbangan",
  tempo: "Tempo",
  dur: "Durasi",
};
function pmResultHtml(rep, o) {
  const p = rep.pres;
  const kp = (v, l, m) =>
    `<div class="kpi"><strong>${v.toFixed(2)}</strong>${l} <span class="mu" style="font-size:11px">/ ${m}</span></div>`;
  const rows = rep.log.length
    ? rep.log
        .map(
          (e) =>
            `<tr><td>${e.t.toFixed(1)}s</td><td>#${e.gerakan}</td><td><b>${esc(PM_TYPE[e.jenis] || e.jenis)}</b> – ${esc(e.detail)}</td><td style="white-space:nowrap;${e.potongan ? "color:var(--rd)" : "opacity:.6"}">${e.potongan ? e.potongan.toFixed(1) : "obs."}</td></tr>`,
        )
        .join("")
    : `<tr><td colspan="4" class="mu">${T("Tidak ada penyimpangan terdeteksi.", "No deviations detected.")}</td></tr>`;
  const dr = pmPickDrills(rep)
    .map(
      (d, i) =>
        `<div style="border-top:1px solid var(--ln);padding:12px 0"><b>${i + 1}. ${esc(d.n)}</b><div class="mu" style="font-size:13px;margin:4px 0">🎯 ${esc(d.t)}</div><ol style="margin:6px 0 6px 18px;padding:0;font-size:14px">${d.s.map((x) => `<li>${esc(x)}</li>`).join("")}</ol><span class="pill">${esc(d.r)}</span></div>`,
    )
    .join("");
  const ai = o.ai
    ? `<div style="white-space:pre-wrap;font-size:14px;line-height:1.55;margin-top:8px">${esc(o.ai)}</div>`
    : "";
  return `<div class="sec"><h2>📊 ${esc(o.title)} <span class="pill">${T("Keyakinan", "Confidence")}: ${esc(rep.conf)}</span></h2><div class="kpis" style="margin:12px 0;grid-template-columns:repeat(auto-fit,minmax(110px,1fr))">${kp(rep.total, "Total", 10)}${kp(rep.accuracy, "Accuracy", 4)}${kp(rep.presentation, "Presentation", 6)}</div><div class="kpis" style="margin:0 0 12px;grid-template-columns:repeat(auto-fit,minmax(110px,1fr))">${kp(p.speedPower, "Speed & Power", 2)}${kp(p.rhythmTempo, "Rhythm & Tempo", 2)}${kp(p.expression, "Expression", 2)}</div><p class="mu" style="margin:0 0 10px;font-size:13px">🗣️ Kihap: ${pmKihapLine(rep.kihap)}</p><h3 style="margin:14px 0 6px">${T("Log Kesalahan per Timestamp", "Error Log by Timestamp")}</h3><div style="overflow-x:auto"><table style="width:100%;font-size:13.5px"><thead><tr><th align="left">${T("Waktu", "Time")}</th><th align="left">${T("Gerakan", "Move")}</th><th align="left">${T("Kesalahan biomekanik", "Biomechanical error")}</th><th align="left">${T("Poin", "Pts")}</th></tr></thead><tbody>${rows}</tbody></table></div><p class="mu" style="font-size:12.5px;margin:6px 0 0">${T("Potongan resmi WT yang bisa dideteksi dari video: Kihap kurang/salah momen dan berhenti 3 dtk atau lebih. “obs.” = catatan biomekanik perkiraan tanpa potongan, karena WT tidak menetapkan angka sudut atau jarak. Kesalahan kuda-kuda dan gerakan tangan menurut pedoman resmi hanya bisa dinilai wasit.", "Official WT deductions detectable from video: missing/mistimed Kihap and stopping for 3 seconds or more. “obs.” = estimated biomechanical notes without deduction, because WT sets no angle or distance numbers. Stance and hand-movement mistakes per the official guidelines can only be judged by a referee.")}</p><h3 style="margin:16px 0 4px">${T("3 Drill Korektif Prioritas", "Top 3 Corrective Drills")}</h3>${dr}<div class="note" style="margin-top:10px">${T("Ini estimasi otomatis dari pose tubuh, bukan penilaian resmi. Urutan gerakan tidak diverifikasi, dan Ambang sudut, jeda, dan goyang adalah perkiraan internal, belum dikalibrasi ke standar WT. Kihap dideteksi dari lonjakan suara pendek di audio video. Arah pandangan hanya perkiraan dari posisi hidung dan telinga.", "This is an automatic estimate from body pose, not an official score. Move order is not verified, and Angle, pause and sway thresholds are internal estimates, not calibrated to WT standards. Kihap is detected from short loud bursts in the video audio. Gaze is only estimated from nose and ear positions.")}</div><p style="margin-top:12px"><button class="btn ghost" data-pm="${o.aiAct}" data-i="${o.i}" ${o.aiBusy ? "disabled" : ""}>${o.aiBusy ? "⏳ " + T("Menyusun laporan...", "Writing report...") : "🧑‍⚖️ " + T("Laporan Wasit AI (Cloud, hanya kirim angka JSON)", "AI Judge Report (Cloud, sends JSON numbers only)")}</button></p>${o.aiErr ? `<span class="pill warn">${esc(o.aiErr)}</span>` : ""}${ai}</div>`;
}
const pmToFive = (t) => Math.max(1, Math.min(5, Math.round(t / 2)));
async function pmSaveEval(items) {
  if (!db) throw new Error(T("Masukkan PIN terlebih dahulu", "Enter PIN first"));
  const date = ymd(),
    ex = findEvalDoc(date, AI_COACH),
    docId = ex ? ex.id : date + "__" + slug(AI_COACH),
    ev = { ...((ex && ex.ev) || {}) },
    undo = [];
  for (const it of items) {
    const st = it.st,
      old = ev[st.id] || null,
      m = {};
    SK_EVAL_FIELDS.forEach((f) => {
      const a0 = Number(old && old[f.key]);
      if (Number.isFinite(a0) && a0 >= 1) m[f.key] = a0;
    });
    const sc = pmToFive(it.rep.total),
      a0 = Number(old && old.poomsae);
    m.poomsae = Number.isFinite(a0) && a0 >= 1 ? Math.round((a0 + sc) / 2) : sc;
    m.an = {
      src: "device",
      m: "poomsae",
      cnt: old && old.an && old.an.cnt ? old.an.cnt + 1 : old ? 2 : 1,
      wt: { j: pmState.jurus, x: it.rep.ctx, a: it.rep.accuracy, p: it.rep.presentation, t: it.rep.total },
      tipsTxt: ((d) => [T("Latihan prioritas: ", "Top drill: ") + d.n + " (" + d.r + ")"])(pmPickDrills(it.rep)[0]),
    };
    m.n = "🎥 Analisa Poomsae WT";
    ev[st.id] = m;
    undo.push({ sid: st.id, prev: old, name: st._n, score: sc });
  }
  await db
    .collection("evaluations")
    .doc(docId)
    .set({ date, coach: AI_COACH, updatedAt: ymd() + " " + hm(), ev });
  undo.forEach((u) => anaRecentAdd(u.sid));
  return { docId, date, undo };
}
async function pmUndoEval(sv) {
  const ex = findEvalDoc(sv.date, AI_COACH),
    ev2 = { ...((ex && ex.ev) || {}) },
    id0 = ex ? ex.id : sv.docId;
  sv.undo.forEach((u) => {
    if (u.prev) ev2[u.sid] = u.prev;
    else delete ev2[u.sid];
  });
  if (Object.keys(ev2).length)
    await db
      .collection("evaluations")
      .doc(id0)
      .set({ date: sv.date, coach: AI_COACH, updatedAt: ymd() + " " + hm(), ev: ev2 });
  else await db.collection("evaluations").doc(id0).delete();
}
function pmSavedHtml() {
  const sv = pmState.saved;
  if (pmState.saveErr) return `<div class="sec"><span class="pill warn">${esc(pmState.saveErr)}</span></div>`;
  if (!sv) return "";
  return `<div class="sec"><h2>✓ ${sv.undo.length} ${T("murid masuk ke Penilaian & Grafik Keterampilan", "students saved to Evaluations & Skill Chart")}</h2>${sv.undo.map((u) => `<div class="soft-l">${esc(u.name)}: Poomsae ${u.score}/5 <span class="mu">(${T("dari total WT", "from WT total")})</span></div>`).join("")}<p class="mu" style="font-size:12.5px;margin:8px 0">${T('Dicatat atas nama "Analisa Video AI". Nilai Poomsae 1–5 diambil dari total WT dibagi 2. Bisa dibatalkan di sini atau dihapus di menu Penilaian.', 'Recorded as "Analisa Video AI". Poomsae 1–5 is the WT total divided by 2. You can undo it here or delete it in Evaluations.')}</p><button class="btn ghost dn" data-pm="undo">↩️ ${T("Batalkan penilaian ini", "Undo this evaluation")}</button></div>`;
}
async function pmAutoSave(items) {
  pmState.saved = null;
  pmState.saveErr = "";
  if (pmState.free || !items.length) return;
  try {
    pmState.saved = await pmSaveEval(items);
  } catch (err) {
    pmState.saveErr = T("Hasil belum tersimpan: ", "Not saved: ") + (err.message || String(err));
  }
}
function pmMultiHtml(m) {
  const ok = m.filter((x) => x.rep).sort((a, b) => b.rep.total - a.rep.total);
  const rank =
    ok.length > 1
      ? `<div class="sec"><h2>🏅 ${T("Perbandingan murid", "Student comparison")} — ${esc(pmState.jurus)}</h2><div style="overflow-x:auto"><table style="width:100%;font-size:13.5px"><thead><tr><th align="left">#</th><th align="left">${T("Murid", "Student")}</th><th align="left">Accuracy</th><th align="left">Presentation</th><th align="left">Total</th></tr></thead><tbody>${ok.map((x, k) => `<tr><td>${k + 1}</td><td>${esc(x.st._n)}</td><td>${x.rep.accuracy.toFixed(2)}</td><td>${x.rep.presentation.toFixed(2)}</td><td><b>${x.rep.total.toFixed(2)}</b></td></tr>`).join("")}</tbody></table></div></div>`
      : "";
  const warn = m.some((x) => x.warn)
    ? `<div class="note">⚠️ ${T("Ada dua orang yang sering sangat berdekatan, jadi pelacakan bisa tertukar. Cek apakah angkanya masuk akal untuk tiap murid.", "Two people were often very close together, so tracking may have swapped them. Check that each student's numbers look right.")}</div>`
    : "";
  const cards = m
    .map((x, i) =>
      x.error
        ? `<div class="sec"><h2>${esc(x.st._n)} <span class="pill">#${x.n}</span></h2><span class="pill warn">${esc(x.error)}</span></div>`
        : `<div style="margin-top:10px">${pmResultHtml(x.rep, { title: x.st._n + " · " + pmState.jurus, ai: x.ai, aiBusy: x.aiBusy, aiErr: x.aiErr, aiAct: "aiN", i })}<p style="margin:6px 0 0"><button class="btn ghost" data-pm="copyN" data-i="${i}">📋 ${T("Salin prompt + JSON", "Copy prompt + JSON")} (${esc(x.st._n)})</button></p></div>`,
    )
    .join("");
  return warn + rank + cards;
}
// ===== UI ANALISA VIDEO TERPADU: satu alur untuk Poomsae, Kyorugi, dan Latihan umum =====
Object.assign(pmState, { people: "one", kihapManual: "", cache: null, fk: null, repName: "" });
const pmOpts = (audio) => ({
  audio,
  view: pmState.view,
  kihapReq: (PM_KIHAP[pmState.jurus] || {}).n || null,
  kihapAt: (PM_KIHAP[pmState.jurus] || {}).at || null,
  kihapManual: pmState.kihapManual,
  ctx: pmState.ctx,
  slow: pmState.slow === "1" ? true : pmState.slow === "0" ? false : null,
});
const pmReset = () => {
  pmState.rep = null;
  pmState.multi = null;
  pmState.saved = null;
  pmState.saveErr = "";
  pmState.ai = "";
  pmState.fk = null;
  pmState.err = "";
};
const uxMulti = () => ROLE === "owner" && pmState.people === "multi";
function pmAttribute(audio, pks) {
  if (!audio) return pks.map(() => null);
  if (audio.silent) return pks.map(() => audio);
  if (pks.length === 1) return [audio];
  const out = pks.map(() => ({ silent: false, bursts: [] }));
  audio.bursts.forEach((b) => {
    const d = pks
      .map((pk, i) => ({ i, d: pk && pk.length ? Math.min(...pk.map((t) => Math.abs(t - b.t))) : 9 }))
      .sort((x, y) => x.d - y.d);
    if (d[0].d > 0.4) return;
    if (d[1] && d[1].d <= 0.4 && d[1].d - d[0].d < 0.12) return;
    out[d[0].i].bursts.push(b);
  });
  return out;
}
async function pmRun() {
  const st = S.find((x) => x.id === anaState.stu),
    free = pmState.free;
  if (!free) {
    if (!st) return toast(T("Pilih murid dulu", "Select a student first"));
    if (!st.foto) return toast(T("Murid ini belum punya izin foto/video", "This student has no photo/video consent"));
  }
  pmReset();
  pmState.busy = true;
  pmState.msg = T("Memulai...", "Starting...");
  draw();
  try {
    let c =
      pmState.cache && pmState.cache.kind === "one" && pmState.cache.file === anaState.file ? pmState.cache : null;
    if (!c) {
      const { fr, dur, dg, tlog } = await pmExtract(anaState.file, (m) => {
        pmState.msg = m;
        const bt = document.querySelector('[data-pm="go"]');
        if (bt) bt.textContent = "⏳ " + m;
      });
      pmState.msg = T("Membaca suara Kihap...", "Reading Kihap sound...");
      draw();
      c = pmState.cache = {
        kind: "one",
        file: anaState.file,
        fr,
        dur,
        dg,
        tlog,
        fresh: true,
        audio: await pmAudio(anaState.file),
      };
    }
    pmState.repName = free ? String(pmState.fname || "").trim() : "";
    const lg = (ok, e, valid) => {
      if (!c.fresh || !c.tlog) return;
      c.fresh = false;
      const { enc, ...rest } = c.tlog;
      techLog("ana", { ...rest, subs: [{ ok, err: tlErr(e), valid, fr: enc }] }).then(tlKeep);
    };
    try {
      pmState.rep = pmTelemetry(c.fr, c.dur, { ...pmOpts(c.audio), diag: { dg: c.dg } });
      lg(true, null, pmState.rep.tel.frame_terdeteksi_persen / 100);
    } catch (e) {
      lg(false, e, e.lowValid);
      throw e;
    }
    if (!free) await pmAutoSave([{ st, rep: pmState.rep }]);
  } catch (err) {
    pmState.err = err.message || String(err);
  }
  pmState.busy = false;
  pmState.msg = "";
  draw();
  uxScroll();
}
async function pmRunMulti() {
  const free = pmState.free,
    asg = free ? anaState.sel : anaState.sel.filter((x) => x.sid);
  if (!asg.length || !anaState.file || !anaState.prev)
    return toast(
      free
        ? T("Ketuk orang di gambar dulu", "Tap people in the image first")
        : T("Ketuk orang di gambar dan pilih muridnya dulu", "Tap people in the image and assign students first"),
    );
  const people = asg
    .map((x) => ({
      n: x.n,
      st:
        S.find((y) => y.id === x.sid) ||
        (free ? { id: "", _n: String(x.name || "").trim() || T("Orang #", "Person #") + x.n, b: "" } : null),
      box: anaState.prev.people.find((p) => p.n === x.n),
    }))
    .filter((x) => x.st && x.box);
  if (!free && people.some((x) => !x.st.foto))
    return toast(T("Ada murid tanpa izin foto/video", "A student has no photo/video consent"));
  pmReset();
  pmState.busy = true;
  pmState.msg = T("Memulai...", "Starting...");
  draw();
  try {
    const key = asg.map((x) => x.n).join(",") + "@" + anaState.prev.t;
    let c =
      pmState.cache &&
      pmState.cache.kind === "multi" &&
      pmState.cache.file === anaState.file &&
      pmState.cache.key === key
        ? pmState.cache
        : null;
    if (!c) {
      const rw = await poseAnalyzeMulti(anaState.file, "__raw", people, anaState.prev.t, (m) => {
        pmState.msg = m;
        const bt = document.querySelector('[data-pm="go"]');
        if (bt) bt.textContent = "⏳ " + m;
      });
      pmState.msg = T("Membaca suara Kihap...", "Reading Kihap sound...");
      draw();
      c = pmState.cache = {
        kind: "multi",
        file: anaState.file,
        key,
        rw,
        fresh: true,
        audio: await pmAudio(anaState.file),
      };
    }
    const rw = c.rw,
      frOf = (t) => rw.ts.map((tt, i) => ({ t: tt, p: t.pts[i] || null }));
    const first = rw.tracks.map((t) => {
      try {
        return pmTelemetry(frOf(t), rw.dur, pmOpts(null));
      } catch (e) {
        return null;
      }
    });
    const aud = pmAttribute(
      c.audio,
      first.map((r) => (r ? r.peaksT : [])),
    );
    pmState.multi = rw.tracks.map((t, i) => {
      try {
        return {
          st: t.st,
          n: t.n,
          warn: rw.warn,
          rep: pmTelemetry(frOf(t), rw.dur, { ...pmOpts(aud[i]), diag: t.diag }),
          ai: "",
          aiBusy: false,
          aiErr: "",
        };
      } catch (err) {
        return {
          st: t.st,
          n: t.n,
          warn: rw.warn,
          error: err.message || String(err),
          _low: err.lowValid !== undefined,
          _v: err.lowValid,
        };
      }
    });
    if (c.fresh && rw.tlog) {
      c.fresh = false;
      techLog("ana", {
        ...rw.tlog,
        mode: "poomsae",
        subs: pmState.multi
          .slice(0, 4)
          .map((x, k) => ({
            ok: !!x.rep,
            err: x.rep ? "" : x._low ? "low" : String(x.error || "").slice(0, 120),
            valid: x.rep ? x.rep.tel.frame_terdeteksi_persen / 100 : x._v,
            fr: (rw.tracks[k] && rw.tracks[k].enc) || [],
          })),
      }).then(tlKeep);
    }
    if (!free)
      await pmAutoSave(pmState.multi.filter((x) => x.rep && x.st && x.st.id).map((x) => ({ st: x.st, rep: x.rep })));
  } catch (err) {
    pmState.err = err.message || String(err);
  }
  pmState.busy = false;
  pmState.msg = "";
  draw();
  uxScroll();
}
// Analisa bebas untuk Kyorugi / Latihan umum: hasil ditampilkan saja, tidak disimpan
async function fkRun() {
  const mode = anaState.mode,
    multi = uxMulti();
  pmReset();
  pmState.busy = true;
  pmState.msg = T("Memulai...", "Starting...");
  draw();
  try {
    const prog = (m) => {
      pmState.msg = m;
      const bt = document.querySelector('[data-pm="go"]');
      if (bt) bt.textContent = "⏳ " + m;
    };
    if (multi) {
      if (!anaState.sel.length || !anaState.prev)
        throw new Error(T("Ketuk orang di gambar dulu", "Tap people in the image first"));
      const people = anaState.sel
        .map((x) => ({
          n: x.n,
          st: { id: "", _n: String(x.name || "").trim() || T("Orang #", "Person #") + x.n, bi: null, a: null },
          box: anaState.prev.people.find((p) => p.n === x.n),
        }))
        .filter((x) => x.box);
      const out = await poseAnalyzeMulti(anaState.file, mode, people, anaState.prev.t, prog);
      pmState.fk = out.map((o) => ({ name: o.st._n, result: o.result, error: o.error, warn: o.warn }));
    } else {
      const res = await poseAnalyze(anaState.file, mode, { bi: null, a: null }, prog);
      pmState.fk = [{ name: String(pmState.fname || "").trim() || T("Peserta", "Participant"), result: res }];
    }
  } catch (err) {
    pmState.err = err.message || String(err);
  }
  pmState.busy = false;
  pmState.msg = "";
  draw();
  uxScroll();
}
async function uxGo() {
  if (pmState.busy || anaState.busy) return;
  if (!anaState.file) return toast(T("Pilih video dulu", "Choose a video first"));
  const mode = anaState.mode,
    free = pmState.free,
    multi = uxMulti();
  if (mode === "poomsae") return multi ? pmRunMulti() : pmRun();
  if (free) return fkRun();
  if (multi) {
    try {
      await anaRunMulti();
    } catch (err) {
      anaState.err = err.message || String(err);
      anaState.busy = false;
      anaState.msg = "";
      draw();
    }
    return;
  }
  const el = document.createElement("button");
  el.dataset.a = "anaRun";
  el.style.display = "none";
  document.body.appendChild(el);
  el.click();
  el.remove();
}
function fkHtml() {
  const fk = pmState.fk;
  if (!fk) return "";
  const cards = fk
    .map(
      (x) =>
        `<div style="border-top:1px solid var(--ln);padding:12px 0"><b>${esc(x.name)}</b>${x.error ? ` <span class="pill warn">${esc(x.error)}</span>` : `<div class="kpis" style="margin:10px 0;grid-template-columns:repeat(auto-fit,minmax(88px,1fr))">${SK_EVAL_FIELDS.map((f) => `<div class="kpi"><strong>${x.result[f.key] || "–"}</strong>${isEN() ? f.en : f.id}</div>`).join("")}</div><p style="margin:0 0 6px">${esc(x.result.catatan || "")}</p>${(x.result.saran || []).map((t) => `<div class="soft-l">🌱 ${esc(t)}</div>`).join("")}`}</div>`,
    )
    .join("");
  return `<div class="sec"><h2>📊 ${T("Hasil analisa bebas", "Free analysis result")}</h2>${fk.some((x) => x.warn) ? `<div class="note">⚠️ ${T("Dua orang sering sangat berdekatan, pelacakan bisa tertukar.", "Two people were often very close together, tracking may be swapped.")}</div>` : ""}${cards}<div class="note">${T("Analisa bebas tidak disimpan ke Penilaian. Estimasi otomatis dari pose tubuh, bukan penilaian resmi.", "Free analysis is not saved to Evaluations. Automatic estimate from body pose, not an official assessment.")}</div></div>`;
}
function uxPickHtml() {
  if (!anaState.file)
    return `<p class="mu" style="margin:0">${T("Pilih video dulu, lalu ketuk orang yang akan dianalisa.", "Choose a video first, then tap the people to analyze.")}</p>`;
  const pv = anaState.prev,
    free = pmState.free;
  if (!pv)
    return anaState.busy
      ? `<p class="mu" id="anaPickMsg" style="margin:0 0 8px">${esc(anaState.msg || T("Memuat...", "Loading..."))}</p><button class="btn ghost" data-a="anaCancel">${T("Batal", "Cancel")}</button>`
      : `${anaState.err ? `<p style="color:var(--rd);margin:0 0 8px">${esc(anaState.err)}</p>` : ""}<button class="btn" data-pm="reload">${T("Muat gambar video", "Load video frame")}</button>`;
  const marks = pv.people
    .map((p) => {
      const sel = anaState.sel.find((s) => s.n === p.n),
        c = ANA_COL[(p.n - 1) % ANA_COL.length];
      return `<button type="button" data-a="anaPickMark" data-i="${p.n}" aria-label="${T("Orang", "Person")} ${p.n}" style="all:unset;cursor:pointer;position:absolute;box-sizing:border-box;left:${(p.x * 100).toFixed(2)}%;top:${(p.y * 100).toFixed(2)}%;width:${(p.w * 100).toFixed(2)}%;height:${(p.h * 100).toFixed(2)}%;border:${sel ? 4 : 2}px ${sel ? "solid" : "dashed"} ${c};background:${sel ? c + "33" : "transparent"};border-radius:8px"><span style="position:absolute;top:-1px;left:-1px;background:${c};color:#fff;font:700 13px/1 Barlow,sans-serif;padding:4px 8px;border-radius:7px 0 7px 0">${sel ? "✓ " : ""}${p.n}</span></button>`;
    })
    .join("");
  const rows = anaState.sel
    .map((s) => {
      const c = ANA_COL[(s.n - 1) % ANA_COL.length];
      return `<div class="row" style="gap:8px;flex-wrap:wrap"><span style="display:flex;align-items:center;gap:8px;flex:1;min-width:220px"><b style="color:${c}">#${s.n}</b>${free ? `<input data-pmname="${s.n}" value="${esc(s.name || "")}" maxlength="40" placeholder="${T("Nama peserta (bebas diisi)", "Participant name (free text)")}" style="flex:1">` : `<select data-anasel="${s.n}" style="flex:1"><option value="">— ${T("pilih murid", "choose student")} —</option>${anaOptsHtml(s.sid || "")}</select>`}</span><button type="button" class="btn ghost dn" data-a="anaPickRm" data-i="${s.n}">✕</button></div>`;
    })
    .join("");
  return `<p class="mu" style="margin:0 0 8px;font-size:13px">${T("Ketuk kotak orang yang ingin dianalisa, lalu isi namanya. Orang yang tidak diketuk tidak dianalisa.", "Tap the box of each person to analyze, then fill in their name. People you don't tap are skipped.")}</p>${free ? "" : `<input id="anaFind" type="search" value="${esc(anaState.q)}" placeholder="🔎 ${T("Cari nama murid...", "Search student name...")}" style="margin-bottom:8px">`}<div style="position:relative;display:inline-block;max-width:100%;line-height:0"><img src="${pv.url}" alt="" style="max-width:100%;max-height:420px;border-radius:10px;display:block">${marks}</div>${pv.people.length ? "" : `<p class="mu" style="margin-top:8px">${T("Tidak ada orang terdeteksi di titik ini. Geser penggeser ke saat seluruh badan terlihat.", "No one detected here. Slide to a moment where the whole body is visible.")}</p>`}<div style="margin:10px 0"><label style="font-size:13px">${T("Titik di video", "Point in video")}: ${Math.round(pv.t * 100)}%</label><input type="range" id="anaT" min="0" max="100" value="${Math.round(pv.t * 100)}" style="width:100%" ${anaState.busy ? "disabled" : ""}></div>${rows || `<p class="mu" style="font-size:13px;margin:0">${T("Belum ada orang yang diketuk.", "No one selected yet.")}</p>`}`;
}
// ===== REDESAIN UI ANALISA VIDEO: pilihan besar, langkah ringkas, tombol aktif bila data lengkap =====
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .seg{display:flex;gap:6px;flex-wrap:wrap}
  .seg button{all:unset;box-sizing:border-box;flex:1 1 auto;min-width:96px;text-align:center;padding:11px 10px;border-radius:12px;border:1.5px solid var(--ln);cursor:pointer;font-weight:600;font-size:14px;line-height:1.25;color:var(--ink);background:var(--sf)}
  .seg button[aria-pressed="true"]{border-color:var(--bl);background:var(--tint);color:var(--bl)}
  .seg button:focus-visible{outline:2px solid var(--bl);outline-offset:2px}
  .ux-l{display:block;font-size:12.5px;font-weight:700;letter-spacing:.02em;color:var(--mu);margin:14px 0 6px}
  .ux-l:first-of-type{margin-top:0}
  .upl{display:flex;align-items:center;gap:12px;padding:16px;border:2px dashed var(--ln);border-radius:14px;cursor:pointer;font-weight:600;position:relative}
  .upl.on{border-style:solid;border-color:var(--ok);background:rgba(30,123,79,.08)}
  .upl input{position:absolute;opacity:0;width:1px;height:1px}
  .ux-step{display:flex;gap:10px;align-items:center;margin:0 0 12px;font-weight:800;font-size:17px}
  .ux-step i{font-style:normal;flex:none;width:26px;height:26px;border-radius:50%;background:var(--bl);color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:14px}
  .ux-chk{margin:0 0 12px;padding:0;list-style:none;font-size:14px}.ux-chk li{padding:3px 0}
  .ux-go{width:100%;box-sizing:border-box;text-align:center;padding:15px 18px;font-size:16px;border-radius:12px}
  .ux-go[disabled]{opacity:.45;cursor:not-allowed}
  details.ux-more{margin-top:14px}details.ux-more>summary{cursor:pointer;font-weight:700;font-size:13.5px;color:var(--bl);padding:6px 0}
  .ux-chips{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px}
  `;
  document.head.appendChild(st);
})();
const uxSeg = (k, opts, cur) =>
  `<div class="seg" role="group">${opts.map((o) => `<button type="button" data-seg data-k="${k}" data-v="${o[0]}" aria-pressed="${cur === o[0]}">${o[1]}</button>`).join("")}</div>`;
const uxScroll = () =>
  setTimeout(() => {
    const el = document.getElementById("uxResults");
    if (el && el.firstElementChild) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 120);
function uxSetPeople(v) {
  pmState.people = v;
  pmReset();
  anaState.sel = [];
  anaState.multi = null;
  anaState.res = null;
  if (v === "multi" && ROLE === "owner") {
    anaState.pickOn = true;
    if (anaState.file) {
      anaPreview(anaState.prevT);
      return;
    }
  } else {
    anaState.pickOn = false;
    anaState.prev = null;
  }
  draw();
}
function uxSet(k, v) {
  const clr = () => {
    pmState.rep = null;
    pmState.multi = null;
    pmState.saved = null;
    pmState.saveErr = "";
    pmState.ai = "";
  };
  if (k === "anaMode") {
    if (liveState.rec) return toast(T("Selesaikan rekaman dulu", "Finish the recording first"));
    const wasP = anaState.mode === "poomsae";
    anaState.mode = v;
    if ((liveState.active || liveState.starting) && wasP !== (v === "poomsae")) liveOff();
    pmReset();
    anaState.res = null;
    anaState.multi = null;
    draw();
    return;
  }
  if (k === "anaView") {
    pmState.view = ["depan", "samping", "belakang"].includes(v) ? v : "auto";
    window.__anaView = pmState.view;
    try {
      localStorage.setItem("ana_view", pmState.view);
    } catch (e) {}
    draw();
    return;
  }
  if (k === "pmTarget") {
    pmState.free = v === "free";
    pmReset();
    draw();
    return;
  }
  if (k === "uxSource") {
    pmState.source = v;
    liveOff();
    pmReset();
    draw();
    return;
  }
  if (k === "uxPeople") {
    uxSetPeople(v);
    return;
  }
  if (k === "pmCtx") {
    pmState.ctx = v;
    clr();
    draw();
    return;
  }
  if (k === "pmSlow") {
    pmState.slow = v;
    clr();
    draw();
    return;
  }
  if (k === "pmKihapM") {
    pmState.kihapManual = v;
    clr();
    draw();
    return;
  }
}
document.addEventListener(
  "click",
  (e) => {
    const b = e.target.closest("[data-seg]");
    if (!b) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    uxSet(b.dataset.k, b.dataset.v);
  },
  true,
);
function uxMissing() {
  const free = pmState.free,
    multi = uxMulti(),
    m = [];
  if (!anaState.file) m.push(T("Pilih video", "Choose a video"));
  if (multi) {
    if (!(free ? anaState.sel.length : anaCount()))
      m.push(
        free
          ? T("Ketuk orang di gambar video", "Tap people in the video frame")
          : T("Ketuk orang di gambar, lalu pilih muridnya", "Tap people in the frame, then pick their student"),
      );
  } else if (!free && !S.find((x) => x.id === anaState.stu)) m.push(T("Pilih murid", "Choose a student"));
  return m;
}
function uxViewHint(mode, v) {
  const P = mode === "poomsae";
  if (v === "depan")
    return P
      ? T(
          "Paling akurat untuk Poomsae (sama seperti posisi juri).",
          "Most accurate for Poomsae (same as the judges' view).",
        )
      : T(
          "Tinggi tendangan dan guard terbaca jelas. Kedalaman kuda-kuda dihitung dari turunnya pinggul.",
          "Kick height and guard read clearly. Stance depth is measured from how far the hips drop.",
        );
  if (v === "samping")
    return P
      ? T(
          "Arah pandangan tidak dinilai dari samping. Sudut lutut dan kuda-kuda paling akurat.",
          "Gaze direction is not scored from the side. Knee angles and stances are most accurate.",
        )
      : T(
          "Paling akurat untuk sudut lutut, kuda-kuda, dan tinggi tendangan.",
          "Most accurate for knee angle, stances and kick height.",
        );
  if (v === "belakang")
    return P
      ? T(
          "Wajah tidak terlihat, jadi arah pandangan tidak dinilai. Gerakan, keseimbangan, dan tempo tetap terbaca.",
          "The face is not visible, so gaze is not scored. Movement, balance and tempo are still read.",
        )
      : T(
          "Wajah tidak terlihat; tinggi tendangan dan guard tetap terbaca, kedalaman kuda-kuda dihitung dari turunnya pinggul.",
          "Face not visible; kick height and guard are still read, stance depth comes from how far the hips drop.",
        );
  return T(
    "Sudut kamera ditebak dari pose tubuh (depan, samping, atau belakang badan). Pilih manual bila hasilnya keliru.",
    "The camera angle is guessed from the body pose (front, side or behind). Pick it manually if the guess is wrong.",
  );
}
const UX_HELP = {
  poomsae: [
    "Poomsae",
    "Aturan World Taekwondo (Pasal 16): Accuracy 4.00 dan Presentation 6.00, termasuk Kihap dan berhenti ≥3 detik.",
    "World Taekwondo rules (Art. 16): Accuracy 4.00 and Presentation 6.00, including Kihap and stops of 3+ seconds.",
  ],
  kyorugi: [
    "Kyorugi",
    "Mengukur posisi guard, jumlah dan tinggi tendangan saat sparring.",
    "Measures guard position, kick count and kick height in sparring.",
  ],
  umum: [
    "Latihan umum",
    "Mengukur tinggi tendangan (Kelenturan) dan kedalaman kuda-kuda (Kekuatan).",
    "Measures kick height (Flexibility) and stance depth (Strength).",
  ],
};
V.ana = () => {
  const orig = __anaOrig(),
    noPool = !anaPool().length;
  if (orig.indexOf('id="anaMode"') < 0 && !noPool) return orig;
  // belum ada murid dengan izin foto/video: Analisa bebas & kamera live tetap bisa dipakai (hasil tidak disimpan)
  if (noPool) pmState.free = true;
  const pool = anaPool(),
    st = pool.find((x) => x.id === anaState.stu) || pool[0];
  if (st) anaState.stu = st.id;
  const mode = anaState.mode,
    free = pmState.free,
    owner = ROLE === "owner",
    isP = mode === "poomsae",
    live = pmState.source === "live",
    multi = !live && uxMulti();
  if (!live && (liveState.active || liveState.starting)) setTimeout(liveOff, 0);
  const mark = '<div class="sec"><h2>✓',
    ix = orig.indexOf(mark),
    origRes = ix >= 0 ? orig.slice(ix) : "";
  const busy = pmState.busy || anaState.busy,
    msg = pmState.busy ? pmState.msg : anaState.msg,
    err = pmState.err || anaState.err;
  const h = UX_HELP[mode] || UX_HELP.umum,
    kat = pmState.kat || (!free && st && st.b) || "";
  const miss = live ? [] : uxMissing();
  const intro = `<div class="top"><div><h1>🎥 ${T("Analisa Video", "Video Analysis")}</h1><span class="mu">${T("Video diproses di perangkat ini, tidak diunggah. Data teknis anonim (angka titik tubuh, tanpa gambar/nama) dicatat untuk penyetelan otomatis.", "Video is processed on this device, not uploaded. Anonymous technical data (body-point numbers, no images/names) is logged for auto-tuning.")} · ${esc(unitLabel())}</span></div></div>`;
  // 1. apa yang dianalisa
  const s1 = `<div class="sec"><div class="ux-step"><i>1</i>${T("Apa yang dianalisa?", "What to analyze?")}</div>
      <label class="ux-l">${T("JENIS", "TYPE")}</label>${uxSeg(
        "anaMode",
        [
          ["poomsae", "🥋 Poomsae"],
          ["kyorugi", "🥊 Kyorugi"],
          ["umum", "🏃 " + T("Latihan umum", "General")],
        ],
        mode,
      )}
      <p class="mu" style="margin:8px 0 0;font-size:13px">${isEN() ? h[2] : h[1]}</p>
      <label class="ux-l">${T("SUMBER", "SOURCE")}</label>${uxSeg(
        "uxSource",
        [
          ["upload", "📁 " + T("Unggah video", "Upload video")],
          ["live", "📷 " + T("Kamera live", "Live camera")],
        ],
        live ? "live" : "upload",
      )}
      <label class="ux-l">${T("SUDUT KAMERA", "CAMERA ANGLE")}</label>${uxSeg(
        "anaView",
        [
          ["auto", "🔄 " + T("Otomatis", "Auto")],
          ["depan", "🧍 " + T("Depan", "Front")],
          ["samping", "↔️ " + T("Samping", "Side")],
          ["belakang", "🔙 " + T("Belakang", "Behind")],
        ],
        pmState.view,
      )}
      <p class="mu" style="margin:8px 0 0;font-size:13px">${uxViewHint(mode, pmState.view)}</p>
      <label class="ux-l">${T("HASIL UNTUK", "RESULT FOR")}</label>${
        noPool
          ? `<p class="mu" style="margin:0;font-size:13px">🆓 <b>${T("Analisa bebas", "Free analysis")}</b> · ${T("hasil tidak disimpan. Untuk menyimpan ke Penilaian, centang izin foto/video murid di menu Murid.", "results are not saved. To save to Evaluations, tick the student's photo/video consent in the Students menu.")}</p>`
          : uxSeg(
              "pmTarget",
              [
                ["student", "👤 " + T("Murid (masuk Penilaian)", "Student (saved)")],
                ["free", "🆓 " + T("Analisa bebas", "Free (not saved)")],
              ],
              free ? "free" : "student",
            )
      }
      ${
        owner && !live
          ? `<label class="ux-l">${T("JUMLAH ORANG DI VIDEO", "PEOPLE IN VIDEO")}</label>${uxSeg(
              "uxPeople",
              [
                ["one", "👤 " + T("1 orang", "1 person")],
                ["multi", "👥 " + T("Beberapa orang", "Several")],
              ],
              multi ? "multi" : "one",
            )}`
          : ""
      }
    </div>`;
  // 2. video / kamera
  const s2 = live
    ? liveCardHtml()
    : `<div class="sec"><div class="ux-step"><i>2</i>${T("Video", "Video")}</div><label class="upl ${anaState.file ? "on" : ""}" for="anaFile"><span style="font-size:26px">${anaState.file ? "✅" : "📁"}</span><span style="min-width:0"><span style="display:block;overflow-wrap:anywhere">${anaState.file ? esc(anaState.file.name) : T("Ketuk untuk memilih video", "Tap to choose a video")}</span><span class="mu" style="display:block;font-size:12.5px;font-weight:400">${anaState.file ? T("Ketuk untuk mengganti", "Tap to change") : T("Kamera diam, seluruh badan terlihat, 10–30 detik. Rekam dengan suara untuk Kihap.", "Steady camera, full body visible, 10–30 s. Record with sound for Kihap.")}</span></span><input id="anaFile" type="file" accept="video/*"></label></div>`;
  // 3. peserta
  const s3 = live
    ? ""
    : `<div class="sec"><div class="ux-step"><i>3</i>${multi ? T("Pilih orang di video", "Pick people in the video") : T("Peserta", "Participant")}</div>${multi ? uxPickHtml() : free ? `<label class="ux-l">${T("NAMA (OPSIONAL)", "NAME (OPTIONAL)")}</label><input id="pmFname" value="${esc(pmState.fname)}" maxlength="40" placeholder="${T("mis. nama sendiri", "e.g. your own name")}">` : `<label class="ux-l">${T("MURID", "STUDENT")}</label>${anaStuHtml(st)}`}</div>`;
  // 4. pengaturan
  const n4 = live ? 3 : 4;
  const poomsaeSet = `<label class="ux-l">${T("NAMA JURUS", "POOMSAE")}</label><select id="pmJurus">${PM_JURUS.map((j) => `<option ${pmState.jurus === j ? "selected" : ""}>${j}</option>`).join("")}</select>
      <label class="ux-l">${T("KATEGORI / SABUK", "CATEGORY / BELT")}</label><input id="pmKat" value="${esc(kat)}" placeholder="${T("mis. Cadet, Sabuk Hijau", "e.g. Cadet, Green Belt")}">
      <label class="ux-l">${T("KONTEKS", "CONTEXT")}</label>${uxSeg(
        "pmCtx",
        [
          ["UKT", "UKT"],
          ["Simulasi Kejuaraan", T("Simulasi Kejuaraan", "Championship sim")],
        ],
        pmState.ctx === "UKT" ? "UKT" : "Simulasi Kejuaraan",
      )}
      <div class="note" style="margin:12px 0 0">🗣️ <b>${T("Kihap resmi", "Official Kihap")}:</b> ${PM_KIHAP[pmState.jurus] ? esc(pmKihapInfo(pmState.jurus)) + ". " + T("Kurang atau salah momen = −0.3.", "Missing or mistimed = −0.3.") : T("Tidak ada ketentuan resmi untuk jurus ini, Kihap tidak dinilai.", "No official rule for this form; Kihap is not scored.")}</div>
      <details class="ux-more"><summary>⚙️ ${T("Pengaturan lanjutan", "Advanced settings")}</summary>
        <label class="ux-l">${T("GERAKAN LAMBAT DISENGAJA?", "INTENTIONAL SLOW MOVES?")}</label>${uxSeg(
          "pmSlow",
          [
            ["", T("Tidak tahu", "Unknown")],
            ["1", T("Ada", "Yes")],
            ["0", T("Tempo normal", "Normal")],
          ],
          pmState.slow,
        )}
        <p class="mu" style="margin:6px 0 0;font-size:12.5px">${T("Deteksi berhenti 3 detik (−0.3) hanya aktif jika dipilih Tempo normal.", "The 3-second stop check (−0.3) is only active for Normal tempo.")}</p>
        <label class="ux-l">${T("KIHAP TERDENGAR? (KOREKSI MANUAL)", "KIHAP HEARD? (MANUAL)")}</label>${uxSeg(
          "pmKihapM",
          [
            ["", T("Otomatis", "Auto")],
            ["1", T("Ya", "Yes")],
            ["0", T("Tidak ada", "None")],
          ],
          pmState.kihapManual,
        )}
        <p class="mu" style="margin:6px 0 0;font-size:12.5px">${T("Pakai kalau suara tidak terbaca otomatis (video senyap atau ramai). Rentang nilai Presentation UKT/Kejuaraan adalah kalibrasi pelatih, bukan aturan WT.", "Use if the sound is not read automatically (silent or noisy video). Presentation ranges for UKT/Championship are coach calibration, not WT rules.")}</p>
      </details>`;
  const engineSet =
    !isP && !free && !multi && !live
      ? `<details class="ux-more"><summary>⚙️ ${T("Pengaturan lanjutan", "Advanced settings")}</summary><label class="ux-l">${T("MESIN ANALISA", "ENGINE")}</label><select id="anaEngine"><option value="device" ${anaState.engine !== "cloud" ? "selected" : ""}>${T("Di perangkat ini (gratis, paling privat)", "On this device (free, most private)")}</option><option value="cloud" ${anaState.engine === "cloud" ? "selected" : ""}>${T("AI Cloud (cadangan, kirim gambar kecil)", "AI Cloud (backup, sends small frames)")}</option></select></details>`
      : "";
  const s4 = isP
    ? `<div class="sec"><div class="ux-step"><i>${n4}</i>${T("Pengaturan Poomsae", "Poomsae settings")}</div>${poomsaeSet}</div>`
    : engineSet
      ? `<div class="sec">${engineSet}</div>`
      : "";
  // 5. mulai
  const who = free
    ? multi
      ? T("Analisa bebas", "Free analysis")
      : pmState.fname || T("Analisa bebas", "Free analysis")
    : multi
      ? T("Beberapa murid", "Several students")
      : st
        ? st._n
        : "";
  const chips = `<div class="ux-chips"><span class="pill">${esc(h[0])}</span>${isP ? `<span class="pill">${esc(pmState.jurus)}</span><span class="pill">${pmState.ctx === "UKT" ? "UKT" : T("Kejuaraan", "Championship")}</span>` : ""}${who ? `<span class="pill">${esc(who)}</span>` : ""}</div>`;
  const chk = `<ul class="ux-chk"><li>${anaState.file ? "✅" : "⬜"} ${T("Video", "Video")}</li><li>${(multi ? (free ? anaState.sel.length : anaCount()) > 0 : free || !!st) ? "✅" : "⬜"} ${T("Peserta", "Participant")}</li></ul>`;
  const go = live
    ? ""
    : `<div class="sec"><div class="ux-step"><i>${isP ? 5 : 4}</i>${T("Mulai analisa", "Start")}</div>${chips}${chk}<button class="btn ux-go" data-pm="go" ${busy || miss.length ? "disabled" : ""}>${busy ? "⏳ " + esc(msg) : "🎥 " + T("Analisa Sekarang", "Analyze Now")}</button>${miss.length && !busy ? `<p class="mu" style="margin:8px 0 0;font-size:13px;text-align:center">${T("Belum bisa mulai: ", "Can't start yet: ")}${esc(miss.join(", "))}</p>` : ""}${busy && anaState.busy ? `<p style="margin:10px 0 0;text-align:center"><button class="btn ghost dn" data-a="anaCancel">${T("Batal", "Cancel")}</button></p>` : ""}${err ? `<p style="margin:10px 0 0"><span class="pill warn">${esc(err)}</span></p>` : ""}</div>`;
  const liveErr =
    live && pmState.err ? `<div class="sec"><span class="pill warn">${esc(pmState.err)}</span></div>` : "";
  const res =
    vidCardHtml() +
    (!multi && (isP ? pmState.rep : free ? pmState.fk : anaState.res) ? whoHtml() : "") +
    (isP ? pmResultsHtml() : free ? fkHtml() : origRes + anaMultiHtml());
  const ghost =
    res && anaState.lastLogId && anaState.ghostSent !== anaState.lastLogId
      ? `<p class="mu" style="margin:-4px 0 16px;font-size:13px;text-align:center">👻 ${T("Hasil aneh, atau ada kerangka di benda (botol, kursi, bayangan)?", "Odd result, or a skeleton on an object (bottle, chair, shadow)?")} <button class="btn ghost" data-tl="ghost" style="padding:4px 12px;font-size:13px">${T("Laporkan", "Report")}</button></p>`
      : "";
  return need() + intro + s1 + s2 + s3 + s4 + go + liveErr + `<div id="uxResults">${res}</div>` + ghost;
};
// ===== PENILAIAN LIVE: kamera (landscape), beberapa orang, mikrofon untuk Kihap =====
Object.assign(pmState, { source: "upload", view: "auto" });
try {
  const v = localStorage.getItem("ana_view");
  if (["depan", "samping", "belakang"].includes(v)) pmState.view = v;
} catch (e) {}
window.__anaView = pmState.view;
const liveState = {
  active: false,
  starting: false,
  rec: false,
  stream: null,
  video: null,
  cv: null,
  wrap: null,
  lm: null,
  tracks: [],
  nextId: 1,
  sel: {},
  bursts: [],
  t0: 0,
  msg: "",
  err: "",
  hasMic: false,
  mic: { ring: [], on: false, start: 0, last: 0, pk: 0, peak: 0 },
  loopT: 0,
  micT: 0,
  ac: null,
  an: null,
  buf: null,
  wake: null,
  offCount: 0,
};
// ===== Rekam video AR dari kamera live: gambar kamera + kerangka/label + suara (Kihap ikut terekam) =====
// Video hanya disimpan di perangkat ini (unduh / simpan ke galeri), tidak pernah diunggah.
Object.assign(pmState, {
  recVid: (() => {
    try {
      return localStorage.getItem("ana_recvid") !== "0";
    } catch (e) {
      return true;
    }
  })(),
  vid: null,
});
const VR = { rec: null, chunks: [], cs: null, mic: null, raf: 0, t0: 0, done: null, audio: false };
function vrMime(audio) {
  const list = audio
    ? [
        "video/mp4;codecs=avc1,mp4a.40.2",
        'video/mp4;codecs="avc1.42E01E, mp4a.40.2"',
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/mp4",
        "video/webm",
      ]
    : ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
  for (const m of list) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch (e) {}
  }
  return "";
}
function vrClear() {
  const x = pmState.vid;
  if (x && x.url)
    try {
      URL.revokeObjectURL(x.url);
    } catch (e) {}
  pmState.vid = null;
  window.__anaVid = false;
}
async function liveVidStart() {
  const L = liveState,
    v = L.video;
  if (!v || !window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
    toast(
      T(
        "Browser ini tidak bisa merekam video. Pakai Chrome/Safari terbaru.",
        "This browser cannot record video. Use a recent Chrome/Safari.",
      ),
    );
    return;
  }
  vrClear();
  // Poomsae: mikrofon yang sama dengan pendeteksi Kihap. Kyorugi/umum: mikrofon dinyalakan hanya selama merekam.
  let aud = (L.stream ? L.stream.getAudioTracks() : []).filter((t) => t.readyState === "live");
  if (!aud.length) {
    try {
      VR.mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true },
        video: false,
      });
      aud = VR.mic.getAudioTracks();
    } catch (e) {
      VR.mic = null;
    }
  }
  if (!L.rec || !L.video) {
    VR.mic && VR.mic.getTracks().forEach((t) => t.stop());
    VR.mic = null;
    return;
  }
  const w = v.videoWidth || 1280,
    h = v.videoHeight || 720,
    sc = Math.min(1, 1280 / Math.max(w, h));
  const cv = document.createElement("canvas");
  cv.width = Math.round(w * sc);
  cv.height = Math.round(h * sc);
  const cx = cv.getContext("2d");
  const modeLbl =
    (UX_HELP[anaState.mode] || UX_HELP.umum)[0] + (anaState.mode === "poomsae" ? " · " + pmState.jurus : "");
  const paint = () => {
    if (!VR.rec) return;
    try {
      cx.drawImage(v, 0, 0, cv.width, cv.height);
      if (L.cv && L.cv.width) cx.drawImage(L.cv, 0, 0, cv.width, cv.height);
      const fs = Math.max(14, Math.round(cv.height / 30)),
        t = (performance.now() - VR.t0) / 1000,
        txt =
          "🥋 " +
          (window.__CLUB_NAME || "Dojang HQ") +
          " · " +
          modeLbl +
          " · " +
          String(Math.floor(t / 60)).padStart(2, "0") +
          ":" +
          String(Math.floor(t % 60)).padStart(2, "0");
      cx.font = "700 " + fs + "px sans-serif";
      const tw = cx.measureText(txt).width;
      cx.fillStyle = "rgba(0,0,0,.55)";
      cx.fillRect(8, cv.height - fs - 18, tw + 16, fs + 12);
      cx.fillStyle = "#fff";
      cx.textBaseline = "top";
      cx.fillText(txt, 16, cv.height - fs - 12);
    } catch (e) {}
    VR.raf = requestAnimationFrame(paint);
  };
  const cs = cv.captureStream(30),
    mk = (withAud) => {
      const st = withAud ? new MediaStream([...cs.getVideoTracks(), ...aud]) : cs,
        mime = vrMime(withAud),
        o = { videoBitsPerSecond: 25e5, ...(withAud ? { audioBitsPerSecond: 128e3 } : {}) };
      try {
        return new MediaRecorder(st, mime ? { ...o, mimeType: mime } : o);
      } catch (e) {
        return new MediaRecorder(st);
      }
    };
  let withAud = aud.length > 0,
    r = null;
  try {
    r = mk(withAud);
  } catch (e) {
    withAud = false;
    try {
      r = mk(false);
    } catch (e2) {
      cs.getTracks().forEach((t) => t.stop());
      VR.mic && VR.mic.getTracks().forEach((t) => t.stop());
      VR.mic = null;
      toast(T("Video tidak bisa direkam: ", "Could not record video: ") + (e2.message || e2));
      return;
    }
  }
  Object.assign(VR, { rec: r, cs, chunks: [], t0: performance.now(), audio: withAud });
  r.ondataavailable = (e) => {
    if (e.data && e.data.size) VR.chunks.push(e.data);
  };
  VR.done = new Promise((res) => {
    r.onstop = res;
  });
  r.start(1000);
  paint();
  if (!withAud)
    toast(
      T(
        "Mikrofon tidak diizinkan: video direkam tanpa suara. Izinkan mikrofon untuk situs ini di pengaturan browser.",
        "Microphone not allowed: recording without sound. Allow the microphone for this site in browser settings.",
      ),
    );
  draw();
}
// keep=false: buang rekaman (kamera dimatikan / rekaman dibatalkan)
async function liveVidStop(keep) {
  const r = VR.rec;
  if (!r) return null;
  VR.rec = null;
  cancelAnimationFrame(VR.raf);
  const dur = (performance.now() - VR.t0) / 1000;
  try {
    if (r.state !== "inactive") r.stop();
  } catch (e) {}
  await Promise.race([VR.done, new Promise((res) => setTimeout(res, 5000))]);
  try {
    VR.cs && VR.cs.getTracks().forEach((t) => t.stop());
  } catch (e) {}
  try {
    VR.mic && VR.mic.getTracks().forEach((t) => t.stop());
  } catch (e) {}
  VR.mic = null;
  VR.cs = null;
  const chunks = VR.chunks;
  VR.chunks = [];
  if (!keep || !chunks.length) return null;
  const type = r.mimeType || "video/webm",
    blob = new Blob(chunks, { type }),
    d = new Date(),
    z = (n) => String(n).padStart(2, "0");
  const name =
    (anaState.mode || "latihan") +
    "-" +
    d.getFullYear() +
    z(d.getMonth() + 1) +
    z(d.getDate()) +
    "-" +
    z(d.getHours()) +
    z(d.getMinutes()) +
    (type.includes("mp4") ? ".mp4" : ".webm");
  let share = false;
  try {
    share = !!(
      navigator.canShare && navigator.canShare({ files: [new File([blob], name, { type: type.split(";")[0] })] })
    );
  } catch (e) {}
  return { blob, url: URL.createObjectURL(blob), name, type, dur, audio: VR.audio, share };
}
function vidCardHtml() {
  const x = pmState.vid;
  if (!x) return "";
  const mm = String(Math.floor(x.dur / 60)).padStart(2, "0") + ":" + String(Math.floor(x.dur % 60)).padStart(2, "0");
  return `<div class="sec"><h2>🎬 ${T("Video latihan", "Training video")} <span class="pill">${mm} · ${(x.blob.size / 1048576).toFixed(1)} MB · ${x.audio ? "🔊 " + T("dengan suara", "with sound") : "🔇 " + T("tanpa suara", "no sound")}</span></h2><video src="${x.url}" controls playsinline preload="metadata" style="width:100%;max-height:440px;border-radius:10px;background:#000;display:block"></video><p style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 0">${x.share ? `<button class="btn" data-pm="vidShare">📲 ${T("Simpan ke galeri / bagikan", "Save to gallery / share")}</button>` : ""}<button class="btn ${x.share ? "ghost" : ""}" data-pm="vidDl">⬇️ ${T("Unduh", "Download")}</button><button class="btn ghost dn" data-pm="vidDel">🗑 ${T("Hapus", "Delete")}</button></p><p class="mu" style="font-size:12.5px;margin:6px 0 0">${T("Video hanya ada di perangkat ini dan hilang bila halaman ditutup, jadi simpan dulu. Tidak diunggah ke server.", "The video only exists on this device and is lost when the page closes, so save it first. It is not uploaded.")}</p></div>`;
}
const LIVE_SKEL = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
];
const liveEl = (id) => document.getElementById(id);
// Sesuaikan bingkai dengan arah kamera sebenarnya (portrait atau landscape) supaya gambar tidak melar dan kotak orang tepat
function liveFit(W, w, h) {
  if (!W || !w || !h) return;
  W.style.aspectRatio = w + " / " + h;
  W.style.width = "min(100%, calc(68vh * " + (w / h).toFixed(4) + "))";
}
function liveAttach() {
  const L = liveState;
  if (!L.active || !L.wrap) return;
  const h = liveEl("liveHost");
  if (h && L.wrap.parentNode !== h) {
    h.appendChild(L.wrap);
    try {
      L.video.play();
    } catch (e) {}
  }
}
new MutationObserver(() => {
  if (liveState.active && liveState.wrap && !liveState.wrap.isConnected) liveAttach();
}).observe(document.body, { childList: true, subtree: true });
async function liveOn() {
  const L = liveState;
  if (L.active || L.starting) return;
  L.starting = true;
  L.err = "";
  L.msg = T("Meminta izin kamera...", "Requesting camera permission...");
  pmReset();
  draw();
  const say = (m) => {
    L.msg = m;
    const e = liveEl("liveMsg");
    if (e) e.textContent = m;
  };
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
      throw new Error(
        T(
          "Kamera tidak didukung di browser ini. Buka lewat Safari/Chrome terbaru dengan HTTPS.",
          "Camera is not supported in this browser. Use a recent Safari/Chrome over HTTPS.",
        ),
      );
    const vc = { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } };
    let stream;
    const wantMic = anaState.mode === "poomsae";
    try {
      if (!wantMic) throw new Error("nomic");
      stream = await navigator.mediaDevices.getUserMedia({
        video: vc,
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch (e1) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: vc, audio: false });
      } catch (e2) {
        throw new Error(
          e2 && (e2.name === "NotAllowedError" || e2.name === "SecurityError")
            ? T(
                "Izin kamera ditolak. Aktifkan izin kamera untuk situs ini di pengaturan browser, lalu coba lagi.",
                "Camera permission denied. Enable camera access for this site in browser settings, then try again.",
              )
            : T("Kamera tidak bisa dibuka: ", "Cannot open the camera: ") + ((e2 && e2.message) || e2),
        );
      }
    }
    say(T("Memuat model deteksi gerakan...", "Loading motion model..."));
    const lm = await loadPose(say);
    try {
      await lm.setOptions({ numPoses: 6 });
    } catch (e) {}
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.autoplay = true;
    v.srcObject = stream;
    await new Promise((res) => {
      if (v.readyState >= 1) res();
      else v.onloadedmetadata = res;
    });
    try {
      await v.play();
    } catch (e) {}
    const cv = document.createElement("canvas");
    cv.width = v.videoWidth || 1280;
    cv.height = v.videoHeight || 720;
    cv.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;touch-action:manipulation";
    v.style.cssText = "width:100%;height:100%;display:block;object-fit:fill;background:#000";
    const wrap = document.createElement("div");
    wrap.style.cssText =
      "position:relative;line-height:0;background:#000;border-radius:10px;overflow:hidden;margin:0 auto";
    wrap.appendChild(v);
    wrap.appendChild(cv);
    liveFit(wrap, cv.width, cv.height);
    cv.addEventListener("click", (ev) => {
      if (L.rec) return;
      const r = cv.getBoundingClientRect(),
        x = (ev.clientX - r.left) / r.width,
        y = (ev.clientY - r.top) / r.height;
      const hit = L.tracks
        .filter((t) => t.seen && x >= t.b.x && x <= t.b.x + t.b.w && y >= t.b.y && y <= t.b.y + t.b.h)
        .sort((a, b) => a.b.w * a.b.h - b.b.w * b.b.h)[0];
      if (!hit) return;
      if (L.sel[hit.id]) delete L.sel[hit.id];
      else L.sel[hit.id] = { name: "", sid: "" };
      draw();
    });
    Object.assign(L, {
      stream,
      video: v,
      cv,
      wrap,
      lm,
      tracks: [],
      nextId: 1,
      sel: {},
      bursts: [],
      rec: false,
      autoSel: false,
      lastDetT: 0,
      dtAvg: 0,
    });
    L.hasMic = stream.getAudioTracks().length > 0;
    L.mic = { ring: [], on: false, start: 0, last: 0, pk: 0, peak: 0 };
    if (L.hasMic) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext,
          ac = new AC();
        try {
          await ac.resume();
        } catch (e) {}
        const src = ac.createMediaStreamSource(stream),
          hp = ac.createBiquadFilter(),
          lp = ac.createBiquadFilter(),
          an = ac.createAnalyser();
        hp.type = "highpass";
        hp.frequency.value = 300;
        lp.type = "lowpass";
        lp.frequency.value = 3500;
        an.fftSize = 1024;
        src.connect(hp);
        hp.connect(lp);
        lp.connect(an);
        L.ac = ac;
        L.an = an;
        L.buf = new Float32Array(an.fftSize);
        L.micT = setInterval(liveMicTick, 20);
      } catch (e) {
        L.hasMic = false;
      }
    }
    try {
      if (navigator.wakeLock) L.wake = await navigator.wakeLock.request("screen");
    } catch (e) {}
    L.active = true;
    L.starting = false;
    L.msg = "";
    draw();
    liveAttach();
    liveLoop();
  } catch (err) {
    L.starting = false;
    L.msg = "";
    L.err = err.message || String(err);
    liveOff();
    draw();
  }
}
function liveOff() {
  const L = liveState;
  if (VR.rec) liveVidStop(false);
  clearTimeout(L.loopT);
  clearInterval(L.micT);
  try {
    L.stream && L.stream.getTracks().forEach((t) => t.stop());
  } catch (e) {}
  try {
    L.ac && L.ac.close();
  } catch (e) {}
  try {
    L.wake && L.wake.release();
  } catch (e) {}
  try {
    L.wrap && L.wrap.remove();
  } catch (e) {}
  Object.assign(L, {
    active: false,
    starting: false,
    rec: false,
    stream: null,
    video: null,
    cv: null,
    wrap: null,
    tracks: [],
    sel: {},
    ac: null,
    an: null,
    wake: null,
  });
}
function liveMicTick() {
  const L = liveState,
    an = L.an;
  if (!an || !L.active) return;
  an.getFloatTimeDomainData(L.buf);
  let s = 0;
  for (let i = 0; i < L.buf.length; i++) s += L.buf[i] * L.buf[i];
  const rms = Math.sqrt(s / L.buf.length),
    m = L.mic;
  m.peak = Math.max(m.peak, rms);
  m.ring.push(rms);
  if (m.ring.length > 150) m.ring.shift();
  const floor = [...m.ring].sort((a, b) => a - b)[Math.floor(m.ring.length / 2)] || 0,
    thr = Math.max(floor * 5, 0.02),
    now = performance.now() / 1000;
  if (rms >= thr) {
    if (!m.on) {
      m.on = true;
      m.start = now;
      m.pk = 0;
    }
    m.pk = Math.max(m.pk, rms);
    m.last = now;
  } else if (m.on && now - m.last > 0.06) {
    m.on = false;
    const dur = m.last - m.start + 0.02;
    if (L.rec && dur >= 0.06 && dur <= 0.8)
      L.bursts.push({
        t: Math.round((m.start - L.t0) * 100) / 100,
        dur: Math.round(dur * 100) / 100,
        peak: Math.round(m.pk * 1000) / 1000,
      });
  }
  const bar = liveEl("liveMic");
  if (bar) bar.style.width = Math.min(100, Math.round((rms / Math.max(thr, 0.02)) * 50)) + "%";
  const kc = liveEl("liveKihap");
  if (kc) kc.textContent = L.bursts.length;
}
// seen = orang ini sudah sah (8 frame berturut-turut lolos plausible()). Yang belum sah tidak digambar, tidak bisa dipilih, dan tidak direkam.
function liveTrackStep(dets, now) {
  const L = liveState,
    tr = L.tracks,
    pairs = [];
  // HP lambat (mis. AI mode CPU ±1–2 frame/dtk): jeda antar frame bisa > 0.5 dtk, jadi konfirmasi 8 frame tidak pernah tercapai.
  // Batas jeda mengikuti kecepatan AI di HP ini: minimal 0.5 dtk, atau 2.5x jeda rata-rata; batas hilang minimal 1.2 dtk atau 3x.
  if (L.lastDetT) {
    const d = now - L.lastDetT;
    if (d > 0 && d < 5) L.dtAvg = L.dtAvg ? L.dtAvg * 0.8 + d * 0.2 : d;
  }
  L.lastDetT = now;
  const gap = Math.max(PG.confGap, 2.5 * (L.dtAvg || 0)),
    lost = Math.max(PG.lostT, 3 * (L.dtAvg || 0));
  tr.forEach((t, ti) =>
    dets.forEach((d, di) => {
      const dist = Math.hypot(d.b.cx - t.b.cx, d.b.cy - t.b.cy) / Math.max(t.b.h, 0.15),
        gate = 0.9 * (1 + 0.5 * Math.min(t.miss, 4));
      if (dist > gate) return;
      const ratio = d.b.h / Math.max(t.href, 0.01);
      if (ratio < 0.6 || ratio > 1.6) return;
      pairs.push([dist, ti, di]);
    }),
  );
  pairs.sort((a, b) => a[0] - b[0]);
  const ut = new Set(),
    ud = new Set();
  for (const [, ti, di] of pairs) {
    if (ut.has(ti) || ud.has(di)) continue;
    ut.add(ti);
    ud.add(di);
    const t = tr[ti],
      d = dets[di];
    t.pts = d.pts;
    t.b = d.b;
    t.href = 0.85 * t.href + 0.15 * d.b.h;
    t.miss = 0;
    t.seen = t.cf.step(now, true, gap, lost);
  }
  tr.forEach((t, ti) => {
    if (!ut.has(ti)) {
      t.miss++;
      t.cf.step(now, false, gap, lost);
      t.seen = false;
      t.pts = null;
    }
  });
  dets.forEach((d, di) => {
    if (ud.has(di) || tr.length >= 12 || d.b.h < 0.12) return;
    const cf = poseConfirmer();
    tr.push({
      id: L.nextId++,
      b: d.b,
      href: d.b.h,
      miss: 0,
      cf,
      seen: cf.step(now, true, gap, lost),
      pts: d.pts,
      fr: [],
      moveT: 0,
      frozen: false,
    });
  });
  L.tracks = tr.filter((t) => t.miss < 40 || L.sel[t.id]);
}
function liveRecord(t) {
  const L = liveState;
  Object.keys(L.sel).forEach((id) => {
    const tr = L.tracks.find((x) => x.id === +id);
    if (!tr) return;
    const prev = tr.fr.length ? tr.fr[tr.fr.length - 1] : null;
    tr.fr.push({ t, p: tr.seen ? tr.pts : null });
    if (!tr.moveT) tr.moveT = t;
    if (prev && prev.p && tr.seen && tr.pts) {
      const sh = { x: (tr.pts[11].x + tr.pts[12].x) / 2, y: (tr.pts[11].y + tr.pts[12].y) / 2 },
        hp = { x: (tr.pts[23].x + tr.pts[24].x) / 2, y: (tr.pts[23].y + tr.pts[24].y) / 2 },
        tor = Math.hypot(sh.x - hp.x, sh.y - hp.y),
        dt = t - prev.t;
      // gerbang kinematik: hanya titik yang terlihat jelas, kecepatan <= KIN.vMax, dan sudah berpindah >= KIN.dispMove x torso dari titik awal
      if (tor > 8 && dt > 0) {
        const bk = pmState.view === "belakang",
          anc = tr.anc || (tr.anc = {});
        let moved = false;
        [15, 16, 27, 28].forEach((i) => {
          const a = kinPt(tr.pts, i, bk),
            o = kinPt(prev.p, i, bk);
          if (!a) return;
          if (!anc[i]) anc[i] = { x: a.x, y: a.y };
          if (!o) return;
          const s = Math.hypot(a.x - o.x, a.y - o.y) / tor / dt;
          if (s > 0.5 && s <= KIN.vMax && Math.hypot(a.x - anc[i].x, a.y - anc[i].y) / tor >= KIN.dispMove)
            moved = true;
        });
        if (moved) {
          tr.moveT = t;
          tr.anc = {};
          [15, 16, 27, 28].forEach((i) => {
            const a = kinPt(tr.pts, i, bk);
            if (a) tr.anc[i] = { x: a.x, y: a.y };
          });
        }
      }
    }
    tr.frozen = t - tr.moveT >= 3 && t > 3;
  });
}
function liveDraw(w, h) {
  const L = liveState,
    cv = L.cv;
  if (!cv) return;
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
    liveFit(L.wrap, w, h);
  }
  const ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, w, h);
  const fs = Math.max(14, Math.round(w / 50));
  ctx.font = "700 " + fs + "px sans-serif";
  ctx.textBaseline = "top";
  L.tracks.forEach((t) => {
    if (!t.seen) return;
    const sel = L.sel[t.id],
      c = ANA_COL[(t.id - 1) % ANA_COL.length],
      b = t.b;
    ctx.lineWidth = sel ? 5 : 2;
    ctx.strokeStyle = c;
    ctx.setLineDash(sel ? [] : [8, 6]);
    ctx.strokeRect(b.x * w, b.y * h, b.w * w, b.h * h);
    ctx.setLineDash([]);
    if (sel && t.pts) {
      ctx.lineWidth = 3;
      LIVE_SKEL.forEach(([i, j]) => {
        const p = t.pts[i],
          q = t.pts[j];
        if (p.v > 0.4 && q.v > 0.4) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.stroke();
        }
      });
    }
    const nm = sel ? (pmState.free ? sel.name || "" : (S.find((x) => x.id === sel.sid) || {})._n || "") : "";
    const fz = L.rec && sel && t.frozen && anaState.mode === "poomsae",
      label = (sel ? "✓ " : "") + "#" + t.id + (nm ? " " + nm : "") + (fz ? "  ⏸ >3s" : "");
    const tw = ctx.measureText(label).width + 12;
    ctx.fillStyle = fz ? "#C8102E" : c;
    ctx.fillRect(b.x * w, Math.max(0, b.y * h - fs - 8), tw, fs + 8);
    ctx.fillStyle = "#fff";
    ctx.fillText(label, b.x * w + 6, Math.max(0, b.y * h - fs - 8) + 4);
  });
}
async function liveLoop() {
  const L = liveState;
  if (!L.active) return;
  if (!L.wrap.isConnected) {
    if (++L.offCount > 30) {
      liveOff();
      return;
    }
  } else L.offCount = 0;
  const t00 = performance.now();
  try {
    const v = L.video;
    if (v && v.readyState >= 2 && v.videoWidth) {
      const w = v.videoWidth,
        h = v.videoHeight;
      let r = null;
      try {
        r = L.lm.detect(v);
      } catch (e) {}
      const dets = ((r && r.landmarks) || [])
        .filter((Lm) => plausible(Lm, w, h, { view: pmState.view || "auto" }))
        .map((Lm) => {
          const b = poseBox(Lm);
          return b ? { b, pts: Lm.map((p) => ({ x: p.x * w, y: p.y * h, v: p.visibility })) } : null;
        })
        .filter(Boolean);
      liveTrackStep(dets, performance.now() / 1000);
      if (L.rec) {
        const t = performance.now() / 1000 - L.t0;
        liveRecord(t);
        const tm = liveEl("liveTimer");
        if (tm)
          tm.textContent =
            String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(Math.floor(t % 60)).padStart(2, "0");
        if (t > 300) liveFinish();
      }
      if (!L.rec && !L.autoSel && !Object.keys(L.sel).length) {
        const seen = L.tracks.filter((t) => t.seen);
        if (seen.length === 1 && seen[0].miss === 0) {
          L.sel[seen[0].id] = { name: "", sid: "" };
          L.autoSel = true;
          draw();
        }
      }
      liveDraw(w, h);
      const sn = liveEl("liveSeen");
      if (sn) sn.textContent = L.tracks.filter((t) => t.seen).length;
    }
  } catch (e) {}
  if (L.active) L.loopT = setTimeout(liveLoop, Math.max(10, 100 - (performance.now() - t00)));
}
function liveRec() {
  const L = liveState;
  if (!L.active || L.rec) return;
  if (!Object.keys(L.sel).length) {
    // satu orang di layar: otomatis dipilih
    const seen = L.tracks.filter((t) => t.seen);
    if (seen.length === 1) {
      L.sel[seen[0].id] = { name: "", sid: "" };
      if (!pmState.free) {
        draw();
        return toast(
          T(
            "Pilih murid untuk orang ini, lalu tekan Mulai rekam lagi",
            "Choose the student for this person, then press Start again",
          ),
        );
      }
    }
  }
  const ids = Object.keys(L.sel);
  if (!ids.length)
    return toast(
      T(
        "Tidak ada orang terdeteksi. Pastikan seluruh badan terlihat, atau ketuk orang di layar kamera.",
        "No one detected. Make sure the full body is visible, or tap a person on the camera view.",
      ),
    );
  if (!pmState.free) {
    if (ids.some((id) => !L.sel[id].sid))
      return toast(
        T(
          "Pilih murid untuk tiap orang, atau ganti ke Analisa bebas",
          "Choose a student for each person, or switch to Free analysis",
        ),
      );
    if (
      ids.some((id) => {
        const s = S.find((x) => x.id === L.sel[id].sid);
        return !s || !s.foto;
      })
    )
      return toast(T("Ada murid tanpa izin foto/video", "A student has no photo/video consent"));
  }
  pmReset();
  anaState.multi = null;
  anaState.res = null;
  anaState.err = "";
  L.tracks.forEach((t) => {
    t.fr = [];
    t.moveT = 0;
    t.frozen = false;
    t.anc = null;
  });
  L.bursts = [];
  L.t0 = performance.now() / 1000;
  L.rec = true;
  draw();
  if (pmState.recVid) liveVidStart();
}
async function liveFinish() {
  const L = liveState;
  if (!L.rec) return;
  L.rec = false;
  const dur = performance.now() / 1000 - L.t0,
    vidP = liveVidStop(true),
    vidSet = async () => {
      const x = await vidP;
      if (x) {
        pmState.vid = x;
        window.__anaVid = true;
      }
    };
  const picks = Object.keys(L.sel)
    .map((id) => ({ id: +id, tr: L.tracks.find((x) => x.id === +id), cfg: L.sel[id] }))
    .filter((x) => x.tr);
  if (dur < 3 || !picks.length) {
    await vidSet();
    pmState.err = T(
      "Rekaman terlalu pendek (minimal 3 detik) atau peserta hilang dari layar.",
      "Recording too short (at least 3 seconds) or participants left the frame.",
    );
    liveOff();
    draw();
    return;
  }
  const stubOf = (p) =>
    pmState.free
      ? { id: "", _n: String(p.cfg.name || "").trim() || T("Orang #", "Person #") + p.id, b: "" }
      : S.find((x) => x.id === p.cfg.sid);
  if (anaState.mode !== "poomsae") {
    // Kyorugi / Latihan umum: penilaian sama seperti unggah video
    const mode = anaState.mode;
    const out = picks.map((p) => {
      const st = stubOf(p);
      try {
        return {
          st,
          n: p.id,
          result: poseScore(
            p.tr.fr.map((f) => f.p),
            mode,
            st,
            dur,
            pmState.view,
            p.tr.fr.map((f) => f.t),
          ),
        };
      } catch (err) {
        return { st, n: p.id, error: err.message || String(err) };
      }
    });
    liveOff();
    techLog("ana", {
      mode,
      src: "live",
      multi: out.length > 1,
      view: pmState.view,
      dur: Math.round(dur * 10) / 10,
      subs: out.slice(0, 4).map((o) => ({ ok: !o.error, err: o.error ? String(o.error).slice(0, 120) : "" })),
    }).then(tlKeep);
    if (pmState.free) pmState.fk = out.map((o) => ({ name: o.st._n, result: o.result, error: o.error }));
    else {
      try {
        await anaSaveOut(
          out.filter((o) => o.st && o.st.id),
          mode,
        );
      } catch (err) {
        anaState.err = err.message || String(err);
      }
      if (anaState.err) {
        pmState.err = anaState.err;
        anaState.err = "";
      }
    }
    await vidSet();
    draw();
    uxScroll();
    return;
  }
  const first = picks.map((p) => {
    try {
      return pmTelemetry(p.tr.fr, dur, pmOpts(null)).peaksT;
    } catch (e) {
      return [];
    }
  });
  const audio = !L.hasMic
    ? null
    : !L.bursts.length && L.mic.peak < 0.005
      ? { silent: true, bursts: [] }
      : { silent: false, bursts: L.bursts };
  const aud = pmAttribute(audio, first);
  pmState.multi = picks.map((p, i) => {
    const st = stubOf(p);
    try {
      return { st, n: p.id, rep: pmTelemetry(p.tr.fr, dur, pmOpts(aud[i])), ai: "", aiBusy: false, aiErr: "" };
    } catch (err) {
      return { st, n: p.id, error: err.message || String(err) };
    }
  });
  techLog("ana", {
    mode: "poomsae",
    src: "live",
    multi: picks.length > 1,
    view: pmState.view,
    dur: Math.round(dur * 10) / 10,
    subs: pmState.multi
      .slice(0, 4)
      .map((x) => ({ ok: !!x.rep, err: x.rep ? "" : String(x.error || "").slice(0, 120) })),
  }).then(tlKeep);
  liveOff();
  if (!pmState.free)
    await pmAutoSave(pmState.multi.filter((x) => x.rep && x.st && x.st.id).map((x) => ({ st: x.st, rep: x.rep })));
  await vidSet();
  draw();
  uxScroll();
}
function liveCardHtml() {
  const L = liveState,
    free = pmState.free,
    ids = Object.keys(L.sel),
    portrait = false,
    isP = anaState.mode === "poomsae",
    isK = anaState.mode === "kyorugi";
  let b =
    !L.active && !L.starting
      ? `<div class="note" style="margin-bottom:10px">📱 ${T("Portrait cocok untuk 1 orang; untuk beberapa peserta putar HP ke landscape supaya semuanya masuk layar. Taruh kamera diam dan seluruh badan terlihat.", "Portrait works for 1 person; for several participants rotate to landscape so everyone fits. Keep the camera still with full bodies visible.")} ${T("Kamera boleh di depan, samping, atau belakang badan.", "The camera may be in front, at the side, or behind.")}${isK ? " " + T("Sparring: rekam minimal 20 detik supaya jumlah tendangan dan guard terbaca.", "Sparring: record at least 20 seconds so kick count and guard can be read.") : ""}</div>`
      : "";
  if (L.starting) b += `<p class="mu" id="liveMsg" style="margin:0">${esc(L.msg || "...")}</p>`;
  else if (!L.active) {
    if (pmState.multi || pmState.rep) b += "";
    b += `<p class="mu" style="margin:0 0 10px;font-size:13px">${isP ? T("Kamera menilai langsung beberapa peserta sekaligus. Video tidak diunggah: titik gerak tubuh dan suara Kihap dibaca di perangkat ini. Video latihan bisa disimpan di perangkat bila dicentang.", "The camera scores several participants at once. Video is not uploaded: body points and Kihap sound are read on this device. The training video can be saved on the device if ticked.") : T("Kamera menilai langsung beberapa peserta sekaligus (tinggi tendangan, kuda-kuda" + (isK ? ", guard, dan jumlah tendangan" : "") + "). Video tidak diunggah: titik gerak tubuh dibaca di perangkat ini. Video latihan bisa disimpan di perangkat bila dicentang.", "The camera scores several participants at once (kick height, stance" + (isK ? ", guard and kick count" : "") + "). Video is not uploaded: body points are read on this device. The training video can be saved on the device if ticked.")}</p><button class="btn" data-pm="liveOn">📷 ${T("Nyalakan kamera", "Turn on camera")}</button>`;
  } else {
    b += `<div id="liveHost"></div>`;
    b += isP
      ? `<div style="margin:8px 0;height:6px;background:var(--ln);border-radius:4px;overflow:hidden"><div id="liveMic" style="height:100%;width:0;background:#1E7B4F"></div></div><p class="mu" style="margin:0 0 8px;font-size:12.5px">${L.hasMic ? "🎤 " + T("level suara (Kihap dibaca dari sini)", "sound level (Kihap is read from this)") : "⚠ " + T("Mikrofon tidak aktif: Kihap tidak terbaca, pakai koreksi manual di Pengaturan.", "Microphone not active: Kihap not readable, use the manual override in Settings.")} · 👥 <span id="liveSeen">0</span> ${T("terdeteksi", "detected")}${L.rec ? ` · ⏺ <b id="liveTimer">00:00</b> · 🗣️ <b id="liveKihap">0</b> Kihap` : ""}</p>`
      : `<p class="mu" style="margin:8px 0;font-size:12.5px">👥 <span id="liveSeen">0</span> ${T("terdeteksi", "detected")} · 📐 ${T("Sudut", "Angle")}: ${esc(viewLbl(pmState.view))}${L.rec ? ` · ⏺ <b id="liveTimer">00:00</b>` : ""}</p>`;
    b += L.rec
      ? ""
      : `<p class="mu" style="margin:0 0 8px;font-size:13px">${T("Kalau hanya 1 orang di layar, otomatis terpilih. Untuk beberapa orang, ketuk kotak tiap peserta lalu isi namanya.", "If only 1 person is on screen they are selected automatically. For several people, tap each participant's box and fill in their names.")}</p>`;
    b += ids
      .map((id) => {
        const c = ANA_COL[(id - 1) % ANA_COL.length],
          cfg = L.sel[id];
        return `<div class="row" style="gap:8px;flex-wrap:wrap"><span style="display:flex;align-items:center;gap:8px;flex:1;min-width:220px"><b style="color:${c}">#${id}</b>${free ? `<input data-livename="${id}" value="${esc(cfg.name || "")}" maxlength="40" placeholder="${T("Nama peserta (bebas diisi)", "Participant name (free text)")}" style="flex:1" ${L.rec ? "disabled" : ""}>` : `<select data-livesel="${id}" style="flex:1" ${L.rec ? "disabled" : ""}><option value="">— ${T("pilih murid", "choose student")} —</option>${anaOptsHtml(cfg.sid || "")}</select>`}</span>${L.rec ? "" : `<button type="button" class="btn ghost dn" data-pm="liveRm" data-id="${id}">✕</button>`}</div>`;
      })
      .join("");
    b += L.rec
      ? VR.rec
        ? `<p class="mu" style="margin:8px 0 0;font-size:12.5px">🎬 ${T("Video sedang direkam (kerangka + suara)", "Recording video (skeleton + sound)")}</p>`
        : ""
      : `<label style="display:flex;gap:8px;align-items:center;margin:10px 0 0;font-size:13.5px;cursor:pointer"><input type="checkbox" id="liveVidChk" style="width:auto;margin:0" ${pmState.recVid ? "checked" : ""}> 🎬 ${T("Simpan video latihan (kerangka + suara, hanya di perangkat ini)", "Save training video (skeleton + sound, on this device only)")}</label>`;
    b += `<p style="margin:12px 0 0;display:flex;gap:8px;flex-wrap:wrap">${L.rec ? `<button class="btn dn" data-pm="liveFin">⏹ ${T("Selesai & nilai", "Finish & score")}</button>` : `<button class="btn" data-pm="liveRec">⏺ ${T("Mulai rekam", "Start")} ${ids.length ? "(" + ids.length + " " + T("orang", "people") + ")" : ""}</button><button class="btn ghost" data-pm="liveOff">${T("Matikan kamera", "Turn off camera")}</button>`}</p>`;
  }
  if (L.err) b += `<p style="margin:10px 0 0"><span class="pill warn">${esc(L.err)}</span></p>`;
  return `<div class="sec"><div class="ux-step"><i>2</i>📷 ${T("Kamera live", "Live camera")} · ${esc((UX_HELP[anaState.mode] || UX_HELP.umum)[0])}</div>${b}</div>`;
}
document.addEventListener("change", (e) => {
  if (e.target && e.target.id === "liveVidChk") {
    pmState.recVid = e.target.checked;
    try {
      localStorage.setItem("ana_recvid", pmState.recVid ? "1" : "0");
    } catch (x) {}
  }
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.livename !== undefined) {
    const x = liveState.sel[t.dataset.livename];
    if (x) x.name = t.value.slice(0, 40);
  }
});
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.id === "uxSource") {
    pmState.source = t.value;
    liveOff();
    pmReset();
    draw();
    return;
  }
  if (t.dataset && t.dataset.livesel !== undefined) {
    const x = liveState.sel[t.dataset.livesel];
    if (!x) return;
    if (
      t.value &&
      Object.keys(liveState.sel).some((id) => id !== t.dataset.livesel && liveState.sel[id].sid === t.value)
    ) {
      toast(T("Murid itu sudah dipilih untuk orang lain", "That student is already assigned to someone else"));
      t.value = x.sid || "";
      return;
    }
    x.sid = t.value;
  }
});
function pmResultsHtml() {
  const rep = pmState.rep,
    multi = pmState.multi;
  let out = "";
  if (rep)
    out +=
      pmResultHtml(rep, {
        title: (pmState.free && pmState.repName ? pmState.repName + " · " : "") + pmState.jurus,
        ai: pmState.ai,
        aiBusy: pmState.aiBusy,
        aiErr: pmState.aiErr,
        aiAct: "ai",
        i: "",
      }) +
      `<p style="margin:6px 0 0"><button class="btn ghost" data-pm="copy">📋 ${T("Salin prompt + JSON untuk AI", "Copy prompt + JSON for AI")}</button></p>`;
  if (multi) out += pmMultiHtml(multi);
  return pmSavedHtml() + out;
}
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.id === "anaMode") {
    setTimeout(() => {
      pmReset();
      draw();
    }, 0);
    return;
  }
  if (t.id === "pmTarget") {
    pmState.free = t.value === "free";
    pmReset();
    draw();
    return;
  }
  if (t.id === "uxPeople") {
    pmState.people = t.value;
    pmReset();
    anaState.sel = [];
    anaState.multi = null;
    anaState.res = null;
    if (t.value === "multi" && ROLE === "owner") {
      anaState.pickOn = true;
      if (anaState.file) {
        anaPreview(anaState.prevT);
        return;
      }
    } else {
      anaState.pickOn = false;
      anaState.prev = null;
    }
    draw();
    return;
  }
  if (t.id === "anaFile") {
    pmReset();
    pmState.cache = null;
    draw();
    setTimeout(() => {
      if (uxMulti() && anaState.file) {
        anaState.pickOn = true;
        anaPreview(anaState.prevT);
      }
    }, 60);
    return;
  }
  if (t.id === "pmCtx" || t.id === "pmSlow" || t.id === "pmKihapM") {
    if (t.id === "pmCtx") pmState.ctx = t.value;
    else if (t.id === "pmSlow") pmState.slow = t.value;
    else pmState.kihapManual = t.value;
    pmState.rep = null;
    pmState.multi = null;
    pmState.saved = null;
    pmState.saveErr = "";
    pmState.ai = "";
    draw();
    return;
  }
  if (t.id === "pmJurus") {
    pmState.jurus = t.value;
    pmState.rep = null;
    pmState.multi = null;
    pmState.saved = null;
    pmState.saveErr = "";
    pmState.ai = "";
    try {
      localStorage.setItem("pm_jurus", t.value);
    } catch (x) {}
    draw();
    return;
  }
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "pmKat") pmState.kat = t.value.slice(0, 60);
  else if (t.id === "pmFname") pmState.fname = t.value.slice(0, 40);
  else if (t.dataset && t.dataset.pmname !== undefined) {
    const x = anaState.sel.find((y) => y.n === +t.dataset.pmname);
    if (x) x.name = t.value.slice(0, 40);
  }
});
try {
  const j = localStorage.getItem("pm_jurus");
  if (j && PM_JURUS.includes(j)) pmState.jurus = j;
} catch (e) {}
document.addEventListener(
  "click",
  async (e) => {
    const b = e.target.closest("[data-pm]");
    if (!b) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    const a = b.dataset.pm,
      st = S.find((x) => x.id === anaState.stu),
      kat = pmState.kat || (st && st.b) || "";
    if (a === "liveOn") return liveOn();
    if (a === "liveOff") {
      liveOff();
      pmState.err = "";
      liveState.err = "";
      return draw();
    }
    if (a === "liveRec") return liveRec();
    if (a === "liveFin") return liveFinish();
    if (a === "vidDl" && pmState.vid) {
      const x = pmState.vid,
        el = document.createElement("a");
      el.href = x.url;
      el.download = x.name;
      document.body.appendChild(el);
      el.click();
      el.remove();
      return;
    }
    if (a === "vidShare" && pmState.vid) {
      const x = pmState.vid;
      try {
        await navigator.share({ files: [new File([x.blob], x.name, { type: x.type.split(";")[0] })] });
      } catch (err) {
        if (err && err.name !== "AbortError")
          toast(T("Gagal membagikan, pakai tombol Unduh.", "Sharing failed, use Download."));
      }
      return;
    }
    if (a === "vidDel") {
      if (
        confirm(
          T(
            "Hapus video ini dari layar? Video yang belum disimpan akan hilang.",
            "Remove this video? Unsaved video will be lost.",
          ),
        )
      ) {
        vrClear();
        draw();
      }
      return;
    }
    if (a === "liveRm") {
      delete liveState.sel[b.dataset.id];
      return draw();
    }
    if (a === "go") return uxGo();
    if (a === "reload") {
      anaState.pickOn = true;
      anaState.sel = [];
      anaState.multi = null;
      return anaPreview(anaState.prevT);
    }
    if (a === "undo") {
      const sv = pmState.saved;
      if (!sv) return;
      try {
        await pmUndoEval(sv);
        pmState.saved = null;
        toast(T("Penilaian dibatalkan", "Evaluation undone"));
      } catch (err) {
        toast(T("Gagal membatalkan", "Undo failed"));
      }
      draw();
      return;
    }
    if (a === "copyN") {
      const it = pmState.multi && pmState.multi[+b.dataset.i];
      if (!it || !it.rep) return;
      const txt = pmPrompt(pmState.jurus, (it.st && it.st.b) || pmState.kat || "", it.rep.tel, pmState.ctx);
      try {
        await navigator.clipboard.writeText(txt);
        toast(T("Prompt + JSON disalin, tempel ke AI", "Prompt + JSON copied, paste into an AI"));
      } catch (x) {
        prompt(T("Salin teks di bawah ini:", "Copy the text below:"), txt);
      }
      return;
    }
    if (a === "aiN") {
      const it = pmState.multi && pmState.multi[+b.dataset.i];
      if (!it || !it.rep || it.aiBusy) return;
      it.aiBusy = true;
      it.aiErr = "";
      draw();
      try {
        const r = await fetch("/api/analyze", {
          method: "POST",
          headers: __hdr({ "content-type": "application/json" }),
          body: JSON.stringify({
            mode: "poomsae_wt",
            jurus: pmState.jurus,
            kategori: (it.st && it.st.b) || pmState.kat || "",
            konteks: pmState.ctx,
            durRange: PM_DUR,
            telemetry: it.rep.tel,
            lang,
          }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.report) throw new Error(d.error || "HTTP " + r.status);
        it.ai = d.report;
      } catch (err) {
        it.aiErr = err.message || String(err);
      }
      it.aiBusy = false;
      draw();
      return;
    }
    if (a === "copy" && pmState.rep) {
      const txt = pmPrompt(pmState.jurus, kat, pmState.rep.tel, pmState.ctx);
      try {
        await navigator.clipboard.writeText(txt);
        toast(T("Prompt + JSON disalin, tempel ke AI", "Prompt + JSON copied, paste into an AI"));
      } catch (x) {
        prompt(T("Salin teks di bawah ini:", "Copy the text below:"), txt);
      }
      return;
    }
    if (a === "ai" && pmState.rep) {
      if (pmState.aiBusy) return;
      pmState.aiBusy = true;
      pmState.aiErr = "";
      draw();
      try {
        const r = await fetch("/api/analyze", {
          method: "POST",
          headers: __hdr({ "content-type": "application/json" }),
          body: JSON.stringify({
            mode: "poomsae_wt",
            jurus: pmState.jurus,
            kategori: kat,
            konteks: pmState.ctx,
            durRange: PM_DUR,
            telemetry: pmState.rep.tel,
            lang,
          }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.report) throw new Error(d.error || "HTTP " + r.status);
        pmState.ai = d.report;
      } catch (err) {
        pmState.aiErr = err.message || String(err);
      }
      pmState.aiBusy = false;
      draw();
    }
  },
  true,
);

async function anaSaveOut(out, mode) {
  if (!db) throw new Error(T("Masukkan PIN terlebih dahulu", "Enter PIN first"));
  const date = ymd(),
    ex = findEvalDoc(date, AI_COACH),
    docId = ex ? ex.id : date + "__" + slug(AI_COACH),
    ev = { ...((ex && ex.ev) || {}) },
    items = [];
  for (const o of out) {
    if (o.error) {
      items.push(o);
      continue;
    }
    const entry = {};
    SK_EVAL_FIELDS.forEach((f) => {
      const x = Number(o.result[f.key]);
      if (x >= 1 && x <= 5) entry[f.key] = x;
    });
    if (!Object.keys(entry).length) {
      items.push({
        ...o,
        error: T("Tidak ada aspek yang bisa dinilai dari video ini", "No aspect could be scored from this video"),
      });
      continue;
    }
    const st = o.st,
      old = ev[st.id] || null,
      mm = {};
    SK_EVAL_FIELDS.forEach((f) => {
      const a0 = Number(old && old[f.key]),
        b0 = entry[f.key],
        hasA = Number.isFinite(a0) && a0 >= 1;
      if (b0 && hasA) mm[f.key] = Math.round((a0 + b0) / 2);
      else if (b0) mm[f.key] = b0;
      else if (hasA) mm[f.key] = a0;
    });
    const an = Object.assign({ src: "device", m: mode }, o.result.data || {}, anaCtx(st, date, mode));
    an.cnt = old && old.an && old.an.cnt ? old.an.cnt + 1 : old ? 2 : 1;
    mm.an = an;
    mm.n = "🎥 Analisa video";
    ev[st.id] = mm;
    items.push({ ...o, prev: old, an, saved: true });
  }
  if (items.some((i) => i.saved))
    await db
      .collection("evaluations")
      .doc(docId)
      .set({ date, coach: AI_COACH, updatedAt: ymd() + " " + hm(), ev });
  anaState.multi = { docId, date, items };
  items.filter((i) => i.saved).forEach((i) => anaRecentAdd(i.st.id));
  if (!items.some((i) => i.saved)) anaState.err = items.map((i) => i.error).filter(Boolean)[0] || "";
}
async function anaRunMulti() {
  const asg = anaState.sel.filter((s) => s.sid);
  if (!asg.length)
    return toast(T("Pilih murid untuk orang yang diketuk dulu", "Assign a student to the tapped people first"));
  if (!anaState.file || !anaState.prev) return toast(T("Pilih video dulu", "Choose a video first"));
  if (!db) throw new Error(T("Masukkan PIN terlebih dahulu", "Enter PIN first"));
  const people = asg
    .map((s) => ({ n: s.n, st: S.find((x) => x.id === s.sid), box: anaState.prev.people.find((p) => p.n === s.n) }))
    .filter((p) => p.st && p.box);
  if (people.some((p) => !p.st.foto))
    throw new Error(T("Ada murid tanpa izin foto/video", "A student has no photo/video consent"));
  const myId = ++anaState.runId;
  anaState.busy = true;
  anaState.multi = null;
  anaState.res = null;
  anaState.err = "";
  anaState.msg = T("Mengambil gambar dari video...", "Extracting frames...");
  draw();
  try {
    const mode = anaState.mode;
    const out = await poseAnalyzeMulti(anaState.file, mode, people, anaState.prev.t, (m) => {
      if (myId !== anaState.runId) return;
      anaState.msg = m;
      const bt = document.getElementById("anaMultiBtn");
      if (bt) bt.textContent = "⏳ " + m;
    });
    if (myId !== anaState.runId) return;
    await anaSaveOut(out, mode);
  } catch (err) {
    if (myId === anaState.runId) anaState.err = err.message || String(err);
  }
  if (myId === anaState.runId) {
    anaState.busy = false;
    anaState.msg = "";
    draw();
  }
}
const ANA_ACT = new Set([
  "anaPickOn",
  "anaPickOff",
  "anaPickMark",
  "anaPickRm",
  "anaChip",
  "anaRunMulti",
  "anaUndoMulti",
  "anaCancel",
]);
document.addEventListener(
  "click",
  async (e) => {
    if (ROLE !== "owner") return;
    const b = e.target.closest("[data-a]");
    if (!b || !ANA_ACT.has(b.dataset.a)) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    const a = b.dataset.a;
    try {
      if (a === "anaPickOn") {
        if (!anaState.file) return toast(T("Pilih video dulu", "Choose a video first"));
        anaState.pickOn = true;
        anaState.multi = null;
        anaState.res = null;
        anaState.sel = [];
        await anaPreview(anaState.prevT);
        return;
      }
      if (a === "anaCancel") {
        anaState.runId++;
        anaState.busy = false;
        anaState.msg = "";
        anaState.err = "";
        if (!anaState.prev) anaState.pickOn = false;
        toast(T("Dibatalkan", "Cancelled"));
        return draw();
      }
      if (a === "anaPickOff") {
        anaState.pickOn = false;
        anaState.prev = null;
        anaState.sel = [];
        return draw();
      }
      if (a === "anaPickMark") {
        const n = +b.dataset.i,
          k = anaState.sel.findIndex((s) => s.n === n);
        if (k >= 0) anaState.sel.splice(k, 1);
        else anaState.sel.push({ n, sid: "" });
        return draw();
      }
      if (a === "anaPickRm") {
        const n = +b.dataset.i;
        anaState.sel = anaState.sel.filter((s) => s.n !== n);
        return draw();
      }
      if (a === "anaChip") {
        const id = b.dataset.id;
        if (anaState.pickOn && anaState.sel.length) {
          const t = anaState.sel.find((s) => !s.sid);
          if (!t)
            return toast(T("Semua orang yang diketuk sudah punya murid", "Everyone tapped already has a student"));
          if (anaState.sel.some((s) => s.sid === id))
            return toast(
              T("Murid itu sudah dipilih untuk orang lain", "That student is already assigned to someone else"),
            );
          t.sid = id;
        } else {
          anaState.stu = id;
          anaState.res = null;
          anaState.err = "";
        }
        return draw();
      }
      if (a === "anaRunMulti") {
        if (anaState.busy) return;
        await anaRunMulti();
        return;
      }
      if (a === "anaUndoMulti") {
        const mu = anaState.multi;
        if (!mu || !db) return;
        const ex = findEvalDoc(mu.date, AI_COACH),
          ev2 = { ...((ex && ex.ev) || {}) },
          id0 = ex ? ex.id : mu.docId;
        mu.items
          .filter((i) => i.saved)
          .forEach((i) => {
            if (i.prev) ev2[i.st.id] = i.prev;
            else delete ev2[i.st.id];
          });
        if (Object.keys(ev2).length)
          await db
            .collection("evaluations")
            .doc(id0)
            .set({ date: mu.date, coach: AI_COACH, updatedAt: ymd() + " " + hm(), ev: ev2 });
        else await db.collection("evaluations").doc(id0).delete();
        anaState.multi = null;
        anaState.file = null;
        anaState.prev = null;
        anaState.sel = [];
        anaState.pickOn = false;
        toast(T("Penilaian AI dibatalkan", "AI evaluation undone"));
        return draw();
      }
    } catch (err) {
      anaState.err = err.message || String(err);
      anaState.busy = false;
      anaState.msg = "";
      draw();
    }
  },
  true,
);
document.addEventListener(
  "input",
  (e) => {
    if (ROLE !== "owner" || e.target.id !== "anaFind") return;
    anaState.q = e.target.value;
    document.querySelectorAll("#anaStu,select[data-anasel]").forEach((sel) => {
      const cur = sel.value;
      sel.innerHTML =
        (sel.dataset.anasel !== undefined
          ? `<option value="">— ${T("pilih murid", "choose student")} —</option>`
          : "") + anaOptsHtml(cur);
      sel.value = cur;
    });
  },
  true,
);
document.addEventListener(
  "change",
  (e) => {
    if (ROLE !== "owner") return;
    const t = e.target;
    if (t.dataset && t.dataset.anasel !== undefined) {
      e.stopImmediatePropagation();
      const n = +t.dataset.anasel,
        s = anaState.sel.find((x) => x.n === n);
      if (!s) return;
      if (t.value && anaState.sel.some((x) => x.sid === t.value && x.n !== n)) {
        toast(T("Murid itu sudah dipilih untuk orang lain", "That student is already assigned to someone else"));
        t.value = s.sid || "";
        return;
      }
      s.sid = t.value;
      const bt = document.getElementById("anaMultiBtn");
      if (bt) {
        bt.disabled = !anaCount() || anaState.busy;
        bt.textContent = "🎥 " + T("Analisa ", "Analyze ") + anaCount() + " " + T("murid", "student(s)");
      }
      return;
    }
    if (t.id === "anaT") {
      e.stopImmediatePropagation();
      anaState.prevT = (+t.value || 0) / 100;
      anaState.sel = [];
      anaPreview(anaState.prevT);
      return;
    }
    if (t.id === "anaFile") {
      setTimeout(() => {
        anaState.prev = null;
        anaState.sel = [];
        anaState.multi = null;
        anaState.pickOn = false;
        draw();
      }, 0);
    }
  },
  true,
);

