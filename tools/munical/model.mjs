// Scratch model behind docs/MUNI_MODEL.md. Macro is the game's own; employers are a stand-in; cases follow section 9 of the document.
import {ATLAS,LAW} from './atlas.mjs';export {ATLAS,LAW};
const R=new URL('../../js/',import.meta.url).href;
export const {newGame,step}=await import(R+'engine/index.js');
export const {macroDaily,macroWeekly}=await import(R+'engine/macro.js');
export const V=await import(R+'engine/valuation.js'),U=await import(R+'engine/util.js');
const {rnd,rndn,clamp,hash,ncdf}=U,{yld,annuity}=V;
export const N01=(x)=>.5*(1+Math.sign(x)*Math.sqrt(1-Math.exp(-2*x*x/Math.PI)));
export const K={ratio:[[0,.60],[2,.62],[5,.64],[10,.68],[20,.83],[30,.88]],cr:.011,push:.0030,sp:.0009,ex:.20,crp:.7,luck:.030,luckk:.35,
 PL:{ULT:-.5,LT:0,STX:-3,REV:0,COP:1.4,POB:1.6},
 lam:{PEN:.90,ULT:.75,LT:.42,COP:.40,POB:.25,GUC:.15},lien:1,
 court:.94,disc:.16,view:.20,haz:.33,hcap:1.1,mid:15.9,wid:1.1,
 offer:1.05,take:.88,takeSd:.05,need:.90,plan:.92,rm0:.30,rm1:.60,rmTop:1.35};
export const ratio=(T)=>{const L=K.ratio;for(let i=1;i<L.length;i++)if(T<=L[i][0]){const[a,x]=L[i-1],[b,y]=L[i];return x+(y-x)*(T-a)/(b-a);}return L.at(-1)[1];};
export const aaa=(S,M,T)=>Math.max(.0008,ratio(T)*yld(S,T)+(K.cr*(S.mac.cr**.6-1)+M.rho)*(1-Math.exp(-T/2.5)));
export const spr=(S,s)=>K.sp*Math.exp(K.ex*s)*S.mac.cr**K.crp;
export const lam=(S,s)=>.0045*Math.exp(.32*(s-8))*(.5+.5*S.mac.cr**.7);
export const LAMBDA=(S,s)=>Math.min(K.hcap,S.mac.cr**.25*K.haz*Math.log(1+Math.exp((s-K.mid)/K.wid)));
const lien=(x)=>LAW[x.st][1]==='lien'&&x.k==='T'&&x.id!==x.st;
export const isState=(x)=>x.id===x.st&&x.id!=='PR';
export function open(S,seed,seedCases=true){
 const M={rng:hash(seed+'|muni'),rho:0,fl:0,ix:100,is:{},bd:[],log:[],cases:[],done:[]};
 for(const a of ATLAS){const jig=(v,s)=>v*Math.exp(s*rndn(M)),x={...a,res:a.res&&jig(a.res,.10),room:jig(a.room,.10),q0:a.q0+.4*rndn(M),emp:a.emp.map(e=>({co:e[0],w:e[1],a:1})),x:0,adj:0,act:1,gl:0,stt:0};
  if(a.k==='E'){x.dsc=jig(a.dsc,.03);x.ds=a.iss.reduce((v,i)=>v+i[1]*.068,0);x.lev=clamp(a.rev/(x.dsc*x.ds),1,3.2);}else x.pf0=x.pf;x.$=x.res*x.rev;M.is[a.id]=x;}
 let n=0;for(const a of ATLAS)for(const[p,f,T]of a.iss)M.bd.push({id:a.id+(++n),is:a.id,pl:p,f,mat:S.day+Math.round(T*260*(.85+.3*rnd(M))),cpn:.04,call:0,k:1});
 week(S,M,0);
 for(const b of M.bd){const T=(b.mat-S.day)/260,y=yOf(S,M,b);b.cpn=Math.max(.02,Math.round((Math.max(y,.03)+.004*rnd(M)+(T>9?.006:0))*400)/400);b.call=T>10.5?S.day+Math.round(260*(2+7*rnd(M))):0;}
 if(seedCases){const pickOf=(L)=>L[Math.floor(rnd(M)*L.length)],a=M.is[pickOf(['HBG','BRP','SPO','TOL'])],b=M.is[pickOf(['JCS','SCN','MHD'].concat(['SPO','TOL','HBG'].filter(i=>i!==a.id)))];
  for(const x of[a,b]){x.$=-.02*x.rev;x.adj=x.room;x.x-=x.k==='T'?.05:.03;}week(S,M,0);openCase(S,M,a,{st:'relief',next:45+Math.floor(30*rnd(M)),seeded:1});openCase(S,M,b,{st:'offer',next:20,seeded:1});}
 price(S,M);return M;}
