// Nukis Wortwelt – automatische Gesamtprüfung auf vielen Geräten
// Aufruf:  node werkzeug/pruefung/pruefung.js <Ausgabe-Ordner> [schnell]
//   startet selbst einen kleinen Webserver auf dem Repo und prüft mit Playwright (Chromium).
//   Ergebnis: <Ausgabe>/bericht.json, <Ausgabe>/bericht.md und Bildschirmfotos in <Ausgabe>/bilder/
// Nichts davon gehört ins Repo – Ausgabe immer in einen Ordner außerhalb (z. B. Scratchpad).
const {chromium,devices}=require('playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'..','..');
const OUT=path.resolve(process.argv[2]||'pruefung-ausgabe');const SCHNELL=process.argv[3]==='schnell';
fs.mkdirSync(path.join(OUT,'bilder'),{recursive:true});

// ---------- kleiner Webserver mit Range (für Videos) ----------
const MIME={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.mp3':'audio/mpeg','.mp4':'video/mp4','.woff2':'font/woff2','.glb':'model/gltf-binary','.webmanifest':'application/manifest+json'};
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';const f=path.join(ROOT,p);
  if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
  const size=fs.statSync(f).size,type=MIME[path.extname(f)]||'application/octet-stream',rg=q.headers.range;
  if(rg){const m=/bytes=(\d*)-(\d*)/.exec(rg);const a=+m[1]||0,b=m[2]?Math.min(+m[2],size-1):size-1;r.writeHead(206,{'Content-Type':type,'Content-Range':`bytes ${a}-${b}/${size}`,'Accept-Ranges':'bytes','Content-Length':b-a+1});fs.createReadStream(f,{start:a,end:b}).pipe(r)}
  else{r.writeHead(200,{'Content-Type':type,'Content-Length':size,'Accept-Ranges':'bytes'});fs.createReadStream(f).pipe(r)}});

// ---------- Geräte ----------
const GERAETE=[
 {name:'iPhone 15 (Safari, hochkant)',dev:'iPhone 15',voll:true},
 {name:'iPhone 15 (Safari, quer)',dev:'iPhone 15 landscape',voll:true},
 {name:'iPhone SE (klein)',dev:'iPhone SE'},
 {name:'Android Pixel 7 (hochkant)',dev:'Pixel 7',voll:true},
 {name:'Android Pixel 7 (quer)',dev:'Pixel 7 landscape'},
 {name:'Android Galaxy S9+ (schmal)',dev:'Galaxy S9+'},
 {name:'iPad (hochkant)',dev:'iPad (gen 7)'},
 {name:'iPad (quer)',dev:'iPad (gen 7) landscape',voll:true},
 {name:'Laptop 1440×900',ctx:{viewport:{width:1440,height:900}},voll:true},
 {name:'PC 1920×1080',ctx:{viewport:{width:1920,height:1080}}},
];
const kurz=s=>s.replace(/[^A-Za-z0-9]+/g,'_').replace(/_+$/,'');
const funde=[];let bildNr=0;
const fund=(geraet,bereich,schwere,text)=>{funde.push({geraet,bereich,schwere,text});console.log(`[${schwere}] ${geraet} · ${bereich}: ${text}`)};

