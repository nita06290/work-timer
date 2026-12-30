/* 本体は端末のキャッシュからすぐ返す。ファイルを変えたら必ず C の番号を上げる（上げないと更新が届かない）。
   新しい版は裏で取り込み、次に開いたときから使う。ログインと記録の通信には触れない */
importScripts('config.js?17','card.js?17');
const C='work-timer-v17',F='work-timer-fonts';
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','app.js','config.js','cloud.js','card.js','manifest.webmanifest','icons/icon-192.png','icons/icon-180.png','icons/start.png','icons/stop.png','icons/badge.png'].map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('work-timer-')&&n!==C&&n!==F).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
  if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)||u.hostname==='www.gstatic.com'&&u.pathname.startsWith('/firebasejs/')){
    e.respondWith(caches.open(F).then(async c=>{const h=await c.match(r);if(h)return h;const n=await fetch(r);if(n.ok||n.type==='opaque')c.put(r,n.clone());return n}));return}
  if(u.origin!==location.origin)return;
  e.respondWith(caches.open(C).then(async c=>await c.match(r,{ignoreSearch:true})||fetch(r).catch(async()=>r.mode==='navigate'&&await c.match('./')||Response.error())));
});
self.addEventListener('notificationclick',e=>{
  /* パネルを押したら開始・停止。通知に書いてあるとおりの操作だけをする */
  const go=e.notification.data?.do;if(go&&e.action!=='open'){e.waitUntil(press(go,e.notification));return}
  if(go){e.waitUntil(clients.matchAll({type:'window'}).then(w=>w[0]?w[0].focus():clients.openWindow('./')));return}
  e.notification.close();e.waitUntil(clients.matchAll({type:'window'}).then(w=>w[0]?w[0].focus():clients.openWindow('./')))});
self.addEventListener('periodicsync',e=>{if(e.tag==='wt-card')e.waitUntil(refresh())});
/* 出ている通知だけを今の数字に描き直す。消した通知は出し直さない */
async function refresh(){
  if(!(await registration.getNotifications({tag:'wt-card'})).length)return;
  const {snap}=await wt.read();if(snap)await wt.show(registration,snap);
}
self.addEventListener('sync',e=>{if(e.tag==='wt')e.waitUntil(send())});

/* 通知のボタン。まず端末に記録して表示を変え、そのあと送る。送れなくても、次に電波が戻ったときかアプリを開いたときに送る */
async function press(action,note){
  const now=Date.now();
  const p=await wt.update(d=>{
    const p=d.snap;if(!p)return null;const t=p.timer,o=[];
    if(action==='stop'&&t.on){
      if(now-t.s>=1000){const m=new Date(t.s);o.push({k:'ses',n:1,m:m.getFullYear()+'-'+String(m.getMonth()+1).padStart(2,'0'),id:t.id,v:{a:t.a,s:t.s,e:now}})}
      o.push({k:'stop',id:t.id,e:now});wt.close(p,now);
    }
    if(action==='start'&&!t.on){const id=now.toString(36)+Math.random().toString(36).slice(2,7);o.push({k:'start',id,a:p.a,s:now});p.timer={on:true,id,a:p.a,s:now}}
    d.inbox.push(...o.map(op=>({op,uid:p.uid})));return p;
  });
  if(!p){note?.close();return}
  await wt.show(registration,p);
  const w=await clients.matchAll({type:'window',includeUncontrolled:true});w.forEach(c=>c.postMessage('wt'));
  if(w.some(c=>c.visibilityState==='visible'))return;
  try{await send()}catch{await registration.sync?.register('wt').catch(()=>{})}
}

/* 記録の送信。Firebaseの部品は重いので使わず、保存済みのログイン情報でFirestoreのREST APIを呼ぶ。
   判断に迷う状態（ほかの端末で別の計測が動いているなど）では送らず、アプリに任せる */
const login=uid=>new Promise((ok,ng)=>{
  const r=indexedDB.open('firebaseLocalStorageDb');r.onupgradeneeded=()=>r.transaction.abort();r.onerror=()=>ng(r.error);
  r.onsuccess=()=>{const db=r.result;try{const q=db.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll();
    q.onsuccess=()=>{db.close();ok(q.result.find(x=>x.fbase_key?.startsWith('firebase:authUser:')&&x.value?.uid===uid)?.value.stsTokenManager)};q.onerror=()=>{db.close();ng(q.error)}}catch(e){db.close();ng(e)}};
});
const call=async(url,opt)=>{const r=await fetch(url,opt);if(r.status===404)return null;if(!r.ok)throw Error('HTTP '+r.status);return r.json()};
async function token(uid){
  const t=await login(uid);if(!t)return null;if(t.expirationTime>Date.now()+60e3)return t.accessToken;
  return(await call('https://securetoken.googleapis.com/v1/token?key='+FIREBASE.apiKey,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:t.refreshToken})}))?.id_token;
}
const enc=v=>typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:typeof v==='object'?{mapValue:{fields:encs(v)}}:{stringValue:v};
const encs=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,enc(v)]));
const dec=v=>v?.booleanValue??v?.stringValue??Number(v?.integerValue??v?.doubleValue);
let sending=Promise.resolve();
const send=()=>sending=sending.catch(()=>{}).then(sendAll);
async function sendAll(){
  for(;;){
    const {snap:p,inbox}=await wt.read(),q=inbox.filter(x=>!x.sent);
    if(!p||p.pending||!q.length||q[0].uid!==p.uid)return;
    const tok=await token(p.uid);if(!tok)return;
    const root='projects/'+FIREBASE.projectId+'/databases/(default)/documents',dir=root+'/users/'+p.uid+'/data/',api='https://firestore.googleapis.com/v1/',headers={authorization:'Bearer '+tok,'content-type':'application/json'};
    const doc=await call(api+dir+'timer',{headers,cache:'no-store'}),t=Object.fromEntries(Object.entries(doc?.fields??{}).map(([k,v])=>[k,dec(v)]));
    const guard={currentDocument:doc?{updateTime:doc.updateTime}:{exists:false}};
    const o=q[0].op,writes=[];let n=1,end=0;
    if(o.k==='start'){
      if(t.on||t.at>o.s)return;
      writes.push({update:{name:dir+'timer',fields:encs({on:true,id:o.id,a:o.a,s:o.s,at:o.s})},...guard});
    }else{
      const stop=o.k==='stop'?o:q[1]?.op;if(o.k==='ses')n=2;
      if(stop?.k!=='stop'||t.id!==stop.id)return;
      if(!t.on)end=t.at; /* ほかの端末で先に止めてあった。その時刻に合わせる */
      else{
        writes.push({update:{name:dir+'timer',fields:encs({on:false,id:stop.id,at:stop.e})},...guard});
        if(n===2)writes.push({update:{name:dir+o.m,fields:encs({s:{[o.id]:o.v}})},updateMask:{fieldPaths:['s.`'+o.id+'`']}});
      }
    }
    if(writes.length)await call(api+root+':commit',{method:'POST',headers,body:JSON.stringify({writes})});
    const fixed=await wt.update(d=>{
      const ids=q.slice(0,n).map(x=>x.op.k+x.op.id);let diff=0;
      for(const x of d.inbox)if(!x.sent&&ids.includes(x.op.k+x.op.id)){x.sent=true;if(end){if(x.op.k==='ses'){diff=x.op.v.e-end;x.op.v.e=end}else x.op.e=end}}
      if(diff&&d.snap){d.snap.total-=diff;d.snap.done=Math.max(0,d.snap.done-diff)}
      return diff?d.snap:null;
    });
    if(fixed)await wt.show(registration,fixed);
  }
}
