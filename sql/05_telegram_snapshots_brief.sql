-- 05. Telegram, напоминания, снимки базы, утренний брифинг, защита от старых вкладок.
-- Требует расширений: http (схема extensions), pg_cron, supabase_vault.
-- Секреты НЕ хранятся в коде: создайте их в Vault (см. раздел «Развёртывание»):
--   select vault.create_secret('<ТОКЕН_БОТА>', 'tg_bot_token');
--   select vault.create_secret('<CHAT_ID>',    'tg_chat_id');

create extension if not exists http with schema extensions;
create extension if not exists pg_cron;

-- ---------- чтение секретов (только для service_role / функций security definer) ----------
create or replace function public.tg_token() returns text
language sql stable security definer set search_path to '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'tg_bot_token' order by created_at desc limit 1;
$$;
create or replace function public.tg_chat() returns text
language sql stable security definer set search_path to '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'tg_chat_id' order by created_at desc limit 1;
$$;

-- ---------- отправка сообщения в Telegram (3 попытки, таймаут 10 с) ----------
create or replace function public.tg_notify(msg text, chat text default null) returns boolean
language plpgsql security definer set search_path to '' as $function$
declare r extensions.http_response; i int;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '10000');
  perform extensions.http_set_curlopt('CURLOPT_CONNECTTIMEOUT_MS', '5000');
  for i in 1..3 loop
    begin
      select * into r from extensions.http((
        'POST', 'https://api.telegram.org/bot' || public.tg_token() || '/sendMessage',
        array[]::extensions.http_header[], 'application/json',
        json_build_object('chat_id', coalesce(chat, public.tg_chat()), 'text', left(msg, 4000), 'disable_web_page_preview', true)::text
      )::extensions.http_request);
      if r.status = 200 then return true; end if;
    exception when others then
      if i = 3 then raise; end if;
    end;
    perform pg_sleep(2);
  end loop;
  return false;
end $function$;

-- ---------- напоминание «утренняя перекличка не проведена / отчёт не подтверждён» ----------
create or replace function public.report_reminder_text() returns text
language plpgsql stable security definer set search_path to 'public' as $function$
declare today date := (now() at time zone 'Europe/Moscow')::date; g record; first_roll record; days_done int; days_total int; lines text[] := '{}'; prog jsonb;
begin
  for g in
    select split_part(d.path, '/', 2) gid, d.data->>'name' name, coalesce(d.data->>'trainer', '') trainer, coalesce(d.data->>'dir', 'soft') dir
    from docs d where d.col = 'groups' and coalesce((d.data->>'archived')::boolean, false) = false
  loop
    select r.data, r.path into first_roll from docs r
      where r.col = 'rolls' and r.data->>'groupId' = g.gid
        and (to_timestamp((r.data->>'startedAt')::bigint / 1000.0) at time zone 'Europe/Moscow')::date = today
      order by (r.data->>'startedAt')::bigint limit 1;
    if first_roll.path is not null then
      if first_roll.data->>'sentAt' is null then
        lines := lines || ('• ' || g.name || coalesce(nullif(' (' || g.trainer || ')', ' ()'), '') || ' — перекличка проведена, отчёт не подтверждён');
      end if;
    else
      select count(distinct (to_timestamp((r.data->>'startedAt')::bigint / 1000.0) at time zone 'Europe/Moscow')::date),
             max((to_timestamp((r.data->>'startedAt')::bigint / 1000.0) at time zone 'Europe/Moscow')::date) >= today - 4
        into days_done from docs r where r.col = 'rolls' and r.data->>'groupId' = g.gid;
      select data into prog from docs where path = case when g.dir = 'soft' then 'content/program' else 'content/program~' || g.dir end;
      days_total := coalesce(jsonb_array_length(prog->'days'), 0);
      if days_done > 0 and days_done < days_total and exists (
           select 1 from docs r where r.col = 'rolls' and r.data->>'groupId' = g.gid
             and (to_timestamp((r.data->>'startedAt')::bigint / 1000.0) at time zone 'Europe/Moscow')::date >= today - 4) then
        lines := lines || ('• ' || g.name || coalesce(nullif(' (' || g.trainer || ')', ' ()'), '') || ' — утренней переклички сегодня ещё не было');
      end if;
    end if;
  end loop;
  if array_length(lines, 1) is null then return null; end if;
  return 'Напоминание ЛК «Старт», ' || to_char(now() at time zone 'Europe/Moscow', 'HH24:MI') || E'\n' || array_to_string(lines, E'\n');
