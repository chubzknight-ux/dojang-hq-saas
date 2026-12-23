/* ==JURUS-START== (diuji oleh tests/jurus.test.js) */
// [geup, kelompok, istilah Korea, arti Indonesia, arti Inggris]
const D=[[10, "a", "Charyeot", "Sikap sempurna", "Attention"],
[10, "a", "Kyeongnye", "Hormat", "Bow"],
[10, "a", "Junbi", "Bersiap", "Ready"],
[10, "a", "Sijak", "Mulai", "Start"],
[10, "a", "Geuman", "Selesai", "Finish"],
[10, "n", "Hana", "Satu", "One"],
[10, "n", "Dul", "Dua", "Two"],
[10, "n", "Set", "Tiga", "Three"],
[10, "n", "Net", "Empat", "Four"],
[10, "n", "Daseot", "Lima", "Five"],
[10, "u", "Dobok", "Seragam latihan", "Training uniform"],
[10, "u", "Ti", "Sabuk", "Belt"],
[10, "u", "Dojang", "Tempat latihan", "Training hall"],
[10, "u", "Sabeomnim", "Pelatih", "Instructor"],
[10, "k", "Ap Chagi", "Tendangan depan", "Front kick"],
[10, "p", "Momtong Jireugi", "Pukulan ke tengah", "Middle punch"],
[10, "u", "Taekwondo", "Seni kaki dan tangan", "Way of foot and fist"],
[10, "u", "Jireugi", "Pukulan", "Punch"],
[10, "u", "Chagi", "Tendangan", "Kick"],
[10, "u", "Makki", "Tangkisan", "Block"],
[10, "u", "Seogi", "Kuda-kuda", "Stance"],
[10, "u", "Arae", "Bagian bawah", "Low section"],
[10, "u", "Momtong", "Bagian tengah", "Middle section"],
[10, "u", "Eolgul", "Bagian atas / wajah", "Face / high section"],
[10, "u", "Ye", "Ya", "Yes"],
[10, "u", "Aniyo", "Tidak", "No"],
[10, "u", "Kamsahamnida", "Terima kasih", "Thank you"],
[10, "s", "Moa Seogi", "Kuda-kuda kaki rapat", "Closed stance"],
[10, "s", "Naranhi Seogi", "Kuda-kuda kaki sejajar", "Parallel stance"],
[10, "a", "Kukgi-e Daehan Kyeongnye", "Hormat kepada bendera", "Bow to the flag"],
[10, "a", "Sabeomnim-kke Kyeongnye", "Hormat kepada pelatih", "Bow to the instructor"],
[9, "n", "Yeoseot", "Enam", "Six"],
[9, "n", "Ilgop", "Tujuh", "Seven"],
[9, "n", "Yeodeol", "Delapan", "Eight"],
[9, "n", "Ahop", "Sembilan", "Nine"],
[9, "n", "Yeol", "Sepuluh", "Ten"],
[9, "t", "Arae Makki", "Tangkisan bawah", "Low block"],
[9, "s", "Ap Seogi", "Kuda-kuda jalan pendek", "Walking stance"],
[9, "s", "Ap Kubi", "Kuda-kuda depan panjang", "Long front stance"],
[9, "a", "Baro", "Kembali ke posisi awal", "Return to ready position"],
[9, "a", "Swieo", "Istirahat", "At ease"],
[9, "u", "Oreun", "Kanan", "Right"],
[9, "u", "Oen", "Kiri", "Left"],
[9, "u", "Ap", "Depan", "Front"],
[9, "u", "Yeop", "Samping", "Side"],
[9, "u", "Dwi", "Belakang", "Back"],
[9, "u", "Jumeok", "Kepalan tangan", "Fist"],
[9, "u", "Son", "Tangan", "Hand"],
[9, "u", "Bal", "Kaki", "Foot"],
[9, "u", "Apchuk", "Bantalan depan telapak kaki", "Ball of the foot"],
[9, "u", "Baldeung", "Punggung kaki", "Instep"],
[9, "p", "Momtong Bandae Jireugi", "Pukulan tengah searah kaki depan", "Middle punch, same side as front leg"],
[9, "p", "Momtong Baro Jireugi", "Pukulan tengah berlawanan kaki depan", "Middle reverse punch"],
[8, "t", "Momtong Makki", "Tangkisan tengah", "Middle block"],
[8, "t", "Eolgul Makki", "Tangkisan atas", "High block"],
[8, "k", "Dollyo Chagi", "Tendangan melingkar", "Roundhouse kick"],
[8, "p", "Eolgul Jireugi", "Pukulan ke atas", "High punch"],
[8, "s", "Juchum Seogi", "Kuda-kuda duduk", "Sitting (horse) stance"],
[8, "j", "Taegeuk Il Jang", "Keon (langit)", "Keon (heaven)"],
[8, "u", "Kihap", "Teriakan semangat", "Spirit shout"],
[8, "n", "Seumul", "Dua puluh", "Twenty"],
[8, "t", "Momtong An Makki", "Tangkisan tengah ke arah dalam", "Middle inward block"],
[8, "p", "Dubeon Jireugi", "Pukulan dua kali", "Double punch"],
[8, "u", "Poomsae", "Rangkaian jurus", "Forms"],
[8, "u", "Kyorugi", "Pertarungan", "Sparring"],
[8, "u", "Kyukpa", "Pemecahan benda", "Breaking"],
[8, "u", "Hosinsul", "Teknik bela diri praktis", "Self-defence techniques"],
[8, "s", "Gyeorumsae", "Sikap siap tarung", "Fighting stance"],
[7, "k", "Yeop Chagi", "Tendangan samping", "Side kick"],
[7, "k", "Naeryeo Chagi", "Tendangan mencangkul", "Axe kick"],
[7, "p", "Sonnal Mok Chigi", "Sabetan pisau tangan ke leher", "Knife hand strike to the neck"],
[7, "j", "Taegeuk Ee Jang", "Tae (danau)", "Tae (lake)"],
[7, "a", "Dwiro Dora", "Balik badan", "Turn around"],
[7, "u", "Sonnal", "Pisau tangan", "Knife hand"],
[7, "u", "Balnal", "Sisi luar telapak kaki", "Foot blade"],
[7, "u", "Dwichuk", "Tumit", "Heel"],
[7, "k", "Mireo Chagi", "Tendangan mendorong", "Push kick"],
[7, "t", "Han Sonnal Makki", "Tangkisan satu pisau tangan", "Single knife hand block"],
[6, "t", "Sonnal Makki", "Tangkisan pisau tangan", "Knife hand block"],
[6, "s", "Dwit Kubi", "Kuda-kuda belakang", "Back stance"],
[6, "p", "Pyeonsonkkeut Jjireugi", "Tusukan ujung jari", "Spear finger thrust"],
[6, "j", "Taegeuk Sam Jang", "Ri (api)", "Ri (fire)"],
[6, "a", "Kalyeo", "Pisah", "Break / separate"],
[6, "t", "Gawi Makki", "Tangkisan gunting", "Scissor block"],
[6, "t", "Eotgeoreo Makki", "Tangkisan silang", "Cross block"],
[6, "k", "An Chagi", "Tendangan ayun ke dalam", "Inward crescent kick"],
[6, "k", "Bakkat Chagi", "Tendangan ayun ke luar", "Outward crescent kick"],
[6, "u", "Deungjumeok", "Punggung kepalan", "Back fist"],
[6, "u", "Pyeonsonkkeut", "Ujung jari tangan", "Spear fingertips"],
[5, "k", "Dwi Chagi", "Tendangan belakang", "Back kick"],
[5, "p", "Jebipoom Mok Chigi", "Sabetan leher gaya burung walet", "Swallow form knife hand neck strike"],
[5, "j", "Taegeuk Sa Jang", "Jin (petir)", "Jin (thunder)"],
[5, "a", "Kyesok", "Lanjutkan", "Continue"],
[5, "u", "Hogu", "Pelindung badan", "Body protector"],
[5, "p", "Mejumeok Chigi", "Pukulan palu", "Hammer fist strike"],
[5, "p", "Mureup Chigi", "Serangan lutut", "Knee strike"],
[5, "t", "Hecho Makki", "Tangkisan membelah ke dua sisi", "Wedging block"],
[5, "t", "Kodureo Makki", "Tangkisan dibantu tangan lain", "Supported block"],
[5, "u", "Meori Bohodae", "Pelindung kepala", "Head protector"],
[4, "p", "Deung Jumeok Chigi", "Pukulan punggung kepalan", "Back fist strike"],
[4, "p", "Palkup Chigi", "Serangan siku", "Elbow strike"],
[4, "s", "Dwi Koa Seogi", "Kuda-kuda silang belakang", "Back cross stance"],
[4, "j", "Taegeuk Oh Jang", "Seon (angin)", "Seon (wind)"],
[4, "a", "Shigan", "Hentikan waktu", "Time out"],
[4, "t", "Santeul Makki", "Tangkisan gunung", "Mountain block"],
[4, "k", "Pyojeok Chagi", "Tendangan ke sasaran telapak tangan", "Target kick"],
[4, "a", "Kyeshi", "Waktu perawatan cedera", "Injury time"],
[4, "a", "Jusim", "Wasit tengah", "Centre referee"],
[4, "a", "Busim", "Juri sudut", "Corner judge"],
[3, "k", "Huryeo Chagi", "Tendangan mengait", "Hook kick"],
[3, "t", "Bakkat Makki", "Tangkisan ke arah luar", "Outward block"],
[3, "j", "Taegeuk Yuk Jang", "Gam (air)", "Gam (water)"],
[3, "a", "Gam-jeom", "Pengurangan poin", "Penalty point"],
[3, "a", "Chung", "Sudut biru", "Blue corner"],
[3, "k", "Twio Yeop Chagi", "Tendangan samping lompat", "Jumping side kick"],
[3, "u", "Kyeonggi", "Pertandingan", "Competition match"],
[3, "u", "Kyeonggijang", "Arena pertandingan", "Competition area"],
[3, "a", "Seung", "Pemenang", "Winner"],
[2, "s", "Beom Seogi", "Kuda-kuda harimau", "Tiger stance"],
[2, "t", "Batangson Makki", "Tangkisan pangkal telapak", "Palm heel block"],
[2, "k", "Dubal Dangseong Chagi", "Dua tendangan lompat beruntun", "Double jumping kick"],
[2, "j", "Taegeuk Chil Jang", "Gan (gunung)", "Gan (mountain)"],
[2, "a", "Hong", "Sudut merah", "Red corner"],
[2, "k", "Dwi Huryeo Chagi", "Tendangan kait putar belakang", "Spinning hook kick"],
[2, "k", "Gawi Chagi", "Tendangan gunting", "Scissor kick"],
[2, "s", "Hakdari Seogi", "Kuda-kuda bangau", "Crane stance"],
[2, "t", "Bitureo Makki", "Tangkisan dengan puntiran badan", "Twisting block"],
[1, "k", "Twio Chagi", "Tendangan lompat", "Jumping kick"],
[1, "t", "Oe Santeul Makki", "Tangkisan setengah gunung", "Single mountain block"],
[1, "p", "Dangkyo Teok Jireugi", "Pukulan dagu sambil menarik", "Pulling chin punch"],
[1, "j", "Taegeuk Pal Jang", "Gon (bumi)", "Gon (earth)"],
[1, "u", "Kukkiwon", "Markas taekwondo dunia di Korea", "World Taekwondo headquarters in Korea"],
[1, "t", "Hwangso Makki", "Tangkisan banteng", "Bull block"],
[1, "j", "Koryo", "Poomsae Dan 1", "1st Dan poomsae"],
[1, "j", "Keumgang", "Poomsae Dan 2", "2nd Dan poomsae"],
[1, "j", "Taebaek", "Poomsae Dan 3", "3rd Dan poomsae"],
[1, "u", "Gup", "Tingkatan sabuk berwarna", "Coloured belt grade"],
[1, "u", "Dan", "Tingkatan sabuk hitam", "Black belt degree"],
[1, "u", "Poom", "Sabuk hitam untuk anak-anak", "Junior black belt"],
[1, "u", "Kukgi", "Bendera negara", "National flag"]];
const B={10:'Putih',9:'Kuning',8:'Kuning Strip Hijau',7:'Hijau',6:'Hijau Strip Biru',5:'Biru',4:'Biru Strip Merah',3:'Merah',2:'Merah Strip Hitam 1',1:'Merah Strip Hitam 2'};
const C={a:'Aba-aba / wasit',n:'Angka',u:'Umum',k:'Tendangan',p:'Serangan tangan',t:'Tangkisan',s:'Kuda-kuda',j:'Poomsae'};
let LANG='id';
try{LANG=localStorage.getItem('dojang_lang')||new URLSearchParams(location.search).get('lang')||'id'}catch(e){}
const T=(a,b)=>LANG==='en'?b:a;
const CE={a:'Commands / referee',n:'Numbers',u:'General',k:'Kicks',p:'Hand strikes',t:'Blocks',s:'Stances',j:'Poomsae'};
const BE={10:'White',9:'Yellow',8:'Yellow Green Stripe',7:'Green',6:'Green Blue Stripe',5:'Blue',4:'Blue Red Stripe',3:'Red',2:'Red Black Stripe 1',1:'Red Black Stripe 2'};
const belt=g=>LANG==='en'?BE[g]:B[g];
const mix=a=>a.map(v=>[Math.random(),v]).sort((x,y)=>x[0]-y[0]).map(x=>x[1]);
// 15 soal: 9 dari geup yang dipilih + 6 ulangan geup bawah; yang belum pernah keluar didahulukan
function pick(geup,seen){
  const fresh=a=>mix(a).sort((x,y)=>(seen[x[2]]||0)-(seen[y[2]]||0));
  const now=fresh(D.filter(d=>d[0]===geup)).slice(0,9);
  const rest=fresh(D.filter(d=>d[0]>=geup&&!now.includes(d))).slice(0,15-now.length);
  return mix([...now,...rest]);
}
function question(q,type){
  const m=T(3,4),cat=q[1],ko=q[2],id=q[m],same=mix(D.filter(d=>d[1]===cat&&d!==q));
  let text,right,wrong;
  if(type===0){text=[T('Apa arti','What does it mean:'),`"${ko}"?`];right=id;wrong=same.map(d=>d[m])}
  else if(type===1){text=[T('Istilah Korea untuk','Korean term for'),`"${id}"?`];right=ko;wrong=same.map(d=>d[2])}
  else if(type===2){
    const yes=Math.random()<.5;
    text=[T('Benar atau salah?','True or false?'),`"${ko}" = ${yes?id:same[0][m]}`];
    const tf=[T('Benar','True'),T('Salah','False')];right=tf[yes?0:1];wrong=[tf[yes?1:0]];
  }else{const c=LANG==='en'?CE:C;text=[`"${ko}"`,T('termasuk kelompok?','belongs to which group?')];right=c[cat];wrong=mix(Object.values(c).filter(v=>v!==c[cat]))}
  return {text,right,options:mix([right,...wrong.slice(0,3)])};
}
/* ==JURUS-END== */

