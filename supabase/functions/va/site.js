// СОБРАНО АВТОМАТИЧЕСКИ скриптом tools/va-build.sh из test/index.html — руками не править.
// Функции импорта те же, что на сайте, поэтому цифры считаются одинаково.
// deno-lint-ignore-file
export function makeSite(sb, docs){
const window = {}, CACHE = {}, VA = {}, TM = {set:{}, emp:{}, wk:{}, ad:{}, rot:{}, c2:{}, imp:{}, mt:{}, nr:{}, op:{}, om:{}};
const S = {adm:true, ui:{}, form:{}, db:{doc:function(p){ return {set:async function(d){ const r = await sb.from('docs').upsert({path:p, data:d, updated_at:new Date().toISOString()}); if(r.error) throw new Error(p+': '+r.error.message); CACHE[p] = d; const i = p.indexOf('/'), k = PRE[p.slice(0, i)]; if(k) TM[k][p.slice(i+1)] = d; }}; }}};
const render = function(){}, toast = function(){}, writeErr = function(){}, esc = function(x){ return String(x==null ? '' : x); };
const PRE = {tmset:'set', tmemp:'emp', tmwk:'wk', tmnr:'nr', tmop:'op'};
docs.forEach(function(d){ const i = d.path.indexOf('/'), k = PRE[d.path.slice(0, i)], id = d.path.slice(i+1); if(!k || /~va$/.test(id)) return; TM[k][id] = d.data; CACHE[d.path] = d.data; });
function f(id, def){ return (S.form[id] != null) ? S.form[id] : (def == null ? '' : def); }

var TR = {а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya'};

function tr(s){ return String(s).toLowerCase().split('').map(function(c){ return TR[c] != null ? TR[c] : c; }).join('').replace(/[^a-z0-9]/g,''); }

function clone(o){ return JSON.parse(JSON.stringify(o==null?{}:o)); }

var TM_DEF = {
  norms:{trainer:25, trainerIntern:5, sv:15, ruk:10}, viewers:[],
  pass:75, maxPerResp:2, fine:10, adFull:7, adShort:1, rotFull:2, slot:60,
  depts:[{id:'vz', name:'ВЗ'},{id:'kc', name:'КЦ'}],
  projects:{vz:['БП','Софт','Софт+','Hard'], kc:['КЦ']},
  brands:['Алем','Кредит24'],
  cats:['Стажёр','Стажёр пр. нед.','Испыт. срок','Штат','Ротация','Резерв'],
  statuses:['Работает','Уволен','Отпуск','Больничный','Отсутствует'],
  adDecisions:['Прошёл','Продление','Ушёл / уволен'],
  calls:['Отличный','Нормальный','Подтянуть','Ужасно'],
  callTo:['Клиент','3-е лицо'],
  rec:['Да, залита','Да, не залита','Нет — тех. причина','Нет'],
  prevDone:['Выполнено','Частично','Не выполнено','Первая 2С'],
  res:['Готов самостоятельно','Нужен контроль','Нужна повторная 2С'],
  people:[]
};

var TM_ROLES = {trainer:'Тренер', sv:'СВ', ruk:'Рук'};

var TM_SYS = {cats:['Стажёр','Стажёр пр. нед.','Испыт. срок','Штат','Ротация','Резерв'], statuses:['Работает','Уволен'], brands:['Алем','Кредит24'], adDecisions:['Прошёл','Продление','Ушёл / уволен'], pvz:['БП','Софт','Софт+','Hard']};

var TM_OLD_DEC = ['Ушёл сам','Завершил работу'];

function tmSysMerge(sys, arr, drop){ var lo = function(s){ return String(s).trim().toLowerCase(); }; var has = sys.map(lo); return sys.concat((arr||[]).filter(function(x){ return has.indexOf(lo(x))<0 && (drop||[]).indexOf(x)<0; })); }

function tmMain(){ var m = (TM.set||{}).main || {}; var o = {}; Object.keys(TM_DEF).forEach(function(k){ o[k] = m[k]!=null ? m[k] : TM_DEF[k]; }); o.norms = Object.assign({}, TM_DEF.norms, m.norms||{}); o.projects = Object.assign({}, TM_DEF.projects, m.projects||{});
  o.cats = tmSysMerge(TM_SYS.cats, o.cats); o.statuses = tmSysMerge(TM_SYS.statuses, o.statuses); o.brands = tmSysMerge(TM_SYS.brands, o.brands); o.adDecisions = tmSysMerge(TM_SYS.adDecisions, o.adDecisions, TM_OLD_DEC); o.projects.vz = tmSysMerge(TM_SYS.pvz, o.projects.vz); return o; }

function tmPeople(){ return (tmMain().people||[]).filter(function(p){ return p && p.name; }); }

function tmPerson(id){ return tmPeople().filter(function(p){ return p.id===id; })[0] || null; }

function tmPName(id){ var p = tmPerson(id); return p ? p.name : (id ? '—' : ''); }

function tmEmp(id){ return TM.emp[id] || null; }

function tmNorm(s){ return String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9 ]/g,' ').replace(/\s+/g,' ').trim(); }

