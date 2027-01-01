'use strict';
{
const $=id=>document.getElementById(id), H=3600e3;
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const p2=n=>String(n).padStart(2,'0');
/* Androidアプリの中では window.Native がある（android/）。保存と通知はアプリ側が受け持つ */
const APP=window.Native;
const store=APP?{get(k,d){try{return JSON.parse(APP.get('wt-'+k))??d}catch{return d}},set(k,v){APP.set('wt-'+k,JSON.stringify(v))}}:{get(k,d){try{return JSON.parse(localStorage.getItem('wt-'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('wt-'+k,JSON.stringify(v))}catch{}}};
const key=t=>{const d=new Date(t);return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())};
const midnight=(t,add=0)=>{const d=new Date(t);return new Date(d.getFullYear(),d.getMonth(),d.getDate()+add).getTime()};
const clock=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/3600)+':'+p2(Math.floor(s/60)%60)+':'+p2(s%60)};
const hm2=ms=>dur(Math.ceil(ms/60e3)*60e3); /* 残りや必要な時間は、分に切り上げる */
const dur=ms=>{if(ms>0&&ms<60e3)return Math.floor(ms/1000)+'秒';const m=Math.floor(ms/60e3),h=Math.floor(m/60);return h?h+'時間'+(m%60?m%60+'分':''):m+'分'};
const hm=t=>{const d=new Date(t);return d.getHours()+':'+p2(d.getMinutes())};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const ICON={down:'<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M4.500 7l4.500 4.500L13.500 7"/></svg>',play:'<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M5 2.6v12.8c0 .5.5.8.9.5l9.6-6.4a.6.6 0 0 0 0-1L5.9 2.1a.6.6 0 0 0-.9.5z"/></svg>',stop:'<svg viewBox="0 0 18 18" aria-hidden="true"><rect x="3.5" y="3.5" width="11" height="11" rx="2"/></svg>'};

/* base = 最後に同期した内容, ops = まだ送れていない操作。画面は両方を重ねたもの。
   ログインしていないときは、操作をそのまま base に取り込む */
let base=store.get('base',null)??{acts:{},months:{},timer:{}}, ops=store.get('ops',[]);
let cfg=store.get('cfg',null), st, acts=[], sessions=[], total={}, byDay={};
let state='', busy=false, retry=0, fresh=false, gen=0, seen=0;
if(cfg&&!cfg.uid)cfg=null; /* 鍵を使っていた版の設定は捨てる。記録は残る */
let lastRun='';
let sel=store.get('sel',null), filter='', day=key(Date.now()), tab='timer';

const put=(x,id,v)=>{const m=key(v?v.s:x.s).slice(0,7);((st.months[m]??={}).s??={})[id]=v};
const has=(x,id,s)=>id in (x?.[key(s).slice(0,7)]?.s??{});
function apply(o){
  const t=st.timer;
  if(o.k==='act')st.acts[o.id]={...st.acts[o.id],...o.v};
  /* n = 計測を止めてできた記録。ほかの端末で先に止めてあれば、その記録を残す */
  if(o.k==='ses'&&!(o.n&&o.id in (st.months[o.m]?.s??{})))((st.months[o.m]??={}).s??={})[o.id]=o.v;
  if(o.k==='start'&&!(t.at>o.s)){
    if(t.on&&t.id!==o.id&&!has(st.months,t.id,t.s)&&o.s-t.s>=1000)put(null,t.id,{a:t.a,s:t.s,e:o.s});
    st.timer={on:true,id:o.id,a:o.a,s:o.s,at:o.s};
  }
  if(o.k==='stop'&&t.id===o.id)st.timer={on:false,id:o.id,at:o.e};
}
function derive(){
  st=structuredClone(base);ops.forEach(apply);
  if(st.timer.on&&(has(st.months,st.timer.id,st.timer.s)||!st.acts[st.timer.a]||st.acts[st.timer.a].del))st.timer={on:false};
  acts=Object.entries(st.acts).filter(([,a])=>!a.del).map(([id,a])=>({id,name:String(a.name),goal:+a.goal||0,at:a.at||0,due:/^\d{4}-\d\d-\d\d$/.test(a.due)?a.due:'',warn:+a.warn||0})).sort((a,b)=>a.at-b.at);
  const ok=new Set(acts.map(a=>a.id));
  sessions=[];total={};byDay={};
  for(const [m,v] of Object.entries(st.months))for(const [id,x] of Object.entries(v.s||{}))if(x&&ok.has(x.a)&&x.e>x.s)sessions.push({id,m,a:x.a,s:x.s,e:x.e});
  for(const x of sessions)count(x,total,byDay);
  const run=st.timer.on?st.timer.id:'';if(run&&run!==lastRun&&ok.has(st.timer.a))sel=st.timer.a;lastRun=run;
  if(!ok.has(sel))sel=st.timer.on?st.timer.a:acts[0]?.id??null;
  if(!ok.has(filter))filter='';
}
function count(x,tot,days){
  tot[x.a]=(tot[x.a]||0)+x.e-x.s;
  for(let a=x.s;a<x.e;){const b=Math.min(x.e,midnight(a,1)),k=key(a);(days[k]??={})[x.a]=(days[k][x.a]||0)+b-a;a=b}
}
const live=()=>st.timer.on?{id:st.timer.id,a:st.timer.a,s:st.timer.s,e:Math.max(st.timer.s,Date.now()),live:true}:null;
const sumOf=a=>{const r=live();return(total[a]||0)+(r?.a===a?r.e-r.s:0)};
const dayOf=(k,a)=>{const r=live(),d={...byDay[k]};if(r){const t={};count(r,{},t);for(const i in t[k])d[i]=(d[i]||0)+t[k][i]}return a?d[a]||0:d};

/* 保存 */
const keep=()=>{store.set('base',base);store.set('ops',ops)};
function act(...o){ops.push(...o);derive();if(!cfg){base=st;ops=[]}keep();draw();sync();saveCard()}

