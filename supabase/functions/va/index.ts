// Voice Analyzer → KZ\Academy: сервер сам забирает оценки звонков, криты, прослушку и «Оценку 2С» по API.
// Токен лежит только в секрете VA_TOKEN, адрес API — в секрете VA_BASE. В коде, на сайте и в ответах их нет.
// Вызывать может администратор сайта (is_admin) или расписание базы (ключ из таблицы va_key, его видит только сервер).
// В анализаторе ничего не меняет. На сайт пишет те же документы и тем же кодом, что и загрузка через Chrome (site.js).
//   {action:"day", day}          — забрать один день звонков, свернуть и положить в va_raw
//   {action:"week", mon, write}  — собрать неделю из va_raw, добавить вторые стулья и записать на сайт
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
  const q = D.rows[k] = D.rows[k] || { op, co: c.company_id, de, n: 0, m: 0, s: 0, b: {} };
  D.n++; q.n++;
  if (typeof s === "number") { q.m++; q.s += s; }
  for (const [b, v] of Object.entries((c.checklist_scores || {}) as Record<string, Obj>)) {
    if (!v || typeof v.points !== "number") continue;
    if (v.title) D.ti[b] = String(v.title);
    const p = typeof own[b] === "number" ? own[b] : v.points, x = `${de}|${b}`;
    D.mx[x] = Math.max(D.mx[x] || 0, v.points);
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

async function pullDay(db: any, day: string) {
  const D: Obj = { n: 0, rows: {}, kr: [], rv: [], ti: {}, mx: {} };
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

function buildOps(R: Obj[], mon: string, last: string, kn: Obj, tm: (nm: string) => number | null) {
  const days: Obj = {}, mx: Obj = {}, ti: Obj = {};
  R.forEach((r) => { Object.assign(ti, r.data.ti); Object.entries(r.data.mx as Obj).forEach(([k, v]) => mx[k] = Math.max(mx[k] || 0, v)); });
  const W: Obj = {}, G: Obj = {};
  const put = (T: Obj, k: string, q: Obj, extra: Obj) => {
    const o = T[k] = T[k] || { ...extra, n: 0, m: 0, s: 0, b: {} };
    o.n += q.n; o.m += q.m; o.s += q.s;
    Object.entries(q.b as Obj).forEach(([b, z]) => { const t = ti[b] || b, y = o.b[t] = o.b[t] || [0, 0]; y[0] += z[0]; y[1] += z[1] * (mx[`${q.de}|${b}`] || 0); });
  };
  const wk = R.filter((r) => r.day >= mon && r.day <= last && r.data.n);
  for (const r of wk) {
    const T: Obj = {};
    for (const q of r.data.rows) {
      const c = DIR[q.de] || q.de, g = `${brand(q.co)}|${kind(q.de)}|${c}`, e = { op: q.op, br: brand(q.co), kd: kind(q.de), c };
      put(G, g, q, e); // в среднее по отделу анализатор берёт и звонки без имени сотрудника
      if (q.op) { put(W, `${q.op}|${g}`, q, e); put(T, `${q.op}|${g}`, q, e); }
    }
    days[r.day] = Object.values(T).map((o: Obj) => [o.op, o.kd, o.n, o.m ? r1(o.s / o.m) : null]);
  }
  const pc = (z: number[] | undefined) => (z && z[1] ? r1(z[0] / z[1] * 100) : null);
  const rows = Object.values(W).map((o: Obj) => {
    const g = G[`${o.br}|${o.kd}|${o.c}`];
    const x = Object.keys(o.b).map((t) => [t, pc(o.b[t]), pc(g.b[t])]).filter((z) => z[1] != null).sort((a: any, b: any) => a[1] - b[1]);
    return [o.op, o.br, o.kd, o.c, o.n, o.m ? r1(o.s / o.m) : null, x];
  });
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
  return { ops: { mon, u, kn, w: { [mon]: { from: mon, to: last, rows } }, d: days, kr, ck, tot: rv.length ? sum(rv) : {} }, dlg };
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
    Object.values(d.e || {}).forEach((e: any) => { ((e.w || {})[mon] || []).forEach((r: Obj) => n += r.n || 0); kr += (e.cr || []).filter((c: Obj) => c.m === mon).length; });
    ((d.unk || {})[mon] || []).forEach((u: Obj) => n += u.n || 0); kr += ((d.ucr || {})[mon] || []).length;
  });
  return { n, kr, rn: nr.reduce((s, d) => s + ((d.va || {}).rn || 0), 0), dl: nr.reduce((s, d) => s + ((d.inp || {}).dlg || 0), 0) };
}

async function pushWeek(db: any, mon: string, write: boolean) {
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
  const { ops, dlg } = buildOps(R, mon, last, kn, tm);
  const list = await buildVa(mon, last, log), nw = ops.w[mon].rows.reduce((s: number, r: any) => s + r[4], 0), rep: string[] = [];
  const time: Obj[] = [], no: Obj[] = [], ex: Obj[] = [];
  P.forEach((p: Obj) => { const v = (T.nr[`${mon}~${p.id}`] || {}).va; if (!v) return; if (v.t) time.push({ nm: p.name, ...v.t }); (v.no || []).forEach((x: Obj) => no.push({ nm: p.name, ...x })); (v.ex || []).forEach((x: Obj) => ex.push({ nm: p.name, ...x })); });
  if (nw < b0.n * 0.97) log.push(`НЕ ЗАПИСАНЫ звонки: собрано ${nw}, на сайте уже ${b0.n}`);
  else { rot("so"); rep.push(await site.ops(ops, { write })); }
  if (list) {
    if (list.length < b0.rn * 0.9) log.push(`НЕ ЗАПИСАНЫ вторые стулья: собрано ${list.length}, на сайте уже ${b0.rn}`);
    else { rot("sv"); rep.push(await site.va({ mon, from: mon, to: last, u: ops.u + "/chairs/", list, time, no, ex }, { write })); }
  }
  // старые свёртки дней больше не нужны
  if (write) await db.from("va_raw").delete().lt("day", add(kzToday(), -60));
  rot("sd"); rep.push(await site.days({ mon, days: dlg }, { write })); rot("");
  if (write) rep.filter((s) => !/^записано/.test(s)).forEach((s) => log.push("ВНИМАНИЕ: " + s.split("\n")[0]));
  const lost = [...new Set(rep.join("\n").split("\n").filter((s) => /^не нашёл за|НЕ НАШЁЛ/.test(s)))];
  const a = write ? count(makeSite(db, await readDocs(db, mon)).TM as Obj, mon) : null;
  return { mon, last, log, lost, was: b0, now: a, got: { n: nw, kr: ops.kr.length, rn: list?.length ?? 0, dl: Object.values(dlg).reduce((s: number, d: any) => s + Object.values(d).reduce((q: number, z: any) => q + z.dlg, 0), 0) } };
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
    let out: Obj;
    if (q.action === "day" && DAY.test(day)) out = await pullDay(db, day);
    else if (q.action === "week" && DAY.test(mon) && new Date(mon + "T00:00:00Z").getUTCDay() === 1) out = await pushWeek(db, mon, q.write === true);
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
