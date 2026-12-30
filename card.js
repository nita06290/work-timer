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
  /* 通知は表示したあと書き換わらない。計測中は、時間がたっても正しい「何時に達成」を主役にする */
  function card(p,now){
    const t=p.timer,on=!!t.on,t0=day0(now),next=new Date(t0);next.setDate(next.getDate()+1);
    const sum=p.total+(on?now-t.s:0),done=(p.k===key(now)?p.done:0)+(on?now-Math.max(t.s,t0):0),left=p.goal-sum;
    const days=Math.round((p.end-t0)/864e5),need=days>0?Math.max(0,p.goal-(sum-done))/days:0,rem=need-done;
    const up=ms=>dur(Math.ceil(ms/60e3)*60e3);
    const v={on,name:p.name,ratio:need?Math.min(1,done/need):Math.min(1,sum/p.goal)};
    if(left<=0){v.cap='目標';v.big='達成';v.ratio=1}
    else if(!need){v.cap='残り';v.big=dur(left)}
    else if(rem<=0){v.cap='今日の分';v.big='達成'}
    else if(on&&now+rem<next){v.cap='今日の分は';v.big=hm(now+rem);v.unit='に達成'}
    else{v.cap='今日の分は';v.big='あと'+up(rem)}
    v.l=on?hm(t.s)+' 開始':'今日 '+dur(done)+(need?' / '+up(need):'');
    v.r=(on?hm(now)+'時点 ':'')+'残り'+(left>0?dur(left):'なし');
    return{title:p.name+(on?'を計測中':'は停止中'),v,
      options:{tag:'wt-card',silent:true,badge:'icons/badge.png',timestamp:on?t.s:now,data:{do:on?'stop':'start'},/* 本体を押すとAndroidが通知欄を閉じる。閉じずに押せるのはこのボタンだけ */
      actions:[on?{action:'stop',title:'■ 停止（閉じない）'}:{action:'start',title:'▶ 開始（閉じない）'},{action:'open',title:'アプリを開く'}]}};
  }
  const FONT='"Noto Sans JP","Noto Sans CJK JP",sans-serif';
  async function url(c){
    const b=new Uint8Array(await (await c.convertToBlob({type:'image/png'})).arrayBuffer());let s='';
    for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));
    return'data:image/png;base64,'+btoa(s);
  }
  /* 広げたときの大きなパネル。画像の一部だけを押す判定はできないので、どこを押しても開始・停止になる（sw.js） */
  function panel(v){
    const W=1080,Hh=600,c=new OffscreenCanvas(W,Hh),x=c.getContext('2d'),P=52;
    const put=(t,X,Y,size,col,w=500,al='left',max=W)=>{x.textAlign=al;do{x.font=w+' '+size+'px '+FONT}while(x.measureText(t).width>max&&(size-=2)>20);x.fillStyle=col;x.fillText(t,X,Y);return x.measureText(t).width};
    const box=(X,Y,w,h,r,col)=>{x.beginPath();x.roundRect(X,Y,w,h,r);x.fillStyle=col;x.fill()};
    x.fillStyle='#121115';x.fillRect(0,0,W,Hh);
    put(v.cap,P,84,46,'#c9c6d2');
    const w=put(v.big,P,234,144,'#fff',700,'left',W-P*2-(v.unit?230:0));if(v.unit)put(v.unit,P+w+20,234,60,'#fff',600);
    box(P,272,W-P*2,24,12,'#34313d');if(v.ratio>0)box(P,272,Math.max(24,(W-P*2)*v.ratio),24,12,'#a98bff');
    const lw=put(v.l,P,360,42,'#e6e3ec');put(v.r,W-P,360,42,'#c9c6d2',500,'right',W-P*2-lw-30);
    const Y=400,h=156,m=Y+h/2,ink='#140b2e';box(P,Y,W-P*2,h,h/2,v.on?'#f1f0f4':'#a98bff');
    if(v.on)box(W/2-126,m-28,56,56,10,ink);
    else{x.beginPath();x.moveTo(W/2-120,m-34);x.lineTo(W/2-120,m+34);x.lineTo(W/2-64,m);x.closePath();x.fillStyle=x.strokeStyle=ink;x.lineWidth=8;x.lineJoin='round';x.fill();x.stroke()}
    put(v.on?'停止':'開始',W/2-36,m+25,72,ink,700);
    return url(c);
  }
  /* 右の小さな絵。ボタンに見えないようにする。停止中は今日の進み具合、計測中は時計 */
  function ring(v){
    const c=new OffscreenCanvas(192,192),x=c.getContext('2d');x.fillStyle='#121115';x.fillRect(0,0,192,192);
    x.lineWidth=20;x.lineCap=x.lineJoin='round';x.beginPath();x.arc(96,96,72,0,7);x.strokeStyle=v.on?'#a98bff':'#34313d';x.stroke();
    if(v.on){x.lineWidth=14;x.beginPath();x.moveTo(96,58);x.lineTo(96,98);x.lineTo(122,114);x.strokeStyle='#fff';x.stroke();return url(c)}
    if(v.ratio>0){x.beginPath();x.arc(96,96,72,-Math.PI/2,-Math.PI/2+Math.PI*2*v.ratio);x.strokeStyle='#a98bff';x.stroke()}
    x.textAlign='center';x.textBaseline='middle';x.fillStyle='#fff';x.font='700 '+(v.ratio<1?46:38)+'px '+FONT;x.fillText(Math.floor(v.ratio*100)+'%',96,100);
    return url(c);
  }
  async function show(reg,p){
    const c=card(p,Date.now()),o={...c.options,icon:'icons/icon-192.png'};
    try{[o.image,o.icon]=await Promise.all([panel(c.v),ring(c.v)])}catch(e){console.warn(e);o.body=c.v.cap+' '+c.v.big+(c.v.unit??'')}
    return reg.showNotification(c.title,o);
  }
  return{update,read,close,card,panel,ring,show};
})();
