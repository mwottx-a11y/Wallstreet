// scratch model for calibration. Macro is the game's own; employers are the game's opening companies with a stand-in for their life.
const R=new URL('../../js/',import.meta.url).href;
export const {newGame,startGame,step}=await import(R+'engine/index.js');
export const {macroDaily,macroWeekly}=await import(R+'engine/macro.js');
export const V=await import(R+'engine/valuation.js'), U=await import(R+'engine/util.js');
const {rnd,rndn,clamp,mkRng,hash}=U,{yld,annuity}=V;
// id, name, state, type(T tax-backed,E enterprise), rev $m, exp/ds given by fx (debt service+pension share) , res/rev, beta, pf, liab/rev, room, q0, dsc, employers, issues [pledge, face, T yrs]
const I=(id,st,k,rev,o,emp,iss)=>({id,st,k,rev,...o,emp,iss});
export const ATLAS=[
I('NOR','NOR','T',46000,{fx:.17,res:.10,b:1.6,pf:.72,L:1.6,room:.10,q0:.3},[],[['ULT',2600,9],['ULT',1900,19]]),
I('WST','WST','T',31000,{fx:.15,res:.07,b:1.4,pf:.62,L:1.7,room:.08,q0:1},[],[['ULT',1700,8],['ULT',1300,18]]),
I('FRK','FRK','T',27000,{fx:.07,res:.15,b:1.3,pf:.92,L:.8,room:.12,q0:-.5},[],[['ULT',1200,10],['ULT',800,17]]),
I('NCK','NCK','T',29000,{fx:.10,res:.11,b:1.5,pf:.78,L:1.0,room:.09,q0:.6},[],[['ULT',1100,7],['ULT',900,18]]),
I('SUP','SUP','T',24000,{fx:.12,res:.09,b:1.7,pf:.74,L:1.3,room:.09,q0:.6},[],[['ULT',1200,9],['ULT',1000,20]]),
I('VAN','VAN','T',38000,{fx:.27,res:.04,b:1.5,pf:.44,L:3.4,room:.07,q0:1.4},[],[['ULT',3800,8],['ULT',3100,19],['POB',2400,7]]),
I('ABS','ABS','T',14000,{fx:.06,res:.19,b:1.3,pf:.86,L:.8,room:.12,q0:-.4},[],[['ULT',500,9],['ULT',400,16]]),
I('TXL','TXL','T',52000,{fx:.06,res:.22,b:1.3,pf:.82,L:.7,room:.12,q0:-.6},[],[['ULT',1500,10],['ULT',1300,21]]),
I('JEF','JEF','T',98000,{fx:.13,res:.14,b:2.2,pf:.76,L:1.4,room:.09,q0:.2},[],[['ULT',5200,9],['ULT',4600,20]]),
I('SAN','SAN','T',9200,{fx:.36,res:.02,b:1.2,pf:.10,L:3.4,room:.06,q0:3.2,g:-.009},[],[['ULT',3400,12],['ULT',2900,22],['STX',4100,24]]),
I('SEP','SAN','E',3300,{dsc:1.06,res:.08,b:.4,q0:1.5,room:.07,g:-.010,oil:.12},[],[['REV',2900,15],['REV',2400,24]]),
I('PWE','NOR','T',1450,{fx:.14,res:.17,b:.9,pf:.78,L:1.2,room:.12,q0:.8},[['CPNI',.09],['HWAM',.06],['KBGO',.02]],[['ULT',210,8],['ULT',160,17]]),
I('ASH','NOR','T',620,{fx:.24,res:.06,b:.9,pf:.58,L:2.4,room:.06,q0:2.6},[['LTHG',.14],['SNUP',.05],['MDGY',.03]],[['ULT',140,7],['LT',110,15],['COP',60,12]]),
I('TPK','NOR','E',1500,{dsc:1.75,res:.7,b:.8,q0:.2,room:.2},[],[['REV',900,12],['REV',1100,24]]),
I('UNO','NOR','E',5200,{dsc:2.3,res:.35,b:.3,q0:.3,room:.15},[],[['REV',420,10],['REV',520,23]]),
I('HFG','WST','T',310,{fx:.29,res:.03,b:1.1,pf:.47,L:3.0,room:.05,q0:3.4,g:-.006},[['GKC',.18],['HCAN',.08],['ALTK',.04]],[['ULT',70,6],['LT',85,14],['POB',60,11],['COP',40,9]]),
I('HFS','WST','T',240,{fx:.13,res:.05,b:.3,pf:.62,L:1.5,room:.05,q0:2.8,g:-.004},[['GKC',.10],['HCAN',.05]],[['LT',75,9],['LT',60,18]]),
I('ERS','WST','T',880,{fx:.12,res:.09,b:1.0,pf:.80,L:.9,room:.06,q0:1.6},[['LIGC',.04],['OSTR',.02],['GWTE',.09]],[['LT',120,9],['LT',90,16]]),
I('ERW','WST','E',270,{dsc:1.08,res:.10,b:.3,q0:1.6,room:.10},[],[['REV',560,18],['REV',430,26]]),
I('LRK','FRK','T',1700,{fx:.11,res:.26,b:.9,pf:.93,L:.8,room:.15,q0:-.4,g:.006},[['BGHB',.12],['GCIR',.05],['CWHS',.05]],[['ULT',260,8],['ULT',210,18]]),
I('LRA','FRK','E',430,{dsc:1.55,res:.9,b:1.8,q0:1.0,room:.12},[['GCIR',.45]],[['REV',340,11],['REV',480,23]]),
I('CUM','FRK','T',95,{fx:.10,res:.12,b:.8,pf:.84,L:.7,room:.07,q0:3.6},[['HCPL',.22],['TRBN',.05],['HRWF',.04]],[['LT',28,8],['LT',22,16]]),
I('CUH','FRK','E',160,{dsc:1.25,res:.14,b:.4,q0:3.5,room:.03,g:-.006},[['HCPL',.12]],[['REV',46,12],['REV',62,22]]),
I('PDO','NCK','T',780,{fx:.22,res:.08,b:1.2,pf:.60,L:2.1,room:.07,q0:2.2},[['PAPB',.16],['GBR',.10],['BWPY',.04]],[['ULT',130,7],['LT',150,14],['POB',110,12]]),
I('TAM','NCK','E',9,{dsc:1.10,res:.25,b:3.5,q0:3.6,room:0},[['HRTG',.40]],[['REV',58,22]]),
I('VAU','SUP','T',1150,{fx:.33,res:.03,b:1.1,pf:.55,L:3.6,room:.06,q0:3.0,g:-.007},[['DLVN',.24],['BLPI',.06],['STMF',.03]],[['ULT',190,7],['LT',240,12],['POB',420,11],['COP',130,14]]),
I('VAW','SUP','E',560,{dsc:1.42,res:.55,b:.3,q0:1.6,room:.18,g:-.004},[['DLVN',.10]],[['REV',620,13],['REV',780,25]]),
I('SPA','SUP','E',890,{dsc:1.5,res:.45,b:.5,q0:.2,room:.12},[['VAS',.20]],[['REV',310,9],['REV',420,20]]),
I('OME','VAN','T',4900,{fx:.36,res:.09,b:1.1,pf:.31,L:5.5,room:.10,q0:.8},[['FEDT',.10],['GPRV',.08],['PUGR',.05]],[['ULT',820,8],['ULT',900,18],['ULT',300,24]]),
I('OMB','VAN','T',6100,{fx:.18,res:.05,b:.7,pf:.52,L:1.9,room:.05,q0:3.0},[['FEDT',.06],['GPRV',.05]],[['LT',700,10],['LT',900,20]]),
I('OMS','VAN','E',62,{dsc:1.22,res:.5,b:2.0,q0:.6,room:.05},[],[['COP',180,13],['COP',210,25]]),
I('EMB','VAN','T',210,{fx:.08,res:.28,b:.7,pf:.90,L:.6,room:.12,q0:.7},[['BSKL',.15],['RCAM',.03]],[['ULT',34,8]]),
I('MEF','ABS','T',1250,{fx:.09,res:.27,b:1.1,pf:.88,L:.8,room:.14,q0:-.3,g:.006},[['PGSI',.15],['HRDL',.06],['GBGR',.05]],[['ULT',190,9],['ULT',160,19]]),
I('GRW','ABS','T',58,{fx:.09,res:.18,b:.9,pf:.86,L:.6,room:.08,q0:3.4},[['SBOW',.35]],[['LT',17,8],['LT',14,15]]),
I('BLT','ABS','E',74,{dsc:1.04,res:.5,b:1.1,q0:1.6,room:.10,g:.004},[],[['REV',430,16],['REV',390,27]]),
I('CAL','TXL','T',900,{fx:.10,res:.24,b:1.0,pf:.79,L:.9,room:.10,q0:.6,oil:.12},[['APRO',.12],['CDPL',.08],['LLVE',.06]],[['ULT',140,8],['ULT',120,18]]),
I('CIS','TXL','T',640,{fx:.12,res:.20,b:.4,pf:.80,L:.8,room:.06,q0:.8,psf:1},[['APRO',.08],['CDPL',.05]],[['ULT',240,10],['ULT',260,24]]),
I('HDM','TXL','E',14,{dsc:1.3,res:.6,b:2.4,q0:1.5,room:.08,g:.02},[['HRTG',.40]],[['REV',48,11],['REV',55,21]]),
I('SOL','JEF','T',4200,{fx:.13,res:.23,b:1.3,pf:.82,L:1.3,room:.12,q0:-.2,g:.004},[['FNDB',.09],['PLNM',.02],['RBST',.02]],[['ULT',430,9],['ULT',390,20]]),
I('DVE','JEF','T',420,{fx:.25,res:.07,b:1.7,pf:.68,L:2.4,room:.05,q0:2.6},[['LKSP',.10],['RDVH',.08],['BHER',.05]],[['LT',60,9],['POB',125,13],['COP',95,18]]),
I('DVH','JEF','E',210,{dsc:1.2,res:.18,b:.4,q0:3.1,room:.03,g:-.006},[['RDVH',-.05]],[['REV',70,14],['REV',85,24]]),
I('LPV','JEF','E',330,{dsc:1.95,res:.6,b:2.6,q0:.8,room:.05},[['GMDR',.45]],[['REV',380,10],['REV',420,22]]),
I('JHF','JEF','E',900,{dsc:1.9,res:.8,b:.2,q0:-.4,room:.0},[],[['REV',350,13],['REV',400,25]]),
];
export const K={ratio:[[0,.60],[2,.62],[5,.64],[10,.68],[20,.83],[30,.88]],cr:.011,flow:{k:.055,chase:.9,noise:.16,push:.0030},sp:.0009,ex:.20,crp:.7,
 h0:.00004,hx:.42, luck:.028, luckk:.35};
