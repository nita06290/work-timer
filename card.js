'use strict';
/* 通知の操作パネル。画面（app.js）と sw.js の両方で使う。
   snap = 通知を作るのに要る最新の状態, inbox = 通知のボタンで行った操作（アプリが取り込むまで置く） */
self.wt=(()=>{
  const p2=n=>String(n).padStart(2,'0');
  const key=t=>{const d=new Date(t);return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())};
  const day0=t=>new Date(t).setHours(0,0,0,0);
  const hm=t=>{const d=new Date(t);return d.getHours()+':'+p2(d.getMinutes())};
  const dur=ms=>{const m=Math.floor(ms/60e3),h=Math.floor(m/60);return h?h+'時間'+(m%60?m%60+'分':''):m+'分'};
  const open=()=>new Promise((ok,ng)=>{const r=indexedDB.open('wt',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>ng(r.error)});
  /* 読んで書くまでを1つの取引にする。fn は同期の関数 */
  async function update(fn){
    const db=await open();
    try{return await new Promise((ok,ng)=>{
      const t=db.transaction('kv','readwrite'),s=t.objectStore('kv'),r=s.get('all');let out;
      r.onsuccess=()=>{const d=r.result??{snap:null,inbox:[]};out=fn(d);s.put(d,'all')};
      t.oncomplete=()=>ok(out);t.onerror=t.onabort=()=>ng(t.error);
    })}finally{db.close()}
  }
  const read=()=>update(d=>structuredClone(d));
  /* 計測を e で終えたことにして、合計と今日の分に足す */
  function close(p,e){
    const s=p.timer.s;p.total+=e-s;
    if(p.k!==key(e)){p.k=key(e);p.done=0}
    p.done+=e-Math.max(s,day0(e));p.timer={on:false};
  }
  function card(p,now){
    const t=p.timer,on=!!t.on,t0=day0(now);
    const sum=p.total+(on?now-t.s:0),done=(p.k===key(now)?p.done:0)+(on?now-Math.max(t.s,t0):0),left=p.goal-sum;
    let today='今日 '+dur(done);
    const days=Math.round((p.end-t0)/864e5),rem=days>0?(p.goal-(sum-done))/days-done:0;
    if(on&&left>0&&days>0){const at=now+rem;today=rem<=0?'今日の分は達成':at<new Date(t0).setDate(new Date(t0).getDate()+1)?'今日の分は'+hm(at)+'に達成':'今日の分はあと'+dur(rem)}
    return{title:on?p.name+'を計測中（'+hm(t.s)+' 開始）':p.name,body:today+'・'+(left>0?'残り'+dur(left):'目標達成'),
      options:{tag:'wt-card',silent:true,badge:'icons/badge.png',icon:on?'icons/stop.png':'icons/start.png',timestamp:on?t.s:now,actions:[on?{action:'stop',title:'停止'}:{action:'start',title:'開始'}]}};
  }
  const show=(reg,p)=>{const c=card(p,Date.now());return reg.showNotification(c.title,{body:c.body,...c.options})};
  return{update,read,close,card,show};
})();
