// what the bonds return, how often issuers stop paying, how cases end. node returns.mjs worlds years scenario
import {world,tick,med,mean,qs,aaa,V,K} from './model.mjs';
const N=+process.argv[2]||16,Y=+process.argv[3]||10,sc=process.argv[4]||'modern';
const ig=[],hy=[],rat=[],rho=[],dd=[],who={},end={},first=[],len=[];let stops=0;const bys={};
for(let k=0;k<N;k++){const{S,M}=world('c'+k,sc);let a=1,h=1,a0=1,h0=1,pk=1,m=0,seen=M.log.length,f=null;const snap=M.bd.map(()=>null);
 for(let d=1;d<=Y*260;d++){const s0=M.bd.map(b=>M.is[b.is].s),t0=M.bd.map(b=>M.is[b.is].stt);tick(S,M);let x=0,n=0,y=0,z=0;M.bd.forEach((b,i)=>{const w=Math.min(b.f*b.k,500);if(s0[i]<9.5&&t0[i]<3){x+=b.r*b.f;n+=b.f;}else if(t0[i]<3){y+=b.r*w;z+=w;}});
  if(n)a*=1+x/n;if(z)h*=1+y/z;pk=Math.max(pk,a);m=Math.max(m,1-a/pk);rho.push(M.rho);if(d%5===0)rat.push(aaa(S,M,10)/V.yld(S,10));if(d%260===0){ig.push(a/a0-1);hy.push(h/h0-1);a0=a;h0=h;}
  if(M.log.length>seen&&f==null)f=d/260;
  M.bd.forEach((b,i)=>{const q=snap[i];if(q){q.v*=1+b.r;if(d===q.d){(bys[q.s]||=[]).push([q.v-1,q.st]);snap[i]=null;}if(q&&M.is[b.is].stt>=3)q.st=1;}if(d%130===1&&!snap[i]&&M.is[b.is].stt<3)snap[i]={d:d+260,v:1,s:Math.floor(M.is[b.is].s/2)*2,st:0};});
  for(const b of M.bd)if(b.mat-S.day<130&&M.is[b.is].stt<3){b.mat=S.day+3900;b.cpn=Math.max(.02,b.y+.004);b.call=S.day+2600;}}
 for(const l of M.log.slice(seen)){who[l[1]]=(who[l[1]]||0)+1;stops++;}first.push(f??99);dd.push(m);for(const c of M.done){const w=c.out+(c.second&&c.out==='plan'?' after amending':'')+(c.refused?' refused':'')+(c.tossed?' ineligible':'')+(c.gov===false?' no leave':'');end[w]=(end[w]||0)+1;len.push((c.dE-c.d0));}}
console.log(sc,N,'worlds',Y,'years. new stops per ten years',(stops/N/Y*10).toFixed(2),'first (years) 10/50/90%',[.1,.5,.9].map(q=>med(first,q).toFixed(1)).join(' '),JSON.stringify(who));
console.log(' ends',JSON.stringify(end),'days',[.1,.5,.9].map(q=>med(len,q)).join('/'));
console.log(' good year    ',qs(ig),'\n high yield yr',qs(hy),'\n ratio 10y    ',qs(rat,[.02,.5,.98],100,0),'\n rho bp       ',qs(rho,[.02,.5,.98],1e4,0),'\n worst fall   ',qs(dd));
for(const s of Object.keys(bys).map(Number).sort((a,b)=>a-b)){const L=bys[s];console.log('  score',s+'-'+(s+1),'n',L.length,'year ahead',qs(L.map(x=>x[0]),[.1,.5,.9]),' stops',(100*mean(L.map(x=>x[1]))).toFixed(0)+'%',' lost over 15%',(100*L.filter(x=>x[0]<-.15).length/L.length).toFixed(0)+'%');}
