// a whole account: shares that earn the index, and court paper bought on the loan they support. Compared with the shares alone, after tax.
// node worker.mjs scenario worlds years fortune
import {world,tick,med,mean,qs,rmaxOf,K,U} from './model.mjs';const {mkRng,rnd,clamp}=U;
const sc=process.argv[2]||'modern',N=+process.argv[3]||30,Y=+process.argv[4]||8,W0=+process.argv[5]||250;
const SEC=(x,k)=>k==='REV'||k==='STX'||(k==='ULT'&&['CA','RI'].includes(x.st));
export function run(seed,mode,sd=true){const{S,M}=world(seed,sc,sd),R=mkRng(U.hash(seed+mode));let E=W0,ix=1,pos=[],loan=0,pk=1,dd=0,used=0,n=0,wy=0,a0=1,i0=1;const deals=[];
 const mv=()=>pos.reduce((a,p)=>a+p.f*p.b.k/p.k0*p.b.px,0);
 const share=()=>E; // shares, $m
 M.hook=(S,M,x,c,st)=>{if(mode==='index'||mode==='edge')return;const nav=E+mv()-loan;
  if(st==='week'&&(['petition','elig','relief'].includes(c.st)||(mode==='seat'&&c.st==='offer'&&c.next-S.day>8&&c.next-S.day<20))&&c.next-S.day>8){for(const k in c.cls){const q=c.cls[k];if(SEC(x,k)||q.got)continue;const bs=M.bd.filter(b=>b.is===x.id&&b.pl===k);let want=.35;if(mode==='small')want=.12;let cost=bs.reduce((a,b)=>a+b.f*b.k*b.px,0)*want;const cap=Math.min(.15*nav,.40*nav-mv(),.45*nav-loan);if(cost>cap&&mode!=='small'){want*=cap/cost;cost=cap;}if(cost<.002*nav||cost<=0||cost>cap)continue;
    q.got=want;if(want>=.33||(mode==='seat'&&want>=.08))q.block=1;for(const b of bs){const u=b.px*(1+.013+.06*want),f=b.f*b.k*want;loan+=f*u;pos.push({b,f,k0:b.k,cost:f*u,d:S.day,c});}loan+=.3;n++;if(c.st==='offer'){c.mine=c.mine||{};c.mine[k]=want;}}if(c.mine&&c.st==='offer'){let t=0,g=0;for(const k in c.cls)if(k!=='ULT'&&k!=='STX'){t+=c.cls[k].claim;g+=(c.mine[k]||0)*c.cls[k].claim;}if(g/t>=.2)for(const k in c.mine){const q=c.cls[k];if(q.with)continue;for(const u of[.02,0,-.02]){loan+=.15;const top=1.15+0*u;const z=(top+u);if(rnd(R)<1/(1+Math.exp((z-top)/.02))){q.up=z;q.with=c.mine[k];break;}}}}}
  if(st==='bargain')for(const k in c.cls){const q=c.cls[k];if(!q.block)continue;const m=rmaxOf(c,k);for(const x of[m+.02,m,m-.02]){loan+=.15;if(rnd(R)<1/(1+Math.exp((x-m)/.02))){q.off=Math.max(q.off,x);q.yes=1;break;}}}};
 for(let d=1;d<=Y*260;d++){tick(S,M);ix*=1+S.dI;E*=1+S.dI;loan*=1+(S.mac.short+(loan>500?.0125:.02))/260;
  if((mode==='edge'||mode==='both')&&d%20===0){for(const b of M.bd){const x=M.is[b.is];if(x.stt<3&&x.s>=18&&!pos.some(p=>p.b===b)){const nav=E+mv()-loan,v=Math.min(.03*nav,.1*b.f*b.k*b.px,.45*nav-loan);if(v<.002*nav)continue;const u=b.px*1.025,f=v/u;loan+=v;pos.push({b,f,k0:b.k,cost:v,d:S.day});n++;}}}
  for(const p of [...pos]){const x=M.is[p.b.is],out=p.c?!!p.c.out:(x.stt<3&&(x.s<13||p.b.k!==p.k0));if(x.stt<3)loan-=p.f*p.b.k/p.k0*p.b.cpn/260;if(out){const v=p.f*p.b.k/p.k0*p.b.px*.985,g=v-p.cost;loan-=v-(g>0?g*(.6*.37+.4*(S.day-p.d>260?.2:.37)):g*.2);deals.push([g/p.cost,(S.day-p.d)/260,p.cost]);pos=pos.filter(z=>z!==p);}}
  const nav=E+mv()-loan;used+=mv()/nav;pk=Math.max(pk,nav);dd=Math.max(dd,1-nav/pk);if(d%260===0){wy=Math.min(wy,nav/W0/a0-ix/i0);a0=nav/W0;i0=ix;}}
 const nav=E+mv()-loan;return{r:(nav/W0)**(1/Y)-1,i:ix**(1/Y)-1,dd,used:used/Y/260,n,deals,wy};}
if(process.argv[1].endsWith('worker.mjs'))for(const m of(process.argv[6]||'small,block,edge,both').split(',')){const L=[];for(let k=0;k<N;k++)L.push(run('p'+k,m));const D=L.flatMap(x=>x.deals);
 console.log(sc,W0,m.padEnd(6),'over index a year',qs(L.map(x=>x.r-x.i)),'| worst year against it',(100*med(L.map(x=>x.wy))).toFixed(0),'| in court paper',(100*mean(L.map(x=>x.used))).toFixed(0)+'%','buys',mean(L.map(x=>x.n)).toFixed(1),'| each deal gain',qs(D.map(x=>x[0]),[.1,.25,.5,.75,.9],100,0),'yrs',med(D.map(x=>x[1])).toFixed(1),'index',(100*med(L.map(x=>x.i))).toFixed(1));}