end $function$;

create or replace function public.report_reminder() returns void
language plpgsql security definer set search_path to 'public' as $$
declare t text := public.report_reminder_text();
begin
  if t is not null then perform public.tg_notify(t); end if;
end $$;

-- ---------- снимки базы и откат одной командой ----------
create table if not exists public.snapshots (
  id bigserial primary key,
  label text not null,
  created_at timestamptz not null default now(),
  docs_count int not null default 0
);
create table if not exists public.snapshot_docs (
  snap_id bigint not null references public.snapshots(id) on delete cascade,
  path text not null,
  data jsonb,
  updated_at timestamptz,
  primary key (snap_id, path)
);
create table if not exists public.snapshot_trainers (
  snap_id bigint not null references public.snapshots(id) on delete cascade,
  row jsonb not null
);
alter table public.snapshots enable row level security;
alter table public.snapshot_docs enable row level security;
alter table public.snapshot_trainers enable row level security;
revoke all on public.snapshots, public.snapshot_docs, public.snapshot_trainers from anon, authenticated;

create or replace function public.snapshot_create(p_label text) returns bigint
language plpgsql security definer set search_path = public as $$
declare sid bigint; n int;
begin
  insert into snapshots(label) values (p_label) returning id into sid;
  insert into snapshot_docs(snap_id, path, data, updated_at)
    select sid, path, data, updated_at from docs where col <> 'backup';
  get diagnostics n = row_count;
  insert into snapshot_trainers(snap_id, row) select sid, to_jsonb(t) from trainers t;
  update snapshots set docs_count = n where id = sid;
  return sid;
end $$;

-- scope: 'content' = content + sims (программы, слайды, тесты, опросники, база знаний, настройки, симуляторы)
--        'full'    = вся база, кроме backup (включая стажёров и прогресс)
create or replace function public.snapshot_restore(p_snap bigint, p_scope text default 'content') returns text
language plpgsql security definer set search_path = public as $$
declare cols text[]; safety bigint; up int; del int;
begin
  if not exists (select 1 from snapshots where id = p_snap) then raise exception 'snapshot % not found', p_snap; end if;
  if p_scope = 'content' then cols := array['content','sims'];
  elsif p_scope = 'full' then
    cols := array(select distinct split_part(path,'/',1) from snapshot_docs where snap_id = p_snap
                  union select distinct col from docs where col <> 'backup');
  else raise exception 'scope must be content or full'; end if;
  safety := snapshot_create('авто: перед откатом к #' || p_snap || ' (' || p_scope || ')');
  insert into docs(path, data, updated_at)
    select path, data, now() from snapshot_docs where snap_id = p_snap and split_part(path,'/',1) = any(cols)
  on conflict (path) do update set data = excluded.data, updated_at = now() where docs.data is distinct from excluded.data;
  get diagnostics up = row_count;
  delete from docs d where d.col = any(cols) and not exists (select 1 from snapshot_docs s where s.snap_id = p_snap and s.path = d.path);
  get diagnostics del = row_count;
  return format('Откат к снимку #%s (%s): обновлено %s, удалено %s. Страховочный снимок #%s', p_snap, p_scope, up, del, safety);
end $$;

create or replace function public.snapshot_daily() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform snapshot_create('авто: ежедневный ' || to_char(now() at time zone 'Europe/Moscow', 'DD.MM.YYYY HH24:MI'));
  delete from snapshots where label like 'авто:%' and created_at < now() - interval '14 days';