function tmAdmin(){ return !!S.adm; }

function tmMe(){ var em = String(S.email||'').toLowerCase(); if(!em) return null; return tmPeople().filter(function(p){ return p.login && emailOf(p.login)===em; })[0] || null; }

function tmDept(){ var me = tmMe(); if(!tmAdmin() && me && me.dept) return me.dept;
  var d = S.ui.tmDept; if(!d){ try{ d = localStorage.getItem('start-lk-tmdept') || ''; }catch(e){} } if(!d && me) d = me.dept; return (d==='kc') ? 'kc' : 'vz'; }

var TM_TZ = 'Asia/Almaty';

function tmToday(){ try{ return new Date().toLocaleDateString('sv-SE', {timeZone:TM_TZ}); }catch(e){ return new Date().toISOString().slice(0,10); } }

function tmD(s){ var p = String(s||'').split('-'); return new Date(Date.UTC(+p[0], (+p[1]||1)-1, +p[2]||1)); }

function tmS(d){ return d.toISOString().slice(0,10); }

function tmAdd(s, n){ var d = tmD(s); d.setUTCDate(d.getUTCDate()+n); return tmS(d); }

function tmWd(s){ return (tmD(s).getUTCDay()+6)%7; }

function tmMon(s){ return tmAdd(s, -tmWd(s)); }

function tmCurWeek(){ return tmMon(tmToday()); }

function tmWeek(){ return S.ui.tmWeek || tmCurWeek(); }

function tmWeekDays(mon){ return [0,1,2,3,4,5,6].map(function(i){ return tmAdd(mon, i); }); }

function tmWkId(d, mon){ return (d||tmDept())+'-'+(mon||tmWeek()); }

function tmWk(d, mon){ return TM.wk[tmWkId(d, mon)] || null; }

function tmSave(path, data){ return S.db.doc(path).set(data).catch(function(e){ writeErr(e); throw e; }); }

var BK_ROT = ''; window.tmBkRot = function(s){ BK_ROT = s || ''; };

function tmBackup(path){ var cur = CACHE[path]; if(cur===undefined) return Promise.resolve(); var key = 'backup/'+path.replace('/','~')+'~'+(BK_ROT ? 'auto'+BK_ROT : Date.now().toString(36));
  return sb.from('docs').upsert({path:key, data:{src:path, at:Date.now(), data:cur}, updated_at:new Date().toISOString()}).then(function(){}, function(){}); }


function tmIsM(per){ return String(per).length===7; }

function tmIsD(per){ return String(per).length===11; }

function tmIsR(per){ return String(per).length===21; }

function tmIsP(per){ return tmIsM(per) || tmIsR(per); }

function tmMAdd(m, n){ var d = tmD(m+'-01'); d.setUTCMonth(d.getUTCMonth()+n); return tmS(d).slice(0, 7); }

function tmPerA(per){ return tmIsM(per) ? per+'-01' : String(per).slice(0, 10); }

function tmPerB(per){ return tmIsM(per) ? tmAdd(tmMAdd(per, 1)+'-01', -1) : tmIsD(per) ? per.slice(0, 10) : tmIsR(per) ? per.slice(11) : tmAdd(per, 6); }

function tmPerIn(per, d){ return d>=tmPerA(per) && d<=tmPerB(per); }

function tmPerWeeks(per){ if(tmIsD(per)) return [tmMon(tmPerA(per))]; if(!tmIsP(per)) return [per]; var o = [], b = tmPerB(per); for(var w = tmMon(tmPerA(per)); w<=b; w = tmAdd(w, 7)) o.push(w); return o; }

function tmFmtSum(x){ return String(x).replace('.', ','); }

