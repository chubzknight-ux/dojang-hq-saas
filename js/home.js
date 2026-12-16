(function () {
  "use strict";
  // Satu skrip untuk /home (Indonesia) dan /en (Inggris): bahasa diambil dari <html lang>.
  var EN = document.documentElement.lang === "en";
  var T = function (id, en) { return EN ? en : id; };
  try {
    // tombol ID/EN di header: ingat pilihan (juga dipakai aplikasi & Tanya Dojang)
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("[data-setlang]");
      if (a) localStorage.setItem("dojang_lang", a.getAttribute("data-setlang"));
    });
    if (EN && !localStorage.getItem("dojang_lang")) localStorage.setItem("dojang_lang", "en");
  } catch (e) { /* penyimpanan diblokir */ }
  document.getElementById("yr").textContent = String(new Date().getFullYear());
  var rp = function (n) { return "Rp" + Math.round(Number(n) || 0).toLocaleString(EN ? "en-US" : "id-ID"); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var TICK = function (t) { return "<li>" + esc(t) + "</li>"; };
  var GUIDE = EN ? "/?panduan=1&lang=en" : "/?panduan=1";
  var FALLBACK = {
    plans: [
      { id: "basic", name: "Basic", price: 59000, maxStudents: 60, maxUnits: 1, ai: false },
      { id: "pro", name: "Pro", price: 129000, maxStudents: 0, maxUnits: 0, ai: true }
    ],
    discounts: { "3": 5, "6": 10, "12": 20 },
    contactWa: ""
  };
  function waLink(num, plan) {
    var n = String(num || "").replace(/\D/g, "").replace(/^0/, "62");
    if (n.length < 9) return "";
    var msg = T("Halo, saya ingin mendaftarkan dojang di Dojang HQ" + (plan ? " (paket " + plan + ")" : "") + ".",
      "Hello, I would like to register my dojang on Dojang HQ" + (plan ? " (" + plan + " plan)" : "") + ".");
    return "https://wa.me/" + n + "?text=" + encodeURIComponent(msg);
  }
  function render(d) {
    var plans = (d.plans || []).slice().sort(function (a, b) { return a.price - b.price; });
    var disc = d.discounts || {};
    var y = Number(disc["12"]) || 0;
    var best = plans.length > 1 ? plans[plans.length - 1].id : "";
    var wa = waLink(d.contactWa);
    document.getElementById("prices").innerHTML = plans.map(function (p) {
      var feats = [];
      feats.push(p.maxStudents ? T("Sampai " + p.maxStudents + " murid aktif", "Up to " + p.maxStudents + " active students") : T("Murid aktif tanpa batas", "Unlimited active students"));
      feats.push(p.maxUnits ? (p.maxUnits === 1 ? T("1 unit / tempat latihan", "1 unit / training location") : T("Sampai " + p.maxUnits + " unit", "Up to " + p.maxUnits + " units")) : T("Unit & ekskul sekolah tanpa batas", "Unlimited units & school clubs"));
      feats.push(T("Absensi, iuran, penilaian, ujian sabuk", "Attendance, fees, assessments, belt tests"));
      feats.push(T("Portal Orang Tua & Champion PR di rumah", "Parent Portal & Champion home practice"));
      feats.push(T("Akun pelatih & Tanya Dojang", "Coach accounts & Ask Dojang"));
      feats.push(p.ai ? T("Analisa Video AI Cloud (30/hari)", "Cloud AI Video Analysis (30/day)") : T("Analisa video di perangkat", "On-device video analysis"));
      var per = y ? Math.round(p.price * (1 - y / 100) / 1000) * 1000 : 0;
      var link = waLink(d.contactWa, p.name);
      return '<div class="price' + (p.id === best ? " best" : "") + '">' + (p.id === best ? '<span class="tag">' + T("PALING LENGKAP", "MOST COMPLETE") + "</span>" : "") +
        "<h3>" + esc(p.name) + "</h3>" +
        '<div class="amt">' + rp(p.price) + " <small>" + T("/ bulan", "/ month") + "</small></div>" +
        '<div class="yr">' + (per ? T("≈ " + rp(per) + "/bulan bila bayar 12 bulan", "≈ " + rp(per) + "/month when paying 12 months") : "") + "</div>" +
        '<ul class="ticks">' + feats.map(TICK).join("") + "</ul>" +
        '<a class="btn ' + (p.id === best ? "btn-blue" : "btn-line") + '" href="' + esc(link || GUIDE) + '"' + (link ? ' target="_blank" rel="noopener"' : "") + ">" +
        (link ? T("Pilih " + esc(p.name) + " via WhatsApp", "Choose " + esc(p.name) + " via WhatsApp") : T("Lihat cara kerjanya", "See how it works")) + "</a></div>";
    }).join("");
    var ds = ["3", "6", "12"].filter(function (k) { return Number(disc[k]) > 0; }).map(function (k) { return T(k + " bulan hemat " + disc[k] + "%", k + " months save " + disc[k] + "%"); });
    document.getElementById("disc").textContent = ds.length ? T("Bayar di muka lebih hemat: ", "Pay in advance and save: ") + ds.join(" · ") + "." : "";
    if (plans.length) document.getElementById("heroPrice").textContent = T("Mulai " + rp(plans[0].price) + " per bulan · bisa multi-unit & ekskul sekolah", "From " + rp(plans[0].price) + " per month · multi-unit & school clubs supported");
    ["ctaWa", "ctaWa2"].forEach(function (id) {
      var a = document.getElementById(id);
      if (!a) return;
      if (wa) { a.href = wa; a.target = "_blank"; a.rel = "noopener"; a.textContent = T("Daftar via WhatsApp", "Register via WhatsApp"); }
      else if (id === "ctaWa") a.href = "#harga";
    });
  }
  render(FALLBACK);
  fetch("/api/billing?plans=1").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { if (d && Array.isArray(d.plans) && d.plans.length) render(d); }).catch(function () {});
})();
window.__chatCtx = function () { return { role: "tamu", headers: {} }; };