export const relief=(x)=>clamp(1.20-x.dn,0,x.lev*x.dsc*Math.max(0,x.room-x.adj));
export function score(S,x){const g=S.mac.gap;let ea=0;for(const e of x.emp)ea+=e.w*(e.a-1);
 x.act=1+x.b*g*1.25+ea*(x.k==='E'?1:.8)+x.x+x.gl+(x.oil||0)*clamp(S.cmd.CL.x,-1,1)*.5;x.rr=x.$/x.rev;
 if(x.k==='T'){const pc=(p)=>x.L*(.055+(1-p)/18),d=pc(x.pf)-pc(x.pf0);x.fxn=x.fx+d;x.bal=x.act-1+x.adj-d;x.burn=-x.bal;}
 else{x.dn=x.dsc*(1+(x.act-1+x.adj)*x.lev);x.burn=(1-x.dn)*x.ds/x.rev;}
 x.yrs=x.burn>0?(x.rr+.02+1.5*Math.max(0,x.room-x.adj))/x.burn:99;const run=9*clamp(1-x.yrs/3,0,1);
 x.s=x.k==='T'?x.q0+26*(x.fxn-.06)-13*(Math.min(x.rr,.35)-.15)-38*clamp(x.bal,-.12,.04)+run:x.q0+11.6-13.5*Math.log(clamp(x.dn+.5*relief(x),.55,3))-5*(Math.min(x.rr,1)-.4)+run;
 x.s=clamp(x.s,0,isState(x)?15:21);}
export function week(S,M,dt=1/52){for(const x of Object.values(M.is)){if(dt){x.x+=-K.luckk*x.x*dt+K.luck*Math.sqrt(dt)*rndn(M);x.gl+=(x.g||0)*dt;if(x.k==='T')x.pf=clamp(x.pf+((S.idxr||0)*.55*x.pf-.056*x.pf*dt+.02*(1-x.pf)*dt),.05,1.3);
  for(const e of x.emp){if(!e.dead){e.a=clamp(e.a*Math.exp(.14*Math.sqrt(dt)*rndn(M)-.0098*dt)*(1+(1-e.a)*.1*dt),0,1.8);if(rnd(M)<.015*dt){e.dead=1;e.a*=.25;}}}}score(S,x);}}
export function quarter(S,M){for(const x of Object.values(M.is)){if(x.stt>=3)continue;const left=x.room-x.adj;
  if(x.k==='T'){x.$=Math.min(x.$+x.bal*x.rev*.25,x.rev*.45);if(x.bal<-.004&&left>0)x.adj+=Math.min(left,-x.bal*.17);else if(x.bal>.02)x.adj-=Math.min(x.bal-.02,.02)*.25;
   if(isState(x)){x.$=Math.max(x.$,-.04*x.rev);if(x.$<0)x.adj=Math.max(x.adj,Math.min(x.room+.03,x.adj+.01));}else if(x.$<-.03*x.rev&&x.adj>=x.room-.002&&x.bal<-.01)openCase(S,M,x);}
  else{x.$=Math.min(x.$+(x.dn-1)*x.ds*.25-(x.dn>1.35?(x.dn-1)*x.ds*.2:0),x.rev*1.1);if(x.dn<1.2&&left>0)x.adj+=Math.min(left,.02*(1.25-x.dn)/.25);if(x.$<0&&x.dn<1)openCase(S,M,x);}}}
