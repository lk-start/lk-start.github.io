-- 11. «Создать вход» с ролью «Тренер» даёт и стажировку, и сопровождение.
-- admin_set_team_role теперь ещё добавляет человека в public.trainers (роль «Тренер»)
-- или убирает оттуда (СВ, руководитель, снятие доступа). Администратора не трогает.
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
  if new_role not in ('trainer','sv','ruk') then raise exception 'Неизвестная роль'; end if;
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

-- проверка
select proname from pg_proc where proname = 'admin_set_team_role';