/* サーバーには acts, timer, 2027-01 のように分けて置く。書き込みは、最新の内容を読んでから操作を重ねる */
const month=t=>key(t).slice(0,7);
const pack=x=>({...x.months,acts:x.acts,timer:x.timer});
const unpack=d=>{const {acts={},timer={},...months}=d;return{acts,timer,months}};
let timer=0;
async function sync(){
  if(!cfg||busy||!ops.length||!cloud.ready)return;
  busy=true;clearTimeout(timer);const g=gen,v=seen,n=ops.length,mine=ops.slice(0,n);
  const names=[...new Set(['acts','timer',...mine.flatMap(o=>o.m?[o.m]:o.s?[month(o.s)]:[])])];
  try{
    const now=await cloud.commit(cfg.uid,names,d=>d.timer?.on?month(d.timer.s):null,d=>{
      const before=unpack(d);st=structuredClone(before);mine.forEach(apply);
      const a=pack(st),out={};for(const k in a)if(JSON.stringify(a[k])!==JSON.stringify(d[k]??{}))out[k]=a[k];
      derive();return{out,all:a};
    });
    if(g===gen){if(v===seen)base=unpack({...pack(base),...now});ops.splice(0,n);state='ok';retry=0}
  }catch(e){if(g===gen){state=/permission|unauth/.test(e?.code)?'login':'wait';timer=setTimeout(sync,Math.min(300e3,4000*2**retry++))}}
  busy=false;if(g===gen){keep();derive();draw();saveCard()}
  if(ops.length&&state==='ok')sync();
}
function onData(g,d){
  if(g!==gen)return;
  seen++;base=unpack(d);fresh=true;if(!ops.length||state==='login')state='ok';
  keep();derive();draw();sync();runQuick();saveCard();
}
/* ログイン状態が決まったとき、変わったときに呼ばれる */
function onUser(u){
  if(!u){if(cfg){state='login';draw()}return}
  if(cfg?.uid!==u.uid){
    if(!cfg)ops=toOps(st);else ops=[];
    base={acts:{},months:{},timer:{}};cfg={uid:u.uid,mail:u.email||''};store.set('cfg',cfg);fresh=false;keep();
  }
  gen++;const g=gen;busy=false;state=state==='ok'?'ok':'busy';
  cloud.listen(u.uid,d=>onData(g,d),()=>{if(g===gen){state='login';draw()}});
  derive();draw();sync();
}

/* 手元の内容を「操作」に直す。ログインしたときと、バックアップの読み込みに使う */
function toOps(x){
  const o=Object.entries(x.acts).map(([id,v])=>({k:'act',id,v}));
  for(const [m,v] of Object.entries(x.months))for(const [id,s] of Object.entries(v.s??{}))o.push({k:'ses',m,id,v:s});
  if(x.timer?.on)o.push({k:'start',id:x.timer.id,a:x.timer.a,s:x.timer.s});
  return o;
}
/* 操作 */
function stopOps(now){const t=st.timer;if(!t.on)return[];const o=[];if(now-t.s>=1000)o.push({k:'ses',n:1,m:key(t.s).slice(0,7),id:t.id,v:{a:t.a,s:t.s,e:now}});o.push({k:'stop',id:t.id,e:now});return o}
function toggle(a){
  quick=null;const now=Date.now(),same=st.timer.on&&st.timer.a===a;
  sel=a;store.set('sel',sel);askCard();
  act(...stopOps(now),...(same?[]:[{k:'start',id:uid(),a,s:now+1}]));
}

/* ホーム画面のショートカット（?do=start / ?do=stop）。何度押しても結果は同じ。
   手元の記録で決められないとき（ほかの端末で開始・停止したかもしれないとき）は、同期を待ってから行う */
let quick=new URLSearchParams(location.search).get('do');
if(quick)history.replaceState(null,'',location.pathname);
function runQuick(){
  if(!quick||!sel||cloud.on&&!cfg)return;
  const on=!!st.timer.on,go=quick==='start'?!on:quick==='stop'&&on;
  if(!go&&!fresh&&cfg)return;
  const q=quick;quick=null;if(!go)return;
  if(q==='start')toggle(sel);else act(...stopOps(Date.now()));
}

/* 通知の操作パネル（Androidのみ）。通知のボタンは sw.js が受けて inbox に入れ、ここで取り込む */
const CARD=!APP&&/Android/.test(navigator.userAgent)&&'serviceWorker' in navigator&&!!window.Notification;
let cardBusy=null,cardAgain=false,cardForce=false,cardLast='';
const cardOn=()=>store.get('card',true)&&Notification.permission==='granted';
function askCard(){if(APP){if(store.get('card',true))APP.askNotify();return}if(CARD&&store.get('card',true)&&Notification.permission==='default')Notification.requestPermission().then(()=>{drawCardSw();saveCard(true)}).catch(()=>{})}
function snap(){
  const a=cfg&&acts.find(x=>x.id===(st.timer.on?st.timer.a:sel));if(!a)return null;
  const k=key(Date.now()),t=st.timer;
  return{uid:cfg.uid,a:a.id,name:a.name,goal:a.goal,total:total[a.id]||0,k,done:byDay[k]?.[a.id]||0,end:dueEnd(a),timer:t.on?{on:true,id:t.id,a:t.a,s:t.s}:{on:false},pending:ops.length>0,
    ...(APP&&!store.get('card',true)&&{off:true}),...(APP&&{warns:acts.filter(x=>x.warn).map(x=>({a:x.id,name:x.name,goal:x.goal,total:total[x.id]||0,k,done:byDay[k]?.[x.id]||0,end:dueEnd(x),warn:x.warn*H}))})};
}
function dueEnd(a){const [y,m,d]=(a.due||yearEnd()).split('-').map(Number);return new Date(y,m-1,d+1).getTime()}
function take(list){
  list=list.filter(x=>x.uid===cfg?.uid);if(!list.length)return;
  const sent=list.filter(x=>x.sent);if(sent.length){st=structuredClone(base);sent.forEach(x=>apply(x.op));base=st}
  ops.push(...list.filter(x=>!x.sent).map(x=>x.op));keep();derive();draw();sync();
}
/* 通知での操作を取り込んでから、いまの状態を書き出す */
async function cardStep(){
  for(;;){
    const {inbox}=await wt.read();
    if(inbox.length){take(inbox);await wt.update(d=>{d.inbox=d.inbox.slice(inbox.length)});continue}
    const p=snap();if(!await wt.update(d=>{if(d.inbox.length)return false;d.snap=p;return true}))continue;
    const force=cardForce;cardForce=false;
    if(!p||!cardOn()){cardLast='';for(const n of await (await navigator.serviceWorker.ready).getNotifications({tag:'wt-card'}))n.close();return}
    const sig=[p.timer.id,p.a,p.name].join();if(!force&&sig===cardLast)return;
    cardLast=sig;return wt.show(await navigator.serviceWorker.ready,p);
  }
}
function saveCard(force){
  if(APP){for(;;){const {inbox}=JSON.parse(APP.read());if(inbox.length)take(inbox);const s=JSON.stringify(snap());if(!force&&!inbox.length&&s===cardLast)break;if(APP.save(s,inbox.length)){cardLast=s;break}}return Promise.resolve()}
  if(!CARD)return Promise.resolve();
  if(force)cardForce=true;if(cardBusy){cardAgain=true;return cardBusy}
  return cardBusy=(async()=>{do{cardAgain=false;try{await cardStep()}catch(e){console.warn(e)}}while(cardAgain);cardBusy=null})();
}
/* 日付が変わっても古い数字が残らないよう、ときどき裏で描き直してもらう（間隔はChromeが決める） */
if(CARD)navigator.serviceWorker.ready.then(r=>r.periodicSync?.register('wt-card',{minInterval:6*H})).catch(()=>{});
function drawCardSw(){
  const b=$('cardsw'),want=store.get('card',true),ok=APP?APP.canNotify():CARD&&cardOn();b.hidden=!CARD&&!APP;
  b.setAttribute('aria-checked',!!(want&&ok));$('card-t').hidden=!APP||!want||ok;$('card-t').textContent='スマホの設定で通知の許可が必要です';
}
$('cardsw').onclick=async()=>{
  if(APP){if(store.get('card',true)&&!APP.canNotify())APP.openNotify();else{store.set('card',!store.get('card',true));askCard()}drawCardSw();saveCard(true);return}
  if(cardOn())store.set('card',false);
  else{store.set('card',true);if(await Notification.requestPermission()!=='granted'){text('note','スマホの設定で、このアプリの通知を許可してください。');$('note').hidden=false;scrollTo(0,0)}}
  drawCardSw();saveCard(true);
};