export const yOf=(S,M,b,T=Math.max((b.mat-S.day)/260,.05))=>{const x=M.is[b.is],s=clamp(Math.min(13.5,x.psf?0:x.s)+K.PL[b.pl]-(b.pl==='ULT'&&lien(x)?.5:0),0,21);return (b.pl==='POB'?yld(S,T)+.004*S.mac.cr:aaa(S,M,T))+spr(S,s)*(.45+.55*Math.min(1,T/10));};
export function entitle(S,M,x){const C={};for(const b of M.bd)if(b.is===x.id&&b.fin==null)(C[b.pl]||={claim:0}).claim+=b.f*b.k;
 if(x.k==='E'){const c=C.REV||C.COP;if(!c)return C;const net=c.claim*.068*x.dn*(1+.5*Math.max(0,x.room-x.adj));c.est=clamp(net*.93*annuity(.062,30)/c.claim,.12,1);return C;}
 C.PEN={claim:x.L*(1-x.pf)*x.rev};C.GUC={claim:.5*x.rev};const L=(k)=>(k==='ULT'&&lien(x)?K.lien:K.lam[k]);C.pv=.115*x.rev*annuity(.06,30)*clamp(x.act,.7,1.1);const first=lien(x)&&C.ULT?C.ULT.claim:0;C.pv-=first;let W=0;for(const k in C)if(K.lam[k]&&!(first&&k==='ULT'))W+=C[k].claim*L(k);C.th=clamp(C.pv/W,.35,1.3);
 for(const k in C)if(K.lam[k])C[k].est=first&&k==='ULT'?1:clamp(L(k)*C.th,.03,1);if(C.STX)C.STX.est=clamp(.86*clamp(x.act,.6,1.1),.3,1);return C;}
// ---------- cases ----------
export const OFFERED=['LT','POB','COP','REV'];
export function openCase(S,M,x,o={}){x.stt=3;score(S,x);const C=entitle(S,M,x),a=x.id==='DMU'?'ask':LAW[x.st][0],c={is:x.id,d0:S.day,st:'offer',next:a==='ca'?43:25,C,cls:{},a,...o};c.next+=S.day;for(const k of ['ULT','LT','COP','POB','REV','STX'])if(C[k])c.cls[k]={est:C[k].est,claim:C[k].claim};if(c.st!=='offer')plansoon(S,M,x,c);x.case=c;M.cases.push(c);M.log.push([S.day,x.id,c.seeded?'seeded':'stops',+x.s.toFixed(1)]);}
const fresh=(S,M,x,c)=>{c.C=entitle(S,M,x);for(const k in c.cls)if(c.C[k])c.cls[k].est=x.k==='T'&&sec(x,k)&&k!=='STX'?c.C[k].est:clamp(c.C[k].est*(c.view||1),.02,1);if(c.C.PEN)c.C.PEN.est=Math.min(1,c.C.PEN.est*(c.view||1));};
export const chanceOf=(c)=>{let h=0,g=0,t=0;for(const k in c.cls){if(k==='ULT'||k==='STX')continue;const q=c.cls[k];t+=q.claim;h+=(q.refuse||0)*q.claim;g+=(q.with||0)*q.claim;}t=Math.max(t,1);return c.a==='board'?clamp(.45+.5*g/t-2*h/t,.02,.8):1-N01((K.need-K.take*(1-(h+g)/t)-g/t)/K.takeSd);};
export const pcOf=(c,k)=>clamp(1.05-1.5*Math.max(0,(c.C.PEN?.est??c.cls[k].est)-c.cls[k].off-.10),.15,.9);
export const rmaxOf=(c,k)=>{const q=c.cls[k],pc=c.C.PEN?pcOf(c,k):.85;return q.block?q.off+(Math.min(1,K.rmTop*q.est)-q.off)*(K.rm0+K.rm1*(1-pc)):q.off+.05*q.est;};
function plansoon(S,M,x,c){fresh(S,M,x,c);}
const sec=(x,k)=>k==='REV'||k==='STX'||(k==='ULT'&&lien(x));
function finish(S,M,x,c,how,f){for(const b of M.bd)if(b.is===x.id&&b.fin==null&&!(c.keep&&c.keep(b.pl))){const v=clamp(f(b.pl)*Math.exp(.05*rndn(M)),.02,1.05);b.k*=v;b.jump=v;b.cpn=Math.max(.02,Math.round(400*(aaa(S,M,20)+spr(S,10.5)))/400);b.mat=S.day+25*260;b.call=S.day+2600;}
 x.stt=0;x.case=null;x.adj=0;x.x=Math.max(x.x,0)+(1-x.act>0?1-x.act:0)*.6;x.$=.08*x.rev;if(x.k==='T'){x.fx=Math.min(x.fx,.17);x.pf0=x.pf=Math.max(x.pf,.6);x.room=.06;}else{x.dsc=1.35;x.$=.4*x.rev;x.room=.08;x.x=0;x.gl=0;}x.gl=0;c.out=how;c.dE=S.day;M.done.push(c);M.cases=M.cases.filter(z=>z!==c);score(S,x);}
