-- История прогресса стажёров: снимок предыдущей версии при изменении (не чаще раза в 15 минут,
-- и всегда — если прогресс заметно «похудел» или удаляется). Хранится 45 дней.
create table if not exists public.progress_history (
  id bigserial primary key,
  path text not null,
  data jsonb not null,
  saved_at timestamptz not null default now(),
  reason text
);
create index if not exists progress_history_path_idx on public.progress_history (path, saved_at desc);
alter table public.progress_history enable row level security;
drop policy if exists progress_history_trainer_read on public.progress_history;
create policy progress_history_trainer_read on public.progress_history for select to authenticated using ((select public.is_trainer()));
revoke insert, update, delete on public.progress_history from anon, authenticated;

create or replace function public.progress_snapshot() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare last timestamptz; shrink boolean := false;
begin
  if tg_op = 'UPDATE' then
    if (old.data - 'seen' - 'pres' - 'roll') = (new.data - 'seen' - 'pres' - 'roll') then return null; end if;
    shrink := length(new.data::text) < length(old.data::text) * 0.8;
  end if;
  select max(saved_at) into last from public.progress_history where path = old.path;
  if tg_op = 'DELETE' or shrink or last is null or last < now() - interval '15 minutes' then
    insert into public.progress_history (path, data, reason)
    values (old.path, old.data, case when tg_op = 'DELETE' then 'перед удалением' when shrink then 'перед уменьшением' else 'автоснимок' end);
    delete from public.progress_history where path = old.path and saved_at < now() - interval '45 days';
  end if;
  return null;
end $$;

drop trigger if exists docs_progress_history on public.docs;
create trigger docs_progress_history after update or delete on public.docs
  for each row when (old.col = 'progress') execute function public.progress_snapshot();

-- Список снимков для карты стажёра (только тренер)
create or replace function public.progress_history_list(target uuid)
returns table (id bigint, saved_at timestamptz, reason text, items int, tests int, size int)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_trainer() then raise exception 'Только для тренера'; end if;
  return query
    select h.id, h.saved_at, h.reason,
      (select count(*)::int from jsonb_object_keys(case when jsonb_typeof(h.data->'items')='object' then h.data->'items' else '{}'::jsonb end)),
      (select count(*)::int from jsonb_object_keys(case when jsonb_typeof(h.data->'tests')='object' then h.data->'tests' else '{}'::jsonb end)),
      length(h.data::text)
    from public.progress_history h where h.path = 'progress/' || target::text
    order by h.saved_at desc limit 60;
end $$;

-- Восстановление прогресса из снимка (только тренер; текущая версия сама уйдёт в историю)
create or replace function public.admin_restore_progress(hist_id bigint) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare h record;
begin
  if not public.is_trainer() then raise exception 'Только тренер может восстанавливать прогресс'; end if;
  select * into h from public.progress_history where id = hist_id;
  if h is null then raise exception 'Снимок не найден'; end if;
  insert into public.progress_history (path, data, reason)
    select path, data, 'перед восстановлением' from public.docs where path = h.path;
  insert into public.docs (path, data, updated_at) values (h.path, h.data, now())
    on conflict (path) do update set data = excluded.data, updated_at = now();
  return h.data;
end $$;

revoke execute on function public.progress_history_list(uuid), public.admin_restore_progress(bigint) from public, anon;
grant execute on function public.progress_history_list(uuid), public.admin_restore_progress(bigint) to authenticated;
revoke execute on function public.progress_snapshot() from public, anon, authenticated;

-- Стартовый снимок текущего прогресса всех стажёров
insert into public.progress_history (path, data, reason)
  select path, data, 'стартовый снимок' from public.docs where col = 'progress';
