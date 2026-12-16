'use strict';
/* GoogleログインとFirestore。記録は users/<uid>/data/<名前> に置く */
const cloud=(()=>{
  const V='https://www.gstatic.com/firebasejs/12.14.0/firebase-';
  let A,F,auth,db,off=()=>{},starting=false;
  const ref=(u,n)=>F.doc(db,'users',u,'data',n);
  const c={
    on:!!window.FIREBASE,ready:false,
    async start(onUser){
      if(!c.on||c.ready||starting)return;starting=true;
      try{
        let app;[app,A,F]=await Promise.all(['app','auth','firestore'].map(m=>import(V+m+'.js')));
        const a=app.getApps()[0]??app.initializeApp(window.FIREBASE);
        auth=A.getAuth(a);auth.languageCode='ja';db=F.getFirestore(a);c.ready=true;
        A.onAuthStateChanged(auth,u=>onUser(u&&{uid:u.uid,email:u.email}));
      }catch(e){console.warn(e)}
      starting=false;
    },
    login(){const p=new A.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});return A.signInWithPopup(auth,p)},
    logout(){off();return A.signOut(auth)},
    listen(u,next,fail){off();off=F.onSnapshot(F.collection(db,'users',u,'data'),{includeMetadataChanges:true},s=>{
      if(s.metadata.fromCache||s.metadata.hasPendingWrites)return;next(Object.fromEntries(s.docs.map(d=>[d.id,d.data()])))},fail)},
    /* 読んでから書くまでを1つの取引にする。途中でほかの端末が書いたら最初からやり直す */
    commit:(u,names,more,fn)=>F.runTransaction(db,async t=>{
      const d={},get=async n=>{const s=await t.get(ref(u,n));if(s.exists())d[n]=s.data()};
      await Promise.all(names.map(get));const m=more(d);if(m&&!names.includes(m))await get(m);
      const {out,all}=fn(d);for(const n in out)t.set(ref(u,n),out[n]);return all;
    }),
  };
  return c;
})();
