
/* ================= state ================= */
const KEY='seerah-journey-v1';
let st={noor:0,read:{},quiz:{},surah:{},ayah:{},freeplay:false,lang:'en'};
try{const s=JSON.parse(localStorage.getItem(KEY));if(s)st=Object.assign(st,s);}catch(e){}
st.ayah=st.ayah||{};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st));}catch(e){}};
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let tt;function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('show'),2400);}
function award(n,msg){st.noor+=n;save();renderTop();toast(`+${n} noor · ${msg}`);}
const eraIdx=id=>ERAS.findIndex(e=>e.id===id);
const unlocked=i=>st.freeplay||i===0||!!st.quiz[ERAS[i-1].id];
const eraDone=e=>!!st.quiz[e.id];
const currentIdx=()=>{const i=ERAS.findIndex(e=>!eraDone(e));return i<0?ERAS.length-1:i;};
const tasksOf=e=>{
  const found=e.stories.filter(s=>st.read[s.id]).length;
  return [
    {ok:found===e.stories.length,txt:`Discover the lit places`,c:`${found}/${e.stories.length}`},
    {ok:!!st.ayah[e.id],txt:`Read an ayah from this island in the Quran`,c:st.ayah[e.id]?'1/1':'0/1'},
    {ok:eraDone(e),txt:`Answer the guardian at the dock`,c:eraDone(e)?'1/1':'0/1'}];
};
function renderTop(){
  $('#noor').textContent=st.noor;
  $('#prog').textContent=`${ERAS.filter(eraDone).length}/${ERAS.length} islands`;
  $('#lang').textContent=st.lang==='bn'?'বাংলা':'EN';
}

/* ================= Quran data ================= */
const ORDER=[96,68,73,74,1,111,81,87,92,89,93,94,103,100,108,102,107,109,105,113,114,112,53,80,97,91,85,95,106,101,75,104,77,50,90,86,54,38,7,72,36,25,35,19,20,56,26,27,28,17,10,11,12,15,6,37,31,34,39,40,41,42,43,44,45,46,51,88,18,16,71,14,21,23,32,52,67,69,70,78,79,82,84,30,29,83,2,8,3,33,60,4,99,57,47,13,55,76,65,98,59,24,22,63,58,49,66,64,61,62,48,5,9,110];
const ordOf=n=>ORDER.indexOf(n)+1;
const eraOfSurah=n=>{const o=ordOf(n);return ERAS.find(e=>e.range&&o>=e.range[0]&&o<=e.range[1]);};
const NAMES={};
let QD=null,TR={};
async function getJSON(url,label){
  const res=await fetch(url);if(!res.ok)throw new Error(res.status);
  const r=res.body&&res.body.getReader?res.body.getReader():null;if(!r)return res.json();
  let got=0;const chunks=[];
  for(;;){const{done,value}=await r.read();if(done)break;chunks.push(value);got+=value.length;const el=$('#loadmsg');if(el)el.textContent=`Loading ${label}… ${(got/1048576).toFixed(1)} MB`;}
  const all=new Uint8Array(got);let o=0;for(const c of chunks){all.set(c,o);o+=c.length;}
  return JSON.parse(new TextDecoder().decode(all));
}
async function ensureData(){
  if(!QD){QD=await getJSON('data/quran_ar.json','the Quran');QD.surahs.forEach(s=>NAMES[s.n]={tr:s.tr,ar:s.ar,en:s.en,v:s.v.length,type:s.type});}
  if(!TR[st.lang])TR[st.lang]=await getJSON(`data/trans_${st.lang}.json`,st.lang==='bn'?'Bengali translation':'English translation');
}
const AYAH_STORY={};
ERAS.forEach(e=>e.stories.forEach(s=>s.ayahs.forEach(r=>{const[su,v]=r.split(':');const[a,b]=v.split('-').map(Number);for(let i=a;i<=(b||a);i++)(AYAH_STORY[`${su}:${i}`]=AYAH_STORY[`${su}:${i}`]||[]).push({era:e.id,story:s.id,title:s.title});})));

/* ================= island scenes ================= */
/* landmark specs: [type, x, z, ...params]; poi: [storyId, x, z, label] */
const SCENES={
 prelude:{biome:'desert',time:'day',
  land:[['cave',-34,-26,12,17],['mtn',-8,-44,15,18],['mtn',30,-32,12,14],['mtn',42,6,9,10],['mtn',-44,10,9,9],['kaaba',0,-6],['houses',-17,5,9],['houses',16,0,8],['palms',22,22,5],['pebbles',3,2,40],['rocks',-30,26,4]],
  poi:[['elephant',0,2,'The Ka\'bah'],['orphan',-11,13,'Houses of Banu Hashim'],['hira',-24,-17,'Foot of Jabal an-Nur']]},
 revelation:{biome:'desert',time:'night',
  land:[['cave',-6,-32,16,24],['mtn',-32,-20,12,14],['mtn',24,-28,12,15],['mtn',38,10,9,10],['houses',10,20,7],['lamp',6,15],['hill',-26,6,7,3.5],['stars']],
  poi:[['iqra',-6,-17,'Cave of Hira'],['muddathir',5,12,'Khadijah\'s house'],['night',-22,8,'A hill under the stars']]},
 call:{biome:'desert',time:'day',
  land:[['kaaba',0,-4],['hill',-26,-14,8,5],['hill',-8,-28,6,3],['houses',17,6,10],['houses',-12,16,6],['mtn',-40,-30,12,14],['mtn',36,-30,11,13],['mtn',-44,14,9,9],['pool',24,-20,3]],
  poi:[['safa',-19,-9,'Mount Safa'],['duha',13,15,'A quiet house in the morning'],['abasa',8,-1,'Gathering near the Ka\'bah'],['abujahl',-6,3,'The Ka\'bah courtyard'],['kawthar',20,-15,'A spring of light']]},
 persecution:{biome:'desert',time:'dusk',
  land:[['rocks',-14,-6,7],['mtn',-34,-30,13,15],['mtn',-6,-44,12,14],['mtn',12,-34,10,13],['mtn',32,-22,10,13],['tents',22,-22,6],['ship',44,36,-0.7],['hill',-30,10,7,4],['moonsplit']],
  poi:[['yasir',-9,1,'Open sand of Mecca'],['habasha',33,27,'The Red Sea shore'],['moon',-24,13,'Hill under the split moon'],['boycott',19,-14,'Valley of Abu Talib']]},
 sorrow:{biome:'desert',time:'dusk',
  land:[['houses',-15,10,8],['houses',8,18,6],['lamp',2,13],['garden',26,-20],['mtn',38,-4,9,11],['mtn',-36,6,10,12],['sanct',-20,-32],['mtn',4,-42,11,13],['stars']],
  poi:[['abutalib',-9,16,'Abu Talib\'s house'],['khadijah',3,8,'Khadijah\'s house'],['taif',19,-13,'Gardens of Ta\'if'],['isra',-16,-23,'The Night Journey']]},
 aqabah:{biome:'desert',time:'night',
  land:[['mtn',-32,-24,12,14],['mtn',-34,0,9,10],['rocks',-22,-10,9],['houses',14,12,8],['cave',26,-30,12,15],['mtn',2,-42,11,12],['stars']],
  poi:[['pledge',-15,-4,'Ravine of Aqabah'],['plot',9,18,'The Prophet\'s ﷺ house'],['thawr',19,-19,'Cave of Thawr']]},
 madinah:{biome:'oasis',time:'day',
  land:[['mosque',0,-6],['palms',-22,18,9],['palms',24,14,8],['palms',-26,-8,6],['well',-16,22],['houses',-16,-14,7],['houses',14,-2,6],['well',22,-24],['well',27,-21],['rocks',24,-30,6],['mtn',-30,-36,10,10],['mtn',40,-26,9,9],['crescent']],
  poi:[['qiblah',0,4,'The Prophet\'s ﷺ Mosque'],['fasting',-14,13,'Palm groves at dusk'],['badr',18,-20,'Wells of Badr']]},
 trials:{biome:'oasis',time:'day',
  land:[['mtn',-14,-40,12,15,'red'],['mtn',2,-42,14,18,'red'],['mtn',18,-38,11,14,'red'],['hill',-2,-22,5,3],['graves',12,-22,9],['houses',-18,12,8],['palms',-30,0,6],['palms',26,6,6],['trench',-22,32,22,30]],
  poi:[['uhud',-2,-16,'Archers\' hill'],['martyrs',12,-15,'Martyrs of Uhud'],['wine',-13,7,'Lanes of Madinah'],['trench',14,26,'The Trench']]},
 community:{biome:'oasis',time:'day',
  land:[['mosque',0,-2],['houses',-16,10,8],['houses',16,10,7],['houses',-14,-16,6],['palms',-30,-4,6],['acacia',28,-28],['rocks',32,-20,5],['mtn',-30,-34,10,11]],
  poi:[['ifk',23,-22,'The desert road'],['khawlah',-12,16,'A house in Madinah'],['hijab',8,9,'Rooms beside the mosque']]},
 victory:{biome:'desert',time:'day',
  land:[['acacia',-22,-14],['well',-13,-21],['tents',-28,-2,6],['pedestal',18,14],['kaaba',14,-30],['houses',28,-24,6],['mtn',-8,-42,12,14],['mtn',38,-6,9,10],['mtn',-40,14,9,9]],
  poi:[['hudaybiyyah',-17,-8,'The tree at Hudaybiyyah'],['letters',14,10,'Letters to the kings'],['conquest',12,-22,'The Ka\'bah']]},
 farewell:{biome:'desert',time:'dusk',
  land:[['palms',-26,-18,6],['pool',-24,-14,2.5],['hill',18,-26,8,5],['pillar',18,-26],['tents',28,-12,8],['mosque',-6,14],['lamp',6,10],['mtn',-6,-44,12,13],['mtn',-42,8,9,9]],
  poi:[['tabuk',-19,-10,'Spring of Tabuk'],['voices',-6,24,'The mosque in Madinah'],['arafah',13,-17,'Plain of Arafah'],['nasr',7,6,'Last days in Madinah']]}
};
const DOCK={x:0,z:47};