/* 表示 */
const text=(id,v)=>{const e=$(id);if(e.textContent!==v)e.textContent=v};
const name=a=>acts.find(x=>x.id===a)?.name??'';
let listHtml='',beatAt=0,minute=0;
function draw(){
  const load=cfg&&!fresh&&!acts.length,ask=cloud.on&&(!cfg||state==='login');
  const msg=load&&!ask?'記録を読み込んでいます':cfg&&state==='wait'&&ops.length?cloud.why||'オフラインです。接続が戻ると自動で保存します。':'';
  text('note',msg);$('note').hidden=!msg;
  $('login').hidden=!ask;$('first').hidden=!!acts.length||load||ask;$('work').hidden=!acts.length||ask;
  $('p-timer').hidden=tab!=='timer';$('p-log').hidden=tab!=='log';
  if(acts.length){
    const html=acts.map(a=>`<li data-id="${esc(a.id)}"><button class="pick"><b>${esc(a.name)}</b><small></small></button><button class="play"></button></li>`).join('');
    if(html!==listHtml)$('list').innerHTML=listHtml=html;
    $('list').hidden=acts.length<2; /* 1つだけなら上の表示と同じ内容になる */
    tick();drawAlert();notify();
  }
  if(tab==='log')drawLog();
  beat();
}
/* 大きく出すのは全体の残り。達成したあとは累計。割合はバーの左下に1つ、今日の分はボタンの下に「あとどれだけ」で出す */
const pct=x=>(Math.floor(x*1000+1e-6)/10).toFixed(1)+'%'; /* 切り捨て。届く前に100%と出さない */
function tick(){
  const a=acts.find(x=>x.id===sel);if(!a)return;
  const on=!!st.timer.on&&st.timer.a===a.id,t=sumOf(a.id),left=a.goal-t,d=dayOf(key(Date.now()),a.id),p=plan(a),day=p?.daily;
  const c=clock(left<=0?t:left),k=c.length-3;
  text('name',a.name);text('cap',left<=0?'目標を達成・累計':'残り');text('b-hm',c.slice(0,k));text('b-s',c.slice(k));
  wide($('prog'),t/a.goal);text('pct',pct(t/a.goal));text('all',dur(t)+' / '+dur(a.goal));
  /* 残りと必要な時間は分に切り上げ、済みはその差にする。足し算が画面の上で合うように */
  const R=day?Math.ceil(p.rem/60e3):0,N=day?Math.ceil(day/60e3):0;
  text('today-k',!day?'今日':R?'今日はあと':'今日の分は達成');text('today-v',!day?dur(d):R?dur(R*60e3):'');
  text('today-t',day?(R?dur(N*60e3)+'のうち '+dur((N-R)*60e3)+'済み':'目安 '+dur(N*60e3)+'・実績 '+dur(d)):p?.past?dueName(a).replace('まで','')+'の期限を過ぎています':p?.over?'期限までの日数が足りません':'');
  text('go',on?'停止':'開始');$('go').classList.toggle('run',on);
  for(const li of $('list').children){
    const x=acts.find(x=>x.id===li.dataset.id),r=!!st.timer.on&&st.timer.a===x.id;
    const cl=(x.id===sel?'sel ':'')+(r?'live':'');if(li.className!==cl){li.className=cl;li.firstChild.setAttribute('aria-pressed',x.id===sel)}
    const u=sumOf(x.id)/x.goal,v=(u>=1?'達成 ':'')+pct(u),sm=li.querySelector('small');if(sm.textContent!==v)sm.textContent=v;
    const b=li.lastChild,s=r?'stop':'play';
    if(b.dataset.s!==s){b.dataset.s=s;b.innerHTML=ICON[s];b.setAttribute('aria-label',x.name+(r?'を停止':'を開始'))}
  }
}
/* 0.1%動くまでは描き直さない */
function wide(e,x){const w=(Math.min(1,Math.max(0,x))*100).toFixed(1)+'%';if(e.style.width!==w)e.style.width=w}
/* 期限から逆算した1日の必要時間。今日の分は朝の時点の残りから決まり、1日の中では変わらない */
const yearEnd=()=>new Date().getFullYear()+'-12-31';
function plan(a){
  const now=Date.now(),[y,m,d]=(a.due||yearEnd()).split('-').map(Number),end=new Date(y,m-1,d+1).getTime(),t0=midnight(now);
  const done=dayOf(key(now),a.id),left=a.goal-(sumOf(a.id)-done);
  if(left<=0)return null;
  if(end<=now)return{past:true};
  const days=Math.round((end-t0)/864e5),daily=left/days;
  if(daily>864e5)return{over:true}; /* 1日に収まらない量は「今日の分」として出さない */
  return{daily,rem:Math.max(0,daily-done),days};
}
const dueName=a=>{if(!a.due)return'年内';const [y,m,d]=a.due.split('-').map(Number);return(y!==new Date().getFullYear()?y+'年':'')+m+'月'+d+'日まで'};
/* 今日の分を終えるには、いつまでに始める必要があるか。設定した時間を切ったら知らせる */
function due(){
  const now=Date.now(),out=[];
  for(const a of acts){
    if(!a.warn||st.timer.on&&st.timer.a===a.id)continue;
    const p=plan(a);if(!p||p.past||p.over||!p.rem)continue;
    const by=midnight(now,1)-p.rem;if(by-now>a.warn*H)continue;
    out.push({a,rem:p.rem,by,late:by<now});
  }
  return out;
}
function drawAlert(){
  const x=due()[0],b=$('alert');b.hidden=!x;if(!x)return;
  b.dataset.id=x.a.id;
  b.innerHTML=`<span>「${esc(x.a.name)}」今日の分はあと${dur(x.rem)}。${x.late?'今日中には終わらない時間です':hm(x.by)+'までに始めると間に合います'}</span><span>開始</span>`;
}
function notify(){
  if(APP)return; /* アプリ側が、閉じている間も時刻どおりに知らせる */
  const k=key(Date.now()),sent=store.get('sent',{});if(sent.k!==k){sent.k=k;sent.ids=[]}
  for(const x of due()){
    if(sent.ids.includes(x.a.id))continue;sent.ids.push(x.a.id);
    if(window.Notification?.permission==='granted')navigator.serviceWorker?.ready.then(r=>r.showNotification(x.a.name+'：今日の分はあと'+dur(x.rem),{body:x.late?'今日中には終わらない時間です':hm(x.by)+'までに始めると間に合います',tag:'wt-'+x.a.id,icon:'icons/icon-192.png'})).catch(()=>{});
  }
  store.set('sent',sent);
}
const level=ms=>ms<60e3?0:ms<H?1:ms<2*H?2:ms<4*H?3:ms<6*H?4:5;
const jp=k=>{const [y,m,d]=k.split('-').map(Number),w='日月火水木金土'[new Date(y,m-1,d).getDay()];return(y!==new Date().getFullYear()?y+'年':'')+m+'月'+d+'日（'+w+'）'};
let heatKey='',lookAt='';
const opened=new Set();
/* 記録の行。1分未満のものは最後に1行にまとめ、押すと出す */
function logRows(rows,a0,a1,g){
  const row=x=>{const s=Math.max(x.s,a0),e=Math.min(x.e,a1),c=`<span>${hm(s)} – ${x.live?'計測中':e===a1?'24:00':hm(e)}</span><b>${dur(e-s)}</b>`;return`<li>${x.live?`<p>${c}</p>`:`<button data-id="${esc(x.id)}">${c}</button>`}</li>`};
  const len=x=>Math.min(x.e,a1)-Math.max(x.s,a0),short=rows.filter(x=>!x.live&&len(x)<60e3),main=rows.filter(x=>!short.includes(x));
  if(short.length<2)return rows.map(row).join('');
  const k='<'+g,o=opened.has(k);
  return main.map(row).join('')+`<li class="tiny"><button data-g="${esc(k)}" aria-expanded="${o}"><span>1分未満の記録 ${short.length}件</span><b>${dur(short.reduce((s,x)=>s+len(x),0))}</b>${ICON.down}</button></li>`+(o?short.map(row).join(''):'');
}
/* 記録の下半分。日・週・月・年を切り替えて、どの作業にどれだけ使ったかを出す。目標への達成度はタイマー画面だけに置く */
let mode=store.get('span','d');if(!'dwmy'.includes(mode))mode='d';
function range(m=mode,k=day){
  const [y,mo,d]=k.split('-').map(Number),D=(...a)=>new Date(...a).getTime();
  if(m==='w'){const w=d-new Date(y,mo-1,d).getDay();return[D(y,mo-1,w),D(y,mo-1,w+7)]}
  return m==='m'?[D(y,mo-1,1),D(y,mo,1)]:m==='y'?[D(y,0,1),D(y+1,0,1)]:[D(y,mo-1,d),D(y,mo-1,d+1)];
}
const near=n=>{const [y,m,d]=day.split('-').map(Number);return(mode==='d'?new Date(y,m-1,d+n):mode==='w'?new Date(y,m-1,d+7*n):mode==='m'?new Date(y,m-1+n,1):new Date(y+n,0,1)).getTime()};
/* その期間の中で基準にする日。今を含むなら今日、過去なら最後に記録のある日。月から週へ切り替えたときに、記録のある週が出る */
function anchor(t,m=mode){
  const now=Date.now(),[a,b]=range(m,key(t));if(now>=a&&now<b)return key(now);
  const l=sessions.filter(x=>x.s>=a&&x.s<b&&(!filter||x.a===filter)).map(x=>x.s);return key(l.length?Math.max(...l):t);
}
const oldest=()=>Math.min(Date.now(),...sessions.map(x=>x.s));
function move(n){const t=near(n),[a,b]=range(mode,key(t));if(a>Date.now()||b<=oldest())return;day=mode==='d'?key(t):anchor(t);slide=n;drawLog()}
/* 移る前の場所を覚えておき、戻れるようにする */
let trail=[],slide=0,swiped=0;
function go(m,k){trail.push({mode,day,y:scrollY,name:spanName(...range())});if(trail.length>20)trail.shift();mode=m;day=k;store.set('span',m);slide=1;drawLog();toSpan()}
function back(){const x=trail.pop();if(!x)return false;mode=x.mode;day=x.day;store.set('span',mode);slide=-1;drawLog();scrollTo(0,x.y);return true}
function toSpan(){const y=$('spans').getBoundingClientRect().top+scrollY-$('top').offsetHeight-(innerWidth>=820?60:0);if(scrollY>y)scrollTo(0,y)}
/* 期間の名前は、いつも日付で出す。今年でなければ年も付ける */
function spanName(a0,a1){
  const A=new Date(a0),E=new Date(a1-1),Y=new Date().getFullYear(),md=x=>(x.getMonth()+1)+'/'+x.getDate(),yy=A.getFullYear()!==Y?A.getFullYear()+'年':'';
  return mode==='d'?jp(key(a0)):mode==='w'?(E.getFullYear()<Y?yy:'')+md(A)+' – '+md(E):mode==='m'?yy+(A.getMonth()+1)+'月':A.getFullYear()+'年';
}
/* 今から見てどれくらい前か */
function ago(a0){
  const [n0]=range(mode,key(Date.now())),A=new Date(a0),N=new Date(n0),n=mode==='d'?Math.round((n0-a0)/864e5):mode==='w'?Math.round((n0-a0)/6048e5):mode==='m'?(N.getFullYear()-A.getFullYear())*12+N.getMonth()-A.getMonth():N.getFullYear()-A.getFullYear();
  return{d:['今日','昨日','おととい'],w:['今週','先週','先々週'],m:['今月','先月','先々月'],y:['今年','去年','おととし']}[mode][n]??n+{d:'日前',w:'週間前',m:'か月前',y:'年前'}[mode];
}
/* 作業の色は並び順で固定し、どの期間でも同じにする。7つ目からは灰色 */
const colorOf=a=>{const i=acts.findIndex(x=>x.id===a.id);return'c'+(i<6?i:'x')};
/* 棒グラフ。日は1時間ごと、週と月は日ごと、年は月ごと */
let graph=store.get('graph',false),pick=-1,pickOf='',bins=[];
function drawGraph(merged,rows,ids,a0,a1,now,sum){
  $('graph').hidden=!sum;$('gbtn').setAttribute('aria-expanded',graph);$('plot').hidden=!graph;if(!sum||!graph)return;
  const id=[mode,a0,filter].join();if(id!==pickOf){pickOf=id;pick=-1}
  const on=new Set(ids.map(a=>a.id)),H1=H,add=(b,a,v)=>{if(on.has(a)&&v>0){b.p[a]=(b.p[a]||0)+v;b.v+=v}},A=new Date(a0);bins=[];
  if(mode==='d'){for(let h=0;h<24;h++){const s=new Date(A.getFullYear(),A.getMonth(),A.getDate(),h).getTime(),b={v:0,p:{},t:h%6?'':h+'時',n:h+'時台',s};for(const x of rows)add(b,x.a,Math.min(x.e,s+H1)-Math.max(x.s,s));bins.push(b)}}
  else if(mode==='y')for(let m=0;m<12;m++){const k=A.getFullYear()+'-'+p2(m+1),b={v:0,p:{},t:m%2?'':m+1+'月',n:(m+1)+'月',to:'m',k:k+'-01',s:new Date(A.getFullYear(),m,1).getTime()};for(const d in merged)if(d.startsWith(k))for(const a in merged[d])add(b,a,merged[d][a]);bins.push(b)}
  else for(let t=a0;t<a1;t=midnight(t,1)){const k=key(t),D=new Date(t),b={v:0,p:{},t:mode==='w'?'日月火水木金土'[D.getDay()]+'<br>'+D.getDate():D.getDate()===1||D.getDate()%5===0&&D.getDate()<30?D.getDate()+'':'',n:k===key(now)?'今日':jp(k),to:'d',k,s:t};for(const a in merged[k])add(b,a,merged[k][a]);bins.push(b)}
  const max=Math.max(...bins.map(b=>b.v)),M=60e3,step=mode==='d'?30*M:[10,15,30,60,120,180,240,360,480,720,1440,3000,6000,12000,30000].map(x=>x*M).find(x=>max/x<=3)??max/3,top=mode==='d'?Math.max(2,Math.ceil(max/step))*step:Math.max(1,Math.ceil(max/step))*step;
  const lb=mode==='w'?42:26;$('bars').style.height=180+lb+'px';$('bars').style.setProperty('--lb',lb+'px');let grid='';for(let v=0;v<=top;v+=step)grid+=`<i style="bottom:${lb+170*v/top}px"><em>${v?dur(v):'0'}</em></i>`;
  $('bars').className='m'+mode;
  $('bars').innerHTML=grid+bins.map((b,i)=>`<div class="col${i===pick?' on':''}${b.s<=now&&now<(bins[i+1]?.s??a1)?' now':''}"><div>${ids.filter(a=>b.p[a.id]).map(a=>`<s class="${colorOf(a)}" style="height:${b.p[a.id]/top*100}%"></s>`).reverse().join('')}</div><span><q>${b.t}</q></span></div>`).join('');
  const b=bins[pick],from=Math.min(...sessions.filter(x=>!filter||x.a===filter).map(x=>x.s),now), /* 平均は、最初の記録がある日(月)から今日までで割る */
    past=bins.filter((b,i)=>b.s<=now&&(bins[i+1]?.s??a1)>from),best=bins.reduce((x,y)=>y.v>x.v?y:x);
  let s7=0,n7=0;if(mode==='d')for(let i=0;i<7;i++){const t=midnight(a0,-i);if(midnight(t,1)<=from)break;n7++;const w=merged[key(t)];for(const a in w)if(!filter||a===filter)s7+=w[a]}n7=n7||1;
  $('read').innerHTML=b?`<b>${esc(b.n)}</b><strong>${dur(b.v)}</strong>${b.to&&b.v?`<button class="text" data-go>${b.to==='d'?'この日を見る':'この月を見る'}</button>`:''}<small>${ids.length>1&&b.v?ids.filter(a=>b.p[a.id]).map(a=>`<i class="${colorOf(a)}"></i>${esc(a.name)} ${dur(b.p[a.id])}`).join('　'):''}</small>`
    :mode==='d'?`<b>${n7<7?'これまで':'この日までの7日間'}の1日平均</b><strong>${dur(s7/n7)}</strong><small>棒を押すと内訳が出ます</small>`
    :`<b>${mode==='y'?'1か月平均':'1日平均'}</b><strong>${dur(sum/past.length)}</strong><small>棒を押すと内訳が出ます</small>`;
  $('bars').setAttribute('aria-label',spanName(a0,a1)+'の棒グラフ。最も多いのは'+best.n+'の'+dur(best.v));
}
function drawSpan(merged,now){
  const [a0,a1]=range(),k0=key(a0),k1=key(a1),days=Object.keys(merged).filter(k=>k>=k0&&k<k1).sort().reverse(),r=live(),d={};
  for(const k of days)for(const a in merged[k])d[a]=(d[a]||0)+merged[k][a];
  const ids=acts.filter(a=>d[a.id]&&(!filter||a.id===filter)).sort((a,b)=>d[b.id]-d[a.id]),sum=ids.reduce((s,a)=>s+d[a.id],0);
  for(const b of $('spans').children)b.setAttribute('aria-pressed',b.dataset.m===mode);
  text('date',spanName(a0,a1));text('ago',ago(a0));text('sum',dur(sum));$('addlog').hidden=!acts.length||mode!=='d';
  for(const [id,n] of [['prev',-1],['next',1]]){const [x,y]=range(mode,key(near(n)));$(id).disabled=n<0?a0<=oldest():a1>now;const nm=spanName(x,y).replace(/^\d+年(?=\d+[/月])/,'').replace(/（.*/,'').replace(/ /g,'');$(id).lastElementChild.textContent=nm;$(id).setAttribute('aria-label',(n<0?'前へ ':'次へ ')+nm)}
  const cur=now>=a0&&now<a1,from=trail.at(-1);$('today').hidden=cur;text('today',{d:'今日',w:'今週',m:'今月',y:'今年'}[mode]+'へ');$('back').hidden=!from;text('back',from?'‹ '+from.name+'に戻る':'');$('jump').hidden=!from;
  if(slide){const e=$('body');e.classList.remove('L','R');void e.offsetWidth;e.classList.add(slide<0?'L':'R');slide=0}
  const color=colorOf,one=filter||acts.length<2;
  $('mix').hidden=one||ids.length<2;$('mix').innerHTML=ids.map(a=>`<i class="${color(a)}" style="flex-grow:${d[a.id]}"></i>`).join('');
  const rows=mode!=='d'?[]:[...sessions,...(r?[r]:[])].filter(x=>x.s<a1&&x.e>a0).sort((a,b)=>b.s-a.s);
  /* 日なら1回ごとの記録、週と月なら日ごと、年なら月ごと */
  const inner=(a,g)=>{
    if(mode==='d')return logRows(rows.filter(x=>x.a===a),a0,a1,g);
    if(mode==='y'){const m={};for(const k of days)if(merged[k][a])m[k.slice(0,7)]=(m[k.slice(0,7)]||0)+merged[k][a];return Object.keys(m).map(k=>`<li><button data-to="m" data-k="${k}-01"><span>${+k.slice(5)}月</span><b>${dur(m[k])}</b></button></li>`).join('')}
    return days.filter(k=>merged[k][a]).map(k=>`<li><button data-to="d" data-k="${k}"><span>${k===key(now)?'今日':jp(k)}</span><b>${dur(merged[k][a])}</b></button></li>`).join('');
  };
  drawGraph(merged,rows,ids,a0,a1,now,sum);
  $('log').innerHTML=!ids.length?'<li class="none">記録はありません</li>':one?inner(ids[0].id,'one'):ids.map(a=>{const o=opened.has(a.id),on=r?.a===a.id&&now<a1&&now>=a0;
    return`<li class="grp"><button data-g="${esc(a.id)}" aria-expanded="${o}"><i class="${color(a)}"></i><b>${esc(a.name)}</b><small>${on?'計測中':''}</small><span>${dur(d[a.id])}</span>${ICON.down}</button>${o?`<ul>${inner(a.id,a.id)}</ul>`:''}</li>`}).join('');
}
function drawLog(){
  const now=Date.now(),today=midnight(now);
  $('chips').innerHTML=[{id:'',name:'すべて'},...acts].map(a=>`<button data-id="${esc(a.id)}" aria-pressed="${a.id===filter}">${esc(a.name)}</button>`).join('');
  const first=Math.min(midnight(now,-364),...sessions.map(x=>x.s)),start=midnight(first,-new Date(first).getDay());
  const merged={};for(const k in byDay)merged[k]=byDay[k];
  const r=live();if(r){const t={};count(r,{},t);for(const k in t)merged[k]=dayOf(k)}
  const [r0,r1]=range(),rk0=key(r0),rk1=key(r1),part=mode!=='d';let cells='',months='',i=0,last=-9;
  for(let t=start;t<=today;t=midnight(t,1),i++){
    const k=key(t),d=merged[k]||{},v=filter?d[filter]||0:Object.values(d).reduce((a,b)=>a+b,0),D=new Date(t),col=Math.floor(i/7);
    cells+=`<button data-k="${k}" class="v${level(v)}${part&&(k<rk0||k>=rk1)?' out':''}" aria-pressed="${k===day&&(!part||pick>=0)}" title="${jp(k)} ${dur(v)}" aria-label="${jp(k)} ${dur(v)}" tabindex="${k===day?0:-1}"></button>`;
    if(D.getDate()===1&&col-last>2){months+=`<span style="left:calc(${col}*(var(--c) + var(--g)))">${D.getMonth()===0?D.getFullYear()+'年':D.getMonth()+1+'月'}</span>`;last=col}
  }
  const focus=document.activeElement?.dataset?.k;
  $('cells').innerHTML=cells;$('months').innerHTML=months;
  if(focus)$('cells').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  /* マスが半分だけ見えないよう、幅にぴったり収まる大きさにする */
  const wide=innerWidth>=1000,g0=wide?3:4,c0=wide?14:18,room=$('heat').clientWidth-$('days').offsetWidth-10,n0=Math.floor((room+g0)/(c0+g0));if(n0>0)$('heat').style.setProperty('--c',(room-(n0-1)*g0)/n0+'px');
  if(heatKey!==start+''){heatKey=start+'';$('scr').scrollLeft=1e6}
  const look=mode+rk0;if(look!==lookAt){lookAt=look;const z=[...$('cells').children],p=z.findIndex(x=>x.dataset.k>=rk0),q=z.findLastIndex(x=>x.dataset.k<rk1),S=$('scr'),L=z[Math.max(0,p)]?.offsetLeft??0,R=(z[q]?.offsetLeft??0)+(z[0]?.offsetWidth??0);if(R>S.scrollLeft+S.clientWidth||L<S.scrollLeft&&mode!=='y')S.scrollLeft=R-S.clientWidth+2}
  $('scr').onscroll?.();
  drawSpan(merged,now);
}

