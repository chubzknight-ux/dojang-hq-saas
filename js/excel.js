// Dojang HQ — unduh semua data klub sebagai file Excel (.xlsx) dari menu Data & cadangan.
// Dimuat hanya saat tombol Excel ditekan (lihat app-admin.js), tanpa pustaka luar supaya aplikasi tetap ringan.
// Bagian 1: pembuat file .xlsx (murni, diuji di tests/excel.test.js). Bagian 2: isi lembar dari data aplikasi.

// ==XLSX-START==
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const xlsxBuild = (() => {
  const enc = new TextEncoder();
  const CRC = new Uint32Array(256).map((_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  const crc32 = (u) => {
    let c = 0xffffffff;
    for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  // karakter kontrol tidak sah di XML: satu saja membuat Excel menolak seluruh file
  const x = (s) =>
    String(s == null ? "" : s)
      .slice(0, 32000)
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "")
      .replace(/[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g, (m) => (m.length === 2 ? m : ""))
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const col = (i) => {
    let s = "";
    for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
    return s;
  };
  // "2026-12-15" → nomor tanggal Excel (bisa diurutkan dan disaring), null bila bukan tanggal
  const serial = (d) => {
    const s = String(d || "").slice(0, 10);
    const t = /^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(s + "T00:00:00Z") : NaN;
    return Number.isFinite(t) ? t / 864e5 + 25569 : null;
  };
  const HEAD_X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const RNS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const PK = "http://schemas.openxmlformats.org/package/2006/";
  // gaya sel: 0 biasa, 1 judul, 2 tanggal, 3 angka, 4 teks panjang, 5 link, 6 hijau, 7 merah, 8 abu-abu
  const fill = (c) => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>`;
  const STYLES =
    `${HEAD_X}<styleSheet xmlns="${NS}"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts>` +
    `<fonts count="6"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF1B6B3A"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FFB3261E"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF6B7280"/><name val="Calibri"/></font></fonts>` +
    `<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill("FF13247C")}${fill("FFE3F5E9")}${fill("FFFDE7E5")}</fills>` +
    `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9">` +
    [
      [0, 0, 0, '<alignment vertical="top"/>'],
      [0, 1, 2, '<alignment vertical="center" wrapText="1"/>'],
      [164, 0, 0, '<alignment horizontal="left" vertical="top"/>'],
      [3, 0, 0, '<alignment vertical="top"/>'],
      [0, 0, 0, '<alignment vertical="top" wrapText="1"/>'],
      [0, 2, 0, '<alignment vertical="top"/>'],
      [0, 3, 3, '<alignment horizontal="center" vertical="top"/>'],
      [0, 4, 4, '<alignment horizontal="center" vertical="top"/>'],
      [0, 5, 0, '<alignment horizontal="center" vertical="top"/>'],
    ]
      .map(
        ([n, f, i, al]) =>
          `<xf numFmtId="${n}" fontId="${f}" fillId="${i}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1">${al}</xf>`,
      )
      .join("") +
    `</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  const str = (ref, v, s) => `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  const STYLE_OF = { wrap: 4, ok: 6, due: 7, na: 8 };
  function sheetXml(sh) {
    const links = [],
      rows = [];
    rows.push(`<row r="1" ht="32" customHeight="1">${sh.cols.map((c, i) => str(col(i) + 1, c.h, 1)).join("")}</row>`);
    sh.rows.forEach((r, ri) => {
      const n = ri + 2;
      let out = "";
      sh.cols.forEach((c, i) => {
        let v = r[i],
          t = c.t;
        if (v && typeof v === "object") ({ v, t } = v); // sel dengan gaya sendiri: { v, t }
        if (v === null || v === undefined || v === "") return;
        const ref = col(i) + n;
        if (t === "date") {
          const d = serial(v);
          out += d === null ? str(ref, v, 0) : `<c r="${ref}" s="2"><v>${d}</v></c>`;
        } else if (t === "num") out += Number.isFinite(Number(v)) ? `<c r="${ref}" s="3"><v>${Number(v)}</v></c>` : str(ref, v, 0);
        else if (t === "link") {
          links.push([ref, String(v)]);
          out += str(ref, v, 5);
        } else out += str(ref, v, STYLE_OF[t] || 0);
      });
      rows.push(`<row r="${n}">${out}</row>`);
    });
    const area = `A1:${col(sh.cols.length - 1)}${sh.rows.length + 1}`;
    const pane = sh.freeze
      ? `<pane xSplit="${sh.freeze}" ySplit="1" topLeftCell="${col(sh.freeze)}2" activePane="bottomRight" state="frozen"/>`
      : '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>';
    const xml =
      `${HEAD_X}<worksheet xmlns="${NS}" xmlns:r="${RNS}"><dimension ref="${area}"/><sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>` +
      `<cols>${sh.cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.w || 14}" customWidth="1"/>`).join("")}</cols>` +
      `<sheetData>${rows.join("")}</sheetData><autoFilter ref="${area}"/>` +
      (links.length ? `<hyperlinks>${links.map(([ref], i) => `<hyperlink ref="${ref}" r:id="rId${i + 1}"/>`).join("")}</hyperlinks>` : "") +
      `</worksheet>`;
    const rels = links.length
      ? `${HEAD_X}<Relationships xmlns="${PK}relationships">${links.map(([, u], i) => `<Relationship Id="rId${i + 1}" Type="${RNS}/hyperlink" Target="${x(u)}" TargetMode="External"/>`).join("")}</Relationships>`
      : "";
    return { xml, rels, last: `$A$1:$${col(sh.cols.length - 1)}$${sh.rows.length + 1}` };
  }

  // dipadatkan bila browser mendukung; bila tidak, disimpan apa adanya (tetap file Excel yang sah)
  async function deflate(u) {
    try {
      return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
    } catch (e) {
      return null;
    }
  }
  async function zip(files) {
    const parts = [],
      central = [];
    let off = 0;
    for (const [name, text] of files) {
      const nm = enc.encode(name),
        raw = enc.encode(text),
        z = await deflate(raw),
        body = z && z.length < raw.length ? z : raw;
      const h = new DataView(new ArrayBuffer(26));
      h.setUint16(0, 20, true);
      h.setUint16(2, 0x0800, true); // nama file UTF-8
      h.setUint16(4, body === raw ? 0 : 8, true);
      h.setUint16(8, 0x21, true); // 1 Januari 1980
      h.setUint32(10, crc32(raw), true);
      h.setUint32(14, body.length, true);
      h.setUint32(18, raw.length, true);
      h.setUint16(22, nm.length, true);
      const hb = new Uint8Array(h.buffer);
      parts.push(new Uint8Array([80, 75, 3, 4]), hb, nm, body);
      const c = new DataView(new ArrayBuffer(14));
      c.setUint32(10, off, true);
      central.push(new Uint8Array([80, 75, 1, 2, 20, 0]), hb, new Uint8Array(c.buffer), nm);
      off += 30 + nm.length + body.length;
    }
    const size = central.reduce((t, p) => t + p.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true);
    e.setUint16(8, files.length, true);
    e.setUint16(10, files.length, true);
    e.setUint32(12, size, true);
    e.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: XLSX_MIME });
  }

  // sheets: [{ name, freeze, cols: [{ h: judul, w: lebar, t: "date"|"num"|"link"|"wrap" }], rows: [[...]] }]
  return async (sheets) => {
    const used = new Set(),
      names = sheets.map((s) => {
        const base = String(s.name).replace(/[\\/?*[\]:']/g, " ").trim().slice(0, 28) || "Data";
        let n = base;
        for (let i = 2; used.has(n.toLowerCase()); i++) n = base + " " + i;
        used.add(n.toLowerCase());
        return n;
      }),
      built = sheets.map(sheetXml);
    const files = [
      [
        "[Content_Types].xml",
        `${HEAD_X}<Types xmlns="${PK}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${XLSX_MIME}.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${built.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`,
      ],
      ["_rels/.rels", `${HEAD_X}<Relationships xmlns="${PK}relationships"><Relationship Id="rId1" Type="${RNS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      [
        "xl/workbook.xml",
        `${HEAD_X}<workbook xmlns="${NS}" xmlns:r="${RNS}"><sheets>${names.map((n, i) => `<sheet name="${x(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames>${built.map((b, i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${x(names[i])}'!${b.last}</definedName>`).join("")}</definedNames></workbook>`,
      ],
      [
        "xl/_rels/workbook.xml.rels",
        `${HEAD_X}<Relationships xmlns="${PK}relationships">${built.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${RNS}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${built.length + 1}" Type="${RNS}/styles" Target="styles.xml"/></Relationships>`,
      ],
      ["xl/styles.xml", STYLES],
    ];
    built.forEach((b, i) => {
      files.push([`xl/worksheets/sheet${i + 1}.xml`, b.xml]);
      if (b.rels) files.push([`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, b.rels]);
    });
    return zip(files);
  };
})();
// ==XLSX-END==

// Riwayat iuran semua unit sejak catatan pertama s/d bulan ini, dengan hitungan yang sama seperti menu Iuran.
// iurHistoryData() membaca unit / bulan / rentang yang sedang dipilih di layar, jadi dipinjam sebentar lalu dikembalikan.
function xlsxIuran() {
  const now = ymd().slice(0, 7),
    first = [...P, ...A].map((r) => String(r.id).slice(0, 7)).filter((m) => /^\d{4}-\d{2}$/.test(m) && m <= now).sort()[0] || now,
    n = (+now.slice(0, 4) - +first.slice(0, 4)) * 12 + (+now.slice(5) - +first.slice(5)) + 1,
    keep = [curUnit, ym, iurRange];
  try {
    curUnit = "all";
    ym = now;
    iurRange = Math.min(60, Math.max(1, n));
    return { now, ...iurHistoryData() };
  } finally {
    [curUnit, ym, iurRange] = keep;
  }
}

function xlsxSheets() {
  const byName = (a, b) => a._n.localeCompare(b._n, "id"),
    all = [...S].sort(byName).concat([...KS].sort(byName)),
    byId = new Map(all.map((s) => [s.id, s])),
    gone = T("(murid sudah dihapus)", "(deleted student)"),
    nm = (id) => (byId.has(id) ? byId.get(id)._n : gone),
    un = (id) => (byId.has(id) ? byId.get(id).unit : ""),
    on = (o) => Object.keys(o || {}).filter((k) => o[k]),
    by = (k) => (a, b) => String(k(b)).localeCompare(String(k(a))),
    h = (id, en, w, t) => ({ h: T(id, en), w, t });
  const sesi = unitSesi(all, A, Um, J),
    // unit tempat murid latihan hari itu (murid 2 unit: bukan selalu unit utamanya)
    unHadir = (id, a) => {
      const s = byId.get(id);
      if (!s) return "";
      const di = hadirDi(a.ids[id], unitKeys(s), sesi.get(String(a.id).slice(0, 10)));
      return unitsOf(s).filter((u) => di.includes(unitKey(u))).join(" + ") || s.unit;
    };
  const rawNote = new Map(__rawStudents.filter(Boolean).map((d) => [d.id, d.note])), // s._note berisi teks pengganti bila kosong
    hadir = new Map();
  A.forEach((a) => on(a.ids).forEach((k) => hadir.set(k, (hadir.get(k) || 0) + 1)));

  const murid = {
    name: T("Murid", "Students"),
    freeze: 1,
    cols: [
      h("Nama", "Name", 28), h("Status", "Status", 11), h("Unit", "Unit", 20), h("Unit lain", "Other units", 20), h("Kelas sekolah", "School class", 10),
      h("Sabuk", "Belt", 18), h("Siap ujian", "Ready for test", 10), h("Jenis kelamin", "Gender", 13), h("Tanggal lahir", "Date of birth", 13, "date"), h("Usia", "Age", 7, "num"),
      h("Orang tua / wali", "Parent / guardian", 22), h("WhatsApp", "WhatsApp", 17), h("Mulai latihan", "Started", 13, "date"), h("Tarif khusus (Rp)", "Custom rate (Rp)", 13, "num"),
      h("Jumlah hadir", "Sessions attended", 11, "num"), h("Cuti / berhenti sejak", "Leave / left since", 14, "date"), h("Keterangan cuti / berhenti", "Leave / left reason", 24), h("Catatan", "Notes", 45, "wrap"),
    ],
    rows: all.map((s) => [
      s._n, s.keluar ? T("Berhenti", "Left") : s.cuti ? T("Cuti", "On leave") : T("Aktif", "Active"), s.unit, s.unit2.join(", "), s.kls, getBL()[s.bi][0], s.siap ? T("Ya", "Yes") : "",
      genderLabel(s.gender), s.lahir, s.a || "", s._ortu, s.wa, s.masuk || s.daftar, s.fee, hadir.get(s.id) || 0, s.keluar ? s.keluarTgl : s.cutiTgl, s.keluar ? s.keluarKet : s.cutiKet, rawNote.get(s.id) || "",
    ]),
  };

  // Portal tidak memakai kata sandi: orang tua mengetik nama anak (nama lengkap selalu diterima server, lihat nameMatches di api/portal.js)
  const portal = {
    name: T("Portal Orang Tua", "Parent Portal"),
    freeze: 1,
    cols: [
      h("Nama anak", "Child", 28), h("Unit", "Unit", 20), h("Orang tua / wali", "Parent / guardian", 22), h("WhatsApp", "WhatsApp", 17), h("Link portal", "Portal link", 52, "link"),
      h("Kata sandi (ketik nama anak)", "Password (type child's name)", 30), h("Pesan siap kirim", "Ready-to-send message", 80, "wrap"),
    ],
    rows: [...S].sort(byName).map((s) => {
      const url = location.origin + "/?portal=" + encodeURIComponent(s.id),
        latin = /[a-z0-9]/i.test(s._n.normalize("NFKD")),
        pw = latin ? s._n.trim() : T("(nama harus memakai huruf latin)", "(name must use Latin letters)");
      return [
        s._n, s.unit, s._ortu, s.wa, url, pw,
        latin
          ? T(
              `Halo ${s._ortu || "Bapak/Ibu"}, berikut Portal Orang Tua untuk ${s._n}: ${url} Saat diminta nama anak, ketik: ${pw}`,
              `Hello ${s._ortu || "Parent"}, here is the Parent Portal for ${s._n}: ${url} When asked for the child's name, type: ${pw}`,
            )
          : "",
      ];
    }),
  };

  const ih = xlsxIuran(),
    CELL = { paid: { v: T("Lunas", "Paid"), t: "ok" }, due: { v: T("Belum", "Unpaid"), t: "due" }, free: { v: T("Libur", "Break"), t: "na" }, cuti: { v: T("Cuti", "Leave"), t: "na" } };
  const ahead = (id) => P.filter((p) => String(p.id).slice(0, 7) > ih.now && p.ids && p.ids[id]).map((p) => String(p.id).slice(0, 7)).sort().join(", ");
  const iuran = {
    name: T("Iuran", "Tuition"),
    freeze: 1,
    cols: [
      h("Nama", "Name", 28), h("Unit", "Unit", 20), h("Orang tua / wali", "Parent / guardian", 22), h("Bulan belum lunas", "Months unpaid", 10, "num"), h("Perkiraan tunggakan (Rp)", "Estimated arrears (Rp)", 15, "num"),
      h("Dibayar di muka", "Paid ahead", 16), ...ih.months.map((m) => ({ h: m, w: 10 })),
    ],
    rows: ih.rows.map((r) => [r.s._n, r.s.unit, r.s._ortu, r.owe, r.amt, ahead(r.s.id), ...r.cells.map((c) => CELL[c] || "")]),
  };

  const absen = {
    name: T("Absensi", "Attendance"),
    cols: [h("Tanggal", "Date", 13, "date"), h("Nama yang hadir", "Present", 28), h("Unit", "Unit", 20)],
    rows: [...A].sort(by((a) => a.id)).flatMap((a) => on(a.ids).map((k) => [String(a.id).slice(0, 10), nm(k), unHadir(k, a)]).sort((p, q) => p[2].localeCompare(q[2]) || p[1].localeCompare(q[1]))),
  };

  const note = (v) => {
    if (!v.an || typeof v.an !== "object") return String(v.n || "");
    const t = v.an.src === "cloud" ? { good: [v.an.txt], grow: v.an.tips || [] } : anaDeviceText(v.an);
    return [...t.good, ...t.grow].filter(Boolean).join("\n");
  };
  const nilai = {
    name: T("Penilaian", "Evaluations"),
    cols: [
      h("Tanggal", "Date", 13, "date"), h("Nama", "Name", 28), h("Unit", "Unit", 20), h("Pelatih", "Coach", 22), ...SK_EVAL_FIELDS.map((f) => h(f.id, f.en, 12, "num")), h("Catatan", "Notes", 60, "wrap"),
    ],
    rows: E.filter((e) => !isParentCoachEvalDoc(e) && e.ev)
      .sort(by((e) => e.date || e.id))
      .flatMap((e) => on(e.ev).map((k) => [String(e.date || e.id).slice(0, 10), nm(k), un(k), e.coach || "", ...SK_EVAL_FIELDS.map((f) => readEvalFieldScore(e.ev[k], f)), note(e.ev[k])])),
  };

  const rest = [
    { name: T("Jadwal", "Schedule"), cols: [h("Unit", "Unit", 22), h("Hari", "Day", 16), h("Jam", "Time", 16), h("Lokasi", "Location", 28), h("Pelatih", "Coach", 30)], rows: J.map((c) => [c.unit, c.h, c.j, c.l, c.p]) },
    { name: T("Unit", "Units"), cols: [h("Unit", "Unit", 24), h("Iuran per bulan (Rp)", "Monthly tuition (Rp)", 16, "num")], rows: UList.map((u) => [u.name || u.id, u.fee]) },
    { name: T("Pelatih", "Coaches"), cols: [h("Nama", "Name", 26), h("Tingkat", "Rank", 20), h("Unit", "Unit", 22), h("WhatsApp", "WhatsApp", 17), h("Profil", "Bio", 60, "wrap")], rows: CList.map((c) => [c.name || c.id, c.dan, c.unit, c.wa, c.bio]) },
    { name: T("Calon murid", "Leads"), cols: [h("Nama", "Name", 26), h("Unit", "Unit", 22), h("Usia", "Age", 8, "num"), h("WhatsApp", "WhatsApp", 17)], rows: Lz.map((l) => [l.n, l.unit, l.a || "", l.w]) },
    {
      name: T("Pengumuman", "Announcements"),
      cols: [h("Judul", "Title", 28), h("Isi", "Message", 60, "wrap"), h("Unit", "Unit", 20), h("Tayang dari", "Shown from", 13, "date"), h("Sampai", "Until", 13, "date"), h("Libur dari", "Break from", 13, "date"), h("Libur sampai", "Break until", 13, "date")],
      rows: Um.map((u) => [u.judul, u.isi, u.unit || T("Semua unit", "All units"), u.mulai, u.sampai, u.libur ? u.liburDari : "", u.libur ? u.liburSampai : ""]),
    },
    {
      name: T("Latihan TC", "TC training"),
      cols: [h("Program", "Program", 28), h("Mulai", "Start", 13, "date"), h("Selesai", "End", 13, "date"), h("Hari", "Day", 16), h("Jam", "Time", 14), h("Lokasi", "Location", 24), h("Pelatih", "Coach", 24), h("Peserta", "Participant", 28), h("Jumlah hadir", "Sessions attended", 11, "num")],
      rows: TC.flatMap((t) => (t.peserta || []).map((k) => [t.nama, t.mulai, t.sampai, t.h, t.j, t.l, t.p, nm(k), TCA.filter((z) => tcaTc(z) === t.id && z.ids && z.ids[k]).length])),
    },
  ];
  return [murid, portal, iuran, absen, nilai, ...rest].filter((s, i) => i < 5 || s.rows.length);
}

async function unduhExcel() {
  await db.collection("students").get(); // ambil data terbaru dari server dulu
  const a = document.createElement("a");
  a.href = URL.createObjectURL(await xlsxBuild(xlsxSheets()));
  a.download = "data-" + (slug(CN()) || "dojang") + "-" + ymd() + ".xlsx";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 60000);
}