/* ================= map ================= */
let sailFrom=null;
function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function isleXY(i){return{x:300+150*Math.sin(i*1.3+0.3),y:110+i*235};}
function blob(cx,cy,r,seed){
  const R=rng(seed),n=12,pts=[];
  for(let k=0;k<n;k++){const a=k/n*Math.PI*2,rr=r*(0.78+R()*0.38);pts.push([cx+Math.cos(a)*rr,cy+Math.sin(a)*rr*0.8]);}
  let d='';for(let k=0;k<n;k++){const p=pts[k],q=pts[(k+1)%n],m=[(p[0]+q[0])/2,(p[1]+q[1])/2];d+=(k?'':`M${((pts[n-1][0]+p[0])/2).toFixed(1)},${((pts[n-1][1]+p[1])/2).toFixed(1)}`)+`Q${p[0].toFixed(1)},${p[1].toFixed(1)} ${m[0].toFixed(1)},${m[1].toFixed(1)}`;}
  return d+'Z';
}
function splitName(s){if(s.length<=20)return[s];const w=s.split(' ');let a='',b='';for(const x of w){if((a+' '+x).trim().length<=Math.ceil(s.length/2)+3&&!b)a=(a+' '+x).trim();else b=(b+' '+x).trim();}return[a,b];}
function renderMap(){
  const H=110+ERAS.length*235;
  const svg=$('#chart');svg.setAttribute('viewBox',`0 0 600 ${H}`);
  const pts=ERAS.map((_,i)=>isleXY(i));
  let route=`M${pts[0].x},${pts[0].y}`;for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];route+=` C${a.x},${a.y+120} ${b.x},${b.y-120} ${b.x},${b.y}`;}
  const cur=currentIdx();
  let waves='';const R=rng(7);for(let k=0;k<60;k++){const x=R()*600,y=R()*H;waves+=`<path d="M${x.toFixed(0)},${y.toFixed(0)} q8,-6 16,0 t16,0" fill="none" stroke="var(--wave)" stroke-width="2.5" stroke-linecap="round"/>`;}
  const isles=ERAS.map((e,i)=>{
    const p=pts[i],green=SCENES[e.id].biome==='oasis',lock=!unlocked(i),done=eraDone(e);
    const lines=splitName(e.name);
    const mtns=green?`<g fill="var(--good)" opacity=".55"><circle cx="${p.x-18}" cy="${p.y-6}" r="9"/><circle cx="${p.x+14}" cy="${p.y+10}" r="7"/><circle cx="${p.x+2}" cy="${p.y-20}" r="6"/></g>`
      :`<g fill="var(--accent)" opacity=".45"><path d="M${p.x-30},${p.y+4} l14,-24 l14,24Z"/><path d="M${p.x-6},${p.y-2} l18,-30 l18,30Z"/></g>`;
    return `<g class="isle ${lock?'locked':''}" data-i="${i}" tabindex="0" role="button" aria-label="${esc(e.name)}, ${e.years}${lock?', locked':done?', completed':''}">
      <ellipse cx="${p.x}" cy="${p.y}" rx="92" ry="76" fill="var(--wave)" opacity=".7"/>
      <g class="shape"><path d="${blob(p.x,p.y,70,i*31+5)}" fill="${green?'var(--isle-green)':'var(--isle)'}" stroke="var(--isle-edge)" stroke-width="7"/>${mtns}</g>
      ${i===cur&&!lock?`<circle class="pulse ring" cx="${p.x}" cy="${p.y}" r="84" fill="none" stroke="var(--accent)" stroke-width="3"/>`:`<circle class="ring" cx="${p.x}" cy="${p.y}" r="84" fill="none" stroke="transparent"/>`}
      <circle cx="${p.x+50}" cy="${p.y-46}" r="17" fill="${done?'var(--accent)':'var(--surface)'}" stroke="var(--accent)" stroke-width="2"/>
      <text x="${p.x+50}" y="${p.y-40}" text-anchor="middle" font-size="17" style="fill:${done?'var(--surface)':'var(--accent)'}">${lock?'🔒':done?'✓':i}</text>
      ${lines.map((l,k)=>`<text x="${p.x}" y="${p.y+100+k*27}" text-anchor="middle" font-size="24">${esc(l)}</text>`).join('')}
      <text class="yr" x="${p.x}" y="${p.y+100+lines.length*27}" text-anchor="middle">${e.years}</text></g>`;
  }).join('');
  const bp=pts[sailFrom!==null?sailFrom:cur];
  svg.innerHTML=`${waves}<path d="${route}" fill="none" stroke="var(--surface)" stroke-width="4" stroke-dasharray="2 12" stroke-linecap="round" opacity=".9"/>${isles}
    <g id="boat" transform="translate(${bp.x-88},${bp.y+20})"><path d="M-20,0 h40 l-8,12 h-24Z" fill="var(--ink)"/><path d="M0,-34 v32 M2,-32 l18,26 h-18Z" stroke="var(--ink)" stroke-width="2" fill="var(--surface)"/></g>`;
  svg.querySelectorAll('.isle').forEach(g=>{const open=()=>{const i=+g.dataset.i;if(!unlocked(i)){toast(`Pass the guardian on ${ERAS[i-1].name} first`);return;}go(`island-${ERAS[i].id}`);};g.onclick=open;g.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();open();}};});
  $('#freewrap').innerHTML=st.freeplay?'Free exploring is on: every island is open.':'<button type="button" id="free">Unlock every island</button> to explore freely without the tasks.';
  const f=$('#free');if(f)f.onclick=()=>{st.freeplay=true;save();renderMap();};
  if(sailFrom!==null){
    const a=pts[sailFrom],b=pts[Math.min(sailFrom+1,pts.length-1)],boat=$('#boat'),t0=performance.now();sailFrom=null;
    const el=svg.querySelectorAll('.isle')[ERAS.indexOf(ERAS[cur])];if(el)el.scrollIntoView({block:'center'});
    const step=t=>{const k=Math.min(1,(t-t0)/1800),e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;boat.setAttribute('transform',`translate(${a.x+(b.x-a.x)*e-88},${a.y+(b.y-a.y)*e+20})`);if(k<1)requestAnimationFrame(step);else toast(`Land on ${ERAS[cur].name}: tap the island`);};
    requestAnimationFrame(step);
  }
}

