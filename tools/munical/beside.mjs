// the real engine with and without it: exactness and speed
import {open,day,newGame,step} from './model.mjs';
const run=(m)=>{const S=newGame({seed:'live',years:0});let M=null,t=0,mx=0,all=performance.now();if(m)M=open(S,'live');for(let i=0;i<330;i++){step(S);if(M){const a=performance.now();day(S,M);const x=performance.now()-a;t+=x;mx=Math.max(mx,x);}}return{S,M,t:t/330,mx,all:(performance.now()-all)/330};};
const A=run(false),B=run(true);console.log('same world',JSON.stringify(A.S)===JSON.stringify(B.S),'ms/day',B.t.toFixed(3),'worst',B.mx.toFixed(2),'whole day',A.all.toFixed(1),'model as JSON',(JSON.stringify({...B.M,hook:0}).length/1000).toFixed(0)+' KB');