function tmWeekRows(d, mon){ var w = tmWk(d, mon); return w && w.rows ? w.rows : {}; }

function tmRespOf(empId, d, mon){ var r = tmWeekRows(d, mon)[empId]; return r ? r.resp : ''; }

var NR_LIM = {hw:100, prev:100, rec:100, sil:5, off:20};

var NR_DEF = {trainer:{d:75, c:50}, sv:{d:75, c:50}, ruk:{d:75, c:null}};

function nrSet(){ var x = (TM.set||{}).norms || {}; return {people:x.people||{}, extra:x.extra||[], lim:Object.assign({}, NR_LIM, x.lim||{})}; }

function nrHas(o, k){ return Object.prototype.hasOwnProperty.call(o, k); }

function nrDefOf(p){ var n = tmMain().norms; var d = NR_DEF[p.role] || NR_DEF.sv; return {h:p.role==='trainer' ? n.trainer : p.role==='sv' ? n.sv : n.ruk, d:d.d, c:d.c}; }

function nrPeople(mon){ var st = nrSet(); var ro = {trainer:1, sv:2, ruk:3};
  var L = tmPeople().filter(function(p){ return p.active!==false || (mon && tmPerWeeks(mon).some(function(w){ return TM.nr[w+'~'+p.id]; })); }).map(function(p){ var o = st.people[p.id] || {}, d = nrDefOf(p); var g = function(k){ return nrHas(o, k) ? o[k] : d[k]; };
    return {id:p.id, name:p.name, role:TM_ROLES[p.role]||'', proj:plProj(p.projects).join(', '), dept:p.dept==='kc'?'kc':'vz', ord:(p.dept==='kc'?100:0)+(ro[p.role]||4)*10+(p.prio||9), h:g('h'), d:g('d'), c:g('c'), pl:o.pl||'', end:p.active===false ? nrEnd(p.id) : null}; });
  L.sort(function(a, b){ return a.ord-b.ord || a.name.localeCompare(b.name, 'ru'); });
  return L.concat(st.extra.map(function(x){ return {id:x.id, name:x.name, role:'Прослушка', proj:'ВЗ и КЦ', dept:'all', h:null, d:x.d, c:x.c, pl:'', extra:true}; })); }

function nrDid(doc){ doc = doc || {}; var i = doc.inp || {}, v = doc.va; return Object.keys(doc.rows||{}).length || (v && (v.rn==null ? (v.m||[]).length : v.rn)>0) ? 2 : Number(i.dlg)>0 || Number(i.chat)>0 ? 1 : 0; }

function nrEnd(id){ var e = ['','','']; Object.keys(TM.nr).forEach(function(k){ var c = k.split('~'); if(c.length!==2 || c[1]!==id || c[0].length!==10) return; var y = nrDid(TM.nr[k]); if(c[0]>e[y]) e[y] = c[0]; }); return e[2] || e[1]; }

function nrN(v){ return v==null ? '—' : tmFmtSum(Math.round(v*100)/100); }

function nrPr(v){ return v==null ? '—' : nrN(v)+'%'; }

var NR_DAYK = ['dlg','chat','cerr','cfine','fine'];

function nrDaySum(days, k, per){ var any = false, s = 0; Object.keys(days||{}).forEach(function(d){ if(days[d][k]==null || (per && !tmPerIn(per, d))) return; any = true; s += days[d][k]; }); return any ? Math.round(s*100)/100 : null; }

function nrWho(name, P){ var n = tmNorm(name); if(!n) return null; var hit = P.filter(function(p){ return String(p.pl||'').split(/[;\n]/).map(tmNorm).indexOf(n)>=0; })[0] || P.filter(function(p){ return tmNorm(p.name)===n; })[0]; if(hit) return {id:hit.id};
  var b = n.split(' '); var c = P.filter(function(p){ var a = tmNorm(p.name).split(' '); return a[0]===b[0] && a[1] && b[1] && a[1].slice(0, 3)===b[1].slice(0, 3); }); return c.length===1 ? {id:c[0].id, near:true} : null; }

function nrSaveDocs(ch){ var ks = Object.keys(ch); S.ui.nrBusy = true; render(); return ks.reduce(function(p, k){ return p.then(function(){ return tmBackup('tmnr/'+k); }).then(function(){ return tmSave('tmnr/'+k, ch[k]); }); }, Promise.resolve()).then(function(){ S.ui.nrBusy = false; return ks.length; }, function(e){ S.ui.nrBusy = false; render(); throw e; }); }

