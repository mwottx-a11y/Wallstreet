import {world,tick,aaa,V,U} from './proto.mjs';
const N=+process.argv[2]||16,Y=+process.argv[3]||10,sc=process.argv[4]||'modern';
const med=(a,q=.5)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.floor(q*(s.length-1))];};
let def={},nd=0,yrs=[],ys=[],rmax=[],rho=[],px=[],trs=[],rr=[],rg=[],rhy=[],dd=[];const t0=performance.now();
for(let k=0;k<N;k++){const{S,M}=world('c'+k,sc);let hy=1,ig=1,hyy=1,iy=1,ty=1,peak=1,mdd=0;const g10=()=>V.yld(S,10);let gy=g10();
 for(let d=1;d<=Y*260;d++){const p0=M.bd.map(b=>b.px),st0=M.bd.map(b=>M.is[b.is].s),y0=g10();tick(S,M);const y1=g10();
  let a=0,na=0,b=0,nb=0;M.bd.forEach((x,i)=>{const live=M.is[x.is].stt<3;const r=(live?x.px+x.cpn/260:x.px)/p0[i]-1;if(st0[i]<9.5){a+=r*x.f;na+=x.f;}else{b+=r*Math.min(x.f,500);nb+=Math.min(x.f,500);}});
  if(na)ig*=1+a/na;if(nb)hy*=1+b/nb;ty*=1+y0/260-8.1*(y1-y0);rho.push(M.rho);
  peak=Math.max(peak,ig);mdd=Math.max(mdd,1-ig/peak);
  if(d%5===0)rmax.push(aaa(S,M,10)/V.yld(S,10));
  if(d%260===0){yrs.push(ig/iy-1);rhy.push(hy/hyy-1);rg.push(ty/(M.ty0||1)-1);M.ty0=ty;iy=ig;hyy=hy;}
  for(const b of M.bd)if(b.mat-S.day<130){b.mat=S.day+3900;b.cpn=Math.max(.02,b.y+.004);} }
 for(const l of M.log){def[l[1]]=(def[l[1]]||0)+1;nd++;}dd.push(mdd);}
const q=(a,f=1)=>[.02,.1,.25,.5,.75,.9,.98].map(x=>(100*f*med(a,x)).toFixed(1)).join(' ');
console.log(sc,'worlds',N,'years',Y,'ms',(performance.now()-t0).toFixed(0));console.log('defaults per world',(nd/N).toFixed(2),JSON.stringify(def));
console.log('IG year ret  ',q(yrs),' mean',(100*yrs.reduce((a,b)=>a+b,0)/yrs.length).toFixed(2));console.log('HY year ret  ',q(rhy),' mean',(100*rhy.reduce((a,b)=>a+b,0)/rhy.length).toFixed(2));console.log('10y UST year ',q(rg),' mean',(100*rg.reduce((a,b)=>a+b,0)/rg.length).toFixed(2));
console.log('10y ratio    ',q(rmax));console.log('rho bp       ',q(rho,100));console.log('IG drawdown  ',q(dd));