const app=document.getElementById('app');
const qs=new URLSearchParams(location.search);
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const $=i=>document.getElementById(i);
const raw=k=>{try{return localStorage.getItem(k)||''}catch(e){return ''}};
const keep=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
let TOKEN='',CLUB={},KIDS=[],KID=null,geup=10,timer=null,seen={},DEMO=false;
// link kelas dari pelatih (/jurus?klub=<kode>): anak mengetik namanya sendiri, skor dicatat atas namanya
const LINK=String(qs.get('klub')||'').trim().toLowerCase().replace(/[^a-z0-9_-]+/g,'-').replace(/^-|-$/g,'');
const authH=(tok=TOKEN,link=!!LINK)=>link?{'X-Jurus-Token':tok}:{'X-Portal-Token':tok};
// skor yang gagal terkirim (sinyal putus) disimpan di HP dan dikirim ulang saat halaman dibuka lagi
const PKEY='jurus_pending';
const pending=()=>{try{const a=JSON.parse(raw(PKEY)||'[]');return Array.isArray(a)?a:[]}catch(e){return []}};
const setPending=a=>keep(PKEY,JSON.stringify(a.slice(-20)));

const langBar=()=>`<div class="lang">${['id','en'].map(l=>`<button data-lang="${l}" class="${l===LANG?'go':'ghost'}">${l.toUpperCase()}</button>`).join('')}</div>`;
let redraw=null;
app.addEventListener('click',e=>{
  const b=e.target.closest('[data-lang]');
  if(!b||b.dataset.lang===LANG)return;
  LANG=b.dataset.lang;keep('dojang_lang',LANG);document.documentElement.lang=LANG;
  if(redraw)redraw();
});
const header=sub=>langBar()+`<header>${CLUB.logo?`<img src="${esc(CLUB.logo)}" alt="">`:''}<div><h1>🥋 Tebak Jurus</h1><div class="mu">${esc(sub||CLUB.name||'')}</div></div></header>`;
// msg & label berupa fungsi supaya ikut berganti bahasa
function stop(msg,href,label){(redraw=()=>{app.innerHTML=header()+`<p>${esc(msg())}</p><a class="btn go" href="${esc(href)}">${esc(label())}</a>`})()}
// pesan dari server berbahasa Indonesia; versi Inggris dipilih dari kode status
const errText=e=>LANG!=='en'?e.message:({401:'Your session has expired. Please sign in again.',403:'Access denied.',429:'Too many attempts. Try again later.'}[e.status]||'Something went wrong. Please try again.');
async function api(path,opt={}){
  const r=await fetch('/api/jurus'+path,{cache:'no-store',...opt});
  const j=await r.json().catch(()=>({}));
  if(!r.ok){const e=new Error(j.error||T('Gagal memuat','Failed to load'));e.status=r.status;throw e}
  return j;
}