function nrSaveSet(doc){ return tmBackup('tmset/norms').then(function(){ return tmSave('tmset/norms', doc); }); }

function nrDaysToWeek(od, nd, inp){ NR_DAYK.forEach(function(x){ var a = nrDaySum(od, x), b = nrDaySum(nd, x), w = inp[x]==null ? null : inp[x]; if(a===b && w!=null) return; if(w==null || w===a || (b!=null && b>=w)){ if(b==null) delete inp[x]; else inp[x] = b; } }); }

window.tmNrDays = function(x, opt){ if(!tmAdmin()) return Promise.resolve('нужны права администратора'); if(!x || !x.mon || tmMon(x.mon)!==x.mon || !x.days) return Promise.resolve('нет данных: нужны mon (понедельник) и days');
  var P = nrPeople(x.mon), wd = tmWeekDays(x.mon), ch = {}, rep = []; Object.keys(x.days).forEach(function(nm){ var r = nrWho(nm, P); if(!r){ rep.push('НЕ НАШЁЛ «'+nm+'»'); return; } var k = x.mon+'~'+r.id; var doc = ch[k] || (TM.nr[k] ? clone(TM.nr[k]) : {mon:x.mon, pid:r.id}); var od = doc.days || {}, nd = clone(od);
    Object.keys(x.days[nm]).forEach(function(dt){ if(wd.indexOf(dt)<0){ rep.push(nm+': '+dt+' не из этой недели'); return; } nd[dt] = nd[dt] || {}; NR_DAYK.forEach(function(q){ var v = x.days[nm][dt][q]; if(v!=null && Number(v)>=0) nd[dt][q] = Number(v); }); });
    doc.inp = doc.inp || {}; nrDaysToWeek(od, nd, doc.inp); doc.days = nd; if(Object.keys(x.days[nm]).some(function(dt){ return x.days[nm][dt].chat!=null; })) doc.chAt = Date.now(); ch[k] = doc; rep.push(tmPName(r.id)+': '+NR_DAYK.map(function(q){ return q+' '+nrN(nrDaySum(nd, q))+'/'+nrN(doc.inp[q]==null ? null : doc.inp[q]); }).join(', ')); });
  if(!(opt||{}).write) return Promise.resolve(rep.join('\n')); return nrSaveDocs(ch).then(function(n){ render(); return 'записано, человек: '+n+'\n'+rep.join('\n'); }); };

function vaNew(cl){ return !!cl && (cl.b||[]).length<=12; }

function vaOffs(){ return ((TM.set||{}).vaoff||{}).off || {}; }

function vaR(v){ return v==null ? null : Math.round(v*10)/10; }

function vaAvg(L){ return L.length ? vaR(L.reduce(function(s, m){ return s+m.s; }, 0)/L.length) : null; }

function vaShare(L, k){ var a = L.filter(function(m){ return m[k]!=null && m.du; }); if(!a.length) return null; return vaR(a.reduce(function(s, m){ return s+m[k]*60; }, 0)/a.reduce(function(s, m){ return s+m.du; }, 0)*100); }

function vaSum(x){ var L = x.m;
  return {n:L.length, rec:x.rn, score:vaAvg(L), sil:vaShare(L, 'si'), off:vaShare(L, 'oi'), cr:L.reduce(function(s, m){ return s+(m.cr||0); }, 0), du:L.reduce(function(s, m){ return s+(m.du||0); }, 0)}; }

