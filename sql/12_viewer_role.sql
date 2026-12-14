-- 12. Роль «Наблюдатель» (view): руководители смотрят весь сайт — стажировку и «Сопровождение», — но ничего не меняют.
-- Выполнить ОДИН раз в SQL Editor после 09–11: сначала в тестовом проекте, после проверки — в основном.
-- Повторный запуск безопасен.
--
-- Что меняется:
--  * team_roles.role допускает 'view'.
--  * is_viewer() — «я наблюдатель».
--  * is_staff() больше не считает наблюдателя сотрудником сопровождения: иначе политика docs_staff_write
--    дала бы ему запись в tm*.
--  * docs_viewer_read — наблюдатель читает все документы, кроме резервных копий (backup/*).
--    Политик записи для него нет: база отклонит любое изменение, даже если на сайте осталась кнопка.
--  * Наблюдатель читает историю прогресса (progress_history), но не восстанавливает её.
--  * admin_set_team_role принимает роль 'view' (кнопка «Создать вход» у администратора).
--  * Заявку («Подать заявку») с аккаунта наблюдателя подать нельзя.

alter table public.team_roles drop constraint if exists team_roles_role_check;
alter table public.team_roles add constraint team_roles_role_check check (role in ('admin','trainer','sv','ruk','view'));

create or replace function public.is_viewer() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.team_roles where user_id = auth.uid() and role = 'view');
$$;
revoke execute on function public.is_viewer() from public, anon;
grant execute on function public.is_viewer() to authenticated;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.team_roles where user_id = auth.uid() and role <> 'view')
      or exists (select 1 from public.trainers where user_id = auth.uid());
$$;

drop policy if exists docs_viewer_read on public.docs;
create policy docs_viewer_read on public.docs for select to authenticated
  using ((select public.is_viewer()) and col <> 'backup');

drop policy if exists progress_history_viewer_read on public.progress_history;
create policy progress_history_viewer_read on public.progress_history for select to authenticated
  using ((select public.is_viewer()));

create or replace function public.progress_history_list(target uuid)
returns table (id bigint, saved_at timestamptz, reason text, items int, tests int, size int)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not (public.is_trainer() or public.is_viewer()) then raise exception 'Только для тренера'; end if;
  return query
    select h.id, h.saved_at, h.reason,
      (select count(*)::int from jsonb_object_keys(case when jsonb_typeof(h.data->'items')='object' then h.data->'items' else '{}'::jsonb end)),
      (select count(*)::int from jsonb_object_keys(case when jsonb_typeof(h.data->'tests')='object' then h.data->'tests' else '{}'::jsonb end)),
      length(h.data::text)
    from public.progress_history h where h.path = 'progress/' || target::text
    order by h.saved_at desc limit 60;
end $$;
revoke execute on function public.progress_history_list(uuid) from public, anon;
grant execute on function public.progress_history_list(uuid) to authenticated;

drop policy if exists docs_apply_ins on public.docs;
create policy docs_apply_ins on public.docs for insert to authenticated
  with check (path = 'requests/' || auth.uid()::text and (data->>'status') = 'pending' and public.apply_allowed()
              and not exists (select 1 from public.trainers where trainers.user_id = auth.uid())
              and not exists (select 1 from public.team_roles where team_roles.user_id = auth.uid()));

create or replace function public.admin_set_team_role(target uuid, new_role text, new_name text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'Только администратор выдаёт доступ к сопровождению'; end if;
  if target = auth.uid() then raise exception 'Свою роль так не поменять'; end if;
  if exists (select 1 from public.team_roles where user_id = target and role = 'admin') then raise exception 'Роль администратора так не меняется'; end if;
  if new_role is null then
    delete from public.team_roles where user_id = target;
    delete from public.trainers where user_id = target;
    return;
  end if;
  if new_role not in ('trainer','sv','ruk','view') then raise exception 'Неизвестная роль'; end if;
  insert into public.team_roles (user_id, role, name) values (target, new_role, new_name)
    on conflict (user_id) do update set role = excluded.role, name = excluded.name;
  if new_role = 'trainer' then
    insert into public.trainers (user_id) values (target) on conflict (user_id) do nothing;
  else
    delete from public.trainers where user_id = target;
  end if;
end $$;
revoke execute on function public.admin_set_team_role(uuid, text, text) from public, anon;
grant execute on function public.admin_set_team_role(uuid, text, text) to authenticated;

-- проверка: должны вернуться is_viewer и строка с ограничением роли, где есть 'view'
select proname from pg_proc where proname = 'is_viewer';
select pg_get_constraintdef(oid) from pg_constraint where conname = 'team_roles_role_check';
