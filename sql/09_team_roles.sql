-- 09. Режим «Сопровождение» (адаптация, ротации, 2С) и роли.
-- Выполнить ОДИН раз в SQL Editor: сначала в тестовом проекте, после проверки — в основном.
-- Повторный запуск безопасен.
--
-- Что меняется:
--  * Новая таблица team_roles: кто ещё, кроме тренеров стажировки, входит в «Сопровождение» (тренер, СВ, руководитель),
--    и кто администратор (полные права).
--  * Администратор — единственный, кто меняет настройки: материалы стажировки (content/*, кроме content/settings),
--    вопросы устных тестов (exam/*), тренажёры (sims/*) и настройки «Сопровождения» (tmset/*).
--    Остальные тренеры работают как раньше: группы, стажёры, эфир, перекличка, итоги, отчёты.
--    content/settings остаётся тренерам: туда пишутся почта тренера и шаблоны из «Отчётов и доступов».
--  * Данные «Сопровождения» хранятся в коллекциях tm* (tmemp, tmwk, tmad, tmrot, tm2c, tmimp, tmset).
--    Их видят и заполняют тренеры, СВ и руководители (кроме tmset — только чтение). Стажёры их не видят.

create table if not exists public.team_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','trainer','sv','ruk')),
  name text,
  created_at timestamptz not null default now()
);
alter table public.team_roles enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.team_roles where user_id = auth.uid() and role = 'admin');
$$;

create or replace function public.team_role() returns text
language sql stable security definer set search_path to 'public' as $$
  select role from public.team_roles where user_id = auth.uid();
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.team_roles where user_id = auth.uid())
      or exists (select 1 from public.trainers where user_id = auth.uid());
$$;

-- Выдать доступ к «Сопровождению» (только администратор). Аккаунт создаётся на сайте, здесь — только роль.
create or replace function public.admin_set_team_role(target uuid, new_role text, new_name text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'Только администратор выдаёт доступ к сопровождению'; end if;
  if target = auth.uid() then raise exception 'Свою роль так не поменять'; end if;
  if new_role is null then delete from public.team_roles where user_id = target; return; end if;
  if new_role not in ('trainer','sv','ruk') then raise exception 'Неизвестная роль'; end if;
  insert into public.team_roles (user_id, role, name) values (target, new_role, new_name)
    on conflict (user_id) do update set role = excluded.role, name = excluded.name;
end $$;

revoke execute on function public.admin_set_team_role(uuid, text, text) from public, anon;
grant execute on function public.admin_set_team_role(uuid, text, text) to authenticated;

drop policy if exists team_roles_read on public.team_roles;
create policy team_roles_read on public.team_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- Чтение документов: к прежним правилам добавлено «сотрудники сопровождения видят tm*».
drop policy if exists docs_select on public.docs;
create policy docs_select on public.docs for select to public using (
  (path = 'content/settings')
  or (select public.is_trainer())
  or ((select public.is_staff()) and col like 'tm%')
  or (path = 'interns/' || (select auth.uid())::text)
  or (path = 'requests/' || (select auth.uid())::text)
  or ((select public.is_intern()) and (
        (col = any (array['content','sims','live','groups']))
     or (path = any (array['interns/' || (select auth.uid())::text,
                           'progress/' || (select auth.uid())::text,
                           'feedback/' || (select auth.uid())::text]))))
);

-- Запись тренеров: всё, кроме настроек; настройки — только администратор.
drop policy if exists docs_trainer_write on public.docs;
create policy docs_trainer_write on public.docs for all to authenticated
  using ((select public.is_trainer()) and (
          (select public.is_admin())
       or not (col = any (array['exam','sims','tmset']) or (col = 'content' and path <> 'content/settings'))))
  with check ((select public.is_trainer()) and (
          (select public.is_admin())
       or not (col = any (array['exam','sims','tmset']) or (col = 'content' and path <> 'content/settings'))));

-- Запись СВ / руководителей / тренеров сопровождения без доступа к стажировке: только tm*, кроме настроек.
drop policy if exists docs_staff_write on public.docs;
create policy docs_staff_write on public.docs for all to authenticated
  using ((select public.is_staff()) and col like 'tm%' and col <> 'tmset')
  with check ((select public.is_staff()) and col like 'tm%' and col <> 'tmset');

-- Картинки слайдов загружает только администратор (это часть настройки).
drop policy if exists "slides trainer insert" on storage.objects;
drop policy if exists "slides trainer update" on storage.objects;
drop policy if exists "slides trainer delete" on storage.objects;
create policy "slides trainer insert" on storage.objects for insert to authenticated with check (bucket_id = 'slides' and (select public.is_admin()));
create policy "slides trainer update" on storage.objects for update to authenticated using (bucket_id = 'slides' and (select public.is_admin()));
create policy "slides trainer delete" on storage.objects for delete to authenticated using (bucket_id = 'slides' and (select public.is_admin()));

-- Администратор — аккаунт с логином admin.
insert into public.team_roles (user_id, role, name)
  select id, 'admin', 'Администратор' from auth.users where email = 'admin@start.local'
  on conflict (user_id) do update set role = 'admin';

-- Проверка: должна вернуть одну строку с ролью admin.
select u.email, r.role from public.team_roles r join auth.users u on u.id = r.user_id;
