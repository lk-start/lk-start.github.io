var docs={}, now=Date.now(), day=86400000;
var prog={days:[]}; var titles=['Продукт','Коммуникация','Общие алгоритмы','CRM / полная сделка','Финальная проверка'];
titles.forEach(function(t,k){ prog.days.push({id:'d'+k, title:t, subtitle:'', items:[{id:'d'+k+'p', type:'meeting', title:'Презентация дня', deck:'dk1', slide:1, slideTo:3},{id:'d'+k+'t', type:'test', test:'t'+k, title:'Тест дня '+(k+1)},{id:'d'+k+'s', type:'survey', title:'Анкета обратной связи'}]}); });
var tests={tests:{}}; titles.forEach(function(t,k){ tests.tests['t'+k]={title:'Тест · '+t, pass:70, questions:[{q:'Что такое пролонгация?', options:['Продление срока займа','Штраф','Скидка'], correct:0},{q:'Сколько стоит промокод?', options:['0','Бесплатно','Зависит от тарифа'], correct:2}]}; });
docs['content/settings']={dirs:[{id:'softplus',name:'Софт+'},{id:'soft',name:'Софт'}], brand:{name:'Старт', sub:'ЛК стажёра · взыскание'}, tabs:{}};
docs['content/program~softplus']=prog; docs['content/tests~softplus']=tests;
docs['content/slides~softplus']={decks:{dk1:{title:'День 1 · Продукт', slides:[{title:'Стажировка «Софт+»',note:''},{title:'Пролонгация и скидки',note:'про пролонгацию'},{title:'Слова-табу',note:''}]}}};
docs['content/knowledge']={cats:[{id:'c',title:'Скрипты'}],articles:[{id:'a1',cat:'c',title:'Пролонгация: как предложить',summary:'Короткий скрипт',body:['текст']}]};
var names=['Иванов Пётр','Смирнова Ольга','Кузнецов Артём','Попова Дарья','Васильев Илья','Петрова Елена','Соколов Денис','Морозова Анна','Волков Сергей','Лебедева Мария','Козлов Никита','Новиков Павел','Фёдорова Ирина','Егоров Глеб'];
function mk(gid, name, trainer, startAgo, n, present, passed, refused, fin){
  var st=new Date(now-startAgo*day); var ds=st.toISOString().slice(0,10);
  docs['groups/'+gid]={name:name, trainer:trainer, dir:'softplus', start:ds, createdAt:st.getTime(), access:{}};
  prog.days.forEach(function(d,k){ if(k<present.length) d.items.forEach(function(it){ docs['groups/'+gid].access[it.id]=true; }); });
  var ids=[]; for(var i=0;i<n;i++){ var id=gid+'-'+i; ids.push(id); docs['interns/'+id]={name:names[i%names.length]+(i>=names.length?' '+i:''), groupId:gid, login:'u'+i};
    var pr={}; if(i<passed){ pr.outcome='passed'; pr.finQ=20; pr.finOk=fin-(i%4); } else if(i<passed+refused) pr.outcome='self'; pr.geo=['Москва','Казань','Белград'][i%3]; docs['profiles/'+id]=pr;
    var pg={items:{}, tests:{}, seen: now-(i%6===5?3*day:3600000)}; present.forEach(function(_,k){ if(k<present.length-(i%5===4?1:0)){ pg.items['d'+k+'p']={status:'done',at:now}; var b=Math.max(30,95-(i%7)*9-(k===2&&i%3===0?30:0)); pg.tests['t'+k]={best:b, last:b, passed:b>=70, attempts:1+(i%2), at:now-(present.length-k)*day, ans:[b>=70?0:1, 2], hist:[{pct:b-10},{pct:b}]}; if(i%4!==1) pg.items['d'+k+'s']={status:'done',at:now}; } });
    docs['progress/'+id]=pg; }
  present.forEach(function(p,k){ var t=st.getTime()+k*day+7*3600000; docs['rolls/'+gid+'r'+k]={groupId:gid, startedAt:t, list:ids.map(function(id,j){ return {iid:id, name:docs['interns/'+id].name, at: j<p ? t+60000 : null}; })}; });
}
mk('gA','Группа от 01.11 Руслан','Зубов Руслан',22,14,[13,12,10,10,9],8,4,18);
mk('gB','Группа от 09.11 Денис','Панасенко Денис',14,12,[11,10,8,8,7],7,3,17);
mk('gC','Группа от 23.11 Руслан','Зубов Руслан',2,14,[14,12],0,0,0);
mk('gD','Группа от 23.11 Денис','Панасенко Денис',2,10,[10,9],0,0,0);
docs['live/gC']={};
require('fs').writeFileSync('/tmp/vis/docs.json', JSON.stringify(docs));
console.log(Object.keys(docs).length,'docs');
