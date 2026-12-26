import {world,tick,ATLAS,aaa,yOf,V} from './proto.mjs';
const N=['AAA','AA+','AA','AA-','A+','A','A-','BBB+','BBB','BBB-','BB+','BB','BB-','B+','B','B-','CCC+','CCC','CCC-','CC','D'];
for(const sc of['modern','binge','bust','junk']){const{S,M}=world('w0',sc);console.log(sc,'UST 5/10/30',[5,10,30].map(T=>(100*V.yld(S,T)).toFixed(2)).join(' '),'AAA',[2,5,10,20,30].map(T=>(100*aaa(S,M,T)).toFixed(2)).join(' '));
if(sc==='modern')for(const x of Object.values(M.is))console.log(x.id.padEnd(4),N[Math.round(x.s)].padEnd(5),x.s.toFixed(1),x.k==='T'?'bal '+(100*x.bal).toFixed(1):'dsc '+x.dn.toFixed(2),M.bd.filter(b=>b.is===x.id).map(b=>`${b.pl} ${((b.mat-S.day)/260).toFixed(0)}y ${(b.cpn*100).toFixed(2)} ${(b.y*100).toFixed(2)}% ${(b.px*100).toFixed(1)}`).join(' | '));}