export const ratio=(T)=>{const L=K.ratio;for(let i=1;i<L.length;i++)if(T<=L[i][0]){const[a,x]=L[i-1],[b,y]=L[i];return x+(y-x)*(T-a)/(b-a);}return L.at(-1)[1];};
export const aaa=(S,M,T)=>Math.max(.0008,ratio(T)*yld(S,T)+(K.cr*(S.mac.cr**.6-1)+M.rho)*(1-Math.exp(-T/2.5)));
export const spr=(S,s)=>K.sp*Math.exp(K.ex*s)*S.mac.cr**K.crp;
export const lam=(S,s)=>(.0045*Math.exp(.32*(s-8)))*(.5+.5*S.mac.cr**.7);
export const LAMBDA=(S,s)=>S.mac.cr**.25*.33*Math.log(1+Math.exp((s-15.9)/1.1));
const PL={ULT:-.5,LT:0,STX:-3,REV:0,COP:1.4,POB:1.6};
export function open(S,seed){
 const M={rng:hash(seed+'|muni'),rho:0,fl:0,ix:100,is:{},bd:[],pi:1,h:[],log:[]};
 for(const a of ATLAS){const x={...a,emp:a.emp.map(e=>[...e]),x:0,adj:0,act:1,dsc0:a.dsc,revT:a.rev,resA:a.res*a.rev,d:0,stt:0};
  x.dsT=0;M.is[a.id]=x;}
 let n=0;for(const a of ATLAS)for(const[p,f,T]of a.iss){const x=M.is[a.id];const s=0;M.bd.push({id:a.id+(++n),is:a.id,pl:p,f,mat:S.day+Math.round(T*260*(.85+.3*rnd(M))),cpn:.04,call:0});}
 for(const x of Object.values(M.is))if(x.k==='T'){x.pen0=x.L*(1-x.pf)/18+x.L*.055;x.cost0=1-x.fx;x.tr0=x.fx;} 
 weekly(S,M,0);
 for(const b of M.bd){const T=(b.mat-S.day)/260,y=yOf(S,M,b);b.cpn=Math.max(.02,Math.round((Math.max(y,.03)+.004*rnd(M)+(T>9?.006:0))*400)/400);b.call=T>10.5?S.day+Math.round(260*(2+7*rnd(M))):0;}
 price(S,M);return M;}