window.tmVaImport = function(x, opt){ opt = opt || {}; if(!tmAdmin()) return Promise.resolve('нужны права администратора'); if(!x || !x.mon || tmMon(x.mon)!==x.mon || !(x.list||[]).length) return Promise.resolve('нет данных: нужны mon (понедельник) и list');
  var P = nrPeople(x.mon).filter(function(p){ return p.h!=null; }); var nm = opt.names || {}, unk = {}, hit = {}, out = {}, txt = {}, end = tmAdd(x.mon, 6), skip = 0;
  var id = function(n, w){ if(hit[n]===undefined){ var r = nm[n] ? {id:nm[n]} : nrWho(n, P); hit[n] = r && out[r.id] ? r.id : null; } if(!hit[n]) (unk[n] = unk[n] || []).push(w); return hit[n]; };
  P.forEach(function(p){ out[p.id] = {at:Date.now(), from:x.from||x.mon, to:x.to||end, u:x.u||'', rn:0, rd:{}, cl:[], m:[], no:[], ex:[]}; txt[p.id] = {}; });
  out.none = {at:Date.now(), from:x.from||x.mon, to:x.to||end, u:x.u||'', rn:0, rd:{}, cl:[], m:[], ns:[], no:[], ex:[]}; txt.none = {};
  try{ x.list.forEach(function(e){ if(e.d<x.mon || e.d>end){ skip++; return; } var to = (vaOffs()[e.i]||{}).to, fr = '', k; if(to && out[to]){ var r0 = nm[e.nm] ? {id:nm[e.nm]} : nrWho(e.nm, P); fr = r0 ? r0.id : 'none'; if(fr===to) fr = ''; k = to; } else k = id(e.nm, e.i) || 'none'; var o = out[k], c = -1; var tr = e.nm==='Тренер не назван' ? '' : e.nm||''; o.rn++; o.rd[e.d] = (o.rd[e.d]||0)+1; if(!vaNew({b:e.r})){ if(k==='none') o.ns.push({i:e.i, d:e.d, w:e.w||'', du:e.du, tr:tr}); return; } o.cl.forEach(function(q, i){ if(q.t===e.t) c = i; }); if(c<0) c = o.cl.push({t:e.t, b:e.r.map(function(r){ return [r[0], r[1]?1:0]; })})-1;
    if(o.cl[c].b.length!==e.r.length) throw new Error('разный состав чек-листа: '+e.i);
    var m = {i:e.i, d:e.d, c:c, s:e.s, n:e.n, of:e.of, du:e.du, w:e.w, cr:(e.c||[]).length, b:e.r.map(function(r){ return r[2]; })}; if(e.si!=null){ m.si = e.si; m.oi = e.oi||0; } if(k==='none') m.tr = tr; if(fr) m.fr = fr; o.m.push(m);
    txt[k][e.i] = {q:e.q||[], r:e.r.map(function(r){ return [r[3], r[4]]; }), g:e.g||[], z:e.z||[], k:e.k||[], c:e.c||[], l:e.l||[]}; }); }catch(err){ return Promise.resolve('ошибка: '+err.message); }
  (x.time||[]).forEach(function(e){ var k = id(e.nm, 'сводка'); if(k) out[k].t = {reg:e.reg, rec:e.rec, w:e.w}; });
  (x.no||[]).forEach(function(e){ var k = id(e.nm, 'без записи'); if(k) out[k].no.push({d:e.d, h:e.h, w:e.w, k:e.k, l:e.l}); });
  (x.ex||[]).forEach(function(e){ var k = id(e.nm, 'без занятия'); if(k) out[k].ex.push({d:e.d, w:e.w, l:e.l, y:e.y}); });
  var rep = P.map(function(p){ var s = vaSum(out[p.id]); return p.name+': записей '+s.rec+', оценено '+s.n+' · '+nrPr(s.score)+' · молчание '+nrPr(s.sil)+' · не по теме '+nrPr(s.off); }); if(skip) rep.push('не из этой недели: '+skip); Object.keys(unk).forEach(function(n){ rep.push('НЕ НАШЁЛ «'+n+'»: '+unk[n].join(', ')); });
  if(!opt.write) return Promise.resolve(rep.join('\n'));
  var Q = P.concat(out.none.rn || TM.nr[x.mon+'~none'] ? [{id:'none'}] : []);
  var pr = Promise.resolve(); var al = Object.keys(nm).filter(function(n){ return out[nm[n]] && !nrWho(n, P); });
  if(al.length){ var st = clone((TM.set||{}).norms || {}); st.people = st.people || {}; al.forEach(function(n){ var o = st.people[nm[n]] = st.people[nm[n]] || {}; o.pl = [o.pl, n].filter(Boolean).join('; '); }); pr = nrSaveSet(st); }
  return pr.then(function(){ return Q.reduce(function(q, p){ return q.then(function(){ var k = x.mon+'~'+p.id; return sb.from('docs').upsert({path:'tmnr/'+k+'~va', data:{mon:x.mon, pid:p.id, d:txt[p.id]}, updated_at:new Date().toISOString()}).then(function(r){ if(r.error) throw r.error; delete VA[k]; }); }); }, Promise.resolve()); })
    .then(function(){ var ch = {}; Q.forEach(function(p){ var k = x.mon+'~'+p.id; ch[k] = TM.nr[k] ? clone(TM.nr[k]) : {mon:x.mon, pid:p.id}; ch[k].va = out[p.id]; }); return nrSaveDocs(ch); })
    .then(function(n){ S.ui.tmWeek = x.mon; S.ui.tmPer = null; render(); return 'записано, человек: '+P.length+(out.none.rn ? ', без тренера записей: '+out.none.rn : '')+'\n'+rep.join('\n'); }); };

