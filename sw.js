'use strict';
importScripts('./app/version.js');
const scope=new URL(self.registration.scope);
const prefix='star-notebook-static-'+scope.pathname+'-';
const cacheName=prefix+APP_VERSION;
const url=file=>new URL(file,scope).href;
const shell=url('./');
const entries=new Set(['./','index','index.html','點兩下開始','點兩下開始.html'].map(url));
const assets=new Set(['app/icon.png','app/icon-512.svg','app/install.js','app/style.css','app/offline.webmanifest','app/start.js','app/version.js',
  'app/bay.js','app/study.js','app/refill.js','app/merge.js','app/cloud.js','app/demo.js','app/report.js','app/profiles.js','app/ai-admin.css','app/ai-admin.js','app/units.js','app/chapters.js','app/chapters.css','app/share.js','app/share.css','app/family.js',
  'app/boarding.css','app/first-steps.css','app/prologue/transport.svg',
  'app/duplicates.js','app/scan-solution.js','app/scan.js','app/scan.css',
  'app/correction.js','app/correction.css','app/prologue/beacon.svg',
  'app/expedition.js','app/expedition.css',
  'app/return.js','app/return.css','app/worksheet.js','app/worksheet.css',
  'app/paper.css','app/paper-pdf.js',
  'app/opening.js','app/prologue/opening.mp3','app/prologue/pencil.webp',
  'app/prologue/bay.webp','app/prologue/search.webp','app/prologue/solved.webp','app/prologue/arrival.webp','app/prologue/home.webp',
  'app/prologue/bay-wide.webp','app/prologue/search-wide.webp','app/prologue/solved-wide.webp','app/prologue/arrival-wide.webp','app/prologue/home-wide.webp',
  'app/prologue/page.webp','app/prologue/page-wide.webp','app/prologue/beacon.webp','app/prologue/beacon-wide.webp',
  'app/prologue/valley.webp','app/prologue/landed.webp','app/prologue/valley-tall.webp','app/prologue/landed-tall.webp','app/prologue/nova.webp','app/prologue/moon.webp',
  'app/shelf.js','app/organize.js','app/organize.css','app/core.js','app/vault.js','app/art.js','app/photo.js','app/ai.js','app/world.js','app/main.js','app/katex/katex.min.js','app/katex/katex.min.css',
  ...['AMS-Regular','Caligraphic-Bold','Caligraphic-Regular','Fraktur-Bold','Fraktur-Regular','Main-Bold','Main-BoldItalic','Main-Italic','Main-Regular','Math-BoldItalic','Math-Italic','SansSerif-Bold','SansSerif-Italic','SansSerif-Regular','Script-Regular','Size1-Regular','Size2-Regular','Size3-Regular','Size4-Regular','Typewriter-Regular'].map(f=>'app/katex/fonts/KaTeX_'+f+'.woff2')].map(url));

// The editor and the seven art sheets are cached on first use in My World.
const bayAssets=new Set(['index.html','ui.js','atlas.js','paint.js','ui.css',
  ...['bay','ceramic','glass','wood','props','rock','terrain'].map(k=>'art/'+k+'.webp')
].map(file=>url('app/bay/'+file)));

// Preload the directory URL. A host can redirect every .html request to a clean URL.
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const files=await Promise.all([shell,...assets].map(async key=>{
    const res=await fetch(key,{cache:'no-store',mode:'same-origin'});
    if(!res.ok || (key!==shell && res.redirected))throw Error('Incomplete offline release');
    if(key===url('app/version.js') && !(await res.clone().text()).includes("'"+APP_VERSION+"'"))
      throw Error('Mixed release versions');
    // Consume each body as it arrives. Some mobile browsers limit concurrent
    // install fetches until earlier bodies have been read, even on fast Wi-Fi.
    if(key!==url('app/version.js'))await res.clone().arrayBuffer();
    // A redirected response cannot be replayed as a top-level navigation.
    return [key,res.redirected?new Response(res.body,{headers:res.headers}):res];
  }));
  const cache=await caches.open(cacheName);
  await Promise.all(files.map(([key,res])=>cache.put(key,res)));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await self.clients.claim();
  // Retire only this app's static files. Questions, photos and drafts live in IndexedDB.
  for(const key of await caches.keys()){
    if((key.startsWith(prefix)&&key!==cacheName)||key==='star-notebook-static-v1')await caches.delete(key);
  }
})()));
// iPhone asks for music in pieces, also when the file comes from the offline store.
async function slice(res,range){
  const m=/^bytes=(\d*)-(\d*)$/.exec(range);
  if(!m||(!m[1]&&!m[2]))return res;
  const data=await res.blob(),size=data.size;
  const start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));
  const end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
  if(end<start)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
  return new Response(data.slice(start,end+1),{status:206,headers:{
    'Content-Type':'audio/mpeg','Content-Range':'bytes '+start+'-'+end+'/'+size,
    'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'
  }});
}
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const addr=new URL(req.url);addr.search='';addr.hash='';
  const key=req.mode==='navigate'&&entries.has(addr.href)?shell:addr.href;
  if(key!==shell&&!assets.has(key)&&!bayAssets.has(key))return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    const hit=await cache.match(key);
    if(!hit){
      if(!bayAssets.has(key))return fetch(req);
      const res=await fetch(req,{cache:'no-cache'});
      if(res.ok&&!res.redirected)await cache.put(key,res.clone()).catch(()=>{});
      return res;
    }
    if(key.endsWith('.mp3')&&req.headers.has('Range'))return slice(hit,req.headers.get('Range'));
    return hit;
  })());
});
