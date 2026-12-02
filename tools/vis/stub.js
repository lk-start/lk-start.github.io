(function(){
  var DOCS = window.__DOCS || {}; var ROLE = window.__ROLE || 'trainer'; var UID = window.__UID || 'T1';
  function rows(){ return Object.keys(DOCS).sort().map(function(p){ return {path:p, data:DOCS[p], col:p.split('/')[0], updated_at:'2026-11-24T00:00:00Z'}; }); }
  function Q(){ this.f = []; this.r = null; this.one = false; this.op = 'select'; }
  Q.prototype.select = function(){ return this; };
  Q.prototype.eq = function(k, v){ this.f.push(function(x){ return x[k]===v; }); return this; };
  Q.prototype.in = function(k, v){ this.f.push(function(x){ return v.indexOf(x[k])>=0; }); return this; };
  Q.prototype.not = function(k, op, v){ var l = String(v).replace(/[()]/g,'').split(','); this.f.push(function(x){ return l.indexOf(x[k])<0; }); return this; };
  ['order','limit','gt','gte','lt','lte','like','ilike','filter','match','neq','is','or'].forEach(function(m){ Q.prototype[m] = function(){ return this; }; });
  Q.prototype.range = function(a, b){ this.r = [a, b]; return this; };
  Q.prototype.maybeSingle = function(){ this.one = true; return this; }; Q.prototype.single = Q.prototype.maybeSingle;
  ['upsert','update','insert','delete'].forEach(function(m){ Q.prototype[m] = function(v){ this.op = m; if(m==='upsert' && v){ (Array.isArray(v)?v:[v]).forEach(function(r){ if(r.path) DOCS[r.path] = r.data; }); } return this; }; });
  Q.prototype.then = function(res, rej){ var out;
    if(this.op!=='select') out = {data:null, error:null};
    else { var d = rows(); this.f.forEach(function(fn){ d = d.filter(fn); }); if(this.r) d = d.slice(this.r[0], this.r[1]+1); out = this.one ? {data:d[0]||null, error:null} : {data:d, error:null}; }
    return Promise.resolve(out).then(res, rej); };
  var chan = {on:function(){ return chan; }, subscribe:function(cb){ setTimeout(function(){ cb && cb('SUBSCRIBED'); }, 10); return chan; }, unsubscribe:function(){}};
  window.supabase = {createClient:function(){ return {
    auth:{getSession:function(){ return Promise.resolve({data:{session:{user:{id:UID}, access_token:'x'}}, error:null}); }, onAuthStateChange:function(){ return {data:{subscription:{unsubscribe:function(){}}}}; }, signOut:function(){ return Promise.resolve({}); }, refreshSession:function(){ return Promise.resolve({data:{session:{}}}); }, signInWithPassword:function(){ return Promise.resolve({data:{user:{id:UID}}}); }},
    from:function(){ return new Q(); },
    rpc:function(n, a){ if(n==='is_trainer') return Promise.resolve({data:ROLE==='trainer'}); if(n==='progress_patch'){ return Promise.resolve({data:DOCS['progress/'+UID]||{}}); } return Promise.resolve({data:null}); },
    channel:function(){ return chan; }, removeChannel:function(){}, removeAllChannels:function(){},
    functions:{invoke:function(){ return Promise.resolve({data:{}}); }},
    storage:{from:function(){ return {getPublicUrl:function(p){ return {data:{publicUrl:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="100%" height="100%" fill="#4A1FB8"/><text x="80" y="200" font-size="80" fill="#fff" font-family="sans-serif">Слайд</text></svg>')}}; }, upload:function(){ return Promise.resolve({}); }}; }}
  }; }};
})();
