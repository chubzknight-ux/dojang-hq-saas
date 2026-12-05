// Zoom otomatis untuk orang yang jauh di Analisa Video: potongan beresolusi asli, kunci ROI, batas resolusi minimal.
// Kode diambil dari js/app-admin.js (blok ==POSE-GUARD== + ==POSE-ZOOM== + fungsi poseZoom). Jalankan: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const src = require("./_src.js").appSource();
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return src.slice(i, j); };

// blok ==POSE-ZOOM== dan poseZoom berada di dalam blok ==POSE-GUARD==
const code = cut("// ==POSE-GUARD-START==", "// ==POSE-GUARD-END==") +
  "\nthis.G={zoomTiles,zoomMap,zoomSrcBody,zoomRoi,zoomWiden,poseZoom,ZOOM,plausible};";
// kanvas palsu: mengingat potongan yang digambar terakhir, dipakai lm palsu
const state = { rect: null, calls: 0 };
const ctx = vm.createContext({
  document: { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage: (v, x, y, w, h) => { state.rect = { x, y, w, h }; } }) }) },
});
vm.runInContext(code, ctx);
const G = ctx.G;
const VW = 1920, VH = 1080;

// orang berdiri utuh (pakai bentuk anatomi yang lolos plausible), tinggi badan = bodyPx piksel video asli, pusat di (cx, cy) piksel
function personFull(bodyPx, cx, cy) {
  const T = (x, y) => ({ x: (cx + (x - 0.5) * bodyPx * 0.75) / VW, y: (cy + (y - 0.5) * bodyPx) / VH, z: 0, visibility: 0.9 });
  const L = Array.from({ length: 33 }, () => T(0.5, 0.5));
  const set = (i, x, y) => { L[i] = T(x, y); };
  set(0, 0.5, 0.15); [1, 2, 3, 4, 5, 6].forEach((i, k) => set(i, k < 3 ? 0.51 + k * 0.01 : 0.49 - (k - 3) * 0.01, 0.14));
  set(7, 0.54, 0.15); set(8, 0.46, 0.15); set(9, 0.51, 0.17); set(10, 0.49, 0.17);
  set(11, 0.58, 0.25); set(12, 0.42, 0.25); set(13, 0.62, 0.38); set(14, 0.38, 0.38); set(15, 0.63, 0.5); set(16, 0.37, 0.5);
  set(17, 0.63, 0.52); set(18, 0.37, 0.52); set(19, 0.63, 0.52); set(20, 0.37, 0.52); set(21, 0.63, 0.52); set(22, 0.37, 0.52);
  set(23, 0.55, 0.52); set(24, 0.45, 0.52); set(25, 0.55, 0.75); set(26, 0.45, 0.75); set(27, 0.55, 0.95); set(28, 0.45, 0.95);
  set(29, 0.55, 0.97); set(30, 0.45, 0.97); set(31, 0.57, 0.98); set(32, 0.43, 0.98);
  return L;
}
// model palsu: menemukan orang hanya bila seluruh badan ada di dalam potongan dan tingginya >= 18% potongan
const fakeLm = (full) => ({
  detect: () => {
    state.calls++;
    const r = state.rect;
    if (!r) return { landmarks: [] };
    const Lc = full.map((p) => ({ ...p, x: (p.x * VW - r.x) / r.w, y: (p.y * VH - r.y) / r.h }));
    const inside = Lc.every((p) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1);
    const ys = Lc.map((p) => p.y), h = Math.max(...ys) - Math.min(...ys);
    return inside && h >= 0.18 ? { landmarks: [Lc] } : { landmarks: [] };
  },
});
const video = { videoWidth: VW, videoHeight: VH };

test("potongan: menutupi seluruh frame, urut dari tengah, dan tidak melebihi frame", () => {
  const T = G.zoomTiles(VW, VH);
  assert.ok(T.length >= 10 && T.length <= 60, "jumlah potongan wajar: " + T.length);
  T.forEach((t) => { assert.ok(t.x >= 0 && t.y >= 0 && t.x + t.s <= VW && t.y + t.s <= VH, JSON.stringify(t)); });
  const mid = (t) => Math.hypot(t.x + t.s / 2 - VW / 2, t.y + t.s / 2 - VH / 2);
  assert.ok(mid(T[0]) <= mid(T[T.length - 1]), "yang paling dekat tengah dulu");
  // setiap titik frame tercakup minimal satu potongan
  for (const [x, y] of [[5, 5], [VW - 5, VH - 5], [VW / 2, VH / 2], [300, 900]]) assert.ok(T.some((t) => x >= t.x && x <= t.x + t.s && y >= t.y && y <= t.y + t.s), x + "," + y);
  // video potret: sisi potongan tidak melebihi sisi pendek
  G.zoomTiles(1080, 1920).forEach((t) => assert.ok(t.s <= 1080 && t.x + t.s <= 1080 && t.y + t.s <= 1920));
});