export const gapNow=(S)=>S.mac.gap;
// nowcast score
export function weekly(S,M,dt=1/52){
 const g=S.mac.gap;
 for(const x of Object.values(M.is)){
  if(dt){x.x+=-K.luckk*x.x*dt+K.luck*Math.sqrt(dt)*rndn(M);x.gl=(x.gl||0)+(x.g||0)*dt; if(x.k==='T'){x.pf=clamp(x.pf+((S.idxr||0)*.55*x.pf-(.062*x.pf)*dt*.9+.02*(1-x.pf)*dt),.05,1.3);} 
   for(const e of x.emp){e[2]=(e[2]??1)*Math.exp(.14*Math.sqrt(dt)*rndn(M)-.0098*dt+ -.0*dt);e[2]=clamp(e[2]*(1+(1-e[2])*.1*dt),.0,1.8);} }
  let ea=0;for(const[,w,a]of x.emp)ea+=w*((a??1)-1);
  const oil=(x.oil||0)*(x.id==='SEP'?-1:1)*clamp(S.cmd.CL.x,-1,1);
  x.act=1+x.b*g*1.25+ea*(x.k==='E'?1:.8)+x.x+(x.gl||0)+oil*.5;
  if(x.k==='T'){ // share of trend revenue
   const pen=x.L*(.055+(1-x.pf)/18), pen0=x.L*(.055+(1-ATLAS.find(a=>a.id===x.id).pf)/18);
   x.fxn=x.fx+(pen-pen0); x.bal=x.act-1+x.adj-(pen-pen0)-(x.drift||0);
   x.rr=x.resA/x.rev;
   x.s=x.q0+26*(x.fxn-.06)-13*(Math.min(x.rr,.35)-.15)-38*clamp(x.bal,-.12,.04)+9*clamp(1-(x.rr+.02+1.5*Math.max(0,x.room-x.adj))/Math.max(1e-6,-x.bal)/3,0,1);
  }else{ // coverage
   x.dn=x.dsc0*(1+ (x.act-1+x.adj)*x.lev0);x.rr=x.resA/x.rev;
   x.s=x.q0+11.6-13.5*Math.log(clamp(x.dn,.55,3))-5*(Math.min(x.rr,1)-.4)+9*clamp(1-(x.rr+.02+1.5*Math.max(0,x.room-x.adj))/Math.max(1e-6,(1-x.dn)*x.ds/x.rev)/3,0,1);
  }
  x.s=clamp(x.s,0,21);
 }}
