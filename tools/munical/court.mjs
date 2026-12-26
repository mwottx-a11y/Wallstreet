// court paper: buy at the petition, hold to the end; with and without a blocking third that settles
import {world,tick,U,LAM} from './proto.mjs';const {clamp,mkRng,rnd,rndn}=U;
const med=(a,q=.5)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.round(q*(s.length-1))];};
const sc=process.argv[2]||'modern',N=+process.argv[3]||30,Y=+process.argv[4]||10;const by={},pre={},irr=[],irb=[],R=mkRng(7);let n=0;const usd=[];
for(let k=0;k<N;k++){const{S,M}=world('q'+k,sc);const h=[];let seen=0;for(let d=0;d<Y*260;d++){tick(S,M);if(d%65===0)h.push(M.bd.map(b=>b.px));
  if((M.cases?.length||0)>seen){for(const c of M.cases.slice(seen)){n++;M.bd.forEach((b,i)=>{if(b.is!==c.is)return;const C=c.C[b.pl];(by[b.pl]||=[]).push(C.rec);(pre[b.pl]||=[]).push([h.at(-1)[i],h[Math.max(0,h.length-5)][i],b.px]);
    const T=c.tau/260,fin=clamp(C.rec*Math.exp(.23*rndn(R)-.026),.02,1);const buy=b.px*(1+.012+.06*.35),PEN=c.C.PEN?.rec??C.rec,sec=b.pl==='REV'||b.pl==='STX',est=C.rec*Math.exp(.22*rndn(R)-.024),off=sec?est:.92*est;
const dis=rnd(R)<.2,T2=T+(dis?1:0),pas=clamp((dis?.9*est:sec?off:off*(rnd(R)<.5?1.06:1)),.02,1);irr.push(Math.pow(pas/buy,1/T2)-1);if(sec)return;
const pc=clamp(1.05-1.5*Math.max(0,PEN-off-.10),.15,.9),Rm=off+(Math.min(1,1.35*est)-off)*(.2+.5*(1-pc));const face=.35*C.claim;let f2=pas;if(!dis)for(const x of [Rm+.01,Rm-.01,Rm-.03])if(rnd(R)<1/(1+Math.exp((x-Rm)/.02))){f2=Math.max(off,x);break;}
irb.push(Math.pow((f2*face-.45)/(buy*face),1/T2)-1);usd.push([buy*face,(f2-buy)*face-.45]);});}seen=M.cases.length;}}}
console.log(sc,'cases/decade',(n/N/Y*10).toFixed(2));for(const k in by){const p=pre[k];console.log(k,by[k].length,'entitled',[.1,.5,.9].map(x=>(100*med(by[k],x)).toFixed(0)).join('/'),'px 1y before',(100*med(p.map(x=>x[1]))).toFixed(0),'quarter before',(100*med(p.map(x=>x[0]))).toFixed(0),'on the day',(100*med(p.map(x=>x[2]))).toFixed(0));}
const f=(a)=>[.05,.25,.5,.75,.95].map(x=>(100*med(a,x)).toFixed(0)).join(' ')+' mean '+(100*a.reduce((x,y)=>x+y,0)/a.length).toFixed(0);
console.log('irr passive ',f(irr));console.log('irr blocking',f(irb));console.log('cheque $m',[.1,.5,.9].map(x=>med(usd.map(z=>z[0]),x).toFixed(0)).join('/'),'profit',[.1,.5,.9].map(x=>med(usd.map(z=>z[1]),x).toFixed(1)).join('/'));