/* ================= sheets ================= */
let sheetOpen=false,sheetKind=null;
function openSheet(title,html,wide,kind){
  $('#sheet-t').textContent=title;$('#sheet-in').innerHTML=html;
  $('#sheet').classList.toggle('wide',!!wide);$('#sheet').hidden=false;$('#scrim').hidden=false;$('#sheet-in').scrollTop=0;
  sheetOpen=true;sheetKind=kind||null;keys={};$('#prompt').hidden=true;
}
function closeSheet(){
  if(sheetKind==='route'){sheetKind=null;if(navDepth>0){navDepth--;history.back();}else location.hash=baseHash;return;}
  $('#sheet').hidden=true;$('#scrim').hidden=true;sheetOpen=false;sheetKind=null;
  if(curEra)renderQuest();
}
$('#sheet-x').onclick=closeSheet;$('#scrim').onclick=closeSheet;
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&sheetOpen)closeSheet();});

function refLinks(s,eraId){
  const out=[];
  s.ayahs.forEach(r=>{
    out.push(`<button type="button" class="ref" data-open="${r}" data-era="${eraId}"><span class="k">Read</span>${r}</button>`);
    out.push(`<a class="ref" href="${Q(r)}" target="_blank" rel="noopener"><span class="k">Quran.com</span>${r}</a>`);
    out.push(`<a class="ref" href="${TAFSIR(r)}" target="_blank" rel="noopener"><span class="k">Tafsir</span>Ibn Kathir</a>`);
  });
  s.hadith.forEach(h=>out.push(`<a class="ref" href="${h.u}" target="_blank" rel="noopener"><span class="k">${h.search?'Search':'Hadith'}</span>${esc(h.t.replace('Sunnah.com search: ',''))}</a>`));
  return out.join('');
}
function wireRefs(root){
  root.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{readCtx=b.dataset.era||null;const[s,v]=b.dataset.open.split(':');go(`surah-${s}-${v.split('-')[0]}`);});
  root.querySelectorAll('[data-surah]').forEach(b=>b.onclick=()=>{readCtx=b.dataset.era||null;go(`surah-${b.dataset.surah}`);});
}
function storySheet(e,s,label){
  const first=!st.read[s.id];
  if(first){st.read[s.id]=true;save();}
  const next=nextTarget();
  openSheet(first?'Place discovered':label,`
    <p class="when">${esc(label)} · ${s.when}</p><h2>${s.title}</h2>
    <p>${s.summary}</p>
    ${s.nuzul?`<div class="nuzul"><b>Shan-e-nuzul · occasion</b>${s.nuzul}</div>`:''}
    ${s.hnote?`<p class="note">${s.hnote}</p>`:''}
    ${(s.ayahs.length||s.hadith.length)?`<div class="refs">${refLinks(s,e.id)}</div>`:''}
    ${s.ayahs.length&&!st.ayah[e.id]?`<p class="note">Task: tap <b>Read</b> to open the ayah in the Quran reader.</p>`:''}
    <button type="button" class="cta" id="cont">${next?`Continue to ${esc(next.label)}`:'Continue exploring'}</button>`,false,'story');
  wireRefs($('#sheet-in'));$('#cont').onclick=closeSheet;
  if(first){award(10,'place discovered');refreshMarkers();}
}
function dockSheet(e){
  const i=eraIdx(e.id),t=tasksOf(e),ready=t[0].ok&&t[1].ok,surahs=e.range?ORDER.slice(e.range[0]-1,e.range[1]):[];
  const next=ERAS[i+1];
  openSheet('The guardian\'s tablet',`
    <p class="when">${e.name} · ${e.years}</p><h2>${eraDone(e)?'The way is open':'Before you sail on'}</h2>
    <ul class="tasks">${t.map(x=>`<li class="${x.ok?'ok':''}">${x.ok?'✓':'○'} ${x.txt} <span class="note">${x.c}</span></li>`).join('')}</ul>
    ${surahs.length?`<h3>Surahs revealed in this period <span class="note">(estimated)</span></h3><div class="surahs">${surahs.map(n=>sBtn(n,e.id)).join('')}</div>`
      :`<p class="note">This island comes before the revelation. Read Surah Al-Fil or Ad-Duha from the stories to complete the reading task.</p>`}
    <h3>The guardian's questions</h3>
    ${eraDone(e)?(next?`<p>You have passed. ${esc(next.name)} awaits.</p><button type="button" class="cta" id="sail">⛵ Sail to ${esc(next.name)}</button>`:`<p>You have completed the whole journey, from the cave of Hira to the Farewell Hajj. Revisit any island or read the Quran in the order it came down.</p><button type="button" class="cta" id="tomap">Back to the map</button>`)
      :ready?quizHTML(e):`<div class="locked-msg">The tablet's words are faint. Finish the tasks above and they will appear.</div>`}`,true,'dock');
  wireRefs($('#sheet-in'));
  const sail=$('#sail');if(sail)sail.onclick=()=>{sailFrom=i;closeSheet();go('map');};
  const tm=$('#tomap');if(tm)tm.onclick=()=>{closeSheet();go('map');};
  const form=$('#quiz');
  if(form){
    const ans={},first={};
    form.querySelectorAll('.opt').forEach(b=>b.onclick=()=>{
      const qi=+b.dataset.q,oi=+b.dataset.o,q=e.quiz[qi];if(ans[qi])return;
      const ok=oi===q.a;b.classList.add(ok?'right':'wrong');if(first[qi]===undefined)first[qi]=ok;
      const ex=b.parentElement.querySelector('.explain');ex.hidden=false;ex.textContent=ok?q.e:'Not quite. Try again.';
      if(ok)ans[qi]=true;form.querySelector('[type=submit]').disabled=Object.keys(ans).length<e.quiz.length;
    });
    form.onsubmit=ev=>{ev.preventDefault();st.quiz[e.id]=true;award(40+Object.values(first).filter(Boolean).length*10,`${e.name} complete`);refreshMarkers();dockSheet(e);};
  }
}
function quizHTML(e){
  return `<form class="quiz" id="quiz">${e.quiz.map((q,qi)=>`<fieldset><legend>${qi+1}. ${q.q}</legend>${q.o.map((o,oi)=>`<button type="button" class="opt" data-q="${qi}" data-o="${oi}">${o}</button>`).join('')}<div class="explain" hidden></div></fieldset>`).join('')}
    <button type="submit" class="cta" disabled>Open the way · +40 noor</button></form>`;
}
function sBtn(n,eraId){
  const nm=NAMES[n];
  return `<button type="button" class="sbtn ${st.surah[n]?'seen':''}" data-surah="${n}" ${eraId?`data-era="${eraId}"`:''}><span class="ord" title="Order of revelation">#${ordOf(n)}</span><span class="sn">${nm?esc(nm.tr):'Surah '+n}<br><span class="note">Surah ${n}${nm?` · ${nm.v} ayahs`:''}</span></span><span class="sa">${nm?nm.ar:''}</span></button>`;
}

/* library + reader (route sheets) */
let libFilter='',readCtx=null;
async function libraryRoute(){
  openSheet('The Quran in order of revelation',`<p class="note">All 114 surahs, grouped by the island (era) where they were most likely revealed. Placement is an estimate.</p>
    <div class="filters"><input id="lf" type="search" placeholder="Search surah name or number" value="${esc(libFilter)}"></div><div id="libl"><p class="loading" id="loadmsg">Loading…</p></div>`,true,'route');
  $('#lf').oninput=ev=>{libFilter=ev.target.value;drawLib();};
  try{await ensureData();}catch(err){$('#libl').innerHTML='<p class="loading">Could not load the Quran data. Check your connection and reload.</p>';return;}
  drawLib();
}
function drawLib(){
  const el=$('#libl');if(!el)return;const f=libFilter.trim().toLowerCase();
  el.innerHTML=ERAS.filter(e=>e.range).map(e=>{
    const list=ORDER.slice(e.range[0]-1,e.range[1]).filter(n=>!f||String(n)===f||NAMES[n].tr.toLowerCase().includes(f)||NAMES[n].en.toLowerCase().includes(f));
    return list.length?`<div class="erahead">${e.name} · ${e.years}</div><div class="surahs">${list.map(n=>sBtn(n,e.id)).join('')}</div>`:'';}).join('')||'<p class="loading">No surah matches that search.</p>';
  el.querySelectorAll('[data-surah]').forEach(b=>b.onclick=()=>{readCtx=null;go(`surah-${b.dataset.surah}`);});
}
async function surahRoute(n,focus){
  openSheet(`Surah ${n}`,`<p class="loading" id="loadmsg">Loading…</p>`,true,'route');
  try{await ensureData();}catch(err){$('#loadmsg').textContent='Could not load the Quran data. Check your connection and reload.';return;}
  const s=QD.surahs[n-1],tr=TR[st.lang][n-1],e=eraOfSurah(n);
  $('#sheet-t').textContent=`Surah ${n} · revelation order #${ordOf(n)}`;
  $('#sheet-in').innerHTML=`<div class="reader-ar">${s.ar}</div><h2>${esc(s.tr)} <span class="note">· ${esc(s.en)}</span></h2>
    <div class="facts"><span class="chip">${s.type==='meccan'?'Meccan':'Medinan'}</span><span class="chip">${s.v.length} ayahs</span>${e?`<span class="chip">Island: ${e.name} (est.)</span>`:''}<a class="chip" href="https://quran.com/${n}" target="_blank" rel="noopener">Quran.com</a></div>
    ${s.v.map((a,i)=>{const k=`${n}:${i+1}`,links=AYAH_STORY[k]||[];
      return `<div class="ayah ${focus===i+1?'hl':''}" id="a${i+1}"><div class="a" lang="ar">${a}</div><div lang="${st.lang}">${esc(tr[i])}</div>
      <div class="meta"><span class="num">${k}</span>${links.map(l=>`<span class="badge">Shan-e-nuzul: ${esc(l.title)}</span>`).join('')}
      <a href="https://quran.com/${n}/${i+1}" target="_blank" rel="noopener">Quran.com</a><a href="https://quran.com/${n}:${i+1}/tafsirs/en-tafisr-ibn-kathir" target="_blank" rel="noopener">Tafsir</a></div></div>`;}).join('')}`;
  if(focus){const el=$('#a'+focus);if(el)el.scrollIntoView({block:'center'});}
  if(!st.surah[n]){st.surah[n]=true;save();}
  const ctx=readCtx||(curEra&&e&&e.id===curEra.id?curEra.id:null);
  if(ctx&&!st.ayah[ctx]){st.ayah[ctx]=true;award(15,'ayah read: task complete');}
  readCtx=null;
}

/* ================= 3D world ================= */
let R3=null,scene,cam,clock,player,lanternLight,arrow,terrain,colliders=[],markers=[],hills=[],seed=1,curEra=null;
let yaw=0,pitch=0.62,dist=17,moveTo=null,keys={},near=null,autoShown=new Set(),running=false,labelsBox;
const SMOOTH=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
function noise(x,z){const s=seed;return Math.sin(x*.11+s)*Math.cos(z*.13-s*.7)*.9+Math.sin(x*.27+z*.21+s*2)*.45+Math.sin(x*.53-z*.47+s)*.2;}
function hAt(x,z){
  const d=Math.hypot(x,z),m=1-SMOOTH(44,60,d);
  let h=m*(1.3+noise(x,z)*.7)+(m-1)*4.5;
  for(const k of hills)h+=k.h*Math.exp(-((x-k.x)**2+(z-k.z)**2)/(k.r*k.r));
  return h;
}
const PAL={
  desert:{ground:0xc9a46a,ground2:0xb38a52,shore:0xe8d6ad,rock:0x9a7650,red:0xa0583a},
  oasis:{ground:0xb5a868,ground2:0x8f944f,shore:0xe5d5aa,rock:0x8d7556,red:0x9b5638}};
const SKY={
  day:{bg:0xbfd8e4,fog:0xe7dcc4,hemi:[0xdfefff,0x8a7350,0.55],sun:[0xfff0d0,0.7],fogN:70,fogF:190},
  dusk:{bg:0xe0a77a,fog:0xd9a983,hemi:[0xffd5b0,0x6a4b3a,0.5],sun:[0xffb070,0.65],fogN:60,fogF:180},
  night:{bg:0x0c1630,fog:0x111d38,hemi:[0x5a6fa8,0x1a1a22,0.55],sun:[0x9fb6ff,0.45],fogN:50,fogF:170}};
const matCache={};
function M(color,o={}){const k=color+JSON.stringify(o);if(!matCache[k])matCache[k]=new THREE.MeshStandardMaterial(Object.assign({color,roughness:.95,metalness:0,flatShading:true},o));return matCache[k];}
function glow(color,op){return new THREE.MeshBasicMaterial({color,transparent:true,opacity:op,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide});}
function add(mesh,x,z,yOff=0){mesh.position.set(x,hAt(x,z)+yOff,z);scene.add(mesh);return mesh;}

function initGL(){
  if(R3)return true;
  if(!window.THREE)return false;
  try{R3=new THREE.WebGLRenderer({antialias:true});}catch(e){R3=null;return false;}
  R3.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  $('#world').appendChild(R3.domElement);
  labelsBox=document.createElement('div');$('#world').appendChild(labelsBox);
  cam=new THREE.PerspectiveCamera(55,1,0.1,700);clock=new THREE.Clock();
  window.addEventListener('resize',resize);
  wireInput(R3.domElement);
  return true;
}
function resize(){if(!R3)return;const w=innerWidth,h=innerHeight;R3.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();}

function buildIsland(e){
  const cfg=SCENES[e.id],pal=PAL[cfg.biome],sky=SKY[cfg.time];
  scene=new THREE.Scene();seed=eraIdx(e.id)*1.7+0.4;colliders=[];markers=[];labelsBox.innerHTML='';
  hills=cfg.land.filter(l=>l[0]==='hill').map(l=>({x:l[1],z:l[2],r:l[3],h:l[4]}));
  scene.background=new THREE.Color(sky.bg);scene.fog=new THREE.Fog(sky.fog,sky.fogN,sky.fogF);
  scene.add(new THREE.HemisphereLight(sky.hemi[0],sky.hemi[1],sky.hemi[2]));
  const sun=new THREE.DirectionalLight(sky.sun[0],sky.sun[1]);sun.position.set(40,70,25);scene.add(sun);
  /* terrain */
  const g=new THREE.PlaneGeometry(150,150,110,110);g.rotateX(-Math.PI/2);
  const pos=g.attributes.position,col=[],c=new THREE.Color(),cA=new THREE.Color(pal.ground),cB=new THREE.Color(pal.ground2),cS=new THREE.Color(pal.shore);
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),h=hAt(x,z);pos.setY(i,h);
    if(h<0.55)c.copy(cS);else c.copy(cA).lerp(cB,Math.max(0,Math.min(1,.5+noise(x*1.7,z*1.7)*.5)));
    col.push(c.r,c.g,c.b);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();
  terrain=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,flatShading:true}));scene.add(terrain);
  const water=new THREE.Mesh(new THREE.PlaneGeometry(900,900),new THREE.MeshStandardMaterial({color:cfg.time==='night'?0x1d3550:0x3f8f9a,roughness:.35,metalness:.1,transparent:true,opacity:.92}));
  water.rotation.x=-Math.PI/2;water.position.y=0.05;scene.add(water);
  /* landmarks */
  const rnd=rng(eraIdx(e.id)*97+13);
  for(const l of cfg.land)BUILD[l[0]]&&BUILD[l[0]](l,pal,rnd,cfg);
  /* dock */
  buildDock();
  /* pois */
  for(const [sid,x,z,label] of cfg.poi){const s=e.stories.find(t=>t.id===sid);if(s)addMarker({kind:'story',story:s,x,z,label});}
  addMarker({kind:'dock',x:DOCK.x,z:DOCK.z-1,label:'The dock · guardian'});
  /* player */
  player=new THREE.Group();
  const core=new THREE.Mesh(new THREE.SphereGeometry(.45,16,12),new THREE.MeshBasicMaterial({color:0xffe3a0}));
  const shell=new THREE.Mesh(new THREE.SphereGeometry(.85,16,12),glow(0xffc35a,.22));
  const cap=new THREE.Mesh(new THREE.ConeGeometry(.5,.5,6),M(0x5a3d1e));cap.position.y=.95;
  player.add(core,shell,cap);
  lanternLight=new THREE.PointLight(0xffc870,cfg.time==='day'?.25:1.4,22);player.add(lanternLight);
  player.position.set(DOCK.x,0,DOCK.z-10);scene.add(player);
  arrow=new THREE.Mesh(new THREE.ConeGeometry(.4,1.3,10),new THREE.MeshBasicMaterial({color:0xf2b437}));arrow.rotation.x=Math.PI/2;
  const arrowG=new THREE.Group();arrowG.add(arrow);scene.add(arrowG);arrow=arrowG;
  yaw=0;moveTo=null;autoShown=new Set();near=null;
}
function addMarker(m){
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(.7,.7,40,14,1,true),glow(0xffc04a,.22));
  const gem=new THREE.Mesh(new THREE.OctahedronGeometry(.9),new THREE.MeshBasicMaterial({color:0xffc04a}));
  const y=hAt(m.x,m.z);beam.position.set(m.x,y+20,m.z);gem.position.set(m.x,y+3.5,m.z);
  scene.add(beam,gem);
  const lab=document.createElement('div');lab.className='label3d'+(m.kind==='dock'?' dock':'');lab.textContent=m.label;labelsBox.appendChild(lab);
  Object.assign(m,{beam,gem,lab,y});markers.push(m);setMarkerState(m);
}
function setMarkerState(m){
  let done=m.kind==='story'?!!st.read[m.story.id]:eraDone(curEra);
  const ready=m.kind==='dock'&&tasksOf(curEra)[0].ok&&tasksOf(curEra)[1].ok;
  const color=m.kind==='dock'?(done?0x7cc5b1:ready?0xffc04a:0x9fb0c8):(done?0x7cc5b1:0xffc04a);
  m.beam.material.color.setHex(color);m.gem.material.color.setHex(color);m.beam.material.opacity=m.kind==='dock'&&!ready&&!done?.06:done?.1:.24;
  m.lab.classList.toggle('done',done);m.done=done;
}
function refreshMarkers(){markers.forEach(setMarkerState);renderQuest();renderTop();}
function nextTarget(){if(!markers.length)return null;const s=markers.find(m=>m.kind==='story'&&!st.read[m.story.id]);return s||markers.find(m=>m.kind==='dock');}