export function cases(S,M){for(const c of [...M.cases]){const x=M.is[c.is];if(S.day%5===0){fresh(S,M,x,c);M.hook?.(S,M,x,c,'week');}if(S.day<c.next)continue;fresh(S,M,x,c);const go=(st,d)=>{c.st=st;c.next=S.day+Math.round(d);M.hook?.(S,M,x,c,st);},R=()=>rnd(M);
 if(c.st==='offer'){c.p1=chanceOf(c);if(R()<c.p1){finish(S,M,x,c,'exchange',(k)=>(['ULT','STX'].includes(k)?1:Math.min(1,(c.cls[k].up||K.offer)*c.cls[k].est)));continue;}
  if(c.a==='board'||c.a==='yes'||c.a==='ca')go('petition',5);else if(c.a==='ask'){c.gov=R()<.75;go(c.gov?'petition':'S',c.gov?15:260+260*R());}else go('S',260+260*R());}
 else if(c.st==='petition')go('elig',85+45*R());
 else if(c.st==='elig'){const p=c.a==='board'?1:clamp(.98-.5*(x.burn>0&&x.yrs<3?0:.1),.3,.98)*.92*.99-(c.object?.12:0);if(R()<p)go('relief',65+35*R());else{c.tossed=1;go('S',300+260*R());}}
 else if(c.st==='relief'){c.view=Math.exp(K.view*rndn(M)-K.view**2/2);fresh(S,M,x,c);for(const k in c.cls){const q=c.cls[k];q.off=sec(x,k)?q.est:K.plan*q.est;}go('bargain',40);}
 else if(c.st==='bargain'){for(const k in c.cls){const q=c.cls[k];q.off=Math.max(q.off,0);if(!q.block&&!q.yes&&!sec(x,k)&&R()<.5){q.off=Math.min(1,q.off*1.06);q.yes=1;}}go('vote',20);}
 else if(c.st==='vote'){let ok=0;for(const k in c.cls){const q=c.cls[k];if(sec(x,k)){q.yes=1;ok++;continue;}if(!q.yes&&!q.block)q.yes=R()<1/(1+Math.exp(-12*(q.off/q.est-.97)));if(q.block&&!q.yes)q.no=1;if(q.yes)ok++;}
  let fail=0;for(const k in c.cls)if(!c.cls[k].yes&&R()>pcOf(c,k))fail=1;if(!fail){go('effective',40);continue;}c.second=1;for(const k in c.cls){const q=c.cls[k];if(!q.yes){q.block=q.block||0;q.off+=.5*Math.max(0,rmaxOf(c,k)-q.off);}}go('ruling',50);}
 else if(c.st==='ruling'){let fail=0;for(const k in c.cls)if(!c.cls[k].yes&&R()>Math.min(.95,pcOf(c,k)+.35))fail=1;if(!fail)go('effective',15);else if(R()<.15){for(const k in c.cls)c.cls[k].yes=1;go('effective',65);}else{c.refused=1;go('S',260+260*R());}}
 else if(c.st==='effective'){finish(S,M,x,c,'plan',(k)=>c.cls[k].off);}
 else if(c.st==='S')finish(S,M,x,c,'S',(k)=>Math.min(1,c.cls[k].est*({ULT:1.1,REV:1,STX:1}[k]||.9))*Math.exp(.1*rndn(M)));
}}
export const courtPx=(S,est,yrs)=>K.court*est*Math.exp(-K.disc*Math.sqrt(S.mac.cr)*yrs);
const LEFT={offer:1.45,petition:1.4,elig:1.05,relief:.75,bargain:.45,vote:.3,ruling:.25,effective:0};
export const px0=(c,y,T)=>c*annuity(y,T)+Math.exp(-y*T);
export function price(S,M){for(const b of M.bd){const x=M.is[b.is],T=Math.max((b.mat-S.day)/260,.02);
 if(x.stt>=3){const c=x.case,q=c.cls[b.pl];if(!q){b.px=b.px;continue;}const left=(c.next-S.day)/260+(LEFT[c.st]??0),R=(c.st==='S'?({ULT:1.1,REV:1,STX:1}[b.pl]||.9):1)*q.est,agreed=q.off!=null&&q.yes&&c.st!=='S'?Math.max(q.off,0):null,inC=courtPx(S,agreed??R,left);
  if(c.st==='offer'){const p=chanceOf(c);b.px=['ULT','STX'].includes(b.pl)?p*.97+(1-p)*inC:(p*Math.min(1,(q.up||K.offer)*q.est)+(1-p)*inC)*.985;}else b.px=inC;continue;}
 const sB=clamp(Math.min(13.5,x.psf?0:x.s)+K.PL[b.pl]*.5,0,21),L=sB>1?lam(S,sB):.0004,E=x.s>7&&!x.psf?((S.day%5&&x.ent)||(x.ent=entitle(S,M,x)))[b.pl]?.est??.6:.6,RR=E*.8,pz=(yy,t)=>b.cpn*annuity(yy+L,t)+Math.exp(-(yy+L)*t)+L*RR*annuity(yy+L,t),y=yOf(S,M,b);
 let p=pz(y,T);if(b.call&&p>1){const t=Math.max((b.call-S.day)/260,.1);p=Math.min(p,pz(yOf(S,M,b,t),t));}const Q=x.psf||x.s<8?0:1-Math.exp(-LAMBDA(S,x.s));b.y=y;b.px=(1-Q)*p+Q*RR*1.06;}}
