'use strict';
{
const $=id=>document.getElementById(id), H=3600e3;
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const p2=n=>String(n).padStart(2,'0');
const store={get(k,d){try{return JSON.parse(localStorage.getItem('wt-'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('wt-'+k,JSON.stringify(v))}catch{}}};
const key=t=>{const d=new Date(t);return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())};
const midnight=(t,add=0)=>{const d=new Date(t);return new Date(d.getFullYear(),d.getMonth(),d.getDate()+add).getTime()};
const clock=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/3600)+':'+p2(Math.floor(s/60)%60)+':'+p2(s%60)};
const dur=ms=>{if(ms>0&&ms<60e3)return Math.floor(ms/1000)+'秒';const m=Math.floor(ms/60e3),h=Math.floor(m/60);return h?h+'時間'+(m%60?m%60+'分':''):m+'分'};
const hm=t=>{const d=new Date(t);return d.getHours()+':'+p2(d.getMinutes())};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const ICON={play:'<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M5 2.6v12.8c0 .5.5.8.9.5l9.6-6.4a.6.6 0 0 0 0-1L5.9 2.1a.6.6 0 0 0-.9.5z"/></svg>',stop:'<svg viewBox="0 0 18 18" aria-hidden="true"><rect x="3.5" y="3.5" width="11" height="11" rx="2"/></svg>'};

/* base = 最後に同期した内容, ops = まだ送れていない操作。画面は両方を重ねたもの。
   同期しない設定のときは、操作をそのまま base に取り込む */
let base=store.get('base',null)??{acts:{},months:{},timer:{}}, shas=store.get('shas',{}), ops=store.get('ops',[]);
let cfg=store.get('cfg',null), st, acts=[], sessions=[], total={}, byDay={};
let etag='', state='', busy=false, again=false, retry=0, lastSync=0, old=new Map(), gen=0;
let sel=store.get('sel',null), filter='', day=key(Date.now()), tab='timer';