const BUILD={
  mtn(l,pal,rnd){const[,x,z,r,h,tone]=l;const g=new THREE.ConeGeometry(r,h,8,4);const p=g.attributes.position;
    for(let i=0;i<p.count;i++){const y=p.getY(i);if(y<h/2-.01){p.setX(i,p.getX(i)*(0.85+rnd()*.3));p.setZ(i,p.getZ(i)*(0.85+rnd()*.3));p.setY(i,y+(rnd()-.5)*h*.08);}}
    g.computeVertexNormals();const m=new THREE.Mesh(g,M(tone==='red'?pal.red:pal.rock));add(m,x,z,h/2-1.2);colliders.push({x,z,r:r*.82});return m;},
  cave(l,pal,rnd){const m=BUILD.mtn(l,pal,rnd),[,x,z,r,h]=l;const ang=Math.atan2(-x,-z);const d=r*.62,y=h*.28;
    const hole=new THREE.Mesh(new THREE.CircleGeometry(1.9,18,0,Math.PI),new THREE.MeshBasicMaterial({color:0x140d08,side:THREE.DoubleSide}));
    hole.position.set(x+Math.sin(ang)*d,m.position.y-h/2+y,z+Math.cos(ang)*d);hole.lookAt(x+Math.sin(ang)*(d+5),hole.position.y+1.5,z+Math.cos(ang)*(d+5));scene.add(hole);
    const lip=new THREE.Mesh(new THREE.TorusGeometry(1.95,.25,6,14,Math.PI),M(0x6e5438));lip.position.copy(hole.position);lip.quaternion.copy(hole.quaternion);scene.add(lip);},
  kaaba(l){const[,x,z]=l;const y=hAt(x,z);
    const mat=new THREE.Mesh(new THREE.CircleGeometry(8,36),M(0xece6da,{flatShading:false}));mat.rotation.x=-Math.PI/2;mat.position.set(x,y+.06,z);scene.add(mat);
    const k=new THREE.Mesh(new THREE.BoxGeometry(3.3,3.9,3.3),M(0x141414));k.position.set(x,y+1.95,z);scene.add(k);
    const band=new THREE.Mesh(new THREE.BoxGeometry(3.36,.32,3.36),new THREE.MeshStandardMaterial({color:0xc9a03e,metalness:.6,roughness:.4,emissive:0x3a2a08}));band.position.set(x,y+2.9,z);scene.add(band);
    colliders.push({x,z,r:2.7});},
  houses(l,pal,rnd){const[,x,z,n]=l;const cols=[0xd8c3a0,0xcbb08a,0xe2d2b4,0xbfa27a];
    for(let i=0;i<n;i++){const a=rnd()*Math.PI*2,d=2+rnd()*n*.8,hx=x+Math.cos(a)*d,hz=z+Math.sin(a)*d,w=2+rnd()*1.6,hh=2+rnd()*1.4,dd=2+rnd()*1.6;
      if(colliders.some(c=>Math.hypot(c.x-hx,c.z-hz)<c.r+1.4))continue;
      const b=new THREE.Mesh(new THREE.BoxGeometry(w,hh,dd),M(cols[i%4]));b.rotation.y=rnd()*.6;add(b,hx,hz,hh/2-.2);
      const door=new THREE.Mesh(new THREE.PlaneGeometry(.7,1.2),new THREE.MeshBasicMaterial({color:0x3b2a1a}));door.position.set(0,-hh/2+.8,dd/2+.01);b.add(door);
      colliders.push({x:hx,z:hz,r:Math.max(w,dd)*.62});}},
  palms(l,pal,rnd){const[,x,z,n]=l;for(let i=0;i<n;i++){const a=rnd()*Math.PI*2,d=rnd()*n*.9,px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;palm(px,pz,rnd);}},
  garden(l,pal,rnd){const[,x,z]=l;for(let i=0;i<14;i++){const a=rnd()*Math.PI*2,d=rnd()*9;tree(x+Math.cos(a)*d,z+Math.sin(a)*d,rnd);}
    for(const [dx,dz,w,dd] of [[0,-10,20,.6],[-10,0,.6,20],[10,0,.6,20]]){const wall=new THREE.Mesh(new THREE.BoxGeometry(w,1.3,dd),M(0xb89c74));add(wall,x+dx,z+dz,.5);}},
  acacia(l,pal,rnd){const[,x,z]=l;const t=new THREE.Mesh(new THREE.CylinderGeometry(.25,.4,4.2,6),M(0x6b4a2b));add(t,x,z,2);
    const c=new THREE.Mesh(new THREE.CylinderGeometry(3.6,2.6,.9,9),M(0x6e8b45));add(c,x,z,4.4);colliders.push({x,z,r:.8});},
  tents(l,pal,rnd){const[,x,z,n]=l;const cols=[0xe9dcc0,0xb9573b,0x7d6a52,0xd6c19a];
    for(let i=0;i<n;i++){const a=rnd()*Math.PI*2,d=2+rnd()*n,tx=x+Math.cos(a)*d,tz=z+Math.sin(a)*d;const t=new THREE.Mesh(new THREE.ConeGeometry(1.7,2.2,4),M(cols[i%4]));t.rotation.y=rnd();add(t,tx,tz,1);colliders.push({x:tx,z:tz,r:1.3});}},
  well(l){const[,x,z]=l;const w=new THREE.Mesh(new THREE.CylinderGeometry(1.1,1.2,1,14),M(0x9b8b74));add(w,x,z,.4);
    const top=new THREE.Mesh(new THREE.CircleGeometry(.85,14),new THREE.MeshBasicMaterial({color:0x14212a}));top.rotation.x=-Math.PI/2;add(top,x,z,.92);colliders.push({x,z,r:1.3});},
  ship(l){const[,x,z,rot]=l;const s=new THREE.Group();
    const hull=new THREE.Mesh(new THREE.BoxGeometry(9,1.6,2.8),M(0x6a4526));const mast=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,7,6),M(0x5a3b20));mast.position.y=4;
    const sail=new THREE.Mesh(new THREE.PlaneGeometry(4,4.6),M(0xf1e8d2,{side:THREE.DoubleSide}));sail.position.set(0,4.5,0);sail.rotation.y=Math.PI/2;
    s.add(hull,mast,sail);s.position.set(x,.6,z);s.rotation.y=rot;scene.add(s);},
  sanct(l){const[,x,z]=l;const b=new THREE.Mesh(new THREE.BoxGeometry(11,4.4,6.5),M(0xd8cfbe));add(b,x,z,2);
    const door=new THREE.Mesh(new THREE.PlaneGeometry(1.6,2.6),new THREE.MeshBasicMaterial({color:0x2a2014}));door.position.set(0,-.9,3.26);b.add(door);
    const beam=new THREE.Mesh(new THREE.CylinderGeometry(1.4,2.2,160,18,1,true),glow(0xfff1c0,.28));add(beam,x,z,80);colliders.push({x,z,r:5.2});},
  mosque(l){const[,x,z]=l;const wallM=M(0xcdb48c);
    for(const [dx,dz,w,d] of [[0,-6,16,.5],[0,6,16,.5],[-8,0,.5,12],[8,0,.5,12]]){if(dz===6){for(const s of[-1,1]){const p=new THREE.Mesh(new THREE.BoxGeometry(6,1.8,.5),wallM);add(p,x+s*5,z+dz,.7);}continue;}
      const wl=new THREE.Mesh(new THREE.BoxGeometry(w,1.8,d),wallM);add(wl,x+dx,z+dz,.7);}
    for(let i=-3;i<=3;i++)for(let j=0;j<2;j++){const p=new THREE.Mesh(new THREE.CylinderGeometry(.22,.26,3,6),M(0x7a5a36));add(p,x+i*2,z-4.6+j*2,1.4);}
    const roof=new THREE.Mesh(new THREE.BoxGeometry(15,.25,4),M(0x8a7a4a));add(roof,x,z-3.6,3);},
  trench(l){const[,x1,z1,x2,z2]=l;const len=Math.hypot(x2-x1,z2-z1),cx=(x1+x2)/2,cz=(z1+z2)/2,ang=Math.atan2(x2-x1,z2-z1);
    const t=new THREE.Mesh(new THREE.BoxGeometry(2.2,.4,len),new THREE.MeshBasicMaterial({color:0x2c1f14}));t.rotation.y=ang;add(t,cx,cz,.05);
    const mound=new THREE.Mesh(new THREE.BoxGeometry(1.4,.8,len),M(0x9c7a4e));mound.rotation.y=ang;mound.position.set(cx+Math.cos(ang)*2.2,hAt(cx,cz)+.3,cz-Math.sin(ang)*2.2);scene.add(mound);},
  rocks(l,pal,rnd){const[,x,z,n]=l;for(let i=0;i<n;i++){const a=rnd()*Math.PI*2,d=rnd()*n*.8,rx=x+Math.cos(a)*d,rz=z+Math.sin(a)*d,s=.6+rnd()*1.3;
    const r=new THREE.Mesh(new THREE.DodecahedronGeometry(s,0),M(pal.rock));r.rotation.set(rnd(),rnd(),rnd());add(r,rx,rz,s*.4);colliders.push({x:rx,z:rz,r:s*.9});}},
  graves(l,pal,rnd){const[,x,z,n]=l;for(let i=0;i<n;i++){const g=new THREE.Mesh(new THREE.BoxGeometry(.5,.7,.2),M(0x8d8578));add(g,x+(i%3)*1.6-1.6,z+Math.floor(i/3)*1.8-1.8,.3);}},
  pebbles(l,pal,rnd){const[,x,z,n]=l;const geo=new THREE.SphereGeometry(.14,5,4),m=M(0x3a2a20);for(let i=0;i<n;i++){const a=rnd()*Math.PI*2,d=3+rnd()*7;add(new THREE.Mesh(geo,m),x+Math.cos(a)*d,z+Math.sin(a)*d,.05);}},
  pedestal(l){const[,x,z]=l;const b=new THREE.Mesh(new THREE.CylinderGeometry(.8,1,1.3,10),M(0xd8cfbe));add(b,x,z,.6);
    const sc=new THREE.Mesh(new THREE.CylinderGeometry(.25,.25,1.6,10),new THREE.MeshStandardMaterial({color:0xf3e6c4,emissive:0x5a4520}));sc.rotation.z=Math.PI/2;add(sc,x,z,1.5);colliders.push({x,z,r:1.1});},
  lamp(l){const[,x,z]=l;const s=new THREE.Mesh(new THREE.SphereGeometry(.3,10,8),new THREE.MeshBasicMaterial({color:0xffc870}));add(s,x,z,1.8);
    const p=new THREE.PointLight(0xffb050,1.4,14);add(p,x,z,2.2);},
  pool(l){const[,x,z,r]=l;const p=new THREE.Mesh(new THREE.CircleGeometry(r,24),new THREE.MeshBasicMaterial({color:0x7fe3e0}));p.rotation.x=-Math.PI/2;add(p,x,z,.08);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(r+.2,.25,6,24),M(0xb7a58a));ring.rotation.x=Math.PI/2;add(ring,x,z,.1);},
  pillar(l){const[,x,z]=l;const p=new THREE.Mesh(new THREE.BoxGeometry(.8,5,.8),M(0xf4f1ea));add(p,x,z,2.4);colliders.push({x,z,r:.8});},
  hill(){},
  stars(){const n=700,a=new Float32Array(n*3);const r=rng(3);for(let i=0;i<n;i++){const th=r()*Math.PI*2,ph=r()*Math.PI*.45;a[i*3]=Math.cos(th)*Math.sin(ph)*320;a[i*3+1]=Math.cos(ph)*320*.8+20;a[i*3+2]=Math.sin(th)*Math.sin(ph)*320;}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(a,3));scene.add(new THREE.Points(g,new THREE.PointsMaterial({color:0xffffff,size:1.4,sizeAttenuation:false,fog:false})));},
  moonsplit(){for(const s of[-1,1]){const h=new THREE.Mesh(new THREE.SphereGeometry(12,24,16,s<0?Math.PI:0,Math.PI),new THREE.MeshBasicMaterial({color:0xf6f0dc,fog:false}));h.position.set(-60+s*9,110,-260);scene.add(h);}},
  crescent(){const c=new THREE.Mesh(new THREE.TorusGeometry(10,2.2,8,30,Math.PI*1.25),new THREE.MeshBasicMaterial({color:0xfff4d0,fog:false}));c.position.set(70,120,-260);c.rotation.z=-.6;scene.add(c);}
};
function palm(x,z,rnd){const h=4+rnd()*2.4,lean=(rnd()-.5)*.3;const g=new THREE.Group();
  const tr=new THREE.Mesh(new THREE.CylinderGeometry(.16,.28,h,6),M(0x7a5a36));tr.position.y=h/2;g.add(tr);
  for(let k=0;k<7;k++){const f=new THREE.Mesh(new THREE.ConeGeometry(.35,3.2,4),M(0x4f7a3a));f.position.y=h;f.rotation.set(Math.PI/2-.5,0,0);const holder=new THREE.Group();holder.position.y=0;holder.rotation.y=k/7*Math.PI*2;f.position.z=1.3;holder.add(f);holder.position.y=0;g.add(holder);}
  g.rotation.z=lean;add(g,x,z,-.1);colliders.push({x,z,r:.5});}
