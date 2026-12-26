// yields and ratings on day one; who gets what if each stopped today
import {world,V,aaa,entitle,ATLAS,med} from './model.mjs';
const N=['AAA','AA+','AA','AA-','A+','A','A-','BBB+','BBB','BBB-','BB+','BB','BB-','B+','B','B-','CCC+','CCC','CCC-','CC','C','D'];
const sc=process.argv[2]||'modern',{S,M}=world('w0',sc,false);console.log(sc,'aaa',[2,5,10,20,30].map(T=>T+'y '+(100*aaa(S,M,T)).toFixed(2)+' of '+(100*V.yld(S,T)).toFixed(2)).join(' | '));
for(const x of Object.values(M.is)){const e=entitle(S,M,x);console.log(x.id.padEnd(4),N[Math.round(x.s)].padEnd(5),x.s.toFixed(1).padStart(5),M.bd.filter(b=>b.is===x.id).map(b=>b.pl+' '+((b.mat-S.day)/260).toFixed(0)+'y '+(100*b.px).toFixed(1)+' '+(100*b.y).toFixed(2)).join(' | '),x.s>6?'  est '+Object.entries(e).filter(z=>z[1].claim).map(([k,v])=>k+(100*v.est).toFixed(0)).join(' '):'');}