end $$;

-- ---------- утренний брифинг тренерам ----------
create or replace function public.trainer_brief_text() returns text
language plpgsql security definer set search_path = public as $$
declare g record; msg text := ''; part text; today date := (now() at time zone 'Europe/Moscow')::date;
  held int; dayn int; ndays int; dtitle text; prog jsonb; last_roll jsonb; absent text[]; red text[]; praise text[]; nosv int; prevday jsonb;
begin
  for g in select split_part(d.path,'/',2) gid, d.data from docs d
           where d.col='groups' and not coalesce((d.data->>'archived')::boolean,false)
             and (d.data->>'start') ~ '^\d{4}-\d{2}-\d{2}' and (d.data->>'start')::date between today - 12 and today
             and exists (select 1 from docs i where i.col='interns' and i.data->>'groupId' = split_part(d.path,'/',2))
           order by d.data->>'start', d.data->>'name'
  loop
    with r as (select (to_timestamp((x.data->>'startedAt')::bigint/1000.0) at time zone 'Europe/Moscow')::date dd, x.data
               from docs x where x.col='rolls' and x.data->>'groupId'=g.gid and x.data ? 'startedAt'),
         m as (select distinct on (dd) dd, data from r where dd < today order by dd, (data->>'startedAt')::bigint)
    select count(*), (select data from m order by dd desc limit 1) into held, last_roll from m;
    prog := (select data from docs where path = 'content/program' || case when coalesce(g.data->>'dir','soft')='soft' then '' else '~'||(g.data->>'dir') end);
    ndays := coalesce(jsonb_array_length(prog->'days'),0);
    if held = 0 and (g.data->>'start')::date < today then continue; end if;
    dayn := held + 1;
    if ndays > 0 and dayn > ndays then continue; end if;
    dtitle := prog->'days'->(dayn-1)->>'title';
    select array_agg(e->>'name' order by e->>'name') into absent
      from jsonb_array_elements(coalesce(last_roll->'list','[]')) e
      left join docs i on i.path='interns/'||(e->>'iid') left join docs p on p.path='profiles/'||(e->>'iid')
     where (e->>'at') is null and not coalesce((i.data->>'suspended')::boolean,false) and coalesce(p.data->>'outcome','') not in ('self','us');
    with r as (select (to_timestamp((x.data->>'startedAt')::bigint/1000.0) at time zone 'Europe/Moscow')::date dd, x.data from docs x where x.col='rolls' and x.data->>'groupId'=g.gid and x.data ? 'startedAt'),
         m as (select distinct on (dd) dd, data from r where dd < today order by dd, (data->>'startedAt')::bigint),
         miss as (select e->>'iid' iid, count(*) n from m, jsonb_array_elements(m.data->'list') e where (e->>'at') is null group by 1),
         ints as (select split_part(i.path,'/',2) iid, i.data->>'name' nm from docs i left join docs p on p.path='profiles/'||split_part(i.path,'/',2)
                  where i.col='interns' and i.data->>'groupId'=g.gid and not coalesce((i.data->>'suspended')::boolean,false) and coalesce(p.data->>'outcome','') not in ('self','us')),
         ft as (select split_part(pr.path,'/',2) iid, min((t.value->>'best')::int) best from docs pr, jsonb_each(coalesce(pr.data->'tests','{}')) t
                where pr.col='progress' and split_part(pr.path,'/',2) in (select iid from ints) and coalesce((t.value->>'passed')::boolean,false)=false group by 1)
    select array_agg(ints.nm || ' (' || concat_ws(', ', case when coalesce(miss.n,0)>=2 then miss.n||' пропуска' end, case when ft.best is not null then 'тест '||ft.best||'%' end) || ')' order by ints.nm)
      into red from ints left join miss on miss.iid=ints.iid left join ft on ft.iid=ints.iid
     where coalesce(miss.n,0) >= 2 or ft.best is not null;
    select array_agg(distinct i.data->>'name') into praise
      from docs pr join docs i on i.path='interns/'||split_part(pr.path,'/',2), jsonb_each(coalesce(pr.data->'tests','{}')) t
     where pr.col='progress' and i.data->>'groupId'=g.gid and (t.value->>'best')::int=100 and (t.value->>'attempts')::int=1
       and (t.value->>'at')::bigint > (extract(epoch from now() - interval '24 hours')*1000);
    nosv := 0;
    if held >= 1 then
      prevday := prog->'days'->(held-1);
      select count(*) into nosv from docs i left join docs pr on pr.path='progress/'||split_part(i.path,'/',2)
        left join docs p on p.path='profiles/'||split_part(i.path,'/',2),
        jsonb_array_elements(coalesce(prevday->'items','[]')) it
       where i.col='interns' and i.data->>'groupId'=g.gid and it->>'type'='survey'
         and not coalesce((i.data->>'suspended')::boolean,false) and coalesce(p.data->>'outcome','') not in ('self','us')
         and coalesce(pr.data->'items'->(it->>'id')->>'status','') <> 'done';
    end if;
    part := '☀️ ' || (g.data->>'name') || coalesce(' · '||(g.data->>'trainer'),'') || E'\n' ||
      'Сегодня день ' || dayn || coalesce(' из '||nullif(ndays,0),'') || coalesce(' — «'||dtitle||'»','') ||
      case when absent is not null then E'\nНе были на прошлой утренней перекличке: ' || array_length(absent,1) || ' — ' || array_to_string(absent[1:6], ', ') || case when array_length(absent,1)>6 then ' и др.' else '' end else '' end ||
      case when red is not null then E'\nВ красной зоне: ' || array_length(red,1) || ' — ' || array_to_string(red[1:6], ', ') else E'\nКрасная зона пуста' end ||
      case when nosv > 0 then E'\nНе сдано анкет за прошлый день: ' || nosv else '' end ||
      case when praise is not null then E'\nПохвалить: ' || array_to_string(praise[1:4], ', ') || ' — тест на 100% с первой попытки' else '' end;
    msg := msg || case when msg='' then '' else E'\n\n' end || part;
  end loop;
  return nullif(msg,'');
