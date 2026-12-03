// Panduan singkat cara memakai Dojang HQ, dipakai chatbot "Tanya Dojang".
// - Dengan AI: seluruh isi dimasukkan ke instruksi supaya jawaban "cara pakai" sesuai aplikasi.
// - Tanpa AI (server belum diberi kunci AI) atau kuota habis: bagian paling cocok dicari dengan kata kunci.
// Perbarui teks ini bila menu atau alur aplikasi berubah.

export const HELP = [
  { t: "Masuk ke aplikasi", k: "masuk login pin sandi lupa kode klub admin", a: "Admin klub masuk dengan username + PIN dari penyedia Dojang HQ. Pelatih masuk lewat tautan ?pelatih=1&club=KODE dengan username + kata sandi sendiri. Admin terkunci otomatis bila 12 jam tidak dipakai. Lupa PIN admin: hubungi penyedia Dojang HQ (Super Admin). Lupa sandi pelatih: minta pelatih utama mengatur ulang di menu Pelatih." },
  { t: "Menambah dan mengubah murid", k: "murid tambah daftar baru ubah edit hapus cuti tanggal lahir sabuk", a: "Menu Murid → + Murid. Isi nama, unit, sabuk, nama orang tua, nomor WA, dan tanggal lahir (opsional, usia dihitung otomatis). Murid yang berhenti sementara ditandai Cuti: tidak dihitung di kehadiran, iuran, dan batas paket. Ketuk nama murid untuk mengubah data." },
  { t: "Cuti banyak murid sekaligus", k: "cuti massal banyak sekaligus semua murid aktifkan lagi kembali cuti selesai pilih", a: "Menu Murid → Cutikan beberapa murid: centang murid (bisa cari/filter lalu Pilih semua yang tampil), isi alasan dan tanggal Cuti sampai (opsional), lalu Cutikan. Untuk mengaktifkan lagi: bagian Murid Sedang Cuti → Pilih untuk diaktifkan, atau Aktifkan semua. Bila Cuti sampai sudah lewat, Dashboard mengingatkan dengan tombol Aktifkan semua. Untuk libur seluruh dojang tidak perlu cuti: pakai pengumuman libur latihan. Masa cuti dicatat saat murid diaktifkan lagi: tanggal selama cuti tidak dihitung bolos, dan bulan yang minimal separuhnya cuti tidak dihitung tunggakan (tanda 💤 di Riwayat Iuran)." },
  { t: "Iuran saat cuti atau libur (separuh bulan / pro-rata)", k: "pro rata prorata potong iuran cuti libur separuh setengah bulan per hari sebagian aturan iuran", a: "Menu Iuran → ⚙️ Aturan iuran saat cuti / libur. Separuh bulan (bawaan): bulan bebas iuran bila murid cuti minimal separuh bulan, atau bulan itu dicentang di pengumuman libur. Pro-rata: iuran dipotong per hari cuti, ditambah hari libur di bulan yang dicentang di pengumuman libur, dibulatkan ke Rp 1.000 (contoh: iuran 300 ribu, cuti 10 dari 30 hari → ditagih 200 ribu). Berlaku di daftar iuran, pesan tagih WA, tunggakan, rekap, Portal Orang Tua, dan Tanya Dojang." },
  { t: "Murid di dua unit", k: "dua unit 2 unit unit lain pindah", a: "Di form murid, centang \"Ikut latihan juga di unit lain\". Murid tampil di Absensi & Penilaian kedua unit. Iuran, Portal Orang Tua, dan Ringkasan bulanan tetap mengikuti unit utama, jadi tidak terhitung dua kali." },
  { t: "Absensi", k: "absen absensi hadir kehadiran centang offline sinyal", a: "Menu Absensi → pilih tanggal dan unit → centang murid yang hadir. Hanya centang yang berubah yang dikirim, jadi centang pelatih lain tidak tertimpa. Tanpa sinyal, perubahan disimpan di HP dan dikirim otomatis saat online." },
  { t: "Iuran bulanan", k: "iuran bayar spp tagih tunggakan lunas belum bayar wa", a: "Menu Iuran → pilih bulan → centang murid yang sudah bayar. Tombol tagih WA menyiapkan pesan pengingat untuk orang tua. Iuran hanya terlihat oleh admin klub, tidak oleh pelatih." },
  { t: "Penilaian dan laporan murid", k: "nilai penilaian evaluasi laporan rapor skor poomsae kyorugi kekuatan kelenturan disiplin", a: "Menu Penilaian → pilih unit → beri nilai Poomsae, Kyorugi, Kekuatan, Kelenturan, Disiplin, dan catatan. Laporan murid (menu Laporan) merangkum nilai dan kehadiran, bisa dibagikan ke orang tua." },
  { t: "Ujian kenaikan sabuk", k: "ujian ukt naik sabuk lulus siap", a: "Murid dengan nilai gabungan minimal 70% ditandai siap ujian di Laporan. Di menu Ujian, tekan Luluskan (dua kali untuk konfirmasi) untuk menaikkan sabuk. Riwayat sabuk tercatat otomatis." },
  { t: "Jadwal dan unit", k: "jadwal unit cabang kelas latihan jam tempat sekolah", a: "Menu Jadwal & Unit: tambah unit (cabang/tempat latihan) dan jadwal (hari, jam, tempat, pelatih). Centang \"Unit sekolah\" untuk unit ekskul sekolah, lalu murid punya isian kelas sekolah. Tombol Naik kelas menaikkan semua murid unit satu kelas; salah tekan bisa dibatalkan." },
  { t: "Latihan TC", k: "tc training camp kejuaraan persiapan latihan tambahan", a: "Menu Latihan TC: buat program sesi tambahan (mis. persiapan kejuaraan) dan pilih peserta dari unit mana saja. Absensi TC dicatat terpisah, jadi persentase latihan rutin tidak berubah. Orang tua melihat jadwal dan kehadiran TC anaknya di Portal." },
  { t: "Pengumuman", k: "pengumuman info berita", a: "Menu Pengumuman (admin klub): tulis judul, isi, unit (kosong = semua unit), dan tanggal tayang. Tampil di Dashboard, akun pelatih unit terkait, dan Portal Orang Tua. Tombol Akhiri sekarang (di daftar pengumuman atau di Dashboard) menurunkan pengumuman sebelum tanggalnya habis." },
  { t: "Libur latihan", k: "libur liburan latihan tutup lebaran natal tahun baru tidak ada latihan bebas iuran kehadiran turun", a: "Menu Pengumuman → centang Ini pengumuman libur latihan, isi tanggal libur dan unit (kosong = semua unit). Otomatis: tanggal libur tidak dihitung sebagai sesi (kehadiran tidak turun), kelas berikutnya melompati libur, pengumuman hilang sendiri setelah hari terakhir libur, dan murid tidak perlu dicutikan. Centang bulan Bebas iuran bila bulan itu tidak ditagih: murid tampil Libur, bebas iuran di menu Iuran dan Portal. Bila latihan mulai lebih cepat, tekan Akhiri sekarang." },
  { t: "Ringkasan bulanan", k: "ringkasan rekap bulanan laporan bulan csv", a: "Menu Ringkasan (admin klub): murid baru, iuran, kehadiran per unit, naik sabuk, dan penilaian dalam satu bulan. Bisa disalin untuk WA atau diunduh CSV." },
  { t: "Akun pelatih", k: "pelatih akun daftar izin setuju sandi unit", a: "Pelatih mendaftar sendiri lewat tautan ?daftar=1&club=KODE, lalu pelatih utama menyetujui di menu Pelatih dan memberi izin (absensi / penilaian) serta unit. Pelatih hanya melihat murid di unitnya dan tidak melihat nomor WA atau iuran." },
  { t: "Portal Orang Tua", k: "portal orang tua ortu wali tautan link anak", a: "Admin membagikan tautan portal tiap murid (menu Murid). Orang tua mengetik nama anak sekali per HP (nama salah satu saudara kandung cukup). Portal menampilkan kehadiran, iuran, nilai, jadwal, pengumuman, dan Latihan TC." },
  { t: "Champion (PR latihan di rumah)", k: "champion pr rumah latihan kamera tugas", a: "Champion adalah aplikasi latihan PR di rumah dengan cek gerakan lewat kamera HP (video tidak dikirim). Anak membukanya dari Portal Orang Tua → 🏆 Champion. Admin & pelatih mengatur PR aktif di menu 🏆 Champion (PR) dan melihat siapa yang sudah latihan." },
  { t: "Analisa Video AI", k: "analisa video ai kamera poomsae rekam", a: "Menu Analisa Video: rekam atau pilih video latihan, lalu AI memberi nilai dan saran. Mode di perangkat gratis untuk semua paket; Analisa Video AI Cloud tersedia di paket Pro (maks. 30 analisa per hari per klub)." },
  { t: "Langganan dan pembayaran", k: "langganan paket bayar perpanjang basic pro harga transfer qris upgrade", a: "Menu 💳 Langganan menampilkan paket dan pemakaian. Paket Basic Rp59.000/bulan (maks. 60 murid, 1 unit), Pro Rp129.000/bulan (tanpa batas, Analisa Video AI). Diskon 3 bulan 5%, 6 bulan 10%, 12 bulan 20%. Bayar lewat transfer/QRIS di halaman ?bayar=1&club=KODE, lalu tekan Saya sudah transfer; masa aktif disambung setelah dikonfirmasi." },
  { t: "Pasang di HP", k: "pasang instal hp aplikasi android iphone layar utama", a: "Android (Chrome): menu ⋮ → Instal aplikasi. iPhone (Safari): tombol Bagikan → Tambah ke Layar Utama. Aplikasi terbuka layar penuh dan selalu memakai versi terbaru." },
  { t: "Video panduan", k: "panduan video tutorial cara", a: "Video cara memakai semua fitur ada di menu 📖 Panduan (atau alamat /?panduan=1), bisa dibuka tanpa login." }
];

export const helpText = () => HELP.map(h => "## " + h.t + "\n" + h.a).join("\n\n");

const words = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter(w => w.length >= 3);
// Cari bagian panduan yang paling cocok (tanpa AI)
export function searchHelp(q, n = 2) {
  const qw = words(q);
  if (!qw.length) return [];
  return HELP.map(h => {
    const hw = new Set(words(h.k + " " + h.t));
    const body = words(h.a);
    let s = 0;
    for (const w of qw) { if (hw.has(w)) s += 3; else if ([...hw].some(x => x.startsWith(w) || w.startsWith(x))) s += 2; else if (body.includes(w)) s += 1; }
    return { h, s };
  }).filter(x => x.s >= 2).sort((a, b) => b.s - a.s).slice(0, n).map(x => x.h);
}
