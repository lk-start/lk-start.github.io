;var LS={}; localStorage={getItem:function(k){return k in LS?LS[k]:null},setItem:function(k,v){LS[k]=String(v)},removeItem:function(k){delete LS[k]}};
var calls=[], mode='expired', refreshed=0, server={items:{},tests:{},notes:{}};
toast=function(t){ console.log('  toast:', t); };
sessionEnded=function(){ console.log('  sessionEnded called'); };
sb={ rpc:function(fn,a){ calls.push(JSON.stringify(a.p)); if(mode==='expired') return Promise.resolve({error:{message:'JWT expired', code:'PGRST303'}});
       if(mode==='offline') return Promise.reject(new TypeError('Failed to fetch'));
       deepMerge(server, JSON.parse(JSON.stringify(a.p))); return Promise.resolve({data:JSON.parse(JSON.stringify(server))}); },
     auth:{ refreshSession:function(){ refreshed++; if(mode==='dead') return Promise.resolve({error:{message:'invalid refresh'}, data:{session:null}}); mode='ok'; return Promise.resolve({data:{session:{}}}); } } };
S.role='intern'; S.iid='u1'; S.uid='u1';
function tick(ms){ return new Promise(function(r){ setTimeout(r, ms||20); }); }
(async function(){
  console.log('1) вход протух: ответ на тест');
  saveProgress({tests:{t1:{best:80}}}); await tick();
  console.log('  refreshed:',refreshed,'calls:',calls.length,'server:',JSON.stringify(server.tests),'pending LS:',LS['start-lk-pend-u1']||'—');
  console.log('2) нет сети: два изменения');
  mode='offline'; calls=[];
  saveProgress({items:{a:true}}); await tick(); saveProgress({items:{b:true}}); await tick();
  console.log('  on screen:', JSON.stringify(CACHE['progress/u1'].items), 'pending LS:', LS['start-lk-pend-u1']);
  console.log('  данные с сервера (loadAll) не стирают ответы:'); setLocal('progress/u1', JSON.parse(JSON.stringify(server))); console.log('   screen items:', JSON.stringify(CACHE['progress/u1'].items));
  console.log('3) сеть вернулась');
  mode='ok'; PFAILS=0; await flushProgress(); await tick(50);
  console.log('  server items:', JSON.stringify(server.items), 'pending LS:', LS['start-lk-pend-u1']||'—', 'pendHas:', pendHas());
  console.log('4) вход окончательно умер');
  mode='expired'; var _rs=sb.auth.refreshSession; sb.auth.refreshSession=function(){ return Promise.resolve({error:{message:'x'},data:{session:null}}); };
  saveProgress({notes:{n:'привет'}}); await tick(50);
  console.log('  pending LS kept:', LS['start-lk-pend-u1']);
  console.log('5) повторный вход того же стажёра — догрузка');
  sb.auth.refreshSession=_rs; mode='ok'; PEND={iid:null,p:{}}; await flushProgress(); await tick(50);
  console.log('  server notes:', JSON.stringify(server.notes), 'pending LS:', LS['start-lk-pend-u1']||'—');
})();
