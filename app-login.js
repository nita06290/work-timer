'use strict';
/* Androidアプリへのログインの受け渡し。アプリが開いたときの合言葉(state)を付けて、このアプリだけに渡す */
(async()=>{
  const $=id=>document.getElementById(id),state=new URLSearchParams(location.search).get('state')||'',V='https://www.gstatic.com/firebasejs/12.14.0/firebase-';
  if(!/^[0-9a-f]{32}$/.test(state)){$('t').textContent='作業タイマーのアプリから開いてください。';return}
  try{
    const [app,A]=await Promise.all(['app','auth'].map(m=>import(V+m+'.js'))),auth=A.getAuth(app.initializeApp(self.FIREBASE));auth.languageCode='ja';
    A.onAuthStateChanged(auth,u=>{
      $('b').disabled=false;$('b').textContent=u?'このアカウントでアプリに入る':'Googleでログイン';
      $('t').textContent=u?u.email:'今までと同じGoogleアカウントを選んでください。';
      $('b').onclick=async()=>{
        if(u){location.href='intent://login#Intent;scheme=worktimer;package=io.github.nita06290.worktimer;S.state='+state+';S.token='+encodeURIComponent(u.refreshToken)+';end';return}
        const p=new A.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});
        try{await A.signInWithPopup(auth,p)}catch(e){if(!/popup-closed|cancelled-popup/.test(e?.code))$('t').textContent='ログインできませんでした。もう一度お試しください。'}
      };
    });
  }catch{$('t').textContent='通信できませんでした。電波のある場所で開き直してください。'}
})();
