'use strict';
/* QRコード（型番7・誤り訂正L・バイトモード固定、154バイトまで）をSVGで返す。外部には何も送らない */
function qrSVG(str){
  const N=45,bytes=[...new TextEncoder().encode(str)];if(bytes.length>154)return'';
  const E=[],L=[];for(let i=0,x=1;i<255;i++){E[i]=x;L[x]=i;x<<=1;if(x&256)x^=285}
  const mul=(a,b)=>a&&b?E[(L[a]+L[b])%255]:0;
  let bits='0100'+bytes.length.toString(2).padStart(8,'0')+bytes.map(b=>b.toString(2).padStart(8,'0')).join('');
  bits+='0000'.slice(0,156*8-bits.length);bits=bits.padEnd(Math.ceil(bits.length/8)*8,'0');
  const data=bits.match(/.{8}/g).map(b=>parseInt(b,2));for(let i=0;data.length<156;i++)data.push(i%2?17:236);
  let gen=[1];for(let i=0;i<20;i++){const g=[...gen,0];gen.forEach((c,k)=>{g[k+1]^=mul(c,E[i])});gen=g}
  const ecc=d=>{const r=[...d,...Array(20).fill(0)];for(let i=0;i<d.length;i++){const f=r[i];if(f)gen.forEach((c,k)=>{r[i+k]^=mul(c,f)})}return r.slice(d.length)};
  const blocks=[data.slice(0,78),data.slice(78)],ec=blocks.map(ecc),out=[];
  for(let i=0;i<78;i++)for(const b of blocks)out.push(b[i]);for(let i=0;i<20;i++)for(const b of ec)out.push(b[i]);
  const M=Array.from({length:N},()=>Array(N).fill(null)),set=(r,c,v)=>{if(r>=0&&c>=0&&r<N&&c<N)M[r][c]=v?1:0};
  for(const [y,x] of [[0,0],[0,N-7],[N-7,0]])for(let r=-1;r<8;r++)for(let c=-1;c<8;c++){const d=Math.max(Math.abs(r-3),Math.abs(c-3));set(y+r,x+c,d!==2&&d<4)}
  for(const y of [6,22,38])for(const x of [6,22,38])if(M[y][x]===null)for(let r=-2;r<3;r++)for(let c=-2;c<3;c++)set(y+r,x+c,Math.max(Math.abs(r),Math.abs(c))!==1);
  for(let i=8;i<N-8;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
  const F=0x77c4,f=i=>F>>i&1; /* L・マスク0 */
  for(let i=0;i<15;i++){
    set(i<6?i:i<8?i+1:N-15+i,8,f(i));
    set(8,i<8?N-1-i:i<9?7:14-i,f(i));
  }
  set(N-8,8,1);
  for(let i=0;i<18;i++){const v=0x07c94>>i&1,a=Math.floor(i/3),b=N-11+i%3;set(a,b,v);set(b,a,v)}
  const stream=out.map(b=>b.toString(2).padStart(8,'0')).join('');let k=0,up=true;
  for(let c=N-1;c>0;c-=2){if(c===6)c--;for(let i=0;i<N;i++){const r=up?N-1-i:i;for(const x of [c,c-1])if(M[r][x]===null){M[r][x]=(+(stream[k++]||0))^((r+x)%2===0?1:0)}}up=!up}
  let p='';M.forEach((row,y)=>row.forEach((v,x)=>{if(v)p+=`M${x+4} ${y+4}h1v1h-1z`}));
  return`<svg viewBox="0 0 ${N+8} ${N+8}" shape-rendering="crispEdges" role="img" aria-label="専用URLのQRコード"><path fill="#fff" d="M0 0h${N+8}v${N+8}H0z"/><path d="${p}"/></svg>`;
}
