-- 13. «Нормы ответственных»: каждый видит только свои цифры, администратор и наблюдатели — все.
-- Выполнить ОДИН раз в SQL Editor после 09–12: сначала в тестовом проекте, после проверки — в основном.
-- Повторный запуск безопасен. Данные не меняются, остальные разделы работают как раньше.
--
-- Что меняется:
--  * Цифры лежат в документах tmnr/<понедельник>~<id ответственного>.
--  * tm_me() — id ответственного из «Настройки», к которому привязан вход.
--  * Правила ниже — ОГРАНИЧИВАЮЩИЕ (restrictive): они действуют поверх прежних и касаются только tmnr и его резервных копий.
--    Читает администратор, наблюдатель и сам человек; меняет только администратор.

create or replace function public.tm_me() returns text
language sql stable security definer set search_path to 'public' as $$
  select p.value->>'id'
  from public.docs d
  cross join lateral jsonb_array_elements(case when jsonb_typeof(d.data->'people') = 'array' then d.data->'people' else '[]'::jsonb end)
    with ordinality as p(value, n)
  join auth.users u on u.id = auth.uid()
  where d.path = 'tmset/main'
    and coalesce(trim(p.value->>'login'), '') <> ''
    and lower(u.email) = case when position('@' in p.value->>'login') > 0 then lower(trim(p.value->>'login'))
                              else lower(trim(p.value->>'login')) || '@start.local' end
  order by p.n limit 1;
$$;
revoke execute on function public.tm_me() from public, anon;
grant execute on function public.tm_me() to authenticated;

drop policy if exists docs_norms_read on public.docs;
create policy docs_norms_read on public.docs as restrictive for select to authenticated using (
  (path not like 'tmnr/%' and path not like 'backup/tmnr~%')
  or (select public.is_admin())
  or (path like 'tmnr/%' and ((select public.is_viewer()) or split_part(path, '~', 2) = (select public.tm_me())))
);

drop policy if exists docs_norms_ins on public.docs;
create policy docs_norms_ins on public.docs as restrictive for insert to authenticated
  with check ((path not like 'tmnr/%' and path not like 'backup/tmnr~%') or (select public.is_admin()));

drop policy if exists docs_norms_upd on public.docs;
create policy docs_norms_upd on public.docs as restrictive for update to authenticated
  using ((path not like 'tmnr/%' and path not like 'backup/tmnr~%') or (select public.is_admin()))
  with check ((path not like 'tmnr/%' and path not like 'backup/tmnr~%') or (select public.is_admin()));

drop policy if exists docs_norms_del on public.docs;
create policy docs_norms_del on public.docs as restrictive for delete to authenticated
  using ((path not like 'tmnr/%' and path not like 'backup/tmnr~%') or (select public.is_admin()));

-- Проверка: должны вернуться 4 строки с permissive = RESTRICTIVE.
select policyname, permissive, cmd from pg_policies where tablename = 'docs' and policyname like 'docs_norms_%' order by 1;
