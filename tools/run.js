const fs=require('fs');
const deep=()=>new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?(()=>''):(k==='length'?0:deep()),apply:()=>deep(),set:()=>true});
global.window=global; global.addEventListener=function(){}; global.setInterval=function(){}; global.removeEventListener=function(){};
global.document=deep(); global.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
global.requestAnimationFrame=()=>{}; global.navigator={}; global.location={href:'',hash:''};
global.START_CONFIG={}; global.Storage=function(){}; global.BroadcastChannel=undefined;
let src=fs.readFileSync('/tmp/app.js','utf8').replace(/\}\)\(\);\s*$/,'')+fs.readFileSync(process.argv[2]||'/tmp/h/test.js','utf8')+'\n})();';
try{ eval(src); }catch(e){ console.error('ERR', e.stack.split('\n').slice(0,4).join('\n')); }