for(const a of ATLAS)if(a.k==='E'){a.ds=a.iss.reduce((v,i)=>v+i[1]*.068,0);a.lev0=clamp(a.rev/(a.dsc*a.ds),1,3.2);}
export function quarter(S,M){
 for(const x of Object.values(M.is)){ if(x.stt>=3)continue;
  if(x.k==='T'){ x.resA=Math.min(x.resA+x.bal*x.rev*.25,x.rev*.45);
   if(x.bal<-.004){const room=x.room-x.adj;if(room>0)x.adj+=Math.min(room,(-x.bal)*.17);} else if(x.bal>.02)x.adj-=Math.min(x.bal-.02,.02)*.25;
   if(x.id.length===3&&x.id===x.st&&x.id!=='SAN'){x.resA=Math.max(x.resA,-.04*x.rev);if(x.resA<0)x.adj=Math.max(x.adj,Math.min(x.room+.03,x.adj+.01));}else if(x.resA<-.03*x.rev&&x.adj>=x.room-.002&&x.bal<-.01){x.stt=3;x.d=S.day;M.log.push([S.day,x.id,'default',+x.s.toFixed(1)]);}
  }else{ const net=(x.dn-1)*x.ds;x.resA=Math.min(x.resA+net*.25-(x.dn>1.35?net*.2:0),x.rev*1.1);
   if(x.dn<1.2){const room=x.room-x.adj;if(room>0)x.adj+=Math.min(room,.02*(1.25-x.dn)/.25);}
   if(x.resA<0&&x.dn<1){x.stt=3;x.d=S.day;M.log.push([S.day,x.id,'default',+x.s.toFixed(1)]);}
  }}}
export const yOf=(S,M,b)=>{const T=Math.max((b.mat-S.day)/260,.05),x=M.is[b.is];const s=clamp(Math.min(13.5,x.psf?0:x.s)+PL[b.pl],0,21);return (b.pl==='POB'?yld(S,T)+.004*S.mac.cr:aaa(S,M,T))+spr(S,s)*(.45+.55*Math.min(1,T/10));};