function tree(x,z,rnd){const t=new THREE.Mesh(new THREE.CylinderGeometry(.18,.26,2,6),M(0x6b4a2b));add(t,x,z,1);
  const c=new THREE.Mesh(new THREE.IcosahedronGeometry(1.3+rnd()*.7,0),M(0x5f8a3e));add(c,x,z,2.6);colliders.push({x,z,r:.6});}
function buildDock(){
  const{x,z}=DOCK;
  const pier=new THREE.Mesh(new THREE.BoxGeometry(3,.35,14),M(0x7a5634));pier.position.set(x,.9,z+7);scene.add(pier);
  for(let i=0;i<4;i++)for(const s of[-1,1]){const p=new THREE.Mesh(new THREE.CylinderGeometry(.15,.15,2.4,6),M(0x5a3d22));p.position.set(x+s*1.4,.1,z+2+i*3.6);scene.add(p);}
  const boat=new THREE.Group();const hull=new THREE.Mesh(new THREE.BoxGeometry(2.6,1,6),M(0x8a5a30));const mast=new THREE.Mesh(new THREE.CylinderGeometry(.1,.1,5,6),M(0x5a3b20));mast.position.y=2.6;
  const sail=new THREE.Mesh(new THREE.PlaneGeometry(3,3.4),M(0xf1e8d2,{side:THREE.DoubleSide}));sail.position.y=3;boat.add(hull,mast,sail);boat.position.set(x+3.6,.5,z+11);scene.add(boat);
  const tab=new THREE.Mesh(new THREE.BoxGeometry(1.8,2.8,.5),M(0x8f8676));tab.position.set(x,hAt(x,z-1)+1.3,z-1);scene.add(tab);
  const ins=new THREE.Mesh(new THREE.PlaneGeometry(1.3,2),new THREE.MeshBasicMaterial({color:0xffd27a,transparent:true,opacity:.65}));ins.position.set(0,0,.26);tab.add(ins);
  colliders.push({x,z:z-1,r:1.2});
}

