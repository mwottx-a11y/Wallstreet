import {world,tick,weekly,price,entitle,open,ATLAS,day,V,aaa} from './proto.mjs';
const cl=(x)=>x; const show=(S,M,id)=>M.bd.filter(b=>b.is===id).map(b=>`${b.pl} ${((b.mat-S.day)/260).toFixed(0)}y ${(100*b.px).toFixed(1)}`).join(' | ');
const{S,M}=world('w0');for(let i=0;i<130;i++)tick(S,M);
for(const[id,tk]of[['HFG','GKC'],['VAU','DLVN'],['GRW','SBOW'],['LRK','BGHB'],['LRA','GCIR'],['LPV','GMDR'],['CUM','HCPL']]){const x=M.is[id],e=x.emp.find(e=>e[0]===tk),a=e[2];const s0=x.s,p0=show(S,M,id);e[2]=a*0;weekly(S,M,0);x.ent=null;price(S,M);const s1=x.s,p1=show(S,M,id);e[2]=a*.9;weekly(S,M,0);x.ent=null;price(S,M);const s2=x.s,p2=show(S,M,id);e[2]=a*1.06;weekly(S,M,0);x.ent=null;price(S,M);console.log(id,tk,'weight',e[1],'\n now   ',s0.toFixed(1),p0,'\n closed',s1.toFixed(1),p1,'\n -10%  ',s2.toFixed(1),p2,'\n +6%   ',x.s.toFixed(1),show(S,M,id));e[2]=a;weekly(S,M,0);x.ent=null;price(S,M);}
for(const id of['VAU','HFG','DVE','SAN','OME']){const c=entitle(S,M,M.is[id]);console.log(id,'theta',c.th?.toFixed(2),Object.entries(c).filter(z=>z[1].claim).map(([k,v])=>`${k} ${v.claim.toFixed(0)}m ${(100*v.rec).toFixed(0)}c`).join(' | '));}
// a realistic save
const bd=M.bd.map(b=>({id:b.id,is:b.is,pl:b.pl,f:b.f,cpn:b.cpn,mat:b.mat,call:b.call,px:+b.px.toPrecision(6),y:+b.y.toPrecision(5),h:{F13:+(b.f*.11).toPrecision(5),F15:+(b.f*.14).toPrecision(5)},w:Array(104).fill(98.765)}));
const is=Object.values(M.is).map(x=>({id:x.id,adj:.01234,x:-.01234,gl:.01234,pf:.7123,res:123.45,s:9.123,rat:9,st:0,d:0,dn:1.234,bal:-.01234,rr:.1234,emp:x.emp.map(e=>({sg:'s1234',co:e[0],a:1.0234,r:12345.6,lab:'GKC'})),sw:Array(104).fill(12.34)}));
console.log('issues',bd.length,JSON.stringify(bd).length,'issuers',is.length,JSON.stringify(is).length);
