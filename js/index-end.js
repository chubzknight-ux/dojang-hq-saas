if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js",{updateViaCache:"none"});;
(function(){
  var tx=function(a,b){try{return (typeof isEN==="function"&&isEN())?b:a}catch(e){return a}};
  var standalone=function(){return (window.matchMedia&&matchMedia("(display-mode: standalone)").matches)||window.navigator.standalone===true};
  var isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  var KEY="pwa_dismiss",deferred=null,pill=null;
  var dismissed=function(){try{var t=+localStorage.getItem(KEY)||0;return Date.now()-t<7*864e5}catch(e){return false}};
  function hide(remember){if(pill){pill.remove();pill=null}if(remember){try{localStorage.setItem(KEY,String(Date.now()))}catch(e){}}}
  function guide(){
    if(document.getElementById("pwaDlg"))return;
    var d=document.createElement("div");d.id="pwaDlg";
    d.style.cssText="position:fixed;inset:0;z-index:9600;background:rgba(10,15,40,.55);display:flex;align-items:flex-end;justify-content:center;padding:16px";
    d.innerHTML='<div class="sec" style="width:100%;max-width:420px;margin:0"><h2>📲 '+tx("Pasang di layar utama iPhone/iPad","Add to iPhone/iPad home screen")+'</h2><ol style="margin:8px 0 12px 18px;padding:0;line-height:1.7"><li>'+tx("Buka halaman ini di <b>Safari</b> (jika dari WhatsApp/Instagram, pilih ‘Buka di Safari’).","Open this page in <b>Safari</b> (if from WhatsApp/Instagram, choose ‘Open in Safari’).")+'</li><li>'+tx("Ketuk tombol <b>Bagikan</b> ⬆️ (kotak dengan panah ke atas).","Tap the <b>Share</b> button ⬆️ (square with an up arrow).")+'</li><li>'+tx("Pilih <b>Tambah ke Layar Utama</b>, lalu ketuk <b>Tambah</b>.","Choose <b>Add to Home Screen</b>, then tap <b>Add</b>.")+'</li></ol><button class="btn" id="pwaOk" style="width:100%;box-sizing:border-box">'+tx("Mengerti","Got it")+'</button></div>';
    document.body.appendChild(d);
    document.getElementById("pwaOk").onclick=function(){d.remove();hide(true)};
  }
  function show(){
    if(pill||standalone()||dismissed()||!document.body)return;
    pill=document.createElement("div");
    pill.style.cssText="position:fixed;left:50%;transform:translateX(-50%);bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:9100;display:flex;align-items:center;gap:4px;background:#1D3FA6;color:#fff;border-radius:999px;box-shadow:0 8px 24px rgba(14,20,48,.35);font:600 14px/1 Barlow,system-ui,sans-serif;max-width:calc(100% - 24px)";
    pill.innerHTML='<button id="pwaInstall" style="all:unset;cursor:pointer;padding:12px 8px 12px 18px;white-space:nowrap">📲 '+tx("Pasang aplikasi","Install app")+'</button><button id="pwaClose" aria-label="'+tx("Tutup","Close")+'" style="all:unset;cursor:pointer;padding:12px 16px 12px 8px;opacity:.8">✕</button>';
    document.body.appendChild(pill);
    document.getElementById("pwaClose").onclick=function(){hide(true)};
    document.getElementById("pwaInstall").onclick=async function(){
      if(deferred){deferred.prompt();try{await deferred.userChoice}catch(e){}deferred=null;hide(false)}
      else if(isIOS){guide()}
    };
  }
  window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();deferred=e;show()});
  window.addEventListener("appinstalled",function(){deferred=null;hide(false);try{localStorage.setItem(KEY,String(Date.now()+365*864e5))}catch(e){}});
  window.addEventListener("load",function(){if(isIOS&&!standalone())setTimeout(show,1500)});
  window.addEventListener("offline",function(){if(typeof toast==="function")toast(tx("Anda sedang offline","You are offline"))});
  window.addEventListener("online",function(){if(typeof toast==="function")toast(tx("Kembali online","Back online"))});
})();;
document.addEventListener("click",function(e){if(e.target.closest&&e.target.closest("[data-champ]"))location.href="/champion?pelatih=1";if(e.target.closest&&e.target.closest("[data-jurus]"))location.href="/jurus?pelatih=1"});