/* ---------- murid ---------- */
async function bootKid(){
  let map={};try{map=JSON.parse(raw('dojang_portal_tok')||'{}')||{}}catch(e){}
  let id=String(qs.get('id')||raw('jurus_last')).toLowerCase(),tok=id?map[id]:'';
  if(!tok&&!qs.get('id')){const first=Object.entries(map)[0];if(first){id=first[0];tok=first[1]}}
  const portal=qs.get('id')?'/?portal='+encodeURIComponent(qs.get('id')):'/';
  const needPortal=()=>stop(()=>T('Buka dulu Portal Orang Tua (link dari pelatih), ketik nama anak, lalu tekan Tebak Jurus.','Open the Parent Portal first (link from your coach), enter the student name, then tap Tebak Jurus.'),portal,()=>T('Buka Portal Orang Tua','Open Parent Portal'));
  if(qs.get('coba'))return demo();
  if(!tok)return staffHeaders()?staffNote():needPortal();
  TOKEN=tok;
  try{
    const j=await api('?mode=kid',{headers:{'X-Portal-Token':tok}});
    CLUB=j.club||{};KIDS=j.kids;
  }catch(e){
    if(e.status===401)return needPortal();
    return stop(()=>e.status?errText(e):T('Tidak bisa terhubung. Cek internet lalu coba lagi.','Cannot connect. Check your internet and try again.'),location.href,()=>T('Coba lagi','Try again'));
  }
  setKid(KIDS.find(k=>String(k.id).toLowerCase()===id)||KIDS[0]);
  home();
  flushPending();
}
// admin / pelatih membuka kuis dari portal (tanpa token anak): beri jalan ke log dan mode coba
function staffNote(){
  redraw=staffNote;
  app.innerHTML=header(T('Mode admin / pelatih','Admin / coach mode'))+`<p>${T('Browser ini sedang masuk sebagai admin atau pelatih. Skor hanya dicatat bila anak main dari Portal Orang Tua di HP orang tua.','This browser is signed in as admin or coach. Scores are only recorded when the student plays from the Parent Portal.')}</p>
  <a class="btn go" href="/jurus?pelatih=1">📋 ${T('Lihat siapa yang sudah main','See who has played')}</a><a class="btn ghost" href="/jurus?coba=1">${T('Coba kuisnya (skor tidak dicatat)','Try the quiz (score not recorded)')}</a>`;
}
function demo(){
  DEMO=true;KIDS=[{id:'',n:'Mode coba',geup:0,demo:true}];KID=KIDS[0];geup=10;seen={};
  home();
}
async function flushPending(){
  const snap=pending(),left=[];
  for(const p of snap){
    // token lama bisa sudah kedaluwarsa: pakai token yang baru dipakai bila anaknya sama
    const tok=!!p.link===!!LINK&&KIDS.some(k=>String(k.id).toLowerCase()===String(p.rec.sid).toLowerCase())?TOKEN:p.tok;
    try{await api('',{method:'POST',headers:{'content-type':'application/json',...authH(tok,!!p.link)},body:JSON.stringify(p.rec)})}
    catch(e){if(!e.status||e.status>=500||e.status===429)left.push(p)}
  }
  // skor yang masuk antrean selama pengiriman ini (ronde baru saat sinyal lambat) jangan ikut tertimpa
  const had=new Set(snap.map(p=>p.rec.uid));
  setPending([...left,...pending().filter(p=>!had.has(p.rec.uid))]);
}
function setKid(k){KID=k;geup=k.geup;seen={};keep('jurus_last',String(k.id).toLowerCase())}

