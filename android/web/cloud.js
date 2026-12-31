'use strict';
/* アプリ用の cloud。ログインはアプリ側が持ち、記録は Firestore の REST API で読み書きする。使い方は ../../cloud.js と同じ */
const cloud=(()=>{
  const API='https://firestore.googleapis.com/v1/',ROOT='projects/'+window.FIREBASE.projectId+'/databases/(default)/documents';
  const enc=v=>v===null||v===undefined?{nullValue:null}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?(Number.isSafeInteger(v)?{integerValue:String(v)}:{doubleValue:v}):typeof v==='object'?{mapValue:{fields:encs(v)}}:{stringValue:String(v)};
  const encs=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,enc(v)]));
  const dec=v=>'mapValue' in v?decs(v.mapValue.fields):'integerValue' in v?Number(v.integerValue):'nullValue' in v?null:v.booleanValue??v.stringValue??v.doubleValue;
  const decs=(f={})=>Object.fromEntries(Object.entries(f).map(([k,v])=>[k,dec(v)]));
  const last=n=>n.slice(n.lastIndexOf('/')+1),dir=u=>ROOT+'/users/'+u+'/data';
  const wait={};let seq=0,change=()=>{},stop=()=>{},again=()=>{},writes=0;
  const fail=(code,m)=>Object.assign(Error(m||code),{code});
  const token=()=>new Promise((ok,ng)=>{const i=++seq;wait[i]=[ok,ng];Native.token(i)});
  async function call(path,body,query=''){
    const r=await fetch(API+path+query,{method:body?'POST':'GET',cache:'no-store',headers:{authorization:'Bearer '+await token(),...(body&&{'content-type':'application/json'})},body:body&&JSON.stringify(body)});
    if(!r.ok){let m='',t='';try{const j=await r.json(),x=j.error??j[0]?.error;m=x?.message??'';t=x?.status}catch{}throw fail(r.status===401||r.status===403?'permission':/FAILED_PRECONDITION|ABORTED|ALREADY_EXISTS/.test(t)?'http-409':'http-'+r.status,'HTTP '+r.status+' '+m.slice(0,160))}return r.json();
  }
  /* have = 前回読んだ内容と版。2回目からは版だけを聞き、変わったものだけ読む。何も変わっていなければ null */
  async function list(u,have){
    const d={},ver={},ask=have?'&mask.fieldPaths=on':'';let page='';
    do{const r=await call(dir(u),null,'?pageSize=300'+ask+(page&&'&pageToken='+encodeURIComponent(page)));for(const x of r.documents??[]){const k=last(x.name);ver[k]=x.updateTime;if(!have)d[k]=decs(x.fields)}page=r.nextPageToken||''}while(page);
    if(!have)return{d,ver};
    const ks=Object.keys(ver),diff=ks.filter(k=>ver[k]!==have.ver[k]);if(!diff.length&&ks.length===Object.keys(have.ver).length)return null;
    for(const k of ks)d[k]=have.d[k];
    if(diff.length)for(const x of await call(ROOT+':batchGet',{documents:diff.map(k=>dir(u)+'/'+k)}))if(x.found){const k=last(x.found.name);d[k]=decs(x.found.fields);ver[k]=x.found.updateTime}else if(x.missing){const k=last(x.missing);delete d[k];delete ver[k]}
    return{d,ver};
  }
  const say=m=>{const e=document.querySelector('#login .err');e.textContent=m;e.hidden=!m};
  window.cloudWhy=()=>say(Native.why());
  const oops=m=>{if(!document.getElementById('login').hidden)say('画面の表示に失敗しました（'+m+'）')};
  addEventListener('error',e=>oops(e.message));addEventListener('unhandledrejection',e=>oops(e.reason?.message??e.reason));
  const user=()=>JSON.parse(Native.user()||'null');
  const c={
    on:true,ready:false,why:'',
    async start(onUser){if(c.ready)return;c.ready=true;change=()=>onUser(user());cloudWhy();change()},
    login(){Native.login()},
    logout(){stop();Native.logout()},
    listen(u,next,bad){
      stop();let on=true,busy=false,more=false,have=null;
      const run=async()=>{
        if(!on||document.hidden)return;if(busy){more=true;return}busy=true;
        /* 読んでいる間に自分が書いたら、古い内容かもしれないので読み直す */
        try{let x,w;do{w=writes;x=await list(u,have)}while(w!==writes);if(on&&x){have=x;next({...x.d})}}catch(e){have=null;if(on&&/permission|unauth/.test(e.code)){say('記録を読み込めませんでした（'+e.message+'）');bad(e)}}
        busy=false;if(more){more=false;run()}
      };
      again=run;const t=setInterval(run,20000);document.addEventListener('visibilitychange',run);
      stop=()=>{on=false;again=()=>{};clearInterval(t);document.removeEventListener('visibilitychange',run)};run();
    },
    /* 利用者のログインでは REST の beginTransaction が断られるので使わない。
       読んだときの版(updateTime)を条件に付けて書き、その間に変わっていたら読み直す */
    async commit(u,names,more,fn){
      for(let n=0;;n++){
        try{
          const d={},ver={},get=async l=>{for(const x of await call(ROOT+':batchGet',{documents:l.map(n=>dir(u)+'/'+n)})){if(x.found){const k=last(x.found.name);d[k]=decs(x.found.fields);ver[k]=x.found.updateTime}}};
          await get(names);const m=more(d);if(m&&!names.includes(m))await get([m]);
          const {out,all}=fn(d),w=Object.entries(out);
          if(w.length){writes++;await call(ROOT+':commit',{writes:w.map(([n,v])=>({update:{name:dir(u)+'/'+n,fields:encs(v)},currentDocument:ver[n]?{updateTime:ver[n]}:{exists:false}}))});writes++}
          c.why='';if(w.length)setTimeout(()=>again()); /* 保存と行き違いに読んだ古い内容が残らないよう、読み直す */
          return all;
        }catch(e){
          if(e.code==='http-409'&&n<5){await new Promise(r=>setTimeout(r,150*2**n+Math.random()*200));continue}
          /* 保存だけが断られたときは、ログイン画面に戻さず理由を出す */
          c.why=/^(HTTP)/.test(e.message)?'まだ保存できていません（'+e.message+'）。記録は端末に残っています。':'';
          if(e.code==='permission'&&/HTTP 403/.test(e.message))e.code='denied';throw e;
        }
      }
    },
    /* アプリ側から呼ばれる */
    got(i,tok,err){const w=wait[i];delete wait[i];if(w)tok?w[0](tok):w[1](fail(err||'offline',err==='unauth'?'ログインの期限切れ':''))},
    signed(){change()},
  };
  return c;
})();