/* input */
let drag=null;
function wireInput(cv){
  cv.addEventListener('pointerdown',ev=>{drag={x:ev.clientX,y:ev.clientY,moved:false,id:ev.pointerId};cv.setPointerCapture(ev.pointerId);});
  cv.addEventListener('pointermove',ev=>{if(!drag||drag.id!==ev.pointerId)return;const dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)>6)drag.moved=true;
    if(drag.moved){yaw-=dx*.006;pitch=Math.max(.2,Math.min(1.25,pitch+dy*.004));drag.x=ev.clientX;drag.y=ev.clientY;}});
  cv.addEventListener('pointerup',ev=>{if(drag&&!drag.moved&&!sheetOpen)tapAt(ev.clientX,ev.clientY);drag=null;});
  cv.addEventListener('wheel',ev=>{ev.preventDefault();dist=Math.max(8,Math.min(34,dist+ev.deltaY*.02));},{passive:false});
  window.addEventListener('keydown',ev=>{if(!running||sheetOpen)return;const k=ev.key.toLowerCase();
    if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){keys[k]=true;moveTo=null;ev.preventDefault();}
    if((k==='e'||k==='enter'||k===' ')&&near){ev.preventDefault();openNear();}});
  window.addEventListener('keyup',ev=>{keys[ev.key.toLowerCase()]=false;});
}
const ray=()=>new THREE.Raycaster();
function tapAt(cx,cy){
  const r=R3.domElement.getBoundingClientRect(),v=new THREE.Vector2((cx-r.left)/r.width*2-1,-(cy-r.top)/r.height*2+1),rc=ray();rc.setFromCamera(v,cam);
  const hitM=rc.intersectObjects(markers.map(m=>m.gem));if(hitM.length){const m=markers.find(k=>k.gem===hitM[0].object);moveTo={x:m.x,z:m.z+2.5};return;}
  const hit=rc.intersectObject(terrain);if(hit.length){const p=hit[0].point;if(p.y>0.2)moveTo={x:p.x,z:p.z};}
}
function openNear(){if(!near)return;if(near.kind==='dock')dockSheet(curEra);else storySheet(curEra,near.story,near.label);}

