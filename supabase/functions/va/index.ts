// Voice Analyzer → KZ\Academy: сервер сам забирает оценки звонков, криты, прослушку и «Оценку 2С» по API.
// Токен лежит только в секрете VA_TOKEN, адрес API — в секрете VA_BASE. В коде, на сайте и в ответах их нет.
// Вызывать может администратор сайта (is_admin) или расписание базы (ключ из таблицы va_key, его видит только сервер).
// В анализаторе ничего не меняет. На сайт пишет те же документы и тем же кодом, что и загрузка через Chrome (site.js).
//   {action:"day", day}          — забрать один день звонков, свернуть и положить в va_raw
//   {action:"week", mon, write}  — собрать неделю из va_raw, добавить вторые стулья и записать на сайт
//   {action:"week", mon, calls:true, write} — у прошлой недели обновить только баллы и блоки
//   {action:"days", mon, write}  — только разбор по дням этой недели (tmod/<отдел>~<дата>), неделю не трогает
//   {action:"month", m, write}   — собрать месяц «ГГГГ-ММ» по дням из va_raw: баллы, криты, прослушка (tmom/<отдел>~<месяц>)
import { createClient } from "jsr:@supabase/supabase-js@2";
import { makeSite } from "./site.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Obj = Record<string, any>;
const DAY = /^\d{4}-\d\d-\d\d$/;
const PAGE = 500; // больше анализатор за один запрос не отдаёт
const BACK = 14; // за сколько дней до понедельника ищем звонки, которые проверили уже на этой неделе
const MBACK = 31; // то же для месяца
const MIN_S = 45; // балл и блоки — только по завершённым звонкам не короче 45 секунд (решение пользователя 22.12): в оборванных анализатор сам засчитывает блоки, до которых разговор не дошёл
const KEEP = 100; // сколько дней храним свёртки: прошлый месяц пересчитывается до 14-го числа