function home(){
  clearInterval(timer);redraw=home;
  const chips=KIDS.length>1?`<div class="chips">${KIDS.map((k,i)=>`<button data-k="${i}" class="${k===KID?'go':'ghost'}">${esc(k.n)}</button>`).join('')}</div>`:'';
  const options=[10,9,8,7,6,5,4,3,2,1].map(g=>`<option value="${g}" ${g===geup?'selected':''}>Geup ${g} - ${belt(g)}${g===KID.geup?T(' (materimu)',' (your level)'):''}</option>`).join('');
  app.innerHTML=header()+chips+(DEMO?`<p><b>${T('Mode coba','Practice mode')}</b>: ${T('skor tidak dicatat dan tidak masuk peringkat.','scores are not recorded or ranked.')}</p>`:`<p>${T('Hai','Hi')} <b>${esc(KID.n)}</b>! ${T('Jawab 15 soal dalam 90 detik.','Answer 15 questions in 90 seconds.')}</p>`)+`
  <select id="g" aria-label="${T('Pilih geup','Choose geup')}">${options}</select><button class="go" id="go">${T('MULAI','START')}</button>`+(DEMO?`<a class="btn ghost" href="/jurus?pelatih=1">📋 ${T('Log Tebak Jurus','Tebak Jurus log')}</a>`:`
  <h3>🏆 ${T('Peringkat','Leaderboard')} Geup ${geup} - ${belt(geup)}</h3><div class="card" id="top"><div class="row mu">${T('Memuat…','Loading…')}</div></div>
  <p class="mu">${T('Nama dan skor dicatat untuk pelatih. Di peringkat hanya tampil nama depan dan inisial.','Your name and score are recorded for your coach. The leaderboard shows only first name and initial.')}</p>
  ${LINK?gantiBtn():`<a class="btn ghost" href="/?portal=${encodeURIComponent(KID.id)}">← ${T('Portal Orang Tua','Parent Portal')}</a>`}`);
  bindGanti();
  app.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{setKid(KIDS[+b.dataset.k]);home()});
  $('g').onchange=e=>{geup=+e.target.value;home()};
  $('go').onclick=start;
  if(!DEMO)loadTop();
}
async function loadTop(){
  const box=$('top');
  try{
    const j=await api('?mode=top&geup='+geup,{headers:authH()});
    box.innerHTML=j.top.map((r,i)=>`<div class="row"><span>${i+1}. ${esc(r.n)}</span><b>${r.skor}</b></div>`).join('')||`<div class="row mu">${T('Belum ada skor. Jadi yang pertama!','No scores yet. Be the first!')}</div>`;
  }catch(e){box.innerHTML=`<div class="row mu">${T('Peringkat belum bisa dimuat.','Leaderboard is unavailable right now.')}</div>`}
}