end $$;

create or replace function public.trainer_brief() returns void
language plpgsql security definer set search_path = public as $$
declare t text := public.trainer_brief_text();
begin if t is not null then perform public.tg_notify('Утренний брифинг тренерам' || E'\n\n' || t); end if; end $$;

-- ---------- старые вкладки без входа: запись прогресса от роли anon молча отбрасывается ----------
create or replace function public.drop_anon_progress() returns trigger
language plpgsql as $$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), current_setting('request.jwt.claims', true)::jsonb->>'role', current_user) = 'anon'
     and new.path like 'progress/%' then
    return null;
  end if;
  return new;
end $$;
drop trigger if exists drop_anon_progress on public.docs;
create trigger drop_anon_progress before insert on public.docs for each row execute function public.drop_anon_progress();

-- ---------- права: серверные функции недоступны с сайта ----------
revoke all on function public.tg_token(), public.tg_chat(), public.tg_notify(text, text),
  public.report_reminder(), public.report_reminder_text(),
  public.snapshot_create(text), public.snapshot_restore(bigint, text), public.snapshot_daily(),
  public.trainer_brief(), public.trainer_brief_text() from public, anon, authenticated;

-- ---------- расписание (pg_cron, время в UTC) ----------
-- 08:30 UTC = 11:30 МСК — напоминание об утреннем отчёте; 03:00 UTC — ежедневный снимок; 06:40 UTC = 09:40 МСК — брифинг.
select cron.schedule('start-report-reminder', '30 8 * * 1-5', 'select public.report_reminder()');
select cron.schedule('start-daily-snapshot',  '0 3 * * *',    'select public.snapshot_daily()');
select cron.schedule('start-trainer-brief',   '40 6 * * 1-5', 'select public.trainer_brief()');
