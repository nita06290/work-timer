/* ネットワーク優先、オフライン時はキャッシュ。ログインと記録の通信には触れない */
const C='work-timer-v10',F='work-timer-fonts';
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','app.js','config.js','cloud.js','manifest.webmanifest','icons/icon-192.png','icons/icon-180.png'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('work-timer-')&&n!==C&&n!==F).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
  if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)||u.hostname==='www.gstatic.com'&&u.pathname.startsWith('/firebasejs/')){
    e.respondWith(caches.open(F).then(async c=>{const h=await c.match(r);if(h)return h;const n=await fetch(r);if(n.ok||n.type==='opaque')c.put(r,n.clone());return n}));return}
  if(u.origin!==location.origin)return;
  e.respondWith(fetch(r,{cache:'no-cache'}).then(n=>{if(n.ok){const k=n.clone();e.waitUntil(caches.open(C).then(c=>c.put(r,k)))}return n}).catch(async()=>await caches.match(r,{ignoreSearch:true})||(r.mode==='navigate'?caches.match('./'):Response.error())));
});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window'}).then(w=>w[0]?w[0].focus():clients.openWindow('./')))});
