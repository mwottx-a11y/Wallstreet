// what a holder earns who only buys and waits: at the offer, at the petition. node court.mjs scenario worlds years
import {world,tick,med,mean,qs} from './model.mjs';
const sc=process.argv[2]||'modern',N=+process.argv[3]||40,Y=+process.argv[4]||10;const of=[],pt=[],bk={},pre={},dol=[];let fc=0,fn=0,fp=0;
for(let k=0;k<N;k++){const{S,M}=world('q'+k,sc);let hold=[];const px=[];
 M.hook=(S,M,x,c,st)=>{if(st==='petition'||(st==='week'&&c.st==='offer'&&!c.w)){if(c.st==='offer')c.w=1;for(const b of M.bd)if(b.is===x.id&&!['ULT','STX'].includes(b.pl))hold.push({b,c,k0:b.k,p:null,d:S.day,st:c.st==='offer'?'offer':'petition',est:c.cls[b.pl].est});}
  if(st==='week'&&c.st==='offer'){c.pr=c.pr||[];}};
 for(let d=1;d<=Y*260;d++){const open=M.cases.filter(c=>c.st==='offer').map(c=>[c,M.is[c.is]]);tick(S,M);for(const h of hold)if(h.p==null){h.k0=h.b.k;h.p=h.b.px*1.018;}if(d%65===0)px.push(M.bd.map(b=>b.px*b.k));for(const[c]of open)if(c.p1!=null&&!c.cnt){c.cnt=1;fn++;fp+=c.p1;if(c.out==='exchange')fc++;}
  for(const h of[...hold]){const over=h.st==='offer'?(h.c.st!=='offer'||h.c.out):h.c.out;if(over){if(h.d===S.day)continue;const v=h.b.px*h.b.k/h.k0*.985;const g=v/h.p-1,t=Math.max((S.day-h.d)/260,.05);(h.st==='offer'?of:pt).push(h.st==='offer'?g:(1+g)**(1/t)-1);if(h.st!=='offer'){(bk[h.b.pl]||=[]).push(h.est);}hold=hold.filter(z=>z!==h);}}}}
console.log(sc,'offers',fn,'carried',(100*fc/fn).toFixed(0)+'%','shown',(100*fp/fn).toFixed(0)+'%');
console.log('bought when the offer opens, held to its close, net of dealer',qs(of));console.log('bought at the petition, held to the end, a year net of dealer',qs(pt));
console.log('estimates at the petition',Object.entries(bk).map(([k,v])=>k+' '+[.1,.5,.9].map(q=>(100*med(v,q)).toFixed(0)).join('/')+' ('+v.length+')').join('  '));