export function day(S,M){const w=S.day%5===0,p0=M.bd.map(b=>b.px*b.k);
 if(w){M.fl=clamp(M.fl*.945+.9*clamp((M.rw||0)*22-4.8*Math.max(0,S.mac.cr-(M.cr0||S.mac.cr)),-1.6,.7)*.25+.16*rndn(M),-5,2);M.cr0=S.mac.cr;M.rw=0;week(S,M);}else for(const x of Object.values(M.is))score(S,x);
 M.rho+=(-K.push*M.fl-M.rho)*.25;if(S.day%65===0)quarter(S,M);cases(S,M);price(S,M);let mv=0,r=0;
 M.bd.forEach((b,i)=>{b.r=b.px*b.k/p0[i]-1+(M.is[b.is].stt<3||(M.is[b.is].case.st==='offer'&&b.pl==='ULT')?b.cpn/260/b.px:0);if(M.is[b.is].s<9.5){mv+=b.f;r+=b.f*b.r;}});r/=mv;M.r=r;M.ix*=1+r;M.rw=(M.rw||0)+r;}
export function world(seed,sc='modern',sd=true){const S=newGame({seed,scenario:sc});S.idxr=0;const M=open(S,seed,sd);return{S,M};}
export function tick(S,M){S.day++;const m0=S.mac.mkt;macroDaily(S);if(S.day%5===0){macroWeekly(S);S.idxr=S.idxa||0;S.idxa=0;}S.dI=Math.exp(S.mac.mkt-m0)-1+.09/260;S.idxa=(S.idxa||0)+S.dI;day(S,M);S.news.length=0;}
export const med=(a,q=.5)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.round(q*(s.length-1))];},mean=(a)=>a.reduce((x,y)=>x+y,0)/a.length;
export const qs=(a,L=[.05,.25,.5,.75,.95],f=100,d=1)=>L.map(q=>(f*med(a,q)).toFixed(d)).join(' ')+'  mean '+(f*mean(a)).toFixed(d);