function opDocs(per){ if(per && tmIsR(per)){ var rg = opRng(tmDept(), per); return rg ? [rg] : []; } if(per && tmIsM(per)) return Object.keys(TM.om).filter(function(k){ return k.split('~')[1]===per; }).map(function(k){ return TM.om[k]; }); return Object.keys(TM.op).map(function(k){ return TM.op[k]; }); }

function opWho(op, dept, nm, mon){ if(nm && nm[op]) return {id:nm[op]}; var cut = {'софт':1,'плюс':1,'хард':1,'бп':1,'ру':1,'кз':1,'стажер':1}; var t = tmNorm(op).split(' '); while(t.length>2 && cut[t[t.length-1]]) t.pop(); var a = t.join(' '), b = t.slice().sort().join(' ');
  var L = Object.keys(TM.emp).map(function(k){ var n = tmNorm(TM.emp[k].name); return {id:k, n:n, q:n.split(' ').sort().join(' '), d:TM.emp[k].dept||'vz', w:(TM.emp[k].status||'Работает')!=='Уволен'}; }).filter(function(e){ return e.q===b; });
  [function(e){ return e.d===dept; }, function(e){ return e.w; }, function(e){ return mon && tmRespOf(e.id, e.d, mon); }, function(e){ return e.n===a; }].forEach(function(t1){ if(L.length>1){ var z = L.filter(t1); if(z.length) L = z; } });
  if(L.length===1) return {id:L[0].id}; if(L.length) return {y:'на сайте '+L.length+' записи с таким ФИО'}; var p = tmPeople().filter(function(x){ return tmNorm(x.name).split(' ').sort().join(' ')===b; })[0]; return {y:p ? 'это ответственный' : ''}; }

