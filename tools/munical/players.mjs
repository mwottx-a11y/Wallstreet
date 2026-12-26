import {world,tick,U} from './proto.mjs';const {mkRng,rndn,clamp}=U;
const med=(a,q=.5)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.round(q*(s.length-1))];};
const sc=process.argv[2]||'modern',N=+process.argv[3]||24,Y=+process.argv[4]||8,NW=+process.argv[5]||250;const res={};
for(const mode of['court','weak','both'])for(let k=0;k<N;k++){const{S,M}=world('p'+k,sc);let cash=NW,pos=new Map(),pk=NW,dd=0,inv=0,nd=0;const nav=()=>cash+[...pos].reduce((v,[i,p])=>v+p.q*M.bd[i].px,0);let tax=0;
 for(let d=1;d<=Y*260;d++){tick(S,M);cash*=1+Math.max(0,S.mac.short-.003)*(cash>0?.63:1)/260;for(const[i,p]of pos)if(M.is[M.bd[i].is].stt<3)cash+=p.q*M.bd[i].cpn/260;
  if(d%20===0){let v=nav();pk=Math.max(pk,v);dd=Math.max(dd,1-v/pk);inv+=1-cash/v;nd++;
   const sell=(i,b,p)=>{const u=b.px*(1-.012-.05*p.q/b.f),g=(u-p.c)*p.q,ord=Math.max(0,Math.min(g,(1-p.c)*p.q*Math.min(1,(S.day-p.d)/Math.max(60,b.mat-p.d))));cash+=p.q*u-ord*.37-(g-ord)*(S.day-p.d>=260?.2:.37)*(g<0?.6:1);pos.delete(i);};
   for(const[i,p]of[...pos]){const b=M.bd[i],x=M.is[b.is];if(b.fin!=null||x.stt<3&&b.px>.9&&p.c<.85)sell(i,b,p);}
   M.bd.forEach((b,i)=>{const x=M.is[b.is];if(pos.has(i)||b.fin!=null)return;const ok=(mode!=='weak'&&x.stt>=3&&S.day-x.d<200)||(mode!=='court'&&x.stt<3&&x.s>=15.5&&b.px<.8);if(!ok)return;v=nav();const q=Math.min(.09*v/b.px,.33*b.f,cash*.98/b.px);if(q*b.px<.004*v)return;const u=b.px*(1+.012+.05*q/b.f);cash-=q*u;pos.set(i,{q,c:u,d:S.day});});}}
 for(const[i,p]of pos)cash+=p.q*M.bd[i].px*.98;(res[mode]||=[]).push([Math.pow(cash/NW,1/Y)-1,dd,inv/nd]);}
for(const m in res)console.log(sc,NW,m.padEnd(6),'a year',[0,.25,.5,.75,1].map(x=>(100*med(res[m].map(z=>z[0]),x)).toFixed(1)).join(' '),'worst fall',(100*med(res[m].map(z=>z[1]))).toFixed(0)+'%','invested',(100*med(res[m].map(z=>z[2]))).toFixed(0)+'%');