function start(){
  redraw=null;
  const deck=pick(geup,seen);
  const game={deck,no:0,score:0,end:Date.now()+90000,uid:Math.random().toString(36).slice(2,8)+Date.now().toString(36)};
  app.innerHTML='<div class="bar"><span id="t">⏱ 90</span><span id="c"></span><span id="s">⭐ 0</span></div><div id="q"></div><button class="ghost" id="quit">'+T('✕ Berhenti (skor tidak dicatat)','✕ Quit (score not recorded)')+'</button>';
  $('quit').onclick=()=>{game.over=true;home()};
  timer=setInterval(()=>{
    const left=Math.max(0,Math.ceil((game.end-Date.now())/1000));
    $('t').textContent='⏱ '+left;
    if(!left)finish(game);
  },250);
  ask(game);
}
function ask(game){
  if(game.over)return;
  if(game.no>=game.deck.length)return finish(game);
  const item=game.deck[game.no],{text,right,options}=question(item,game.no%4);
  seen[item[2]]=(seen[item[2]]||0)+1;
  $('c').textContent=`${game.no+1}/${game.deck.length}`;
  const box=$('q');
  box.innerHTML=`<h2>${esc(text[0])}<br>${esc(text[1])}</h2>`;
  let done=false;
  options.forEach(o=>{
    const b=document.createElement('button');
    b.textContent=o;
    b.onclick=()=>{
      if(done||game.over)return;done=true;
      if(o===right){b.className='ok';game.score+=10}
      else{b.className='no';[...box.querySelectorAll('button')].find(x=>x.textContent===right).className='ok'}
      $('s').textContent='⭐ '+game.score;
      setTimeout(()=>{game.no++;ask(game)},o===right?500:1500);
    };
    box.appendChild(b);
  });
}
function finish(game){
  if(game.over)return;game.over=true;
  clearInterval(timer);
  app.innerHTML=header()+`<h2>${esc(DEMO?T('Mode coba','Practice mode'):KID.n)}<br>${game.score} ${T('poin','points')}</h2><p class="mu" id="stat"></p>
  <button class="go" id="again">${T('Main lagi','Play again')}</button>${DEMO?'':`<button id="share">📤 ${T('Bagikan skor','Share score')}</button>`}${LINK?gantiBtn(true):''}`;
  $('again').onclick=home;bindGanti();
  if(DEMO){$('stat').textContent=T('Mode coba: skor tidak dicatat.','Practice mode: score not recorded.');return}
  $('share').onclick=()=>{
    const t=T(`🥋 Aku dapat ${game.score} poin di Tebak Jurus (Geup ${geup} - ${belt(geup)}). Bisa ngalahin?`,`🥋 I scored ${game.score} points in Tebak Jurus (Geup ${geup} - ${belt(geup)}). Can you beat me?`);
    if(navigator.share)navigator.share({text:t}).catch(()=>{});
    else window.open('https://wa.me/?text='+encodeURIComponent(t));
  };
  save({sid:KID.id,geup,skor:game.score,uid:game.uid},$('stat'));
}
async function save(rec,el){
  el.textContent=T('Menyimpan skor…','Saving score…');
  try{
    await api('',{method:'POST',headers:{'content-type':'application/json',...authH()},body:JSON.stringify(rec)});
    setPending(pending().filter(p=>p.rec.uid!==rec.uid));
    el.textContent=T('✅ Skor tersimpan','✅ Score saved');
  }catch(e){
    // sinyal putus / server sibuk: simpan di HP, dikirim otomatis saat Tebak Jurus dibuka lagi
    const later=!e.status||e.status>=500||e.status===429;
    if(later&&!pending().some(p=>p.rec.uid===rec.uid))setPending([...pending(),{tok:TOKEN,rec,...(LINK?{link:1}:{})}]);
    el.innerHTML=`⚠️ ${esc(e.status?errText(e):T('Skor belum terkirim, cek internet.','Score not sent, check your internet.'))}${later?T(' Skor disimpan di HP ini dan dikirim otomatis nanti.',' It is saved on this phone and will be sent later.'):''} <button class="ghost" id="retry">${T('Kirim ulang','Send again')}</button>`;
    el.querySelector('button').onclick=()=>save(rec,el);
  }
}