async function pruefeGeraet(browser,G,url){
 const ctx=await browser.newContext({...(G.dev?devices[G.dev]:G.ctx),deviceScaleFactor:1,acceptDownloads:true});
 const p=await ctx.newPage();const errs=[];
 p.on('pageerror',e=>errs.push(e.message));
 p.on('response',r=>{if(r.status()>=400)errs.push('Datei fehlt ('+r.status()+'): '+r.url().replace(url,''))});
 p.on('dialog',d=>d.dismiss().catch(()=>{}));
 const tag=kurz(G.name);const foto=async l=>{bildNr++;const f=`bilder/${tag}__${String(bildNr).padStart(3,'0')}_${kurz(l)}.png`;await p.screenshot({path:path.join(OUT,f)}).catch(()=>{});return f};
 const mobil=!!G.dev&&!/iPad/.test(G.dev);
 const errAb=()=>{const n=errs.length;return ()=>errs.slice(n)};

 // A) Start + Startbild
 let ea=errAb();
 await p.goto(url+'index.html');await p.waitForTimeout(700);await foto('Startbild');
 const start=await p.evaluate(()=>{const sp=document.getElementById('splash');if(!sp)return {kein:true};
  const an=document.getAnimations().filter(a=>a.effect&&a.effect.target&&sp.contains(a.effect.target));an.forEach(a=>a.pause());
  let ueber=0;const fl=[...sp.querySelectorAll('.sfly')];
  for(let t=0;t<9000;t+=150){an.forEach(a=>{a.currentTime=(a.animationName&&/^spl/.test(a.animationName))?5000:t});
   const cb=[...sp.querySelectorAll('svg.splnuki,b,span,strong,i')].map(e=>e.getBoundingClientRect());
   fl.forEach(f=>{const q=f.getBoundingClientRect();for(const c of cb)if(q.right-6>c.left&&q.left+6<c.right&&q.bottom-6>c.top&&q.top+6<c.bottom){ueber++;break}})}
  an.forEach(a=>a.play());
  return {ueber,edge:!!document.getElementById('edgeTop')&&!!document.getElementById('edgeBot'),breit:document.documentElement.scrollWidth>innerWidth+2}});
 if(start.kein)fund(G.name,'Startbild','Fehler','Startbild fehlt');
 if(start.ueber)fund(G.name,'Startbild','Schönheitsfehler',`Schmetterlinge fliegen durch Nuki oder die Schrift (${start.ueber}×)`);
 if(start.breit)fund(G.name,'Startbild','Fehler','Seite ist breiter als der Bildschirm (waagrecht verschiebbar)');
 await p.waitForTimeout(6500);await p.evaluate(()=>{window.say=()=>Promise.resolve()});

 // B) Karte
 await foto('Karte');
 const karte=await p.evaluate(()=>{const nav=document.querySelector('#path .pnav,#path nav');const sc=document.getElementById('pScroll');const lim=Math.min(nav?nav.getBoundingClientRect().top:innerHeight,sc?sc.getBoundingClientRect().bottom:innerHeight);
  const out=[];document.querySelectorAll('#path .kreg').forEach(b=>{const r=b.getBoundingClientRect();const n=(b.getAttribute('aria-label')||'').split(':')[0];
   if(r.bottom>lim+3)out.push(n+' liegt unter der Leiste unten');if(r.left<-4||r.right>innerWidth+4)out.push(n+' ragt seitlich aus dem Bild');
   const hd=document.querySelector('#path .phead,#path header');if(hd&&r.top<hd.getBoundingClientRect().bottom-4&&!/Park/.test(n))out.push(n+' liegt unter der Überschrift')});
  if(document.documentElement.scrollWidth>innerWidth+2)out.push('Karte ist breiter als der Bildschirm');return out});
 karte.forEach(t=>fund(G.name,'Karte','Fehler',t));

 // C) Gebiete
 for(const a of ['Laut-Wiese','Silben-Wald','Profi-Insel']){try{await p.click(`#path button[aria-label^="${a}"]`,{timeout:3000,force:true});await p.waitForTimeout(1500);await foto('Gebiet '+a);
   const g=await p.evaluate(()=>({n:[...document.querySelectorAll('#path .stop,#path [data-g]')].filter(e=>e.offsetParent).length,breit:document.documentElement.scrollWidth>innerWidth+2}));
   if(!g.n)fund(G.name,'Gebiet '+a,'Fehler','keine Stationen sichtbar');if(g.breit)fund(G.name,'Gebiet '+a,'Fehler','Seite waagrecht zu breit');
   await p.click('#pBack',{timeout:3000});await p.waitForTimeout(1000)}catch(e){fund(G.name,'Gebiet '+a,'Fehler','lässt sich nicht öffnen/schließen: '+e.message.split('\n')[0])}}

 // D) Lernspiele
 const ids=await p.evaluate(()=>GAMES.map(g=>g.id));
 const namen=await p.evaluate(()=>Object.fromEntries(GAMES.map(g=>[g.id,g.name])));
 for(const id of ids){const ge=errAb();const NAME=namen[id]||id;
  await p.evaluate(id=>{hush();document.querySelectorAll('.overlay').forEach(o=>o.hidden=true);const v=document.getElementById('vgame');v&&v.remove();window.__fin=0;if(!window.__finW){const of=finish;window.finish=function(){__fin++;return of.apply(this,arguments)};window.__finW=1}show('game');startGame(id)},id);
  await p.waitForTimeout(1300);
  const lay=await p.evaluate(()=>{const st=document.getElementById('stage');const z=Math.min(+(getComputedStyle(st).zoom||1),...[...st.children].map(c=>+(getComputedStyle(c).zoom||1)));const o=[];
   if(document.documentElement.scrollWidth>innerWidth+2)o.push('Seite waagrecht zu breit');
   [...document.querySelectorAll('#game button')].filter(e=>e.offsetParent).forEach(e=>{const r=e.getBoundingClientRect();if(r.width<4)return;if(r.right>innerWidth+2||r.left<-2||r.bottom>innerHeight+2||r.top<-2)o.push('Knopf „'+((e.getAttribute('aria-label')||e.textContent||e.id).trim().slice(0,20))+'“ ragt aus dem Bildschirm')});
   /* Bilder mittig und ganz in ihrem Rahmen? (gemessen an der echten Zeichnung, nicht nur am Kasten) */
   st.querySelectorAll('.emsvg').forEach(v=>{const k=v.closest('.frame,.card,.kcard,.kpic,.gpic,.qslot,.goods');if(!k||!k.offsetParent||k.closest('.plurow'))return;
    const c=k.getBoundingClientRect(),b=v.getBoundingClientRect();if(c.width<20||b.width<4)return;let l=b.left,r=b.right,t=b.top,u=b.bottom;
    v.querySelectorAll('path,circle,ellipse,rect,polygon,line').forEach(e=>{const q=e.getBoundingClientRect();if(q.width+q.height){l=Math.min(l,q.left);r=Math.max(r,q.right);t=Math.min(t,q.top);u=Math.max(u,q.bottom)}});
    if(l<c.left-1||r>c.right+1||t<c.top-1||u>c.bottom+1)o.push('Bild ragt aus seinem Rahmen');
    if(Math.abs((b.left+b.right)-(c.left+c.right))/2>c.width*.04)o.push('Bild steht nicht mittig im Rahmen')});
   return {z,o:[...new Set(o)]}});
  if(lay.z<0.6)fund(G.name,NAME,'Fehler',`Spiel wird stark verkleinert (${Math.round(lay.z*100)} %) – Knöpfe sehr klein`);
  else if(lay.z<0.75&&mobil)fund(G.name,NAME,'Hinweis',`Spiel wird verkleinert (${Math.round(lay.z*100)} %)`);
  lay.o.forEach(t=>fund(G.name,NAME,'Fehler',t));
  await foto('Spiel '+NAME);
  if(G.voll&&!SCHNELL){
   let fertig=false,still=0,last='';const t0=Date.now();
   for(let k=0;k<220&&Date.now()-t0<75000;k++){
    const s=await p.evaluate(()=>({fin:__fin,vis:!document.getElementById('game').hidden,sig:document.getElementById('stage').innerHTML.length+'|'+document.getElementById('gBubble').textContent+'|'+(G&&G.i)}));
    if(s.fin||!s.vis){fertig=!!s.fin;break}
    still=s.sig===last?still+1:0;last=s.sig;if(still>45)break;
    // Lösungshilfen für Spiele mit fester Reihenfolge
    const geloest=await p.evaluate(id=>{try{
      if(id==='silben'&&G.task&&G.task.n){for(let i=0;i<G.task.n;i++)document.getElementById('drum').click();document.getElementById('btnCheck').click();return true}
      if(id==='merk'&&G.task&&G.task.seq){if(G.busy)return true;const c=document.querySelector(`#stage .card[data-w="${G.task.seq[G.task.step||0]?.w}"]`);if(c){c.click();return true}}
      if(id==='leiter'){const x=document.getElementById('vgX');if(x&&x.offsetParent){x.click();return true}const g=document.querySelector('#stage button.green');if(g&&g.offsetParent){g.click();return true}}
     }catch(e){}return false},id);
    if(!geloest){const ov=await p.evaluate(()=>{const o=[...document.querySelectorAll('.overlay')].find(o=>!o.hidden&&o.offsetParent!==null);const root=o||document.getElementById('stage');
      const c=[...root.querySelectorAll('button,[role=button],.opt,.tile,[data-i],[onclick]')].filter(e=>e.offsetParent&&!e.disabled&&e.getBoundingClientRect().width>8);
      if(!c.length)return null;const r=c[Math.floor(Math.random()*c.length)].getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]});
     if(ov)await p.mouse.click(ov[0],ov[1]).catch(()=>{})}
    await p.waitForTimeout(geloest?700:420)}
   if(!fertig)fund(G.name,NAME,'Prüfen',`Spiel kam beim automatischen Durchspielen nicht ans Ende (hängt es?)`);
  }
  ge().forEach(t=>fund(G.name,NAME,'Fehler','Programmfehler: '+t));
  await p.evaluate(()=>{hush();document.querySelectorAll('.overlay').forEach(o=>o.hidden=true);goHome()});await p.waitForTimeout(400)}

 // E) Fenster passen auf den Bildschirm
 await p.evaluate(()=>{S.stars=40;S.spent=0;save()});
 for(const [ov,auf,zu] of [['arcOv',"openArcade()",'#arcX'],['menuOv',"openMenu()",'#btnCloseMenu'],['gateOv',"document.getElementById('nEltern').click()",'#btnGateX'],['legalOv',"document.getElementById('nEltern').click();document.getElementById('btnLegal').click()",'#btnLegalX'],['treasureOv',"document.getElementById('nSticker').click()",'#btnCloseTreasure']]){
  const r=await p.evaluate(([ov,auf,zu])=>{document.querySelectorAll('.overlay').forEach(o=>o.hidden=true);try{eval(auf)}catch(e){return {err:e.message}}
   const o=document.getElementById(ov);if(!o||o.hidden)return {err:'öffnet nicht'};const pn=o.querySelector('.panel');const rc=pn.getBoundingClientRect();
   const x=o.querySelector(zu.split(',').map(s=>s.replace('#'+ov+' ','')).join(','))||document.querySelector(zu);const xr=x?x.getBoundingClientRect():null;
   return {ueber:Math.round(pn.scrollHeight-pn.clientHeight),zuSicht:!!xr&&xr.bottom<=innerHeight+1&&xr.top>=-1}},[ov,auf,zu]);
  const NAME={arcOv:'Spielplatz-Fenster',menuOv:'Menü',gateOv:'Eltern-Sperre',legalOv:'Impressum',treasureOv:'Schatzkiste'}[ov];
  await foto(NAME);
  if(r.err)fund(G.name,NAME,'Fehler',r.err);
  else{if(!r.zuSicht)fund(G.name,NAME,'Fehler','Schließen-Knopf nur nach Scrollen erreichbar');
   if(r.ueber>40&&ov!=='legalOv'&&ov!=='treasureOv')fund(G.name,NAME,'Hinweis',`Inhalt passt nicht ganz, man muss ${r.ueber} px scrollen`)}}
 await p.evaluate(()=>document.querySelectorAll('.overlay').forEach(o=>o.hidden=true));

 // F) Spielplatz-Spiele und Nukis Park
 for(const a of ['fly','race','sling']){const ge=errAb();try{
   await p.evaluate(()=>{document.querySelectorAll('.overlay').forEach(o=>o.hidden=true);openArcade()});await p.waitForTimeout(400);
   await p.click(`#arcOv [data-a="${a}"]`,{timeout:3000});await p.waitForTimeout(700);await p.click('#flyTap',{timeout:3000});await p.waitForTimeout(400);
   for(let k=0;k<10;k++){await p.mouse.click(p.viewportSize().width/2,p.viewportSize().height/2);await p.waitForTimeout(180)}
   await foto('Spielplatz '+a);await p.click('#flyX',{timeout:3000});await p.waitForTimeout(500);
   const zu=await p.evaluate(()=>!document.getElementById('arcOv').hidden);if(!zu)fund(G.name,'Spielplatz '+a,'Prüfen','nach dem Schließen nicht zurück im Spielplatz-Fenster');
  }catch(e){fund(G.name,'Spielplatz '+a,'Fehler','lässt sich nicht spielen/schließen: '+e.message.split('\n')[0])}
  ge().forEach(t=>fund(G.name,'Spielplatz '+a,'Fehler','Programmfehler: '+t))}
 {const ge=errAb();try{await p.evaluate(()=>{document.querySelectorAll('.overlay').forEach(o=>o.hidden=true);S.unl=99;renderHome();show('home')});await p.waitForTimeout(3500);await foto('Nukis Park');
   await p.evaluate(()=>openMenu());await p.waitForTimeout(400);const b=await p.$('#menuList button');if(b){await b.click();await p.waitForTimeout(700);await p.click('#flyX',{timeout:3000}).catch(()=>{});await p.waitForTimeout(500);
    const st=await p.evaluate(()=>({home:!document.getElementById('home').hidden,ov:[...document.querySelectorAll('.overlay')].filter(o=>!o.hidden).map(o=>o.id)}));
    if(!st.home||st.ov.length)fund(G.name,'Nukis Park','Fehler','nach einem Spiel aus dem Park-Menü ist der Park verdeckt ('+st.ov.join(',')+')')}
   await p.evaluate(()=>{document.querySelectorAll('.overlay').forEach(o=>o.hidden=true);show('path')});
  }catch(e){fund(G.name,'Nukis Park','Fehler',e.message.split('\n')[0])}ge().forEach(t=>fund(G.name,'Nukis Park','Fehler','Programmfehler: '+t))}

 // G) Eltern-Bereich
 {const ge=errAb();try{await p.evaluate(()=>{renderParents();show('parents')});await p.waitForTimeout(400);
   for(const t of ['ov','set','info']){await p.click(`#parents [data-t="${t}"]`);await p.waitForTimeout(300);await foto('Eltern '+t)}
   await p.click('#parents [data-t="ov"]');const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#btnShare')]);
   if(!dl)fund(G.name,'Eltern-Bereich','Fehler','Bericht (PDF) wird nicht erstellt');
   const fb=await p.evaluate(()=>{const b=document.getElementById('btnFeedback');return !!b&&!!b.offsetParent});if(!fb)fund(G.name,'Eltern-Bereich','Fehler','Rückmelde-Knopf fehlt');
   await p.evaluate(()=>show('path'));
  }catch(e){fund(G.name,'Eltern-Bereich','Fehler',e.message.split('\n')[0])}ge().forEach(t=>fund(G.name,'Eltern-Bereich','Fehler','Programmfehler: '+t))}

 const rest=ea().filter(t=>!funde.some(f=>f.text.includes(t)));
 [...new Set(rest)].forEach(t=>fund(G.name,'allgemein','Fehler','Programmfehler: '+t));
 await ctx.close();
}

