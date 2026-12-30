'use strict';
/* アプリ用の cloud。ログインはアプリ側が持ち、記録は Firestore の REST API で読み書きする。使い方は ../../cloud.js と同じ */
const cloud=(()=>{
  const API='https://firestore.googleapis.com/v1/',ROOT='projects/'+window.FIREBASE.projectId+'/databases/(default)/documents';
  const enc=v=>v===null||v===undefined?{nullValue:null}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?(Number.isSafeInteger(v)?{integerValue:String(v)}:{doubleValue:v}):typeof v==='object'?{mapValue:{fields:encs(v)}}:{stringValue:String(v)};
  const encs=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,enc(v)]));
  const dec=v=>'mapValue' in v?decs(v.mapValue.fields):'integerValue' in v?Number(v.integerValue):'nullValue' in v?null:v.booleanValue??v.stringValue??v.doubleValue;
  const decs=(f={})=>Object.fromEntries(Object.entries(f).map(([k,v])=>[k,dec(v)]));
  const last=n=>n.slice(n.lastIndexOf('/')+1),dir=u=>ROOT+'/users/'+u+'/data';
  const wait={};let seq=0,change=()=>{},stop=()=>{},writes=0;
  const fail=(code,m)=>Object.assign(Error(m||code),{code});
  const token=()=>new Promise((ok,ng)=>{const i=++seq;wait[i]=[ok,ng];Native.token(i)});
  async function call(path,body,query=''){
    const r=await fetch(API+path+query,{method:body?'POST':'GET',cache:'no-store',headers:{authorization:'Bearer '+await token(),...(body&&{'content-type':'application/json'})},body:body&&JSON.stringify(body)});
    if(!r.ok){let m='';try{const j=await r.json();m=(j.error??j[0]?.error)?.message??''}catch{}throw fail(r.status===401||r.status===403?'permission':'http-'+r.status,'HTTP '+r.status+' '+m.slice(0,160))}return r.json();
  }
  async function list(u){
    const d={};let page='';
    do{const r=await call(dir(u),null,'?pageSize=300'+(page&&'&pageToken='+encodeURIComponent(page)));for(const x of r.documents??[])d[last(x.name)]=decs(x.fields);page=r.nextPageToken||''}while(page);
    return d;
  }
  const say=m=>{const e=document.querySelector('#login .err');e.textContent=m;e.hidden=!m};
  window.cloudWhy=()=>say(Native.why());
  const oops=m=>{if(!document.getElementById('login').hidden)say(Native.why()+' → 失敗：画面 '+m)};
  addEventListener('error',e=>oops(e.message));addEventListener('unhandledrejection',e=>oops(e.reason?.message??e.reason));
  const user=()=>JSON.parse(Native.user()||'null');
  const c={
    on:true,ready:false,
    async start(onUser){if(c.ready)return;c.ready=true;change=()=>onUser(user());cloudWhy();change()},
    login(){Native.login()},
    logout(){stop();Native.logout()},
    listen(u,next,bad){
      stop();let on=true,busy=false,again=false;
      const run=async()=>{
        if(!on||document.hidden)return;if(busy){again=true;return}busy=true;
        /* 読んでいる間に自分が書いたら、古い内容かもしれないので読み直す */
        try{let d,w;do{w=writes;d=await list(u)}while(w!==writes);if(on)next(d)}catch(e){if(on&&/permission|unauth/.test(e.code)){say(Native.why()+' → 失敗：記録の読み込み '+e.message);bad(e)}}
        busy=false;if(again){again=false;run()}
      };
      const t=setInterval(run,20000);document.addEventListener('visibilitychange',run);
      stop=()=>{on=false;clearInterval(t);document.removeEventListener('visibilitychange',run)};run();
    },
    async commit(u,names,more,fn){
      for(let n=0;;n++){
        const tx=(await call(ROOT+':beginTransaction',{options:{readWrite:{}}})).transaction;
        try{
          const d={},get=async l=>{for(const x of await call(ROOT+':batchGet',{documents:l.map(n=>dir(u)+'/'+n),transaction:tx}))if(x.found)d[last(x.found.name)]=decs(x.found.fields)};
          await get(names);const m=more(d);if(m&&!names.includes(m))await get([m]);
          const {out,all}=fn(d);
          writes++;await call(ROOT+':commit',{transaction:tx,writes:Object.entries(out).map(([n,v])=>({update:{name:dir(u)+'/'+n,fields:encs(v)}}))});writes++;
          return all;
        }catch(e){if(e.code!=='http-409'||n>=4)throw e;await new Promise(r=>setTimeout(r,200*2**n+Math.random()*200))}
      }
    },
    /* アプリ側から呼ばれる */
    got(i,tok,err){const w=wait[i];delete wait[i];if(w)tok?w[0](tok):w[1](fail(err||'offline',err==='unauth'?'ログインの期限切れ':''))},
    signed(){change();setTimeout(()=>{const e=document.querySelector('#login .err');if(!document.getElementById('login').hidden&&!/失敗/.test(e.textContent))say(Native.why()+' → 失敗：画面が切り替わらない')},8000)},
  };
  return c;
})();