export const LAM={ULT:.75,LT:.42,STX:.80,COP:.40,POB:.25,PEN:.90,GUC:.15};
export function entitle(S,M,x){ // {class: {claim, rec}}
 const C={};for(const b of M.bd)if(b.is===x.id)(C[b.pl]||={claim:0}).claim+=b.f;const own=C.STX;
 if(x.k==='E'){const c=C.REV||C.COP,ds=c.claim*.068,net=ds*x.dn*(1+.5*Math.max(0,x.room-x.adj));c.rec=clamp(net*.93*annuity(.062,30)/c.claim,.12,1);return C;}
 C.PEN={claim:x.L*(1-x.pf)*x.rev};C.GUC={claim:.5*x.rev};const sl=x.id==='SAN'?0:0;
 const pv=.115*x.rev*annuity(.06,30)*clamp(x.act,.7,1.1);let W=0;for(const k in C)if(k!=='STX')W+=C[k].claim*LAM[k];const th=clamp(pv/W,.35,1.3);C.th=th;
 if(own)own.rec=clamp(1.05*clamp(x.act,.6,1.1)*.82,.3,1);for(const k in C)if(C[k].claim!=null&&k!=='STX')C[k].rec=clamp(LAM[k]*th,.03,1);return C;}
const REC={};
export function pxAt(c,y,T){return c*annuity(y,T)+Math.exp(-y*T);}
export function price(S,M){for(const b of M.bd){const x=M.is[b.is],T=Math.max((b.mat-S.day)/260,.02);let y=yOf(S,M,b);
 if(x.stt>=3){if(!x.C){x.C=entitle(S,M,x);x.tau=300+260*rnd(M);x.nz=Math.exp(.20*rndn(M)-.02);M.cases=(M.cases||[]);M.cases.push({d:S.day,is:x.id,s:x.s,C:JSON.parse(JSON.stringify(x.C)),tau:x.tau});}
 const left=(x.tau-(S.day-x.d))/260,R=x.C[b.pl].rec;if(left<=0){b.fin??=clamp(R*x.nz*Math.exp(.12*rndn(M)),.02,1);b.px=b.fin;}else b.px=.94*R*Math.exp(-.14*Math.sqrt(S.mac.cr)*left-.0*left);b.y=y;continue;}
 const sB=clamp(Math.min(13.5,x.psf?0:x.s)+PL[b.pl]*.5,0,21),L=sB>1?lam(S,sB):.0004,RR=(x.s>7?((x.ent&&S.day%5)?x.ent:(x.ent=entitle(S,M,x)))[b.pl]?.rec:.6)*.8;const pz=(c,yy,t)=>c*annuity(yy+L,t)+Math.exp(-(yy+L)*t)+L*RR*annuity(yy+L,t);let p=pz(b.cpn,y,T);if(b.call&&p>1){const t=Math.max((b.call-S.day)/260,.1),pc=pz(b.cpn,(b.pl==='POB'?yld(S,t)+.004*S.mac.cr:aaa(S,M,t))+spr(S,clamp(Math.min(13.5,x.psf?0:x.s)+PL[b.pl],0,21))*(.45+.55*Math.min(1,t/10)),t);if(pc<p)p=pc;}const Q=x.psf||x.s<8?0:1-Math.exp(-LAMBDA(S,x.s));p=(1-Q)*p+Q*RR*1.06;b.y=y;b.px=p;}}
export function day(S,M){ // flows and index
 const w=S.day%5===0;let mv=0,r=0;const p0=M.bd.map(b=>b.px);
 if(w){const chase=(M.rw||0);M.fl=M.fl*(1-K.flow.k)+K.flow.chase*clamp(chase*22-1.2*Math.max(0,(S.mac.cr-(M.cr0||S.mac.cr))*4),-1.6,.7)*.25;M.cr0=S.mac.cr;M.fl+=0+K.flow.noise*rndn(M);M.fl=clamp(M.fl,-5,2);M.rhoT=-K.flow.push*M.fl;M.rw=0;weekly(S,M);}
 M.rho+=((M.rhoT||0)-M.rho)*.25;
 if(S.day%65===0)quarter(S,M);price(S,M);
 M.bd.forEach((b,i)=>{if(M.is[b.is].stt<3){mv+=b.f;r+=b.f*(b.px/p0[i]-1+b.cpn/260/p0[i]);}});r/=mv;M.r=r;M.ix*=1+r;M.rw=(M.rw||0)+r;}
export function world(seed,sc='modern'){const S=newGame({seed,scenario:sc});S.idxr=0;const M=open(S,seed);return{S,M};}
export function tick(S,M){S.day++;const m0=S.mac.mkt;macroDaily(S);if(S.day%5===0){macroWeekly(S);S.idxr=S.idxa||0;S.idxa=0;}S.idxa=(S.idxa||0)+(S.mac.mkt-m0)*1.0+.09/260;day(S,M);S.news.length=0;}
