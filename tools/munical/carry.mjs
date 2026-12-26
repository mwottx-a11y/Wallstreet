import {world,tick,aaa,V,U} from './proto.mjs';
const N=+process.argv[2]||16,Y=+process.argv[3]||6,sc=process.argv[4]||'modern';
const med=(a,q=.5)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.round(q*(s.length-1))];};
const q=(a,f=100)=>a.length?[0,.05,.25,.5,.75,.95,1].map(x=>(f*med(a,x)).toFixed(1).padStart(6)).join(' ')+'  mean '+(f*a.reduce((x,y)=>x+y,0)/a.length).toFixed(1):'none';
const wk=[],out={};const put=(k,v)=>(out[k]||=[]).push(v);let calls=0,runs=0;
const MK={half:.003,long:.004};
const rq=(S)=>(.12+.0065*11.5)*Math.min(1.7,Math.max(1,S.mac.cr)**.5),mxl=(S)=>1/(1.25*rq(S));function acct(lev0,rate=(S)=>S.mac.short+.0125){return{E:1,pos:0,rate,lev:lev0};}
for(let k=0;k<N;k++){const{S,M}=world('s'+k,sc);
 const long=M.bd.filter(b=>['NOR','WST','NCK','SUP','JEF','PWE','TPK','UNO','LRA'].includes(b.is)&&b.mat-S.day>14*260);
 const A={x1:{L:1},x2:{L:2},x4:{L:4},mx:{L:9}};for(const a of Object.values(A)){a.E=1;const l0=Math.min(a.L,mxl(S));a.v=l0;a.debt=l0-1;a.E-=0;a.y0=1;a.E-=a.L*MK.half;}
 const pan={E:1,v:0,cash:1};let y0p=1,ust=1,usty=1,bill=1;let ixw=M.ix;const ws=[];let inp=false,ptr=0;
 for(let d=1;d<=Y*260;d++){const p0=long.map(b=>b.px),uy0=V.yld(S,20);tick(S,M);let r=0;long.forEach((b,i)=>{r+=(b.px-p0[i]+b.cpn/260)/p0[i];});r/=long.length;const uy1=V.yld(S,20);
  ust*=1+uy0*.63/260-12.8*(uy1-uy0);const tb=S.mac.short-.003;
  for(const a of Object.values(A)){if(a.dead)continue;const dv=a.v*r;a.v+=dv;a.debt*=1+(S.mac.short+(a.debt>0?.0125:-.003*0))/260;a.E=a.v-a.debt;if(a.v>0&&a.L>1&&a.E/a.v<rq(S)){const nv=a.E/(rq(S)*1.3);const sell=a.v-nv;a.v=nv;a.debt-=sell*(1-MK.half*2);a.E=a.v-a.debt;calls++;}
   if(d%260===0){put('lev'+a.L,a.E/a.y0-1);a.y0=a.E;if(a.E<=0.02)a.dead=1;else{const nv=a.E*Math.min(a.L,mxl(S));const tr=Math.abs(nv-a.v);a.debt=nv-a.E+tr*MK.half;a.v=nv;}}}
  // panic buyer: 3x when rho>25bp, out when rho<3bp; else bills after tax
  if(!inp){pan.E*=1+tb*.63/260;if(M.rho>.0025){inp=true;const l=Math.min(3,mxl(S));pan.v=pan.E*l;pan.debt=pan.E*(l-1)+pan.v*MK.half*2;ptr++;}}
  else{pan.v*=1+r;pan.debt*=1+(S.mac.short+.0125)/260;pan.E=pan.v-pan.debt;if(pan.E/pan.v<rq(S)){const nv=pan.E/.3;pan.debt-=(pan.v-nv)*(1-MK.half*3);pan.v=nv;pan.E=pan.v-pan.debt;calls++;}if(M.rho<.0003){pan.E-=pan.v*MK.half;inp=false;}}
  if(d%260===0){put('panic',pan.E/y0p-1);y0p=pan.E;put('ust20 at',ust/usty-1);usty=ust;put('bill at',tb*.63);}
  if(d%5===0){ws.push(M.ix/ixw-1);ixw=M.ix;}
 }
 wk.push(ws);put('panic trades',ptr/100);
}
console.log(sc,N,Y,'calls',calls);for(const k in out)console.log(k.padEnd(13),q(out[k]),' neg',(100*out[k].filter(x=>x<0).length/out[k].length).toFixed(0)+'%',' <-15%',(100*out[k].filter(x=>x<-.15).length/out[k].length).toFixed(0)+'%','n',out[k].length);
for(const lag of[1,2,4,8]){let n=0,sx=0,sy=0,sxx=0,sxy=0;for(const w of wk)for(let i=0;i+lag<w.length;i++){const x=w[i],y=w[i+lag];n++;sx+=x;sy+=y;sxx+=x*x;sxy+=x*y;}const b=(sxy/n-sx*sy/n/n)/(sxx/n-sx*sx/n/n);console.log('lag',lag,'beta',b.toFixed(3),'sd wk %',(100*Math.sqrt(sxx/n)).toFixed(2));}