(async()=>{
 await new Promise(r=>srv.listen(0,r));const url=`http://localhost:${srv.address().port}/`;
 const browser=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required','--mute-audio','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist']});
 // Sprachaufnahmen: jeder feste Satz braucht eine Datei
 {const ctx=await browser.newContext();const p=await ctx.newPage();await p.goto(url+'index.html');await p.waitForTimeout(1500);
  const src=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
  const lits=[...new Set([...src.matchAll(/(?:say|toastNuki)\(\s*['"]([^'"$`]{3,200})['"]\s*[,)]/g)].map(m=>m[1]))];
  const miss=await p.evaluate(l=>l.filter(t=>!hasClip(t)),lits);miss.forEach(t=>fund('alle','Sprachaufnahmen','Fehler',`Nuki sagt „${t}“ ohne eigene Aufnahme (Computerstimme)`));
  const files=await p.evaluate(()=>[...new Set(Object.values(CLIPS))]);files.filter(f=>!fs.existsSync(path.join(ROOT,'n',f))).forEach(f=>fund('alle','Sprachaufnahmen','Fehler','Aufnahme-Datei fehlt: n/'+f));
  await ctx.close()}
 const nur=(process.env.GERAETE||'').split(',').filter(Boolean);
 for(const G of GERAETE){if(nur.length&&!nur.some(n=>G.name.includes(n)))continue;console.log('== '+G.name);
  try{await pruefeGeraet(browser,G,url)}catch(e){fund(G.name,'allgemein','Fehler','Prüfung abgebrochen: '+e.message.split('\n')[0])}}
 await browser.close();srv.close();
 fs.writeFileSync(path.join(OUT,'bericht.json'),JSON.stringify(funde,null,1));
 const reihen={Fehler:0,Prüfen:1,Schönheitsfehler:2,Hinweis:3};
 const md=['# Prüfbericht Nukis Wortwelt',`Stand: ${new Date().toISOString().slice(0,16).replace('T',' ')} UTC`,'',
  funde.length?`${funde.filter(f=>f.schwere==='Fehler').length} Fehler, ${funde.filter(f=>f.schwere!=='Fehler').length} weitere Hinweise.`:'Keine Fehler gefunden.','',
  ...funde.sort((a,b)=>reihen[a.schwere]-reihen[b.schwere]).map(f=>`- **${f.schwere}** – ${f.geraet} – ${f.bereich}: ${f.text}`)].join('\n');
 fs.writeFileSync(path.join(OUT,'bericht.md'),md);console.log('\n'+md);
})();
