-- 10. Логины и пароли ответственных «Сопровождения» — их видит только администратор.
-- Выполнить ОДИН раз в SQL Editor после 09_team_roles.sql: сначала в тестовом проекте, после проверки — в основном.
-- Повторный запуск безопасен.
--
-- Что меняется:
--  * Таблица team_creds: логин и пароль, выданные на сайте (кнопки «Создать вход» и «Новый пароль»).
--    Читать и писать её может только администратор — ни тренеры, ни СВ, ни стажёры её не видят.
--  * admin_team_creds() — список логинов и паролей (только администратор).
--  * admin_save_cred(login, pw) — сохранить пароль сразу после «Создать вход» (только администратор).
--  * admin_team_password(login, pw) — сменить пароль по логину и сохранить его (только администратор;
--    свой пароль и пароль другого администратора так не меняются).

create table if not exists public.team_creds (
  login text primary key,
  pw text not null,
  updated_at timestamptz not null default now()
);
alter table public.team_creds enable row level security;
-- политик нет: напрямую таблицу не читает никто, только через функции ниже.

create or replace function public.admin_team_creds() returns table(login text, pw text, updated_at timestamptz)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'Только администратор видит пароли'; end if;
  return query select c.login, c.pw, c.updated_at from public.team_creds c order by c.login;
end $$;

create or replace function public.admin_save_cred(new_login text, new_pw text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'Только администратор сохраняет пароли'; end if;
  if coalesce(new_login, '') = '' or length(coalesce(new_pw, '')) < 6 then raise exception 'Пустой логин или короткий пароль'; end if;
  insert into public.team_creds (login, pw, updated_at) values (lower(new_login), new_pw, now())
    on conflict (login) do update set pw = excluded.pw, updated_at = now();
end $$;

create or replace function public.admin_team_password(target_login text, new_pw text) returns void
language plpgsql security definer set search_path to 'public', 'extensions', 'auth' as $$
declare uid uuid;
begin
  if not public.is_admin() then raise exception 'Только администратор меняет пароли ответственных'; end if;
  if length(coalesce(new_pw, '')) < 6 then raise exception 'Пароль короче 6 символов'; end if;
  select id into uid from auth.users where email = lower(target_login) || '@start.local';
  if uid is null then raise exception 'Нет входа с таким логином'; end if;
  if uid = auth.uid() then raise exception 'Свой пароль так не поменять'; end if;
  if exists (select 1 from public.team_roles where user_id = uid and role = 'admin') then raise exception 'Пароль администратора так не меняется'; end if;
  update auth.users set encrypted_password = extensions.crypt(new_pw, extensions.gen_salt('bf')), updated_at = now() where id = uid;
  insert into public.team_creds (login, pw, updated_at) values (lower(target_login), new_pw, now())
    on conflict (login) do update set pw = excluded.pw, updated_at = now();
end $$;

revoke execute on function public.admin_team_creds(), public.admin_save_cred(text, text), public.admin_team_password(text, text) from public, anon;
grant execute on function public.admin_team_creds(), public.admin_save_cred(text, text), public.admin_team_password(text, text) to authenticated;

-- Проверка: должна вернуть три строки с именами функций.
select proname from pg_proc where proname in ('admin_team_creds','admin_save_cred','admin_team_password');