/* 入力 */
const num=v=>parseFloat(v.normalize('NFKC').replace(/,/g,''));
function readAct(f,n,g){const nm=$(n).value.trim(),h=num($(g).value);const e=!nm?'作業名を入力してください。':!(h>0&&h<=99999)?'目標時間は0より大きい数字で入力してください。':'';err(f,e);return e?null:{name:nm,goal:Math.round(h*H)}}
function err(f,m){const e=$(f).querySelector('.err');e.textContent=m;e.hidden=!m}
let editing=null,armed=false;
function openAct(a){editing=a;armed=false;err('f-act','');$('act-due').value=a?.due||yearEnd();$('act-warn').value=String(a?.warn??0);$('act-h').textContent=a?'作業を編集':'作業を追加';$('act-name').value=a?.name??'';$('act-goal').value=a?+(a.goal/H).toFixed(2):'';$('act-del').hidden=!a;$('act-del').textContent='この作業を削除';$('d-act').showModal()}
const local=t=>key(t)+'T'+p2(new Date(t).getHours())+':'+p2(new Date(t).getMinutes());
function openSes(x){
  editing=x;armed=false;err('f-ses','');$('ses-h').textContent=x?'記録を編集':'記録を追加';
  $('ses-act').innerHTML=acts.map(a=>`<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
  const isToday=day===key(Date.now()),[y,m,d]=day.split('-').map(Number),e=x?x.e:isToday?Date.now():new Date(y,m-1,d,13).getTime();
  $('ses-act').value=x?.a??(filter||sel);$('ses-s').value=local(x?x.s:Math.max(e-H,new Date(y,m-1,d).getTime()));$('ses-e').value=local(e);
  $('ses-del').hidden=!x;$('ses-del').textContent='この記録を削除';$('d-ses').showModal();
}
function create(v){const id=uid();sel=id;store.set('sel',id);act({k:'act',id,v:{...v,at:Date.now()}})}
$('f-first').onsubmit=e=>{e.preventDefault();const v=readAct('f-first','first-name','first-goal');if(v){create(v);scrollTo(0,0)}};
$('f-act').onsubmit=e=>{e.preventDefault();const v=readAct('f-act','act-name','act-goal');if(!v)return;
  const dv=$('act-due').value;v.due=dv&&!(dv===yearEnd()&&!editing?.due)?dv:'';v.warn=+$('act-warn').value;
  if(v.warn&&APP)APP.askNotify();
  if(v.warn&&window.Notification?.permission==='default')Notification.requestPermission().catch(()=>{});$('d-act').close();editing?act({k:'act',id:editing.id,v}):create(v)};
$('act-del').onclick=e=>{if(!armed){armed=true;e.target.textContent='累計と記録も消えます。もう一度押すと削除';return}
  $('d-act').close();act(...(st.timer.a===editing.id?stopOps(Date.now()):[]),{k:'act',id:editing.id,v:{del:true}})};
$('f-ses').onsubmit=e=>{e.preventDefault();
  const x=editing;let s=new Date($('ses-s').value).getTime(),n=new Date($('ses-e').value).getTime();
  if(x&&local(x.s)===$('ses-s').value)s=x.s;if(x&&local(x.e)===$('ses-e').value)n=x.e;
  const m=!(s&&n)?'開始と終了を入力してください。':n<=s?'終了は開始より後にしてください。':n>Date.now()+60e3?'未来の時刻は記録できません。':'';
  err('f-ses',m);if(m)return;
  const to=key(s).slice(0,7),id=x?.id??uid();$('d-ses').close();day=key(s);
  act(...(x&&x.m!==to?[{k:'ses',m:x.m,id,v:null}]:[]),{k:'ses',m:to,id,v:{a:$('ses-act').value,s,e:n}})};
$('ses-del').onclick=e=>{if(!armed){armed=true;e.target.textContent='もう一度押すと削除';return}$('d-ses').close();act({k:'ses',m:editing.m,id:editing.id,v:null})};
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close();
$('alert').onclick=()=>{const id=$('alert').dataset.id;if(id){toggle(id);scrollTo(0,0)}};
$('add').onclick=()=>openAct(null);$('edit').onclick=()=>openAct(acts.find(a=>a.id===sel));$('addlog').onclick=()=>openSes(null);
$('go').onclick=()=>toggle(sel);
$('list').onclick=e=>{const id=e.target.closest('li')?.dataset.id;if(!id)return;if(e.target.closest('.play'))toggle(id);else if(e.target.closest('.pick')){sel=id;store.set('sel',id);tick();saveCard()}};
$('chips').onclick=e=>{const b=e.target.closest('button');if(b){filter=b.dataset.id;drawLog();
  toSpan()}};
$('cells').onclick=e=>{const k=e.target.dataset.k;if(k){if(mode==='d'){day=k;trail=[];drawLog()}else{const y=scrollY;go('d',k);scrollTo(0,y)}}};
$('cells').onkeydown=e=>{const n={ArrowLeft:-7,ArrowRight:7,ArrowUp:-1,ArrowDown:1}[e.key];if(!n)return;e.preventDefault();const c=[...$('cells').children],t=c[c.indexOf(document.activeElement)+n];if(t){day=t.dataset.k;drawLog();$('cells').querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest',inline:'nearest'})}};
$('spans').onclick=e=>{const m=e.target.dataset.m;if(m&&m!==mode){trail=[];mode=m;store.set('span',m);drawLog()}};
$('gbtn').onclick=()=>{graph=!graph;pick=-1;store.set('graph',graph);drawLog();if(graph)$('graph').scrollIntoView({block:'nearest'})};
/* 棒は細いので、縦の帯のどこを押しても、なぞっても選べる */
const choose=e=>{const c=[...$('bars').querySelectorAll('.col')],i=c.findIndex(x=>e.clientX<x.getBoundingClientRect().right),n=i<0?c.length-1:i;if(n!==pick){pick=n;carry();drawLog()}};
/* 選んだ棒の日を基準にするので、月で15日を選んでから週にすると、15日を含む週になる */
const carry=()=>{const b=bins[pick];if(b?.k&&b.s<=Date.now())day=b.to==='m'?anchor(b.s,'m'):b.k};
$('bars').onpointerdown=choose;$('bars').onpointermove=e=>{if(e.pointerType==='mouse'||e.buttons)choose(e)};
$('bars').onkeydown=e=>{const n={ArrowLeft:-1,ArrowRight:1}[e.key];if(n){e.preventDefault();pick=Math.min(bins.length-1,Math.max(0,pick+n));carry();drawLog()}};
$('read').onclick=e=>{const b=bins[pick];if(e.target.dataset.go!==undefined&&b)go(b.to,b.to==='m'?day:b.k)};
$('back').onclick=back;$('today').onclick=()=>{day=key(Date.now());slide=1;drawLog()};
/* 横に払って前後へ。グラフの上では棒をなぞる操作を優先する */
{let p=null;const z=$('body');
z.addEventListener('pointerdown',e=>{p=e.pointerType!=='mouse'&&!e.target.closest('#bars')?[e.clientX,e.clientY,e.timeStamp]:null});
z.addEventListener('pointerup',e=>{if(!p)return;const x=e.clientX-p[0],y=e.clientY-p[1];if(Math.abs(x)>60&&Math.abs(x)>2*Math.abs(y)&&e.timeStamp-p[2]<700){swiped=e.timeStamp;move(x>0?-1:1)}p=null});
z.addEventListener('pointercancel',()=>p=null);
z.addEventListener('click',e=>{if(swiped&&e.timeStamp-swiped<60)e.stopPropagation()},true)}
$('prev').onclick=()=>move(-1);$('next').onclick=()=>move(1);
$('log').onclick=e=>{const to=e.target.closest('[data-to]');if(to){const m=to.dataset.to;go(m,m==='m'?anchor(new Date(to.dataset.k+'T00:00').getTime(),'m'):to.dataset.k);return}
  const g=e.target.closest('button')?.dataset.g;if(g){opened.has(g)?opened.delete(g):opened.add(g);drawLog();[...$('log').querySelectorAll('[data-g]')].find(b=>b.dataset.g===g)?.focus({preventScroll:true});return}
  const id=e.target.closest('button')?.dataset.id,x=sessions.find(x=>x.id===id);if(x)openSes(x)};
function show(t){if(t==='log'){heatKey='';day=key(Date.now());trail=[]}tab=t;for(const n of ['timer','log'])$('t-'+n).setAttribute('aria-selected',n===t);draw();scrollTo(0,0)}
$('t-timer').onclick=()=>show('timer');$('t-log').onclick=()=>show('log');

/* 止め忘れの確認 */
const LONG=5*H;
function checkLong(){
  const t=st.timer;if(!t.on||document.hidden||document.querySelector('dialog[open]'))return;
  const c=store.get('long',null),since=c?.id===t.id?c.t:t.s;if(Date.now()-since<LONG)return;
  err('f-long','');text('long-t','「'+name(t.a)+'」を'+jp(key(t.s))+hm(t.s)+'から'+dur(Date.now()-t.s)+'計測しています。');
  $('long-e').value=local(Math.max(t.s+H,since));$('d-long').dataset.id=t.id;$('d-long').showModal();
}
const still=()=>store.set('long',{id:$('d-long').dataset.id,t:Date.now()});
$('long-go').onclick=()=>{still();$('d-long').close()};
$('d-long').oncancel=still;
$('f-long').onsubmit=e=>{e.preventDefault();const t=st.timer;if(!t.on||t.id!==$('d-long').dataset.id){$('d-long').close();return}
  const n=new Date($('long-e').value).getTime(),m=!n?'時刻を入力してください。':n<=t.s?'開始より後の時刻にしてください。':n>Date.now()+60e3?'未来の時刻は指定できません。':'';
  err('f-long',m);if(m)return;$('d-long').close();act(...stopOps(Math.min(n,Date.now())))};

/* アカウント */
function loginErr(m){err('login',m)}
for(const b of document.querySelectorAll('[data-login]'))b.onclick=async()=>{
  loginErr('');if(!cloud.ready){loginErr('準備中です。通信状態を確認して、もう一度押してください。');cloud.start(onUser);return}
  try{await cloud.login()}
  catch(e){if(!/popup-closed|cancelled-popup/.test(e?.code))loginErr(/popup-blocked/.test(e?.code)?'ログイン画面がブロックされました。ポップアップを許可してください。':'ログインできませんでした。時間をおいてもう一度お試しください。')}
};
$('logout').onclick=async()=>{
  $('d-set').close();
  if(ops.length){text('note','まだ保存できていない記録があります。通信できる状態で、もう一度押してください。');$('note').hidden=false;scrollTo(0,0);sync();return}
  gen++;cfg=null;store.set('cfg',null);base={acts:{},months:{},timer:{}};ops=[];state='';fresh=false;keep();derive();saveCard();
  show('timer');try{await cloud.logout()}catch{}
};

/* PC: スペースキーで開始と停止 */
addEventListener('keydown',e=>{if(e.code!=='Space'||e.repeat||tab!=='timer'||!sel||document.querySelector('dialog[open]')||e.target.closest?.('button,input,select,a'))return;e.preventDefault();toggle(sel)});

/* 左に隠れた月の名前は、文字が欠けて見えるので消す */
const trim=()=>{const x=$('scr').scrollLeft;for(const m of $('months').children)m.style.visibility=m.offsetLeft<x-1?'hidden':''};
$('scr').onscroll=trim;

/* 計測中のタイマー画面だけ、数字が変わる瞬間に1秒に1回。それ以外は1分に1回。アプリが裏にある間は止める */
function beat(){
  clearTimeout(beatAt);if(APP&&document.hidden)return;
  const now=Date.now(),r=live(),a=r&&acts.find(x=>x.id===r.a),m=Math.floor(now/60e3);
  if(!APP){const l=a?a.goal-sumOf(a.id):0,t=a?clock(l>0?l:sumOf(a.id))+' '+a.name:'作業タイマー';if(document.title!==t)document.title=t}
  if(!document.hidden){if(tab==='timer'&&acts.length)tick();if(m!==minute){if(minute){if(tab==='log')drawLog();checkLong();drawAlert()}minute=m}}
  clearTimeout(beatAt);beatAt=setTimeout(beat,r&&(!APP||tab==='timer')?1000-(now-r.s)%1000+8:60e3-now%60e3+20);
}
if(!APP)setInterval(notify,30e3);
/* アプリで画面に戻ったときの描き直しは onNative が1回だけ行う */
document.addEventListener('visibilitychange',()=>{if(APP){if(document.hidden){clearTimeout(beatAt);saveCard()}return}saveCard(true);if(!document.hidden){draw();sync();checkLong()}});
addEventListener('online',()=>{retry=0;cloud.start(onUser);sync()});
addEventListener('storage',e=>{if(/^wt-(base|ops|cfg)$/.test(e.key)&&!busy){base=store.get('base',base);ops=store.get('ops',ops);cfg=store.get('cfg',null);derive();draw()}});

derive();draw();drawCardSw();
/* 通知での操作を取り込んでから、ショートカットの操作をする */
if(CARD)navigator.serviceWorker.addEventListener('message',()=>saveCard());
if(CARD)Promise.race([saveCard(true),new Promise(r=>setTimeout(r,1500))]).then(runQuick);else{saveCard(true);runQuick()}
/* 通知のボタンが押されたとき、画面に戻ったときにアプリ側から呼ばれる */
/* スマホの「戻る」: 記録の中で移った分を戻り、次にタイマーへ、最後にアプリを裏に回す */
for(const b of document.querySelectorAll('.gear'))b.onclick=()=>{drawCardSw();$('mail').textContent=cfg?.mail||'';$('d-set').showModal()};
$('d-set').onclick=e=>{if(e.target===$('d-set')){const r=$('d-set').getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)$('d-set').close()}}; /* 外側を押したら閉じる */
if(APP){
  $('quick').hidden=$('pin').hidden=false;$('ver').textContent='バージョン '+APP.version();$('quick').onclick=()=>$('d-quick').showModal();
  $('pin').onclick=()=>{if(APP.pin())$('d-set').close();else $('pin-t').textContent='ホーム画面を長押しし、「ウィジェット」から WorkOn を選んでください'};
}
if(APP)window.onBack=()=>{const d=document.querySelector('dialog[open]');if(d){if(d.id==='d-long')still();d.close();return true}if(tab==='log'){if(!back())show('timer');return true}return false};
if(APP)window.onNative=()=>{drawCardSw();saveCard(true);draw();sync();checkLong()};
/* 画面を出してから、ログインと同期の部品を読み込む */
requestAnimationFrame(()=>setTimeout(()=>cloud.start(onUser)));setTimeout(()=>cloud.start(onUser),1000);
try{localStorage.removeItem('wt-shas')}catch{}
navigator.storage?.persist?.();
if(!APP&&('serviceWorker' in navigator&&location.protocol==='https:'||location.hostname==='127.0.0.1'))navigator.serviceWorker.register('sw.js');
}