/* loop */
function tick(){
  if(!running)return;requestAnimationFrame(tick);
  const dt=Math.min(.05,clock.getDelta()),t=clock.elapsedTime;
  /* movement */
  let mx=0,mz=0;
  if(!sheetOpen){
    const f=(keys.w||keys.arrowup?1:0)-(keys.s||keys.arrowdown?1:0),s=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0);
    if(f||s){const sy=Math.sin(yaw),cy=Math.cos(yaw);mx=-sy*f+cy*s;mz=-cy*f-sy*s;}
    else if(moveTo){const dx=moveTo.x-player.position.x,dz=moveTo.z-player.position.z,d=Math.hypot(dx,dz);if(d<.4)moveTo=null;else{mx=dx/d;mz=dz/d;}}
  }
  if(mx||mz){
    const l=Math.hypot(mx,mz),sp=10*dt;let nx=player.position.x+mx/l*sp,nz=player.position.z+mz/l*sp;
    for(const c of colliders){const dx=nx-c.x,dz=nz-c.z,d=Math.hypot(dx,dz),r=c.r+.6;if(d<r&&d>0){nx=c.x+dx/d*r;nz=c.z+dz/d*r;}}
    const onPier=Math.abs(nx-DOCK.x)<1.4&&nz>DOCK.z&&nz<DOCK.z+14;
    if(hAt(nx,nz)>0.35||onPier){player.position.x=nx;player.position.z=nz;}else moveTo=null;
  }
  const px=player.position.x,pz=player.position.z,onPier=Math.abs(px-DOCK.x)<1.4&&pz>DOCK.z+1;
  const gy=onPier?Math.max(1.05,hAt(px,pz)):hAt(px,pz);
  player.position.y=gy+1.3+Math.sin(t*2.6)*.12;
  /* camera */
  const cd=dist*Math.cos(pitch),ch=dist*Math.sin(pitch);
  const tx=px+Math.sin(yaw)*cd,tz=pz+Math.cos(yaw)*cd;let ty=player.position.y+ch;ty=Math.max(ty,hAt(tx,tz)+1.5);
  cam.position.x+=(tx-cam.position.x)*.12;cam.position.y+=(ty-cam.position.y)*.12;cam.position.z+=(tz-cam.position.z)*.12;
  cam.lookAt(px,player.position.y+.8,pz);
  /* markers + labels */
  near=null;let nd=1e9;
  const w=innerWidth,h=innerHeight,v=new THREE.Vector3();
  for(const m of markers){
    m.gem.rotation.y=t*1.4;m.gem.position.y=m.y+3.5+Math.sin(t*2+m.x)*.35;
    const d=Math.hypot(m.x-px,m.z-pz);if(d<5.2&&d<nd){nd=d;near=m;}
    v.set(m.x,m.y+5.2,m.z).project(cam);
    const vis=v.z<1&&d<95;m.lab.style.display=vis?'':'none';
    if(vis)m.lab.style.transform=`translate(${(v.x*.5+.5)*w}px,${(-v.y*.5+.5)*h}px) translate(-50%,-100%)`;
  }
  /* arrow toward next target */
  const nt=nextTarget();
  if(nt&&!(near===nt)){const ang=Math.atan2(nt.x-px,nt.z-pz);arrow.visible=true;arrow.position.set(px+Math.sin(ang)*2.1,player.position.y-.2,pz+Math.cos(ang)*2.1);arrow.rotation.y=ang;}
  else arrow.visible=false;
  /* prompt */
  const pr=$('#prompt');
  if(near&&!sheetOpen){pr.hidden=false;pr.textContent=near.kind==='dock'?'Read the guardian\'s tablet':`${near.done?'Revisit':'Discover'}: ${near.label}`;
    if(!near.done&&near.kind==='story'&&!autoShown.has(near)){autoShown.add(near);openNear();}}
  else pr.hidden=true;
  R3.render(scene,cam);
}
$('#prompt').onclick=openNear;