test("petakan balik landmark potongan ke frame penuh, ROI tetap di dalam frame", () => {
  const Lc = [{ x: 0, y: 0, visibility: 1 }, { x: 1, y: 1, visibility: 1 }, { x: 0.5, y: 0.5, visibility: 1 }];
  const f = G.zoomMap(Lc, { x: 960, y: 270, s: 540 }, VW, VH);
  assert.deepEqual([f[0].x, f[0].y, f[1].x, f[1].y, f[2].x, f[2].y].map((n) => +n.toFixed(4)), [0.5, 0.25, 0.7813, 0.75, 0.6406, 0.5]);
  const roi = G.zoomRoi(personFull(150, 40, 60), VW, VH);
  assert.ok(roi.x >= 0 && roi.y >= 0 && roi.x + roi.s <= VW && roi.y + roi.s <= VH, "ROI di tepi tetap di dalam frame");
  const w = G.zoomWiden(roi, VW, VH, 1.5);
  assert.ok(w.s > roi.s && w.x >= 0 && w.y >= 0 && w.x + w.s <= VW && w.y + w.s <= VH);
});

test("orang jauh (±150 px dari 1080): tidak terbaca frame biasa, ditemukan lewat zoom lalu terkunci", () => {
  const full = personFull(150, 1300, 600);
  // frame biasa (640 px) memang gagal: badan 14% layar < minBodyH 20%
  assert.equal(G.plausible(full, 640, 360, { view: "auto" }), false);
  state.calls = 0;
  const zs = { n: 40 }, lm = fakeLm(full);
  const L = G.poseZoom(lm, video, zs, "auto");
  assert.ok(L, "ditemukan");
  assert.ok(zs.roi, "ROI terkunci");
  // koordinat sudah dalam frame penuh (hidung ≈ posisi asli)
  assert.ok(Math.abs(L[0].x * VW - full[0].x * VW) < 1 && Math.abs(L[0].y * VH - full[0].y * VH) < 1);
  const scanCalls = state.calls;
  // frame berikutnya: cukup 1 panggilan model di ROI (bukan pencarian ulang puluhan potongan)
  state.calls = 0;
  assert.ok(G.poseZoom(lm, video, zs, "auto"));
  assert.ok(state.calls <= 2, "memakai ROI: " + state.calls + " panggilan (pencarian pertama " + scanCalls + ")");
});

test("terlalu jauh / resolusi kurang (badan < 96 px di video asli): ditolak, tidak dikarang", () => {
  const full = personFull(80, 1300, 600);
  const zs = { n: 40 };
  assert.equal(G.poseZoom(fakeLm(full), video, zs, "auto"), null);
  assert.ok(!zs.roi);
});

test("tidak ada orang: pencarian dibatasi (tidak makan waktu tanpa batas) dan tidak mengunci benda", () => {
  const zs = { n: 40 };
  const lm = { detect: () => { state.calls++; return { landmarks: [] }; } };
  state.calls = 0;
  for (let i = 0; i < 40; i++) assert.equal(G.poseZoom(lm, video, zs, "auto"), null);
  assert.ok(zs.scans <= G.ZOOM.maxScans, "pencarian ulang dibatasi: " + zs.scans);
  assert.ok(state.calls <= G.ZOOM.maxScans * G.zoomTiles(VW, VH).length, "panggilan model dibatasi: " + state.calls);
  assert.ok(!zs.roi);
});

test("ROI hilang 3 frame berturut-turut: kembali mencari dari awal, lalu menemukan lagi", () => {
  const zs = { n: 20 }, a = fakeLm(personFull(150, 1300, 600));
  assert.ok(G.poseZoom(a, video, zs, "auto"));
  // orang pindah jauh ke kiri: ROI lama gagal
  const b = fakeLm(personFull(150, 300, 700));
  let found = null;
  for (let i = 0; i < 12 && !found; i++) found = G.poseZoom(b, video, zs, "auto");
  assert.ok(found, "ditemukan lagi setelah pindah");
  assert.ok(Math.abs(found[0].x * VW - 300) < 20);
});
