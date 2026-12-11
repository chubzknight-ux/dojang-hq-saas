(function () {
  "use strict";
  document.getElementById("yr").textContent = String(new Date().getFullYear());
  var rp = function (n) { return "Rp" + Math.round(Number(n) || 0).toLocaleString("id-ID"); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var TICK = function (t) { return "<li>" + esc(t) + "</li>"; };
  var FALLBACK = {
    plans: [
      { id: "basic", name: "Basic", price: 59000, note: "Sampai 60 murid · 1 unit", maxStudents: 60, maxUnits: 1, ai: false },
      { id: "pro", name: "Pro", price: 129000, note: "Murid tanpa batas · multi-unit · Analisa Video AI", maxStudents: 0, maxUnits: 0, ai: true }
    ],
    discounts: { "3": 5, "6": 10, "12": 20 },
    contactWa: ""
  };
  function waLink(num, plan) {
    var n = String(num || "").replace(/\D/g, "").replace(/^0/, "62");
    if (n.length < 9) return "";
    var msg = "Halo, saya ingin mendaftarkan dojang di Dojang HQ" + (plan ? " (paket " + plan + ")" : "") + ".";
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
      feats.push(p.maxStudents ? "Sampai " + p.maxStudents + " murid aktif" : "Murid aktif tanpa batas");
      feats.push(p.maxUnits ? (p.maxUnits === 1 ? "1 unit / tempat latihan" : "Sampai " + p.maxUnits + " unit") : "Unit & ekskul sekolah tanpa batas");
      feats.push("Absensi, iuran, penilaian, ujian sabuk");
      feats.push("Portal Orang Tua & Champion PR di rumah");
      feats.push("Akun pelatih & Tanya Dojang");
      feats.push(p.ai ? "Analisa Video AI Cloud (30/hari)" : "Analisa video di perangkat");
      var per = y ? Math.round(p.price * (1 - y / 100) / 1000) * 1000 : 0;
      var link = waLink(d.contactWa, p.name);
      return '<div class="price' + (p.id === best ? " best" : "") + '">' + (p.id === best ? '<span class="tag">PALING LENGKAP</span>' : "") +
        "<h3>" + esc(p.name) + "</h3>" +
        '<div class="amt">' + rp(p.price) + " <small>/ bulan</small></div>" +
        '<div class="yr">' + (per ? "≈ " + rp(per) + "/bulan bila bayar 12 bulan" : "") + "</div>" +
        '<ul class="ticks">' + feats.map(TICK).join("") + "</ul>" +
        '<a class="btn ' + (p.id === best ? "btn-blue" : "btn-line") + '" href="' + esc(link || "/?panduan=1") + '"' + (link ? ' target="_blank" rel="noopener"' : "") + ">" + (link ? "Pilih " + esc(p.name) + " via WhatsApp" : "Lihat cara kerjanya") + "</a></div>";
    }).join("");
    var ds = ["3", "6", "12"].filter(function (k) { return Number(disc[k]) > 0; }).map(function (k) { return k + " bulan hemat " + disc[k] + "%"; });
    document.getElementById("disc").textContent = ds.length ? "Bayar di muka lebih hemat: " + ds.join(" · ") + "." : "";
    if (plans.length) document.getElementById("heroPrice").textContent = "Mulai " + rp(plans[0].price) + " per bulan · bisa multi-unit & ekskul sekolah";
    ["ctaWa", "ctaWa2"].forEach(function (id) {
      var a = document.getElementById(id);
      if (!a) return;
      if (wa) { a.href = wa; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Daftar via WhatsApp"; }
      else if (id === "ctaWa") a.href = "#harga";
    });
  }
  render(FALLBACK);
  fetch("/api/billing?plans=1").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { if (d && Array.isArray(d.plans) && d.plans.length) render(d); }).catch(function () {});
})();;
window.__chatCtx = function () { return { role: "tamu", headers: {} }; };