function renderQuest(){
  if(!curEra)return;const e=curEra,t=tasksOf(e),q=$('#quest');const min=q.classList.contains('min');
  q.innerHTML=`<button type="button" class="toggle" id="qt">${min?'Show':'Hide'}</button><div class="yr">Island ${eraIdx(e.id)} · ${e.years}</div><h3>${e.name}</h3>
    <ul>${t.map(x=>`<li class="${x.ok?'ok':''}"><span>${x.ok?'✓':'○'}</span><span>${x.txt} <span class="c">${x.c}</span></span></li>`).join('')}</ul>`;
  $('#qt').onclick=()=>{q.classList.toggle('min');renderQuest();};
}
function enterIsland(e){
  curEra=e;$('#map').hidden=true;$('#world').hidden=false;$('#quest').hidden=false;$('#help').hidden=false;$('#btn-map').hidden=false;
  if(innerWidth<640)$('#quest').classList.add('min');
  renderQuest();
  if(!initGL()){
    $('#world').innerHTML=`<div class="nogl"><div class="locked-msg" style="background:var(--surface);max-width:480px"><h2>${e.name}</h2><p class="note">3D could not start on this device, so here are the island's places.</p>
      <div class="refs" style="margin-top:10px">${e.stories.map(s=>`<button type="button" class="ref" data-s="${s.id}">${esc(s.title)}</button>`).join('')}<button type="button" class="ref" data-dock="1">The dock · guardian</button></div></div></div>`;
    $('#world').querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>storySheet(e,e.stories.find(s=>s.id===b.dataset.s),'Place'));
    $('#world [data-dock]').onclick=()=>dockSheet(e);$('#help').hidden=true;return;
  }
  buildIsland(e);resize();
  cam.position.set(player.position.x,30,player.position.z+30);
  if(!running){running=true;clock.getDelta();tick();}
  setTimeout(()=>toast(`Welcome to ${e.name}. Follow the golden arrow.`),300);
}
function leaveIsland(){running=false;curEra=null;$('#world').hidden=true;$('#quest').hidden=true;$('#help').hidden=true;$('#prompt').hidden=true;$('#btn-map').hidden=true;}

/* ================= routing ================= */
let baseHash='map',navDepth=0;
function go(h){navDepth++;if(location.hash==='#'+h)route();else location.hash=h;}
function route(){
  const h=location.hash.slice(1)||'map';renderTop();let m;
  if((m=h.match(/^surah-(\d+)(?:-(\d+))?$/))&&+m[1]>=1&&+m[1]<=114){ensureBase();surahRoute(+m[1],m[2]?+m[2]:null);return;}
  if(h==='library'){ensureBase();libraryRoute();return;}
  if(sheetOpen){$('#sheet').hidden=true;$('#scrim').hidden=true;sheetOpen=false;sheetKind=null;}
  if((m=h.match(/^island-([a-z]+)$/))){const i=eraIdx(m[1]);if(i>=0&&unlocked(i)){if(!curEra||curEra.id!==m[1]){baseHash=h;enterIsland(ERAS[i]);}else{baseHash=h;renderQuest();refreshMarkers();}return;}}
  baseHash='map';leaveIsland();$('#map').hidden=false;renderMap();
}
function ensureBase(){if(!curEra&&$('#map').hidden){$('#map').hidden=false;renderMap();}}
window.addEventListener('hashchange',route);
$('#home').onclick=()=>go('map');$('#btn-map').onclick=()=>go('map');$('#btn-lib').onclick=()=>go('library');
$('#lang').onclick=()=>{st.lang=st.lang==='en'?'bn':'en';save();toast(st.lang==='bn'?'Translation: বাংলা (Muhiuddin Khan)':'Translation: English (Saheeh International)');route();};
route();
ensureData().catch(()=>{});
