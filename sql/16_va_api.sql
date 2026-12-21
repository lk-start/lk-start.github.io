-- Автозагрузка из Voice Analyzer по API: рабочие таблицы сервера. С сайта они не видны никому (RLS без правил).
create table if not exists public.va_raw (day date primary key, at timestamptz not null default now(), data jsonb not null);
create table if not exists public.va_log (id bigint generated always as identity primary key, at timestamptz not null default now(), req jsonb, res jsonb);
create table if not exists public.va_key (k text primary key);
alter table public.va_raw enable row level security;
alter table public.va_log enable row level security;
alter table public.va_key enable row level security;
revoke all on public.va_raw, public.va_log, public.va_key from anon, authenticated;
grant all on public.va_raw, public.va_log, public.va_key to service_role;
-- ключ, которым расписание базы представляется функции; создаётся сам, наружу не выходит
insert into public.va_key select replace(gen_random_uuid()::text||gen_random_uuid()::text, '-', '') where not exists (select 1 from public.va_key);

-- ---------- расписание (pg_cron, время в UTC; Казахстан = UTC+5) ----------
-- Перед запуском подставить адрес проекта и публичный anon-ключ вместо <URL> и <ANON>.
create extension if not exists pg_cron;
create extension if not exists pg_net;
alter table public.va_key add column if not exists url text, add column if not exists anon text;
update public.va_key set url = '<URL>', anon = '<ANON>';
create or replace function public.va_call(body jsonb) returns bigint language sql security definer set search_path = '' as $f$
  select net.http_post(url := url||'/functions/v1/va', body := body, timeout_milliseconds := 120000,
    headers := jsonb_build_object('Content-Type','application/json','apikey',anon,'Authorization','Bearer '||anon,'x-va-key',k)) from public.va_key limit 1 $f$;
revoke all on function public.va_call(jsonb) from public, anon, authenticated;
-- 11:05, 15:05, 19:05 по Казахстану: сегодня и 7 прошлых дней, по одному дню в минуту, затем запись недели; в понедельник ещё и прошлая неделя
select cron.schedule('va-days', '5-12 6,10,14 * * *', $c$select public.va_call(jsonb_build_object('action','day','back',extract(minute from now())::int-5))$c$);
select cron.schedule('va-week', '14 6,10,14 * * *', $c$select public.va_call('{"action":"week","wk":0,"write":true}')$c$);
select cron.schedule('va-prev', '16 6,10,14 * * 1', $c$select public.va_call('{"action":"week","wk":-1,"write":true}')$c$);
-- 23:20 по Казахстану: три недели назад целиком — тренеры проверяют и старые звонки
select cron.schedule('va-night', '20-41 18 * * *', $c$select public.va_call(jsonb_build_object('action','day','back',extract(minute from now())::int-20))$c$);
select cron.schedule('va-night-week', '43 18 * * *', $c$select public.va_call('{"action":"week","wk":0,"write":true}')$c$);
-- «Месяц» в «Оценке звонков»: текущий — после каждой загрузки и ночью, прошлый — до 14-го числа (криты ещё проверяют)
select cron.schedule('va-month', '18 6,10,14 * * *', $c$select public.va_call('{"action":"month","mo":0,"write":true}')$c$);
select cron.schedule('va-month-prev', '19 6,10,14 1-14 * *', $c$select public.va_call('{"action":"month","mo":-1,"write":true}')$c$);
select cron.schedule('va-night-month', '45 18 * * *', $c$select public.va_call('{"action":"month","mo":0,"write":true}')$c$);
select cron.schedule('va-night-month-prev', '46 18 1-14 * *', $c$select public.va_call('{"action":"month","mo":-1,"write":true}')$c$);