/* ---------- link kelas: satu link untuk semua anak di dojang ---------- */
const LKEY='jurus_link';
const linkMap=()=>{try{return JSON.parse(raw(LKEY)||'{}')||{}}catch(e){return {}}};
const setLink=tok=>{const m=linkMap();if(tok)m[LINK]=tok;else delete m[LINK];keep(LKEY,JSON.stringify(m))};
// HP / tablet yang dipakai bergantian di dojang: anak berikutnya menekan tombol ini lalu mengetik namanya
const gantiBtn=after=>`<button class="ghost" id="ganti">🔄 ${after?T('Anak lain mau main? Ganti nama','Another student? Change name'):T('Bukan ','Not ')+esc(KID.n)+T('? Ganti nama','? Change name')}</button>`;
function bindGanti(){const b=$('ganti');if(b)b.onclick=()=>{setLink('');TOKEN='';KIDS=[];KID=null;nameForm()}}
async function bootLink(){
  const fail=e=>stop(()=>e.status?errText(e):T('Tidak bisa terhubung. Cek internet lalu coba lagi.','Cannot connect. Check your internet and try again.'),location.href,()=>T('Coba lagi','Try again'));
  try{CLUB=(await api('?mode=klub&club='+encodeURIComponent(LINK))).club||{}}
  catch(e){return e.status===404?stop(()=>e.message,'/',()=>'Dojang HQ'):fail(e)}
  const tok=linkMap()[LINK];
  if(tok){
    TOKEN=tok;
    try{KIDS=(await api('?mode=kid',{headers:authH()})).kids;setKid(KIDS[0]);home();flushPending();return}
    catch(e){if(e.status!==401)return fail(e);setLink('');TOKEN=''}
  }
  nameForm();
}
function nameForm(err){
  clearInterval(timer);
  const keepName=$('nm')?$('nm').value:'';
  (redraw=()=>{
    app.innerHTML=header()+`<p>${T('Ketik <b>namamu</b> untuk mulai. Skormu dicatat untuk pelatih.','Type <b>your name</b> to start. Your score is recorded for your coach.')}</p>
    <form id="nf" novalidate><input id="nm" type="text" autocomplete="off" autocapitalize="words" maxlength="120" placeholder="${T('Contoh: Budi Santoso','e.g. Budi Santoso')}" aria-label="${T('Nama','Name')}" value="${esc(keepName)}">
    <p class="mu" id="ne" style="color:#fca5a5;${err?'':'display:none'}">${esc(err||'')}</p><button class="go" type="submit" id="nb">${T('MASUK','ENTER')}</button></form>
    <a class="btn ghost" href="/jurus?coba=1">${T('Coba dulu (skor tidak dicatat)','Practice first (score not recorded)')}</a>`;
    $('nf').onsubmit=async ev=>{
      ev.preventDefault();
      const name=$('nm').value.trim(),btn=$('nb'),ne=$('ne');
      if(!name){ne.textContent=T('Isi namamu dulu.','Enter your name first.');ne.style.display='block';return}
      btn.disabled=true;
      try{
        const j=await api('',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'masuk',club:LINK,name})});
        TOKEN=j.token;setLink(j.token);KIDS=[j.kid];setKid(j.kid);home();flushPending();
      }catch(e){
        const en={404:'Name not found at this dojang. Type your full registered name, or ask your coach.',409:'Several students have that name. Type your full name.'};
        ne.textContent=!e.status?T('Tidak bisa terhubung. Cek internet lalu coba lagi.','Cannot connect. Check your internet and try again.'):LANG==='en'?en[e.status]||errText(e):e.message;
        ne.style.display='block';btn.disabled=false;
      }
    };
    if(!keepName)setTimeout(()=>{const i=$('nm');if(i)i.focus()},0);
  })();
}