window.tmOpsImport = function(x, opt){ opt = opt || {}; if(!tmAdmin()) return Promise.resolve('нужны права администратора'); if(!x || !x.mon || tmMon(x.mon)!==x.mon || !x.w || !x.w[x.mon]) return Promise.resolve('нет данных: нужны mon (понедельник) и w');
  var at = Date.now(), all = opDocs(), lis = {}, base = {e:{}, bn:[], kn:{}, wk:{}, nm:{}, unk:{}, ucr:{}, u:x.u||''}, old = min12(x.mon), rep = [], hit = {}, unk = {}, amb = {};
  function min12(m){ return tmAdd(m, -84); }
  all.slice().sort(function(a, b){ return (a.at||0)-(b.at||0); }).forEach(function(q){ q = clone(q); (q.bn||[]).forEach(function(b){ if(base.bn.indexOf(b)<0) base.bn.push(b); }); var map = (q.bn||[]).map(function(b){ return base.bn.indexOf(b); });
    Object.keys(q.e||{}).forEach(function(id){ var e = q.e[id]; Object.keys(e.w||{}).forEach(function(w){ e.w[w].forEach(function(r){ (r.x||[]).forEach(function(b){ b[0] = map[b[0]]; }); }); }); base.e[id] = e; });
    ['kn','wk','nm'].forEach(function(k){ Object.assign(base[k], q[k]||{}); }); ['unk','ucr'].forEach(function(k){ Object.keys(q[k]||{}).forEach(function(w){ base[k][w] = (base[k][w]||[]).concat(q[k][w]); }); }); if(!base.u) base.u = q.u||''; });
  Object.assign(base.kn, x.kn||{}); Object.assign(base.nm, opt.names||{}); var kd = function(o){ return /колл/i.test(o||'') ? 'kc' : 'vz'; };
  var who = function(op, o){ var k = op+'|'+kd(o); if(!hit[k]) hit[k] = opWho(op, kd(o), base.nm, x.mon); return hit[k]; };
  var E = function(id){ var e = base.e[id] = base.e[id] || {}; e.w = e.w||{}; e.d = e.d||{}; e.cr = e.cr||[]; return e; };
  var bi = function(b){ var i = base.bn.indexOf(b); return i<0 ? base.bn.push(b)-1 : i; };
  Object.keys(x.w).forEach(function(w){ var W = x.w[w], dep = {}; base.wk[w] = Object.assign({}, base.wk[w], {from:W.from||w, to:W.to||tmAdd(w, 6), at:at, f:W.f||0}, w===x.mon ? (x.tot||{}) : {}); Object.keys(base.e).forEach(function(id){ if(base.e[id].w) delete base.e[id].w[w]; });
    W.rows.forEach(function(r){ if(r[5]==null) return; var k = r[1]+'|'+r[2]+'|'+r[3]; var g = dep[k] = dep[k]||[0, 0]; g[0] += r[4]; g[1] += r[4]*r[5]; }); var un = {};
    W.rows.forEach(function(r){ var h = who(r[0], r[2]); if(!h.id){ var u = un[r[0]] = un[r[0]] || {op:r[0], d:kd(r[2]), n:0, a:0, q:0, m:0, y:h.y||''}; u.n += r[4]; u.a += r[7] ? r[7].a : r[4]; if(r[5]!=null){ u.q += r[4]*r[5]; u.m += r[4]; } return; }
      var g = dep[r[1]+'|'+r[2]+'|'+r[3]]; var e = E(h.id); (e.w[w] = e.w[w]||[]).push({op:r[0], b:/24/.test(r[1]) ? 'К24' : 'А', c:r[3], n:r[4], a:r[7] ? r[7].a : undefined, u:r[7] ? r[7].u : undefined, s:r[5], o:g ? Math.round(g[1]/g[0]*10)/10 : null, x:(r[6]||[]).map(function(b){ return [bi(b[0]), b[1], b[2]]; })}); });
    base.unk[w] = Object.keys(un).map(function(k){ var u = un[k]; return {op:u.op, d:u.d, n:u.n, a:u.a, s:u.m ? Math.round(u.q/u.m*10)/10 : null, y:u.y}; }); if(w===x.mon) unk = un; });
  Object.keys(x.d||{}).forEach(function(dt){ var o = {}; x.d[dt].forEach(function(r){ var h = who(r[0], r[1]); if(!h.id || r[3]==null) return; var g = o[h.id] = o[h.id]||[0, 0]; g[0] += r[2]; g[1] += r[2]*r[3]; }); Object.keys(base.e).forEach(function(id){ if(base.e[id].d) delete base.e[id].d[dt]; }); Object.keys(o).forEach(function(id){ E(id).d[dt] = [o[id][0], Math.round(o[id][1]/o[id][0]*10)/10]; }); });
  if(x.kr){ Object.keys(base.e).forEach(function(id){ var e = base.e[id]; if(e.cr) e.cr = e.cr.filter(function(c){ return c.m!==x.mon; }); }); base.ucr[x.mon] = []; x.kr.forEach(function(c){ var h = who(c.op, c.o); var z = {i:c.i, t:c.t, m:x.mon, b:/24/.test(c.b) ? 'К24' : 'А', c:c.c, k:c.k, ok:c.ok?1:0}; if(h.id) E(h.id).cr.push(z); else base.ucr[x.mon].push(Object.assign(z, {op:c.op, d:kd(c.o)})); }); }
  var ck = {}, P = nrPeople(x.mon); if(x.ck){ x.ck.forEach(function(c){ var r = nrWho(c.nm, P) || nrWho(c.nm.split(' ').reverse().join(' '), P); var pid = r ? r.id : 'n:'+c.nm; if(r) ck[r.id] = {n:c.n, tm:c.tm, ed:c.ed, hs:c.hs, ls:c.ls, lc:c.lc, cc:c.cc}; else rep.push('НЕ НАШЁЛ проверяющего «'+c.nm+'»'); (c.m||[]).forEach(function(m){ var h = who(m[0], m[1]); if(!h.id) return; lis[h.id] = lis[h.id]||{}; lis[h.id][pid] = (lis[h.id][pid]||0)+m[2]; }); }); }
  /* чей сотрудник (для «кого из группы не слушал»): ответственный группы этой и следующих недель */
  var own = {}; var add = function(id, p){ if(id && p && tmPerson(p)) (own[id] = own[id]||{})[p] = 1; };
  Object.keys(TM.wk).forEach(function(k){ var w = TM.wk[k]; if((w.mon||'')<x.mon) return; Object.keys(w.rows||{}).forEach(function(id){ add(id, w.rows[id].resp); }); });
  var ch = {}, doc = function(p){ return ch['ops~'+p] = ch['ops~'+p] || {pid:p, at:at, ck:{}}; };
  Object.keys(TM.nr).forEach(function(k){ if(k.indexOf('ops~')===0) doc(k.slice(4)).ck = clone(TM.nr[k].ck||{}); });
  if(x.ck){ Object.keys(ck).forEach(function(p){ doc(p).ck[x.mon] = ck[p]; }); Object.keys(own).forEach(function(id){ Object.keys(own[id]).forEach(function(p){ var c = doc(p).ck; c = c[x.mon] = ck[p] = ck[p] || {n:0}; var by = Object.keys(lis[id]||{}).filter(function(q){ return q!==p; }); if(by.length){ c.o = c.o||{}; c.o[id] = by; } }); });
    Object.keys(lis).forEach(function(id){ Object.keys(lis[id]).forEach(function(p){ if(ck[p]){ ck[p].m = ck[p].m||{}; ck[p].m[id] = lis[id][p]; } }); }); }
  Object.keys(ch).forEach(function(k){ Object.keys(ch[k].ck).forEach(function(w){ if(w<old) delete ch[k].ck[w]; }); });
  var od = {}, dd = function(p){ return od[p] = od[p] || {at:at, u:base.u, bn:base.bn, kn:base.kn, wk:base.wk, e:{}, unk:{}, ucr:{}, nm:p==='vz' ? base.nm : {}}; }; dd('vz'); dd('kc');
  Object.keys(base.wk).forEach(function(w){ if(w<old) ['wk','unk','ucr'].forEach(function(k){ delete base[k][w]; }); });
  Object.keys(base.e).forEach(function(id){ var e = base.e[id]; Object.keys(e.w||{}).forEach(function(w){ if(w<old) delete e.w[w]; }); Object.keys(e.d||{}).forEach(function(w){ if(w<old) delete e.d[w]; }); e.cr = (e.cr||[]).filter(function(c){ return c.m>=old; });
    if(!Object.keys(e.w||{}).length && !e.cr.length) return; dd((tmEmp(id)||{}).dept==='kc' ? 'kc' : 'vz').e[id] = e; });
  ['unk','ucr'].forEach(function(k){ Object.keys(base[k]).forEach(function(w){ ['vz','kc'].forEach(function(p){ var l = base[k][w].filter(function(u){ return (u.d==='kc' ? 'kc' : 'vz')===p; }); if(l.length) od[p][k][w] = l; }); }); });
  Object.keys(x.w).sort().forEach(function(w){ rep.push('неделя '+w+': строк '+x.w[w].rows.length+', не найдено имён '+base.unk[w].length); }); rep.push('сотрудников: ВЗ '+Object.keys(od.vz.e).length+', КЦ '+Object.keys(od.kc.e).length+', критов: '+(x.kr||[]).length+' (не на сайте '+(base.ucr[x.mon]||[]).length+')');
  rep.push('не нашёл за '+x.mon+': '+Object.keys(unk).map(function(n){ return n+(unk[n].y ? ' ['+unk[n].y+']' : ''); }).join('; ')); rep.push('прослушка: документов '+Object.keys(ch).length+'; сотрудники: ВЗ '+Math.round(JSON.stringify(od.vz).length/1024)+' КБ, КЦ '+Math.round(JSON.stringify(od.kc).length/1024)+' КБ');
  if(!opt.write) return Promise.resolve(rep.join('\n'));
  return ['vz','kc'].reduce(function(q, p){ return q.then(function(){ return tmBackup('tmop/'+p); }).then(function(){ return tmSave('tmop/'+p, od[p]); }); }, Promise.resolve()).then(function(){ return nrSaveDocs(ch); }).then(function(n){ n += 2; render(); return 'записано документов: '+n+'\n'+rep.join('\n'); }); };


function plProj(x){ return (Array.isArray(x) ? x : String(x||'').split(/[\/,;]/)).map(function(s){ return String(s).trim(); }).filter(Boolean); }

return {TM:TM, nrWho:nrWho, nrPeople:nrPeople, ops:window.tmOpsImport, va:window.tmVaImport, days:window.tmNrDays, rot:window.tmBkRot, who:opWho, rows:tmWeekRows, weeks:tmPerWeeks};
}
