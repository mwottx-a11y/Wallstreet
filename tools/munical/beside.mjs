// beside the real engine: exactness, speed, size
import {open,day,newGame,startGame,step,U} from './proto.mjs';
const run=(muni)=>{const S=newGame({seed:'live',years:0});let M=null;if(muni){S.idxr=undefined;delete S.idxr;M=open(S,'live');}let t=0,mx=0;for(let i=0;i<330;i++){step(S);if(M){const a=performance.now();day(S,M);const x=performance.now()-a;t+=x;mx=Math.max(mx,x);}}return{S,M,t:t/330,mx};};
const A=run(false),B=run(true);console.log('same world',JSON.stringify(A.S)===JSON.stringify(B.S),'ms/day',B.t.toFixed(3),'max',B.mx.toFixed(2));
