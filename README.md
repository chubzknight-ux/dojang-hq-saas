# Dojang HQ

Aplikasi manajemen dojang Taekwondo untuk banyak klub (SaaS): murid, absensi, iuran, penilaian, ujian sabuk, Portal Orang Tua, akun pelatih, Latihan TC, Champion (PR latihan di rumah), Tebak Jurus, Analisa Video (pose AI di perangkat), cetak laporan PDF, unduh Excel, dan pembayaran langganan.

- **Teknologi**: Cloudflare Pages (berkas statis tanpa build step) + Pages Functions (`functions/api/`) + D1 (SQLite).
- **Pasang & pengaturan**: lihat [SETUP.md](SETUP.md).
- **Coba di komputer sendiri** (Node 22.5+):

```bash
npm run dev
```

  lalu buka http://localhost:8788 dan masuk dengan `garuda` / `demo1234` (Super Admin: `superadmin` / `demo-super-2026`).
- **Tes**: `npm test` (unit, API, isolasi antar klub, skenario iuran) dan `npm run test:ui` (Chromium). Keduanya jalan otomatis di GitHub Actions setiap push.
- **Penilaian poomsae per gerakan** (Taegeuk 1–8, unggah video 1 orang): `js/poomsae-wt.js`. Urutan gerakan ada di `WT_FORMS`, batas kuda-kuda di `WT_ST`, tangan di `WT_HN`; diuji oleh `tests/poomsae-wt.test.js`.
- **Setelah mengubah `js/` atau `css/`**: `npm run versi` (memperbarui `?v=` supaya HP memakai versi baru).
