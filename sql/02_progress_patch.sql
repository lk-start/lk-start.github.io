-- 1) Глубокое объединение JSON (как deepMerge на сайте: объекты сливаются, остальное заменяется)
create or replace function public.jsonb_deep_merge(a jsonb, b jsonb) returns jsonb
language plpgsql immutable set search_path to '' as $$
declare k text; r jsonb;
begin
  if a is null or jsonb_typeof(a) <> 'object' or b is null or jsonb_typeof(b) <> 'object' then
    return b;
  end if;
  r := a;
  for k in select jsonb_object_keys(b) loop
    if jsonb_typeof(b->k) = 'object' and jsonb_typeof(r->k) = 'object' then
      r := jsonb_set(r, array[k], public.jsonb_deep_merge(r->k, b->k));
    elsif jsonb_typeof(b->k) = 'object' then
      r := jsonb_set(r, array[k], public.jsonb_deep_merge('{}'::jsonb, b->k));
    else
      r := jsonb_set(r, array[k], b->k);
    end if;
  end loop;
  return r;
end $$;

-- 2) Частичное сохранение прогресса стажёра: сервер сам объединяет изменение с тем, что уже лежит в базе
create or replace function public.progress_patch(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); res jsonb;
begin
  if uid is null or not public.is_intern() then raise exception 'Нет прав на сохранение прогресса'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Неверные данные'; end if;
  insert into public.docs as d (path, data, updated_at)
  values ('progress/' || uid::text,
          public.jsonb_deep_merge('{"items":{},"tests":{},"notes":{}}'::jsonb, p), now())
  on conflict (path) do update
    set data = public.jsonb_deep_merge(d.data, p), updated_at = now()
  returning d.data into res;
  return res;
end $$;

revoke execute on function public.progress_patch(jsonb) from public, anon;
grant execute on function public.progress_patch(jsonb) to authenticated;
grant execute on function public.jsonb_deep_merge(jsonb, jsonb) to authenticated;