const put=(x,id,v)=>{const m=key(v?v.s:x.s).slice(0,7);((st.months[m]??={}).s??={})[id]=v};
const has=(x,id,s)=>id in (x?.[key(s).slice(0,7)]?.s??{});
function apply(o){
  const t=st.timer;
  if(o.k==='act')st.acts[o.id]={...st.acts[o.id],...o.v};
  if(o.k==='ses')((st.months[o.m]??={}).s??={})[o.id]=o.v;
  if(o.k==='start'&&!(t.at>o.s)){
    if(t.on&&t.id!==o.id&&!has(st.months,t.id,t.s)&&o.s-t.s>=1000)put(null,t.id,{a:t.a,s:t.s,e:o.s});
    st.timer={on:true,id:o.id,a:o.a,s:o.s,at:o.s};
  }
  if(o.k==='stop'&&t.id===o.id)st.timer={on:false,id:o.id,at:o.e};
}
function derive(){
  st=structuredClone(base);ops.forEach(apply);
  if(st.timer.on&&(has(st.months,st.timer.id,st.timer.s)||!st.acts[st.timer.a]||st.acts[st.timer.a].del))st.timer={on:false};
  acts=Object.entries(st.acts).filter(([,a])=>!a.del).map(([id,a])=>({id,name:String(a.name),goal:+a.goal||0,at:a.at||0})).sort((a,b)=>a.at-b.at);
  const ok=new Set(acts.map(a=>a.id));
  sessions=[];total={};byDay={};
  for(const [m,v] of Object.entries(st.months))for(const [id,x] of Object.entries(v.s||{}))if(x&&ok.has(x.a)&&x.e>x.s)sessions.push({id,m,a:x.a,s:x.s,e:x.e});
  for(const x of sessions)count(x,total,byDay);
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
const keep=()=>{store.set('base',base);store.set('shas',shas);store.set('ops',ops)};
function act(...o){ops.push(...o);derive();if(!cfg){base=st;ops=[]}keep();draw();sync()}

/* GitHubの非公開リポジトリとの同期。acts.json, timer.json, 2027-01.json のように分けて置く */
const api=(p,o={})=>fetch('https://api.github.com/repos/'+cfg.repo+p,{cache:'no-store',...o,headers:{Authorization:'Bearer '+cfg.tok,'X-GitHub-Api-Version':'2022-11-28',Accept:'application/vnd.github+json',...o.headers}});
const fail=s=>Object.assign(new Error('http '+s),{status:s});
const files=x=>({...Object.fromEntries(Object.entries(x.months).map(([m,v])=>[m+'.json',v])),'acts.json':x.acts,'timer.json':x.timer});
const b64=s=>{let o='';for(const c of new TextEncoder().encode(s))o+=String.fromCharCode(c);return btoa(o)};
const MONTH=/^\d{4}-\d\d\.json$/;
async function pull(g){
  const r=await api('/contents/',{headers:etag?{'If-None-Match':etag}:{}});
  if(r.status===304)return;
  let list=[];
  if(r.status===404){if(!(await api('')).ok)throw fail(404)}else if(!r.ok)throw fail(r.status);else list=await r.json();
  const want=list.filter(f=>f.name==='acts.json'||f.name==='timer.json'||MONTH.test(f.name)).filter(f=>f.sha!==shas[f.name]&&!((old.get(f.sha)??0)>Date.now()));
  const got=await Promise.all(want.map(async f=>{const b=await api('/git/blobs/'+f.sha,{headers:{Accept:'application/vnd.github.raw+json'}});if(!b.ok)throw fail(b.status);return[f,await b.json()]}));
  if(g!==gen)return;
  for(const [f,v] of got){
    if(f.name==='acts.json')base.acts=v;else if(f.name==='timer.json')base.timer=v;else base.months[f.name.slice(0,7)]=v;
    shas[f.name]=f.sha;
  }
  etag=[...old.values()].some(t=>t>Date.now())?'':r.headers.get('ETag')||'';
}
async function push(g){
  const n=ops.length;derive();
  const next=structuredClone(st),A=files(next),B=files(base);
  for(const f of Object.keys(A).sort()){
    const body=JSON.stringify(A[f]);if(body===JSON.stringify(B[f]??{}))continue;
    const r=await api('/contents/'+f,{method:'PUT',keepalive:body.length<40000,body:JSON.stringify({message:f.slice(0,-5),content:b64(body),...(shas[f]?{sha:shas[f]}:{})})});
    if(!r.ok)throw fail(r.status);
    const sha=(await r.json()).content.sha;if(g!==gen)return;
    if(shas[f])old.set(shas[f],Date.now()+60e3);old.delete(sha);shas[f]=sha;etag='';
    if(f==='acts.json')base.acts=A[f];else if(f==='timer.json')base.timer=A[f];else base.months[f.slice(0,7)]=A[f];
    keep();
  }
  ops.splice(0,n);
}
let timer=0;
async function sync(){
  if(!cfg)return;if(busy){again=true;return}
  busy=true;clearTimeout(timer);const g=gen;let wait=15000;
  if(state!=='ok')state=state||'busy';
  try{
    for(let i=0;;i++){
      try{await pull(g);if(g!==gen)break;if(ops.length)await push(g);break}
      catch(e){if((e.status===409||e.status===422)&&i<4){etag='';old.clear();await new Promise(r=>setTimeout(r,700*(i+1)));continue}throw e}
    }
    if(g===gen){state='ok';retry=0;lastSync=Date.now()}
  }catch(e){
    if(g===gen){state=e.status===401?'key':e.status===404?'repo':e.status===403&&ops.length?'perm':'wait';etag='';wait=Math.min(300e3,5000*2**retry++)}
  }
  busy=false;if(g===gen){keep();derive();draw()}
  if(again){again=false;sync()}else timer=setTimeout(()=>{if(!document.hidden||ops.length)sync()},wait);
}
/* 手元の内容を「操作」に直す。同期を始めるときと、バックアップの読み込みに使う */
function toOps(x){
  const o=Object.entries(x.acts).map(([id,v])=>({k:'act',id,v}));
  for(const [m,v] of Object.entries(x.months))for(const [id,s] of Object.entries(v.s??{}))o.push({k:'ses',m,id,v:s});
  if(x.timer?.on)o.push({k:'start',id:x.timer.id,a:x.timer.a,s:x.timer.s});
  return o;
}
async function connect(repo,tok){
  const was=cfg;gen++;cfg={repo,tok};let r;
  try{r=await api('')}catch{cfg=was;return'GitHubに接続できません。通信状態を確認してください。'}
  const d=r.ok?await r.json():null;
  const m=r.status===401?'鍵が正しくないか、期限が切れています。':!d?'この鍵では記録を開けません。鍵を作るときに '+repo+' を選んだか確認してください。':!d.private?'このリポジトリは公開されています。記録用には非公開のものを使ってください。':'';
  if(m){cfg=was;return m}
  ops=toOps(st);base={acts:{},months:{},timer:{}};shas={};etag='';old.clear();state='busy';retry=0;
  store.set('cfg',cfg);keep();busy=false;await sync();
  return state==='perm'?'鍵に書き込みの権限がありません。ContentsをRead and writeにしてください。':'';
}

/* 操作 */
function stopOps(now){const t=st.timer;if(!t.on)return[];const o=[];if(now-t.s>=1000)o.push({k:'ses',m:key(t.s).slice(0,7),id:t.id,v:{a:t.a,s:t.s,e:now}});o.push({k:'stop',id:t.id,e:now});return o}
function toggle(a){
  const now=Date.now(),same=st.timer.on&&st.timer.a===a;
  sel=a;store.set('sel',sel);
  act(...stopOps(now),...(same?[]:[{k:'start',id:uid(),a,s:now+1}]));
}

/* 表示 */
const text=(id,v)=>{const e=$(id);if(e.textContent!==v)e.textContent=v};
const SYNC={ok:'接続済み',busy:'接続中',wait:'未接続',key:'鍵の期限切れ',repo:'記録が見つかりません',perm:'鍵の権限が不足'};
const name=a=>acts.find(x=>x.id===a)?.name??'';
let listHtml='',urlMsg='';
function draw(){
  const bad=cfg&&(['key','repo','perm'].includes(state)||state==='wait'&&ops.length);
  const msg=urlMsg?urlMsg:!bad?'':state==='wait'?'オフラインです。接続が戻ると自動で保存します。':'記録を保存先に送れていません。「スマホとPCで使う」で接続を解除し、鍵を作り直してください。';
  text('note',msg);$('note').hidden=!msg;
  text('sync',cfg?SYNC[state]||'':'この端末だけに保存');
  $('first').hidden=!!acts.length;$('work').hidden=!acts.length;
  $('p-timer').hidden=tab!=='timer';$('p-log').hidden=tab!=='log';
  if($('d-set').open)drawSet();
  if(acts.length){
    const html=acts.map(a=>`<li data-id="${esc(a.id)}"><button class="pick"><span><b>${esc(a.name)}</b><small></small></span><span class="bar"><i></i></span></button><button class="play"></button></li>`).join('');
    if(html!==listHtml)$('list').innerHTML=listHtml=html;
    tick();
  }
  if(tab==='log')drawLog();
}
function tick(){
  const a=acts.find(x=>x.id===sel);if(!a)return;
  const on=!!st.timer.on&&st.timer.a===a.id,t=sumOf(a.id),left=a.goal-t,pct=x=>Math.min(100,sumOf(x.id)/x.goal*100)+'%';
  text('name',a.name);text('cap',left>0?'残り':dur(a.goal)+'達成');text('big',clock(left>0?left:t));
  $('prog').style.width=pct(a);
  text('s-day',dur(dayOf(key(Date.now()),a.id)));text('l-sum',left>0?'累計':'達成後');text('s-sum',left>0?dur(t):'+'+dur(-left));text('s-goal',dur(a.goal));
  text('go',on?'停止':'開始');$('go').classList.toggle('run',on);
  text('pace',pace(a,left));
  for(const li of $('list').children){
    const x=acts.find(x=>x.id===li.dataset.id),r=st.timer.on&&st.timer.a===x.id,l=x.goal-sumOf(x.id);
    li.className=(x.id===sel?'sel ':'')+(r?'live':'');
    li.querySelector('.pick').setAttribute('aria-pressed',x.id===sel);
    li.querySelector('small').textContent=l>0?(r?clock(l):'残り '+dur(l)):'達成 '+(r?clock(x.goal-l):dur(x.goal-l));
    li.querySelector('.bar i').style.width=pct(x);
    const b=li.querySelector('.play'),s=r?'stop':'play';
    if(b.dataset.s!==s){b.dataset.s=s;b.innerHTML=ICON[s];b.setAttribute('aria-label',x.name+(r?'を停止':'を開始'))}
  }
}
/* 直近4週間の平均から達成時期を見積もる */
function pace(a,left){
  if(left<=0)return'';
  const now=Date.now(),mine=sessions.filter(x=>x.a===a.id);if(!mine.length)return'';
  const from=Math.max(midnight(now,-28),midnight(Math.min(...mine.map(x=>x.s)))),days=(now-from)/864e5;if(days<3)return'';
  const sum=mine.reduce((t,x)=>t+Math.max(0,x.e-Math.max(x.s,from)),0);if(!sum)return'';
  const n=left/(sum/days);if(n>365*30)return'';
  const d=new Date(now+n*864e5),y=d.getFullYear();
  return'今のペースなら'+(y!==new Date().getFullYear()?y+'年':'')+(d.getMonth()+1)+'月'+(n<60?d.getDate()+'日':'')+'に達成';
}
const level=ms=>ms<60e3?0:ms<H?1:ms<2*H?2:ms<4*H?3:ms<6*H?4:5;
const jp=k=>{const [y,m,d]=k.split('-').map(Number),w='日月火水木金土'[new Date(y,m-1,d).getDay()];return(y!==new Date().getFullYear()?y+'年':'')+m+'月'+d+'日（'+w+'）'};
let heatKey='';
function drawLog(){
  const now=Date.now(),today=midnight(now);
  $('chips').innerHTML=[{id:'',name:'すべて'},...acts].map(a=>`<button data-id="${esc(a.id)}" aria-pressed="${a.id===filter}">${esc(a.name)}</button>`).join('');
  const first=Math.min(midnight(now,-364),...sessions.map(x=>x.s)),start=midnight(first,-new Date(first).getDay());
  const merged={};for(const k in byDay)merged[k]=byDay[k];
  const r=live();if(r){const t={};count(r,{},t);for(const k in t)merged[k]=dayOf(k)}
  let cells='',months='',i=0,last=-9;
  for(let t=start;t<=today;t=midnight(t,1),i++){
    const k=key(t),d=merged[k]||{},v=filter?d[filter]||0:Object.values(d).reduce((a,b)=>a+b,0),D=new Date(t),col=Math.floor(i/7);
    cells+=`<button data-k="${k}" class="v${level(v)}" aria-pressed="${k===day}" title="${jp(k)} ${dur(v)}" aria-label="${jp(k)} ${dur(v)}" tabindex="${k===day?0:-1}"></button>`;
    if(D.getDate()===1&&col-last>2){months+=`<span style="left:calc(${col}*(var(--c) + var(--g)))">${D.getMonth()===0?D.getFullYear()+'年':D.getMonth()+1+'月'}</span>`;last=col}
  }
  const focus=document.activeElement?.dataset?.k;
  $('cells').innerHTML=cells;$('months').innerHTML=months;
  if(focus)$('cells').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  if(heatKey!==start+''){heatKey=start+'';$('scr').scrollLeft=1e6}
  const N=new Date(now),from=(t0)=>{let s=0;for(const k in merged)if(k>=key(t0)&&k<=key(now))s+=filter?merged[k][filter]||0:Object.values(merged[k]).reduce((a,b)=>a+b,0);return dur(s)};
  text('r-w',from(midnight(now,-N.getDay())));text('r-m',from(new Date(N.getFullYear(),N.getMonth(),1)));text('r-y',from(new Date(N.getFullYear(),0,1)));
  $('sums').innerHTML=acts.filter(a=>!filter||a.id===filter).map(a=>{const s=sumOf(a.id),w=Math.min(100,a.goal/Math.max(s,a.goal)*100),o=s>a.goal;
    return`<div><span>${esc(a.name)}<b>${dur(s)} <em>/ ${dur(a.goal)}</em></b></span><span class="bar" style="display:flex"><i style="width:${o?w:s/a.goal*100}%"></i>${o?`<i class="over" style="width:${100-w}%"></i>`:''}</span></div>`}).join('');
  const d=dayOf(day),ids=acts.filter(a=>d[a.id]&&(!filter||a.id===filter)),sum=ids.reduce((s,a)=>s+d[a.id],0);
  text('date',day===key(now)?'今日':jp(day));text('sum',dur(sum));$('addlog').hidden=!acts.length;
  $('split').hidden=ids.length<2;
  $('split').innerHTML=ids.sort((a,b)=>d[b.id]-d[a.id]).map(a=>`<div><span>${esc(a.name)}<b>${dur(d[a.id])}</b></span><span class="bar" style="margin:0"><i style="width:${d[a.id]/sum*100}%"></i></span></div>`).join('');
  const [y,m,dd]=day.split('-').map(Number),a0=new Date(y,m-1,dd).getTime(),a1=midnight(a0,1);
  const rows=[...sessions,...(r?[r]:[])].filter(x=>x.s<a1&&x.e>a0&&(!filter||x.a===filter)).sort((a,b)=>b.s-a.s);
  $('log').innerHTML=rows.map(x=>{const s=Math.max(x.s,a0),e=Math.min(x.e,a1),c=`<b>${esc(name(x.a))}</b><span>${hm(s)}–${x.live?'計測中':e===a1?'24:00':hm(e)}</span><span>${dur(e-s)}</span>`;return`<li>${x.live?`<p>${c}</p>`:`<button data-id="${esc(x.id)}">${c}</button>`}</li>`}).join('');
}

/* 入力 */
const num=v=>parseFloat(v.normalize('NFKC').replace(/,/g,''));
function readAct(f,n,g){const nm=$(n).value.trim(),h=num($(g).value);const e=!nm?'作業名を入力してください。':!(h>0&&h<=99999)?'目標時間は0より大きい数字で入力してください。':'';err(f,e);return e?null:{name:nm,goal:Math.round(h*H)}}
function err(f,m){const e=$(f).querySelector('.err');e.textContent=m;e.hidden=!m}
let editing=null,armed=false;
function openAct(a){editing=a;armed=false;err('f-act','');$('act-h').textContent=a?'作業を編集':'作業を追加';$('act-name').value=a?.name??'';$('act-goal').value=a?+(a.goal/H).toFixed(2):'';$('act-del').hidden=!a;$('act-del').textContent='この作業を削除';$('d-act').showModal()}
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
$('f-act').onsubmit=e=>{e.preventDefault();const v=readAct('f-act','act-name','act-goal');if(!v)return;$('d-act').close();editing?act({k:'act',id:editing.id,v}):create(v)};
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
$('add').onclick=()=>openAct(null);$('edit').onclick=()=>openAct(acts.find(a=>a.id===sel));$('addlog').onclick=()=>openSes(null);
$('go').onclick=()=>toggle(sel);
$('list').onclick=e=>{const id=e.target.closest('li')?.dataset.id;if(!id)return;if(e.target.closest('.play'))toggle(id);else if(e.target.closest('.pick')){sel=id;store.set('sel',id);tick()}};
$('chips').onclick=e=>{const b=e.target.closest('button');if(b){filter=b.dataset.id;drawLog()}};
$('cells').onclick=e=>{const k=e.target.dataset.k;if(k){day=k;drawLog()}};
$('cells').onkeydown=e=>{const n={ArrowLeft:-7,ArrowRight:7,ArrowUp:-1,ArrowDown:1}[e.key];if(!n)return;e.preventDefault();const c=[...$('cells').children],t=c[c.indexOf(document.activeElement)+n];if(t){day=t.dataset.k;drawLog();$('cells').querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest',inline:'nearest'})}};
$('log').onclick=e=>{const id=e.target.closest('button')?.dataset.id,x=sessions.find(x=>x.id===id);if(x)openSes(x)};
function show(t){if(t==='log'){heatKey='';day=key(Date.now())}tab=t;for(const n of ['timer','log'])$('t-'+n).setAttribute('aria-selected',n===t);draw();scrollTo(0,0)}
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

/* 専用URL: #k=鍵 を付けたURLを開くだけで接続する。#以降はサーバーには送られない */
const me=/^([^.]+)\.github\.io$/.exec(location.hostname)?.[1],REPO=(me??'me')+'/work-timer-data';
const ios=/iP(hone|ad|od)/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
const myURL=()=>location.origin+location.pathname+'#k='+cfg.tok;
let shown='';
function drawSet(){
  $('set-on').hidden=!cfg;$('f-set').hidden=!!cfg;
  if(!cfg){$('qr').textContent=shown='';return}
  text('set-info',(SYNC[state]||'')+(lastSync?'（最終更新 '+hm(lastSync)+'）':''));
  if(shown!==cfg.tok){shown=cfg.tok;$('qr').innerHTML=qrSVG(myURL())}
}
for(const b of document.querySelectorAll('[data-set]'))b.onclick=()=>{
  err('f-set','');text('bk-msg','');text('set-repo',REPO.split('/')[1]);text('set-copy','URLをコピー');
  $('tok-link').href='https://github.com/settings/personal-access-tokens/new?name=work-timer&description=work-timer&contents=write&expires_in=366'+(me?'&target_name='+me:'');
  drawSet();$('d-set').showModal();
};
$('f-set').onsubmit=async e=>{e.preventDefault();
  const tok=$('set-tok').value.trim();if(!/^\w+$/.test(tok)){err('f-set','鍵を貼り付けてください。');return}
  $('set-go').disabled=true;text('set-go','接続中');const m=await connect(REPO,tok);$('set-go').disabled=false;text('set-go','専用URLを作る');
  if(m){if(state==='perm')disconnect();err('f-set',m)}else{$('set-tok').value='';urlMsg='';keepHash();derive();draw()}};
$('set-copy').onclick=async()=>{try{await navigator.clipboard.writeText(myURL());text('set-copy','コピーしました')}catch{text('set-copy','コピーできません')}};
/* iPhoneは「ホーム画面に追加」したときに保存領域が分かれるので、URLに鍵を残して引き継ぐ。ほかの端末では消す */
function keepHash(){history.replaceState(null,'',ios&&cfg?'#k='+cfg.tok:location.pathname)}
async function fromURL(){
  const tok=/^#k=(\w+)$/.exec(location.hash)?.[1];if(!tok)return;
  if(cfg?.tok===tok){keepHash();return}
  urlMsg='記録を開いています';draw();
  const m=await connect(REPO,tok);if(state==='perm')disconnect();
  urlMsg=m;if(!m)keepHash();derive();draw();
}
addEventListener('hashchange',fromURL);
if(!ios){const l=document.createElement('link');l.rel='manifest';l.href='manifest.webmanifest';document.head.append(l)}

function disconnect(){derive();gen++;cfg=null;state='';base=st;ops=[];shas={};etag='';clearTimeout(timer);busy=false;store.set('cfg',null);keep();derive();draw()}
$('set-off').onclick=()=>{disconnect();keepHash();drawSet()};
$('bk-out').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify({app:'work-timer',v:1,...st})],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='作業タイマー-'+key(Date.now())+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),9000)};
$('bk-in').onclick=()=>$('bk-file').click();
$('bk-file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  try{const x=JSON.parse(await f.text());if(x.app!=='work-timer'||!x.acts||!x.months)throw 0;const o=toOps({acts:x.acts,months:x.months});act(...o);text('bk-msg','読み込みました。')}
  catch{text('bk-msg','このファイルは読み込めません。書き出したバックアップを選んでください。')}};

