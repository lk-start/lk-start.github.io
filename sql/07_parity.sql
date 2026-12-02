-- 07. Доводка до состояния оригинала (PROJECT_CONTEXT.md, раздел 10), чего нет в 01–06:
--   trainers.user_id → FK на auth.users; таймауты роли authenticator 8 с;
--   явные «стандартные гранты Supabase» — в новых проектах можно отключить автоматическую выдачу прав на новые таблицы.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.docs to anon, authenticated;
grant select on public.trainers to anon, authenticated;
grant select on public.progress_history to authenticated;
grant execute on function public.is_trainer(), public.is_intern(), public.apply_allowed() to anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'trainers_user_id_fkey') then
    alter table public.trainers
      add constraint trainers_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
  end if;
end $$;

alter role authenticator set statement_timeout = '8s';
alter role authenticator set lock_timeout = '8s';
notify pgrst, 'reload config';
