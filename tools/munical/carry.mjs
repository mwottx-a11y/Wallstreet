// long good bonds on margin; good bonds bought on the loan a book of shares supports; the weakest authorities bought on day one. node carry.mjs scenario worlds years
import {world,tick,med,mean,qs} from './model.mjs';
const sc=process.argv[2]||'modern',N=+process.argv[3]||30,Y=+process.argv[4]||6,LONG=['CT','WA','MI','GA','CA','CLT','PTK','UMI','OPD','CLA'];
const rq=(S)=>(.12+.0065*11.5)*Math.min(1.7,Math.max(1,S.mac.cr)**.5),mx=(S)=>1/(1.25*rq(S)),out={cash:[],full:[],over:[],weak1:[],weak1m:[]};
for(let k=0;k<N;k++){const{S,M}=world('s'+k,sc),L=M.bd.filter(b=>LONG.includes(b.is)&&b.mat-S.day>14*260),W=M.bd.filter(b=>['JCS','SCN','PRW','MHD'].includes(b.is));
 let u=1,u0=1,E=1,v=mx(S),dbt=v-1+v*.004,e0=1,O=1,I=1,o0=1,i0=1,w=.98,wl=Math.min(2.2,1/(1.25*.35*Math.min(1.7,Math.max(1,S.mac.cr)**.5))),wv=wl,wd=wl-1+.02*wl;
 for(let d=1;d<=Y*260;d++){tick(S,M);const r=mean(L.map(b=>b.r)),c=(S.mac.short+.0125)/260;u*=1+r;v*=1+r;dbt*=1+c;E=v-dbt;if(E/v<rq(S)){const nv=Math.max(0,E)/(rq(S)*1.3);dbt-=(v-nv)*.992;v=nv;E=v-dbt;}
  O*=1+S.dI+r-c;I*=1+S.dI;const q=mean(W.map(b=>b.r));w*=1+q;wv*=1+q;wd*=1+(S.mac.short+.02)/260;if(d===260){out.weak1.push(w-1);out.weak1m.push(wv*.985-wd-1);}
  if(d%260===0){out.cash.push(u/u0-1);u0=u;out.full.push(Math.max(E,0)/e0-1);out.over.push(O/o0-I/i0-.004);o0=O;i0=I;e0=Math.max(E,.01);v=e0*mx(S);dbt=v-e0;}}}
const T={cash:'no loan',full:'all the broker allows',over:'on the loan of an equal book of shares, against the shares',weak1:'weakest four authorities, first year',weak1m:'the same on margin'};
for(const k in out)console.log(sc,T[k].padEnd(58),qs(out[k],[0,.05,.5,.95]),' losing',(100*out[k].filter(x=>x<0).length/out[k].length).toFixed(0)+'%',' under -15%',(100*out[k].filter(x=>x<-.15).length/out[k].length).toFixed(0)+'%');