class ApiError extends Error {}
async function va(path: string): Promise<Obj> {
  const base = (Deno.env.get("VA_BASE") || "").trim().replace(/\/*$/, "/");
  const token = (Deno.env.get("VA_TOKEN") || "").trim();
  if (base === "/" || !token) throw new ApiError("Не заданы секреты VA_BASE и VA_TOKEN");
  let last = "Анализатор недоступен с сервера";
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((z) => setTimeout(z, 1500 * i));
    let r: Response;
    try {
      r = await fetch(base + path, { headers: { Authorization: `Bearer ${token}` }, redirect: "manual", signal: AbortSignal.timeout(40000) });
    } catch (_) { continue; }
    if (r.ok) return await r.json();
    await r.body?.cancel();
    if (r.status === 401 || r.status === 403) throw new ApiError("Анализатор не принял токен");
    last = `Анализатор ответил кодом ${r.status}`;
    if (r.status < 500 && r.status !== 429) break;
  }
  throw new ApiError(last);
}

const add = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const kzToday = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
const r1 = (x: number) => Math.round(x * 10) / 10;
const avg = (a: number[]) => (a.length ? r1(a.reduce((s, v) => s + v, 0) / a.length) : null);
const dm = (t: string) => `${t.slice(8, 10)}.${t.slice(5, 7)} ${t.slice(11, 16)}`;

const DIR: Record<string, string> = {
  soft_client: "Софт КЛ", soft_third_person: "Софт 3 лица", soft_plus_client: "Софт+ КЛ", soft_plus_third_person: "Софт+ 3 лица",
  hard_client: "Хард КЛ", hard_third_person: "Хард 3 лица", bp_denies: "БП", bp_automation: "БП автоматизация",
  secondary_client: "Вторичный клиент", support: "Саппорт", sales_registration: "Регистрация", sales_refinement: "Доработка",
  sales_acceptance: "Акцепт", leads: "Лиды",
};
const kind = (de: string) => (/^(sales_|leads|support|secondary_)/.test(de) ? "Колл-центр" : "Взыскание");
const brand = (co: string) => (/24/.test(co || "") ? "Kredit24" : "Алем Кредит");

// Свёртка одного звонка в итог дня. Тексты, цитаты и телефоны клиентов не сохраняем.
function fold(D: Obj, c: Obj) {
  const rv = c.review as Obj | null, op = String(c.operator || "").trim(), de = c.department;
  const s = rv?.overrides?.checklist_total ?? c.total_score, own = rv?.overrides?.checklist || {};
  const k = `${op}|${c.company_id}|${de}`;
  const q = D.rows[k] = D.rows[k] || { op, co: c.company_id, de, n: 0, m: 0, u: 0, s: 0, b: {} };
  const good = c.is_finished === true && Number(c.duration) >= MIN_S;
  D.n++; q.n++; if (c.is_finished === false) q.u++;
  if (good && typeof s === "number") { q.m++; q.s += s; }
  for (const [b, v] of Object.entries((c.checklist_scores || {}) as Record<string, Obj>)) {
    if (!v || typeof v.points !== "number") continue;
    if (v.title) D.ti[b] = String(v.title);
    const p = typeof own[b] === "number" ? own[b] : v.points, x = `${de}|${b}`;
    D.mx[x] = Math.max(D.mx[x] || 0, v.points); if (!good) continue;
    const z = q.b[b] = q.b[b] || [0, 0]; z[0] += p; z[1]++;
  }
  // Тренер мог снять крит LLM (false) или поставить свой (true). Свои криты тренера анализатор в списке не показывает, а мы показываем (решение пользователя 21.12)
  const an = (c.critical?.analysis_result || {}) as Obj, oc = (rv?.overrides?.critical || {}) as Obj;
  const llm = Object.keys(an).filter((x) => an[x] === true), cr = [...new Set([...llm, ...Object.keys(oc).filter((x) => oc[x] === true)])];
  const no = cr.filter((x) => oc[x] === false);
  cr.forEach((x) => D.kr.push({ i: c.job_id, t: c.created_at, co: c.company_id, de, op, k: x, ca: rv?.crits_by ? rv.crits_at : oc[x] === true ? rv?.checked_at ?? null : null, no: no.includes(x) ? 1 : 0 }));
  if (rv?.checked_by && rv.checked_at) {
    D.rv.push({ op, de, by: rv.checked_by, at: rv.checked_at, s, l: c.total_score, e: Object.keys(rv.overrides || {}).length ? 1 : 0, lc: llm.length, cc: rv.crits_by ? llm.length - no.length : 0 });
  }
}

// Какие поля отдаёт анализатор: только названия, типы и границы чисел — без текстов, имён и телефонов
async function fields(day: string) {
  const d: Obj = await va(`calls/?from=${day}&to=${day}&limit=100&offset=0`), F: Obj = {};
  const walk = (x: any, p: string, dep: number) => {
    if (Array.isArray(x)) { (F[p] ||= { t: "список", n: 0 }).n++; if (x.length && dep < 5) walk(x[0], p + "[]", dep + 1); return; }
    if (x && typeof x === "object") { if (dep < 5) for (const k of Object.keys(x)) walk(x[k], (p ? p + "." : "") + (/checklist_scores$/.test(p) ? "*" : k), dep + 1); return; }
    const o = F[p] ||= { t: x === null ? "null" : typeof x, n: 0 }; o.n++; if (x !== null) o.t = typeof x;
    if (typeof x === "number") { o.a = Math.min(o.a ?? x, x); o.b = Math.max(o.b ?? x, x); }
    if (typeof x === "boolean") o.yes = (o.yes || 0) + (x ? 1 : 0);
  };
  for (const c of d.calls || []) walk(c, "", 0);
  return { day, calls: (d.calls || []).length, f: Object.entries(F).map(([k, v]: any) => `${k}:${v.t}${v.a != null ? `(${v.a}..${v.b})` : ""}${v.yes != null ? `(да ${v.yes})` : ""}*${v.n}`) };
}

async function pullDay(db: any, day: string) {
  const D: Obj = { f: MIN_S, n: 0, rows: {}, kr: [], rv: [], ti: {}, mx: {} };
  let off: number | null = 0;
  while (off != null) {
    const d: Obj = await va(`calls/?from=${day}&to=${day}&limit=${PAGE}&offset=${off}`);
    for (const c of d.calls || []) fold(D, c);
    off = d.next_offset ?? null;
  }
  D.rows = Object.values(D.rows);
  const { error } = await db.from("va_raw").upsert({ day, at: new Date().toISOString(), data: D });
  if (error) throw new ApiError("Не записал день: " + error.message);
  return { day, calls: D.n, rows: D.rows.length, crits: D.kr.length, checked: D.rv.length };
}

// key — под каким ключом лежит период: понедельник недели или «ГГГГ-ММ»
function buildOps(R: Obj[], mon: string, last: string, kn: Obj, tm: (nm: string) => number | null, key = mon) {
  const days: Obj = {}, mx: Obj = {}, ti: Obj = {};
  R.forEach((r) => { Object.assign(ti, r.data.ti); Object.entries(r.data.mx as Obj).forEach(([k, v]) => mx[k] = Math.max(mx[k] || 0, v)); });
  const W: Obj = {}, G: Obj = {};
  const put = (T: Obj, k: string, q: Obj, extra: Obj) => {
    const o = T[k] = T[k] || { ...extra, n: 0, m: 0, u: 0, s: 0, b: {} };
    o.n += q.n; o.u += q.u || 0; o.m += q.m; o.s += q.s;
    Object.entries(q.b as Obj).forEach(([b, z]) => { const t = ti[b] || b, y = o.b[t] = o.b[t] || [0, 0]; y[0] += z[0]; y[1] += z[1] * (mx[`${q.de}|${b}`] || 0); });
  };
  const wk = R.filter((r) => r.day >= mon && r.day <= last && r.data.n), dx: Obj = {};
  const pc = (z: number[] | undefined) => (z && z[1] ? r1(z[0] / z[1] * 100) : null);
  // строки «сотрудник — чек-лист»: балл и блоки рядом со средним по отделу за тот же период
  // n — сколько звонков пошло в балл; в конце строки: a — всего звонков, u — оборванных, w (wt, для «Своего периода») — сколько баллов стояло за процентом каждого блока
  const mk = (A: Obj, D: Obj, wt = false) => Object.values(A).map((o: Obj) => {
    const g = D[`${o.br}|${o.kd}|${o.c}`];
    const x = Object.keys(o.b).map((t) => [t, pc(o.b[t]), pc(g.b[t])]).filter((z) => z[1] != null).sort((a: any, b: any) => a[1] - b[1]);
    const row: any[] = [o.op, o.br, o.kd, o.c, o.m, o.m ? r1(o.s / o.m) : null, x, { a: o.n, u: o.u }];
    if (wt) Object.assign(row[7], { w: Object.fromEntries(x.map((z) => [z[0], r1(o.b[z[0] as string][1])])) });
    return row;
  });
  for (const r of wk) {
    const T: Obj = {}, Gd: Obj = {};
    for (const q of r.data.rows) {
      const c = DIR[q.de] || q.de, g = `${brand(q.co)}|${kind(q.de)}|${c}`, e = { op: q.op, br: brand(q.co), kd: kind(q.de), c };
      put(G, g, q, e); put(Gd, g, q, e); // в среднее по отделу анализатор берёт и звонки без имени сотрудника
      if (q.op) { put(W, `${q.op}|${g}`, q, e); put(T, `${q.op}|${g}`, q, e); }
    }
    days[r.day] = Object.values(T).map((o: Obj) => [o.op, o.kd, o.m, o.m ? r1(o.s / o.m) : null]);
    dx[r.day] = { rows: mk(T, Gd, true), g: Object.values(Gd).map((o: Obj) => [o.br, o.kd, o.c, Object.keys(o.b).filter((t) => o.b[t][1]).map((t) => [t, pc(o.b[t]), r1(o.b[t][1])])]) };
  }
  const rows = mk(W, G);
  const inW = (t: string | null) => !!t && t.slice(0, 10) >= mon && t.slice(0, 10) <= last;
  const kr: Obj[] = [], rv: Obj[] = [];
  for (const r of R) {
    for (const c of r.data.kr) {
      if (c.no || !(c.ca ? inW(c.ca) : inW(c.t))) continue;
      kr.push({ i: c.i, t: dm(c.t), b: brand(c.co), o: kind(c.de), c: DIR[c.de] || c.de, op: c.op, k: c.k, ok: c.ca ? 1 : 0 });
    }
    for (const c of r.data.rv) if (inW(c.at)) rv.push(c);
  }
  const sum = (l: Obj[]) => ({ hs: avg(l.map((c) => c.s).filter((v) => v != null)), ls: avg(l.map((c) => c.l).filter((v) => v != null)), lc: l.reduce((s, c) => s + c.lc, 0), cc: l.reduce((s, c) => s + c.cc, 0) });
  const by: Obj = {}, dlg: Obj = {};
  rv.forEach((c) => { (by[c.by] = by[c.by] || []).push(c); const d = dlg[c.by] = dlg[c.by] || {}, t = c.at.slice(0, 10); d[t] = d[t] || { dlg: 0 }; d[t].dlg++; });
  Object.values(dlg).forEach((d: any) => { for (let t = mon; t <= last; t = add(t, 1)) d[t] = d[t] || { dlg: 0 }; });
  const ck = Object.keys(by).map((nm) => {
    const l = by[nm] as Obj[], m: Obj = {};
    l.forEach((c) => { const k = `${c.op}|${kind(c.de)}`; m[k] = m[k] || [c.op, kind(c.de), 0]; m[k][2]++; });
    return { nm, n: l.length, tm: tm(nm), ed: Math.round(l.filter((c) => c.e).length / l.length * 100), ...sum(l), m: Object.values(m) };
  });
  const u = (Deno.env.get("VA_BASE") || "").replace(/\/api\/data\/*\s*$/, "");
  return { ops: { mon, u, kn, w: { [key]: { from: mon, to: last, rows, f: wk.every((r) => r.data.f === MIN_S) ? MIN_S : 0 } }, d: days, kr, ck, tot: rv.length ? sum(rv) : {} }, dlg, dx };
}

const MK: Record<string, number | null> = { "Зачтено": 1, "Да": 1, "Выполнено": 1, "Частично": 0.5, "Не зачтено": 0, "Нет": 0, "Не выполнено": 0, "Н/П": null, "Не применимо": null };
async function buildVa(mon: string, last: string, log: string[]) {
  const d = await va(`second-chairs/?from=${mon}&to=${last}`);
  const bad: string[] = [], str = (x: any) => (x == null || x === "—" ? "" : String(x));
  const list = ((d.meetings || []) as Obj[]).filter((m) => m.day >= mon && m.day <= last).map((m) => {
    const e: Obj = { i: m.id, nm: m.trainer || m.trainer_text || "Тренер не назван", d: m.day, t: str(m.checklist), du: Math.round(m.duration_s || 0), w: str(m.managers) };
    const b = (m.blocks || []) as Obj[];
    if (!b.length || typeof m.score !== "number") return { ...e, r: Array(13).fill(["", 0, null]) };
    e.s = m.score; e.n = m.points; e.of = m.scored;
    e.si = m.silence_s == null ? null : Math.round(m.silence_s / 60); e.oi = m.offtopic_s == null ? null : Math.round(m.offtopic_s / 60);
    e.r = b.map((x) => { if (!(x.verdict in MK)) bad.push(`${m.id} ${x.verdict}`); return [x.title, x.required ? 1 : 0, MK[x.verdict], str(x.done), str(x.missing)]; });
    e.q = [["Формат встречи", m.meeting_format], ["Автозачёт / не применимо", m.auto_note], ["Ограничения", m.limits]].filter((x) => str(x[1]));
    e.g = m.strengths || []; e.z = m.growth || []; e.k = m.recommendations || []; e.c = m.criticals || []; e.l = m.relisten || [];
    return e;
  });
  if (bad.length) { log.push("ВНИМАНИЕ: незнакомые отметки, «Оценка 2С» не загружена: " + bad.slice(0, 3).join("; ")); return null; }
  return list.length ? list : null;
}

async function readDocs(db: any, mon: string) {
  const out: Obj[] = [], or = `path.like.tmset/%,path.like.tmemp/%,path.like.tmwk/%,path.like.tmop/%,path.like.tmnr/${mon}~%,path.like.tmnr/ops~%`;
  for (let a = 0; ; a += 500) {
    const { data, error } = await db.from("docs").select("path,data").or(or).not("path", "like", "tmnr/%~va").order("path").range(a, a + 499);
    if (error) throw new ApiError("Не прочитал базу: " + error.message);
    out.push(...data); if (data.length < 500) return out;
  }
}
function count(T: Obj, mon: string) {
  let n = 0, kr = 0; const nr = Object.keys(T.nr).filter((k) => k.startsWith(mon)).map((k) => T.nr[k]);
  Object.values(T.op).forEach((d: any) => {
    Object.values(d.e || {}).forEach((e: any) => { ((e.w || {})[mon] || []).forEach((r: Obj) => n += r.a ?? r.n ?? 0); kr += (e.cr || []).filter((c: Obj) => c.m === mon).length; });
    ((d.unk || {})[mon] || []).forEach((u: Obj) => n += u.a ?? u.n ?? 0); kr += ((d.ucr || {})[mon] || []).length;
  });
  return { n, kr, rn: nr.reduce((s, d) => s + ((d.va || {}).rn || 0), 0), dl: nr.reduce((s, d) => s + ((d.inp || {}).dlg || 0), 0) };
}

// Разбор по чек-листам за каждый день: tmod/<отдел>~<дата>, сайт читает документ только при открытии «Дня». Без изменений не перезаписываем.
const stable = (x: any): string => JSON.stringify(x, (_k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
async function pushDays(db: any, site: Obj, dx: Obj, mon: string, write: boolean, f: number) {
  const T = site.TM, nm = Object.assign({}, ...Object.values(T.op).map((d: any) => d.nm || {})), at = Date.now(), hit: Obj = {}, od: Obj = {};
  const kd = (o: string) => (/колл/i.test(o) ? "kc" : "vz");
  const who = (op: string, o: string) => { const k = op + "|" + kd(o); return hit[k] = hit[k] || site.who(op, kd(o), nm, mon); };
  let n = 0;
  for (const [day, { rows, g: gd }] of Object.entries(dx) as [string, Obj][]) {
    const dep: Obj = {};
    for (const p of ["vz", "kc"]) od[`tmod/${p}~${day}`] = { at, f, bn: [], e: {}, g: {} };
    const br = (b: string) => (/24/.test(b) ? "К24" : "А"), sm: Obj = {};
    for (const r of rows) { if (!r[4]) continue; const z = sm[r.slice(1, 4).join("|")] ||= [0, 0]; z[0] += r[4]; z[1] += r[4] * r[5]; }
    // g: {«бренд|направление»: [звонков с баллом, средний балл отдела, [[блок, процент, вес]]]} — все направления дня, чтобы среднее по отделу за несколько дней складывалось точно
    for (const p of ["vz", "kc"]) { const D = od[`tmod/${p}~${day}`]; for (const [b, k, c, x] of gd) { const z = sm[[b, k, c].join("|")]; D.g[br(b) + "|" + c] = [z ? z[0] : 0, z ? Math.round(z[1] / z[0] * 100) / 100 : null, x.map((y: any) => { let i = D.bn.indexOf(y[0]); if (i < 0) i = D.bn.push(y[0]) - 1; return [i, y[1], y[2]]; })]; } }
    for (const r of rows) { if (r[5] == null) continue; const g = dep[r.slice(1, 4).join("|")] ||= [0, 0]; g[0] += r[4]; g[1] += r[4] * r[5]; }
    for (const r of rows) {
      const h = who(r[0], r[2]); if (!h.id) continue;
      const D = od[`tmod/${(T.emp[h.id] || {}).dept === "kc" ? "kc" : "vz"}~${day}`], g = dep[r.slice(1, 4).join("|")];
      const bi = (b: string) => { const i = D.bn.indexOf(b); return i < 0 ? D.bn.push(b) - 1 : i; };
      (D.e[h.id] ||= []).push({ op: r[0], b: br(r[1]), c: r[3], n: r[4], a: r[7].a, u: r[7].u, s: r[5], o: g ? r1(g[1] / g[0]) : null, x: r[6].map((b: any) => [bi(b[0]), b[1], b[2], r[7].w[b[0]]]) });
      n += r[7].a;
    }
  }
  const paths = Object.keys(od), { data: old, error } = await db.from("docs").select("path,data").in("path", paths);
  if (error) throw new ApiError("Не прочитал разбор по дням: " + error.message);
  const was: Obj = {}; old.forEach((d: Obj) => was[d.path] = stable([d.data.bn, d.data.e, d.data.g || null, d.data.f || 0]));
  const ch = paths.filter((p) => (was[p] || Object.keys(od[p].e).length) && was[p] !== stable([od[p].bn, od[p].e, od[p].g, od[p].f]));
  if (write && ch.length) {
    const { error: e1 } = await db.from("docs").upsert(ch.map((path) => ({ path, data: od[path], updated_at: new Date().toISOString() })));
    if (e1) throw new ApiError("Не записал разбор по дням: " + e1.message);
  }
  return { days: Object.keys(dx).length, n, changed: ch.length, wrote: write, kb: Math.round(JSON.stringify(od).length / 1024) };
}

async function pushWeek(db: any, mon: string, write: boolean, daysOnly = false, callsOnly = false) {
  const log: string[] = [], end = add(mon, 6) < kzToday() ? add(mon, 6) : kzToday();
  const { data: R, error } = await db.from("va_raw").select("day,data").gte("day", add(mon, -BACK)).lte("day", end).order("day");
  if (error) throw new ApiError("Не прочитал дни: " + error.message);
  const has = R.filter((r: Obj) => r.day >= mon && r.data.n);
  if (!has.length) return { mon, log: ["неделя пока пустая"] };
  const last = has[has.length - 1].day;
  for (let d = add(mon, -BACK); d <= last; d = add(d, 1)) if (!R.some((r: Obj) => r.day === d)) throw new ApiError("Нет дня " + d + ", неделя не загружена");
  const site = makeSite(db, await readDocs(db, mon)) as Obj, T = site.TM, b0 = count(T, mon), P = site.nrPeople(mon), h = new Date(Date.now() + 5 * 3600e3);
  const rot = (s: string) => site.rot(s ? s + h.getUTCDay() + "h" + h.getUTCHours() : "");
  // Среднее время на звонок и данные CRM («Большой отчёт») API не отдаёт — оставляем то, что уже загружено
  const tm = (nm: string) => { const r = site.nrWho(nm, P) || site.nrWho(nm.split(" ").reverse().join(" "), P); return (((T.nr["ops~" + (r || {}).id] || {}).ck || {})[mon] || {}).tm ?? null; };
  const kn = Object.assign({}, ...Object.values(T.op).map((d: any) => d.kn || {}));
  const { ops, dlg, dx } = buildOps(R, mon, last, kn, tm);
  if (daysOnly) return { mon, last, days: await pushDays(db, site, dx, mon, write, ops.w[mon].f) };
  // Только баллы и блоки прошлых недель: криты, прослушку и «Оценку 2С» не трогаем
  if (callsOnly) {
    const { kr: _k, ck: _c, tot: _t, ...o } = ops, all = ops.w[mon].rows.reduce((s: number, r: any) => s + r[7].a, 0);
    if (all < b0.n * 0.97) return { mon, log: [`НЕ ЗАПИСАНЫ звонки: собрано ${all}, на сайте уже ${b0.n}`] };
    const dd = await pushDays(db, site, dx, mon, write, ops.w[mon].f); rot("c" + mon.slice(5));
    const txt = await site.ops(o, { write }); return { mon, last, days: dd, was: b0, now: write ? count(makeSite(db, await readDocs(db, mon)).TM as Obj, mon) : null, all, ok: /^записано/.test(txt) };
  }
  const list = await buildVa(mon, last, log), nw = ops.w[mon].rows.reduce((s: number, r: any) => s + r[7].a, 0), rep: string[] = [];
  const time: Obj[] = [], no: Obj[] = [], ex: Obj[] = []; let days: Obj | null = null;
  P.forEach((p: Obj) => { const v = (T.nr[`${mon}~${p.id}`] || {}).va; if (!v) return; if (v.t) time.push({ nm: p.name, ...v.t }); (v.no || []).forEach((x: Obj) => no.push({ nm: p.name, ...x })); (v.ex || []).forEach((x: Obj) => ex.push({ nm: p.name, ...x })); });
  if (nw < b0.n * 0.97) log.push(`НЕ ЗАПИСАНЫ звонки: собрано ${nw}, на сайте уже ${b0.n}`);
  else {
    try { days = await pushDays(db, site, dx, mon, write, ops.w[mon].f); } catch (e) { log.push("ВНИМАНИЕ: " + (e instanceof ApiError ? e.message : "разбор по дням не записан")); }
    rot("so"); rep.push(await site.ops(ops, { write }));
  }
  if (list) {
    if (list.length < b0.rn * 0.9) log.push(`НЕ ЗАПИСАНЫ вторые стулья: собрано ${list.length}, на сайте уже ${b0.rn}`);
    else { rot("sv"); rep.push(await site.va({ mon, from: mon, to: last, u: ops.u + "/chairs/", list, time, no, ex }, { write })); }
  }
  // старые свёртки дней больше не нужны
  if (write) {
    const lim = add(kzToday(), -KEEP);
    await db.from("va_raw").delete().lt("day", lim);
    const { data: od } = await db.from("docs").select("path").like("path", "tmod/%");
    const del = (od || []).map((d: Obj) => d.path).filter((p: string) => p.split("~")[1] < lim);
    if (del.length) await db.from("docs").delete().in("path", del);
  }
  rot("sd"); rep.push(await site.days({ mon, days: dlg }, { write })); rot("");
  if (write) rep.filter((s) => !/^записано/.test(s)).forEach((s) => log.push("ВНИМАНИЕ: " + s.split("\n")[0]));
  const lost = [...new Set(rep.join("\n").split("\n").filter((s) => /^не нашёл за|НЕ НАШЁЛ/.test(s)))];
  const a = write ? count(makeSite(db, await readDocs(db, mon)).TM as Obj, mon) : null;
  return { mon, last, log, lost, days, was: b0, now: a, got: { n: nw, kr: ops.kr.length, rn: list?.length ?? 0, dl: Object.values(dlg).reduce((s: number, d: any) => s + Object.values(d).reduce((q: number, z: any) => q + z.dlg, 0), 0) } };
}

// Месяц: те же правила, что у недели (tmOpsImport), только период — с 1-го числа. Время на звонок API не отдаёт.
async function pushMonth(db: any, m: string, write: boolean) {
  const log: string[] = [], from = m + "-01", next = add(from, 31).slice(0, 7), end = add(next + "-01", -1) < kzToday() ? add(next + "-01", -1) : kzToday();
  const { data: R, error } = await db.from("va_raw").select("day,data").gte("day", add(from, -MBACK)).lte("day", end).order("day");
  if (error) throw new ApiError("Не прочитал дни: " + error.message);
  const has = R.filter((r: Obj) => r.day >= from && r.data.n);
  if (!has.length) return { m, log: ["месяц пока пустой"] };
  const last = has[has.length - 1].day;
  for (let d = add(from, -MBACK); d <= last; d = add(d, 1)) if (!R.some((r: Obj) => r.day === d)) throw new ApiError("Нет дня " + d + ", месяц не загружен");
  // Чек-листы меняются: анализатор показывает только действующие блоки, поэтому блоки, которых в свежих звонках направления уже нет, убираем
  const { data: fr, error: e1 } = await db.from("va_raw").select("day,mx:data->mx").order("day", { ascending: false }).limit(7);
  if (e1) throw new ApiError("Не прочитал чек-листы: " + e1.message);
  const live = new Set<string>(), dirs = new Set<string>();
  fr.forEach((r: Obj) => Object.keys(r.mx || {}).forEach((k) => { live.add(k); dirs.add(k.split("|")[0]); }));
  for (const r of R) for (const q of r.data.rows) if (dirs.has(q.de)) for (const b of Object.keys(q.b)) if (!live.has(q.de + "|" + b)) delete q.b[b];
  const site = makeSite(db, await readDocs(db, m + "-%")) as Obj, T = site.TM, P = site.nrPeople(m), at = Date.now();
  const weeks = (site.weeks(m) as string[]).filter((w) => w <= last), lw = weeks[weeks.length - 1];
  const kn = Object.assign({}, ...Object.values(T.op).map((d: any) => d.kn || {})), nm = Object.assign({}, ...Object.values(T.op).map((d: any) => d.nm || {}));
  const { ops } = buildOps(R, from, last, kn, () => null, m);
  const kd = (o: string) => (/колл/i.test(o) ? "kc" : "vz"), hit: Obj = {}, bn: string[] = [], lost = new Set<string>();
  const who = (op: string, o: string) => { const k = op + "|" + kd(o); return hit[k] = hit[k] || site.who(op, kd(o), nm, lw); };
  const bi = (b: string) => { const i = bn.indexOf(b); return i < 0 ? bn.push(b) - 1 : i; };
  const wk = { [m]: { from, to: last, at, f: ops.w[m].f, ...ops.tot } }, od: Obj = {};
  for (const p of ["vz", "kc"]) od[p] = { at, m, u: ops.u, bn, kn, wk, e: {}, unk: {}, ucr: {} };
  const E = (id: string) => { const o = od[(T.emp[id] || {}).dept === "kc" ? "kc" : "vz"].e; return o[id] = o[id] || { w: {}, cr: [] }; };
  const rows = ops.w[m].rows as any[], dep: Obj = {}, un: Obj = {};
  for (const r of rows) { if (r[5] == null) continue; const g = dep[r.slice(1, 4).join("|")] ||= [0, 0]; g[0] += r[4]; g[1] += r[4] * r[5]; }
  for (const r of rows) {
    const h = who(r[0], r[2]);
    if (!h.id) { lost.add(r[0]); const u = un[r[0]] ||= { op: r[0], d: kd(r[2]), n: 0, a: 0, q: 0, m: 0, y: h.y || "" }; u.n += r[4]; u.a += r[7].a; if (r[5] != null) { u.q += r[4] * r[5]; u.m += r[4]; } continue; }
    const g = dep[r.slice(1, 4).join("|")], w = E(h.id).w;
    (w[m] ||= []).push({ op: r[0], b: /24/.test(r[1]) ? "К24" : "А", c: r[3], n: r[4], a: r[7].a, u: r[7].u, s: r[5], o: g ? r1(g[1] / g[0]) : null, x: r[6].map((b: any) => [bi(b[0]), b[1], b[2]]) });
  }
  Object.values(un).forEach((u: any) => (od[u.d].unk[m] ||= []).push({ op: u.op, d: u.d, n: u.n, a: u.a, s: u.m ? r1(u.q / u.m) : null, y: u.y }));
  for (const c of ops.kr) {
    const h = who(c.op, c.o), z = { i: c.i, t: c.t, m, b: /24/.test(c.b) ? "К24" : "А", c: c.c, k: c.k, ok: c.ok };
    if (h.id) E(h.id).cr.push(z); else (od[kd(c.o)].ucr[m] ||= []).push({ ...z, op: c.op, d: kd(c.o) });
  }
  // прослушка за месяц: кто сколько прослушал и кого из своей группы не слушал
  const lis: Obj = {}, ck: Obj = {}, own: Obj = {};
  for (const c of ops.ck) {
    const r = site.nrWho(c.nm, P) || site.nrWho(c.nm.split(" ").reverse().join(" "), P), pid = r ? r.id : "n:" + c.nm;
    if (r) ck[pid] = { n: c.n, tm: null, ed: c.ed, hs: c.hs, ls: c.ls, lc: c.lc, cc: c.cc }; else log.push("нет проверяющего «" + c.nm + "»");
    for (const x of c.m) { const h = who(x[0], x[1]); if (h.id) { const l = lis[h.id] ||= {}; l[pid] = (l[pid] || 0) + x[2]; } }
  }
  for (const d of ["vz", "kc"]) for (const w of weeks) Object.entries(site.rows(d, w) as Obj).forEach(([id, r]: any) => { if (r.resp && P.some((p: Obj) => p.id === r.resp)) (own[id] ||= {})[r.resp] = 1; });
  for (const id of Object.keys(own)) for (const p of Object.keys(own[id])) { const c = ck[p] ||= { n: 0 }, by = Object.keys(lis[id] || {}).filter((q) => q !== p); if (by.length) (c.o ||= {})[id] = by; }
  for (const id of Object.keys(lis)) for (const p of Object.keys(lis[id])) if (ck[p]) (ck[p].m ||= {})[id] = lis[id][p];

  const cnt = (l: Obj[]) => { let n = 0, kr = 0; l.forEach((d) => { Object.values(d.e).forEach((e: any) => { (e.w[m] || []).forEach((r: Obj) => n += r.a ?? r.n); kr += e.cr.length; }); (d.unk[m] || []).forEach((u: Obj) => n += u.a ?? u.n); kr += (d.ucr[m] || []).length; }); return { n, kr }; };
  const { data: old, error: e2 } = await db.from("docs").select("data").in("path", ["tmom/vz~" + m, "tmom/kc~" + m]);
  if (e2) throw new ApiError("Не прочитал месяц: " + e2.message);
  const was = cnt(old.map((d: Obj) => d.data)), now = cnt([od.vz, od.kc]);
  const res = { m, last, log, lost: [...lost], was, now, wrote: false, kb: [od.vz, od.kc].map((d) => Math.round(JSON.stringify(d).length / 1024)) };
  if (now.n < was.n * 0.97) { log.push(`НЕ ЗАПИСАН месяц: собрано ${now.n}, на сайте уже ${was.n}`); return res; }
  if (!write) return res;
  const save = async (path: string, data: Obj) => { const { error } = await db.from("docs").upsert({ path, data, updated_at: new Date().toISOString() }); if (error) throw new ApiError("Не записал " + path + ": " + error.message); };
  for (const p of ["vz", "kc"]) await save("tmom/" + p + "~" + m, od[p]);
  for (const p of new Set([...Object.keys(ck), ...Object.keys(T.nr).filter((k) => k.startsWith("ops~")).map((k) => k.slice(4))])) {
    const d = T.nr["ops~" + p] || { pid: p, at, ck: {} }, c = { ...(d.ck || {}) };
    if (!ck[p] && !c[m]) continue;
    if (ck[p]) c[m] = ck[p]; else delete c[m];
    await save("tmnr/ops~" + p, { ...d, at, ck: c });
  }
  // храним этот месяц и три прошлых
  const lim = add(add(add(kzToday().slice(0, 7) + "-01", -1).slice(0, 7) + "-01", -1).slice(0, 7) + "-01", -1).slice(0, 7);
  const { data: all } = await db.from("docs").select("path").like("path", "tmom/%");
  const del = (all || []).map((d: Obj) => d.path).filter((p: string) => p.split("~")[1] < lim);
  if (del.length) await db.from("docs").delete().in("path", del);
  return { ...res, wrote: true };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  let q: Obj = {};
  try {
    q = (await req.json()) as Obj;
    const key = req.headers.get("x-va-key") || "";
    let ok = false;
    if (key) { const { data } = await db.from("va_key").select("k").limit(1); ok = !!data?.length && data[0].k === key; }
    else {
      const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
      const { data: adm, error } = await sb.rpc("is_admin"); ok = !error && !!adm;
    }
    if (!ok) return json({ error: "Доступно только администратору" }, 403);

    // Расписание передаёт не дату, а сдвиг: back = сколько дней назад, wk = 0 (эта неделя) или -1 (прошлая)
    const t = kzToday(), day = q.day ?? (Number.isInteger(q.back) ? add(t, -q.back) : ""), m0 = add(t, -((new Date(t + "T00:00:00Z").getUTCDay() + 6) % 7));
    const mon = q.mon ?? (Number.isInteger(q.wk) ? add(m0, 7 * q.wk) : "");
    // mo = 0 (этот месяц) или -1 (прошлый)
    const m = q.m ?? (Number.isInteger(q.mo) ? (q.mo ? add(t.slice(0, 7) + "-01", -1) : t).slice(0, 7) : "");
    let out: Obj;
    if (q.action === "fields" && DAY.test(day)) return json(await fields(day));
    if (q.action === "day" && DAY.test(day)) out = await pullDay(db, day);
    else if (q.action === "week" && DAY.test(mon) && new Date(mon + "T00:00:00Z").getUTCDay() === 1) out = await pushWeek(db, mon, q.write === true, false, q.calls === true);
    else if (q.action === "days" && DAY.test(mon) && new Date(mon + "T00:00:00Z").getUTCDay() === 1) out = await pushWeek(db, mon, q.write === true, true);
    else if (q.action === "month" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m)) out = await pushMonth(db, m, q.write === true);
    else return json({ error: "Нужны action и дата" }, 400);
    await db.from("va_log").insert({ req: q, res: out });
    return json(out);
  } catch (e) {
    const error = e instanceof ApiError ? e.message : "Внутренняя ошибка функции";
    console.error(e instanceof ApiError ? e.message : (e as Error)?.stack);
    await db.from("va_log").insert({ req: q, res: { error } });
    return json({ error }, 502);
  }
});
