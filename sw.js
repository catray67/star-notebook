'use strict';
importScripts('./app/version.js');
const scope=new URL(self.registration.scope);
const prefix='star-notebook-static-'+scope.pathname+'-';
const cacheName=prefix+APP_VERSION;
const url=file=>new URL(file,scope).href;
const shell=url('./');
const entries=new Set(['./','index','index.html','點兩下開始','點兩下開始.html'].map(url));
const assets=new Set(['app/icon.png','app/style.css','app/offline.webmanifest','app/version.js',
  'app/core.js','app/vault.js','app/art.js','app/photo.js','app/ai.js','app/world.js','app/main.js','app/katex/katex.min.js','app/katex/katex.min.css',
  ...['AMS-Regular','Caligraphic-Bold','Caligraphic-Regular','Fraktur-Bold','Fraktur-Regular','Main-Bold','Main-BoldItalic','Main-Italic','Main-Regular','Math-BoldItalic','Math-Italic','SansSerif-Bold','SansSerif-Italic','SansSerif-Regular','Script-Regular','Size1-Regular','Size2-Regular','Size3-Regular','Size4-Regular','Typewriter-Regular'].map(f=>'app/katex/fonts/KaTeX_'+f+'.woff2')].map(url));

// Preload the directory URL. A host can redirect every .html request to a clean URL.
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const files=await Promise.all([shell,...assets].map(async key=>{
    const res=await fetch(key,{cache:'no-store',mode:'same-origin'});
    if(!res.ok || (key!==shell && res.redirected))throw Error('Incomplete offline release');
    if(key===url('app/version.js') && !(await res.clone().text()).includes("'"+APP_VERSION+"'"))
      throw Error('Mixed release versions');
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
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const addr=new URL(req.url);addr.search='';addr.hash='';
  const key=req.mode==='navigate'&&entries.has(addr.href)?shell:addr.href;
  if(key!==shell&&!assets.has(key))return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    return await cache.match(key)||fetch(req);
  })());
});
