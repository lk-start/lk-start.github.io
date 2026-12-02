-- Копия структуры рабочей базы ЛК «Старт» для тестового проекта (без данных)
create table if not exists public.trainers (
  user_id uuid primary key
);
create table if not exists public.docs (
  path text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  col text generated always as (split_part(path, '/', 1)) stored
);
create index if not exists docs_col_idx on public.docs (col);
alter table public.docs replica identity full;
alter table public.docs enable row level security;
alter table public.trainers enable row level security;

create or replace function public.is_trainer() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.trainers where user_id = auth.uid());
$$;

create or replace function public.is_intern() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select auth.uid() is not null
     and exists (select 1 from public.docs
                  where path = 'interns/' || auth.uid()::text
                    and coalesce((data->>'suspended')::boolean, false) = false);
$$;

create or replace function public.apply_allowed() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select data->>'allowApply' from public.docs where path = 'content/settings'), 'true') <> 'false';
$$;

create or replace function public.admin_delete_user(target uuid) returns void
language plpgsql security definer set search_path to 'public', 'auth' as $$
begin
  if not public.is_trainer() then raise exception 'Только тренер может удалять стажёров'; end if;
  if exists (select 1 from public.trainers where user_id = target) then raise exception 'Тренера так не удалить'; end if;
  delete from public.docs where path in ('interns/' || target::text, 'progress/' || target::text, 'feedback/' || target::text, 'requests/' || target::text);
  delete from auth.users where id = target;
end $$;

create or replace function public.admin_set_password(target uuid, new_password text) returns void
language plpgsql security definer set search_path to 'public', 'extensions', 'auth' as $$
begin
  if not public.is_trainer() then raise exception 'Только тренер может менять пароли'; end if;
  if length(new_password) < 6 then raise exception 'Пароль короче 6 символов'; end if;
  if exists (select 1 from public.trainers where user_id = target) then raise exception 'Пароль тренера так не меняется'; end if;
  update auth.users set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf')), updated_at = now() where id = target;
end $$;

create or replace function public.admin_set_suspended(target uuid, flag boolean) returns void
language plpgsql security definer set search_path to 'public', 'auth' as $$
begin
  if not public.is_trainer() then raise exception 'Только тренер может приостанавливать доступ'; end if;
  if exists (select 1 from public.trainers where user_id = target) then raise exception 'Тренера так не приостановить'; end if;
  update auth.users set banned_until = case when flag then '2999-12-31 00:00:00+00'::timestamptz else null end, updated_at = now() where id = target;
  update public.docs set data = jsonb_set(data, '{suspended}', to_jsonb(flag)), updated_at = now() where path = 'interns/' || target::text;
end $$;

revoke execute on function public.admin_delete_user(uuid), public.admin_set_password(uuid, text), public.admin_set_suspended(uuid, boolean) from public, anon;
grant execute on function public.admin_delete_user(uuid), public.admin_set_password(uuid, text), public.admin_set_suspended(uuid, boolean) to authenticated;

create policy docs_select on public.docs for select to public using (
  (path = 'content/settings') or is_trainer()
  or (path = 'interns/' || auth.uid()::text) or (path = 'requests/' || auth.uid()::text)
  or (is_intern() and ((col = any (array['content','sims','live','groups']))
      or (path = any (array['interns/' || auth.uid()::text, 'progress/' || auth.uid()::text, 'feedback/' || auth.uid()::text]))))
);
create policy docs_trainer_write on public.docs for all to authenticated using (is_trainer()) with check (is_trainer());
create policy docs_intern_progress_ins on public.docs for insert to authenticated
  with check (is_intern() and path = 'progress/' || auth.uid()::text);
create policy docs_intern_progress_upd on public.docs for update to authenticated
  using (is_intern() and path = 'progress/' || auth.uid()::text)
  with check (is_intern() and path = 'progress/' || auth.uid()::text);
create policy docs_intern_survey_ins on public.docs for insert to authenticated
  with check (is_intern() and col = 'surveys');
create policy docs_apply_ins on public.docs for insert to authenticated
  with check (path = 'requests/' || auth.uid()::text and (data->>'status') = 'pending' and apply_allowed()
              and not exists (select 1 from public.trainers where trainers.user_id = auth.uid()));

insert into storage.buckets (id, name, public) values ('slides', 'slides', true) on conflict (id) do nothing;
create policy "slides read" on storage.objects for select to public using (bucket_id = 'slides');
create policy "slides trainer insert" on storage.objects for insert to authenticated with check (bucket_id = 'slides' and is_trainer());
create policy "slides trainer update" on storage.objects for update to authenticated using (bucket_id = 'slides' and is_trainer());
create policy "slides trainer delete" on storage.objects for delete to authenticated using (bucket_id = 'slides' and is_trainer());

alter publication supabase_realtime add table public.docs;
