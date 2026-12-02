-- 06 (необязательно). Блокировка отдельных IP на уровне Data API.
-- В оригинале включено: функция вызывается PostgREST перед каждым запросом
-- (настройка роли authenticator: pgrst.db_pre_request = public.check_blocked_ip).
-- В новой установке список адресов должен быть пустым; заполняйте только при необходимости.
create schema if not exists private;
create table if not exists private.blocked_ips (
  ip text primary key,
  note text,
  created_at timestamptz default now()
);
revoke all on schema private from anon, authenticated;

create or replace function public.check_blocked_ip() returns void
language plpgsql security definer set search_path to '' as $function$
declare h json; v_ip text;
begin
  h := nullif(current_setting('request.headers', true), '')::json;
  if h is null then return; end if;
  v_ip := trim(coalesce(h->>'cf-connecting-ip', split_part(h->>'x-forwarded-for', ',', 1)));
  if v_ip <> '' and exists (select 1 from private.blocked_ips b where b.ip = v_ip) then
    raise sqlstate 'PGRST' using message = '{"code":"blocked","message":"Access denied"}', detail = '{"status":403,"headers":{}}';
  end if;
end $function$;

alter role authenticator set pgrst.db_pre_request = 'public.check_blocked_ip';
notify pgrst, 'reload config';