/* PC: スペースキーで開始と停止 */
addEventListener('keydown',e=>{if(e.code!=='Space'||e.repeat||tab!=='timer'||!sel||document.querySelector('dialog[open]')||e.target.closest?.('button,input,select,a'))return;e.preventDefault();toggle(sel)});

let minute=0;
setInterval(()=>{
  const r=live(),a=r&&acts.find(x=>x.id===r.a),l=a?a.goal-sumOf(a.id):0,t=a?clock(l>0?l:sumOf(a.id))+' '+a.name:'作業タイマー';if(document.title!==t)document.title=t;
  if(document.hidden)return;const m=Math.floor(Date.now()/60e3);if(tab==='timer'&&acts.length)tick();
  if(m!==minute){if(tab==='log')drawLog();checkLong()}minute=m},250);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){draw();sync();checkLong()}});
addEventListener('online',()=>{retry=0;sync()});
addEventListener('storage',e=>{if(/^wt-(base|ops|cfg)$/.test(e.key)&&!busy){base=store.get('base',base);shas=store.get('shas',shas);ops=store.get('ops',ops);cfg=store.get('cfg',null);derive();draw()}});

derive();draw();fromURL();sync();
navigator.storage?.persist?.();
if('serviceWorker' in navigator&&location.protocol==='https:'||location.hostname==='127.0.0.1')navigator.serviceWorker.register('sw.js');
}
