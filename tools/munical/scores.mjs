import {world,tick} from './proto.mjs';
const sc=process.argv[2]||'modern',N=+process.argv[3]||24,Y=+process.argv[4]||10,B={};
for(let k=0;k<N;k++){const{S,M}=world('b'+k,sc);const H=[];for(let d=0;d<Y*260;d++){tick(S,M);if(d%65===0)H.push(M.bd.map(b=>[M.is[b.is].s,M.is[b.is].stt,b.px,b.cpn]));}
 for(let q=0;q+4<H.length;q++)H[q].forEach(([s,st,p,c],i)=>{if(st>=3)return;const z=H[q+4][i];const k=Math.min(20,2*Math.floor(s/2));const r=(z[2]+(z[1]>=3?c*.5:c))/p-1;const o=(B[k]||={n:0,d:0,r:0,w:0,p:0});o.n++;o.d+=z[1]>=3;o.r+=r;o.p+=p;o.w+=r<-.15;});}
console.log(sc);for(const k in B){const o=B[k];console.log('score',k,'n',o.n,'default in a year',(100*o.d/o.n).toFixed(1)+'%','mean 1y return',(100*o.r/o.n).toFixed(1)+'%','lose >15%',(100*o.w/o.n).toFixed(0)+'%','px',(100*o.p/o.n).toFixed(0));}
