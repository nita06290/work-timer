/* 本体は端末のキャッシュからすぐ返す。ファイルを変えたら必ず C の番号を上げる（上げないと更新が届かない）。
   新しい版は裏で取り込み、次に開いたときから使う。ログインと記録の通信には触れない */
const C='work-timer-v11',F='work-timer-fonts';
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','app.js','config.js','cloud.js','manifest.webmanifest','icons/icon-192.png','icons/icon-180.png'].map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('work-timer-')&&n!==C&&n!==F).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
  if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)||u.hostname==='www.gstatic.com'&&u.pathname.startsWith('/firebasejs/')){
    e.respondWith(caches.open(F).then(async c=>{const h=await c.match(r);if(h)return h;const n=await fetch(r);if(n.ok||n.type==='opaque')c.put(r,n.clone());return n}));return}
  if(u.origin!==location.origin)return;
  e.respondWith(caches.open(C).then(async c=>await c.match(r,{ignoreSearch:true})||fetch(r).catch(async()=>r.mode==='navigate'&&await c.match('./')||Response.error())));
});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window'}).then(w=>w[0]?w[0].focus():clients.openWindow('./')))});