/* ---------- log untuk admin & pelatih ---------- */
function staffHeaders(){
  const atok=raw('dojang_atok'),tok=raw('dojang_token'),tc=raw('dojang_target_club'),pin=raw('dojang_pin'),user=raw('dojang_user');
  if(atok)return {'X-Dojang-Admin-Token':atok,...(tc?{'X-Target-Club':tc}:{})};
  if(tok)return {'X-Dojang-Token':tok};
  if(pin&&user)return {'X-Dojang-User':user,'X-Dojang-Pin':pin,...(tc?{'X-Target-Club':tc}:{})};
  return null;
}
async function bootStaff(){
  const login=m=>stop(m,'/',()=>T('Masuk ke Dojang HQ','Sign in to Dojang HQ'));
  const h=staffHeaders();
  if(!h)return login(()=>T('Masuk dulu ke Dojang HQ sebagai admin atau pelatih di browser ini.','Sign in to Dojang HQ as admin or coach in this browser first.'));
  let j;
  try{j=await api('?mode=staff',{headers:h})}
  catch(e){return e.status===401||e.status===403?login(()=>errText(e)):stop(()=>errText(e),location.href,()=>T('Coba lagi','Try again'))}
  CLUB=j.club||{};
  const units=[...new Set([...j.log,...j.belum].map(x=>x.unit))].sort();
  (redraw=()=>{
  const chosen=$('u')?$('u').value:'';
  const link=location.origin+'/jurus?klub='+encodeURIComponent(CLUB.id||'');
  app.innerHTML=header()+(CLUB.id?`<h3>🔗 ${T('Link kelas untuk anak','Class link for students')}</h3><div class="card"><div class="row" style="flex-direction:column"><span class="mu">${T('Bagikan satu link ini ke semua murid (grup WA kelas, atau buka di tablet dojang). Anak mengetik namanya sendiri, skornya tercatat di sini atas namanya.','Share this one link with all students (class WhatsApp group, or open it on the dojang tablet). Students type their own name; scores are recorded here under their name.')}</span><b style="word-break:break-all">${esc(link)}</b></div></div><button class="go" id="cpLink">📋 ${T('Salin link','Copy link')}</button><button class="ghost" id="waLink">💬 ${T('Kirim ke grup WA','Send to WhatsApp group')}</button>`:'')+`<select id="u" aria-label="${T('Saring unit','Filter by unit')}"><option value="">${T('Semua unit','All units')}</option>${units.map(u=>`<option>${esc(u)}</option>`).join('')}</select><div id="out"></div><a class="btn ghost" href="/jurus?coba=1">${T('Coba kuisnya (skor tidak dicatat)','Try the quiz (score not recorded)')}</a><a class="btn ghost" href="/">← Dojang HQ</a>`;
  const when=ts=>new Date(ts).toLocaleString(T('id-ID','en-GB'),{timeZone:'Asia/Jakarta',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
  const draw=()=>{
    const u=$('u').value,log=j.log.filter(x=>!u||x.unit===u),belum=j.belum.filter(x=>!u||x.unit===u);
    $('out').innerHTML=`<h3>✅ ${new Set(log.map(x=>x.sid)).size} ${T('murid sudah main','students played')} (${log.length} ${T('ronde','rounds')})</h3>
    <div class="card">${log.slice(0,300).map(x=>`<div class="row"><span>${esc(x.n)}<br><span class="mu">${esc(when(x.ts))} · Geup ${x.geup} · ${esc(x.unit)}</span></span><b>${x.skor}</b></div>`).join('')||`<div class="row mu">${T('Belum ada.','None yet.')}</div>`}</div>
    <h3>⏳ ${belum.length} ${T('murid belum pernah main','students have not played')}</h3>
    <div class="card">${belum.map(x=>`<div class="row"><span>${esc(x.n)}</span><span class="mu">${esc(x.unit)}</span></div>`).join('')||`<div class="row mu">${T('Semua sudah main.','Everyone has played.')}</div>`}</div>
    <p class="mu">${log.length>300?T('Tampil 300 ronde terbaru. ','Showing the latest 300 rounds. '):''}${T('Log disimpan 180 hari.','Logs are kept for 180 days.')}</p>`;
  };
  $('u').value=chosen;
  $('u').onchange=draw;draw();
  const msg=T(`🥋 Tebak Jurus ${CLUB.name||''}\nKuis istilah taekwondo sesuai sabukmu. Buka link ini, ketik namamu, lalu main. Skormu tercatat untuk pelatih!\n${link}`,`🥋 Tebak Jurus ${CLUB.name||''}\nTaekwondo terms quiz for your belt. Open this link, type your name, and play. Your score is recorded for your coach!\n${link}`);
  if($('cpLink'))$('cpLink').onclick=async()=>{try{await navigator.clipboard.writeText(link);$('cpLink').textContent='✅ '+T('Link tersalin','Link copied')}catch(e){prompt(T('Salin link ini:','Copy this link:'),link)}};
  if($('waLink'))$('waLink').onclick=()=>window.open('https://wa.me/?text='+encodeURIComponent(msg));
  })();
}

document.documentElement.lang=LANG;
if(qs.get('pelatih'))bootStaff();else if(LINK)bootLink();else bootKid();
