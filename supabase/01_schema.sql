-- =========================================================
-- «Базилік» — база даних Supabase (крок 5)
-- Файл 1 з 3: таблиці, права доступу, вхід за кодом.
-- Запуск: Supabase → SQL Editor → New query → вставити весь файл → Run.
-- Файл можна запускати повторно — він нічого не зламає.
-- =========================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------
-- 1. Таблиці меню (їх читають гості)
-- ---------------------------------------------------------
create table if not exists public.categories (
  id             text primary key,
  name_uk        text not null,
  name_en        text,
  chip_uk        text,
  chip_en        text,
  available_from text check (available_from ~ '^\d{2}:\d{2}$'),   -- напр. сніданки 11:00
  available_to   text check (available_to   ~ '^\d{2}:\d{2}$'),   -- … до 15:00
  hidden         boolean not null default false,
  sort           integer not null default 0
);

create table if not exists public.dishes (
  id             text primary key default ('d' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  category_id    text not null references public.categories(id) on update cascade on delete restrict,
  name_uk        text not null,
  name_en        text,
  description_uk text not null default '',
  description_en text not null default '',
  weight         text,                       -- null — вага не показується
  price          integer not null check (price >= 0),
  photo          text,                       -- посилання на фото
  is_hit         boolean not null default false,
  hit_sort       integer not null default 0,
  is_chef        boolean not null default false,
  is_new         boolean not null default false,
  in_stock       boolean not null default true,   -- стоп-лист
  hidden         boolean not null default false,
  sort           integer not null default 0,
  updated_at     timestamptz not null default now()
);
create index if not exists dishes_category_idx on public.dishes (category_id, sort);

create table if not exists public.opening_hours (
  day    smallint primary key check (day between 1 and 7),   -- 1 = понеділок … 7 = неділя
  open   text check (open  ~ '^\d{2}:\d{2}$'),
  close  text check (close ~ '^\d{2}:\d{2}$'),
  closed boolean not null default false
);

create table if not exists public.hours_exceptions (
  date    date primary key,
  open    text check (open  ~ '^\d{2}:\d{2}$'),
  close   text check (close ~ '^\d{2}:\d{2}$'),
  closed  boolean not null default false,
  note_uk text,
  note_en text
);

create table if not exists public.photos (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('cover', 'dish', 'logo')),
  dish_id    text references public.dishes(id) on delete cascade,
  path       text not null,
  url        text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  id         smallint primary key default 1 check (id = 1),   -- рівно один рядок
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------
-- 2. Службові таблиці (гостям і браузеру недоступні)
-- ---------------------------------------------------------
create table if not exists public.staff (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  role        text not null check (role in ('owner', 'manager')),
  code_hash   text not null,                 -- лише хеш bcrypt, ніколи не сам код
  active      boolean not null default true,
  must_change boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists public.staff_sessions (
  token_hash text primary key,               -- хеш токена сесії
  staff_id   uuid not null references public.staff(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.login_attempts (
  client       text primary key,             -- IP-адреса пристрою
  failed       integer not null default 0,
  locked_until timestamptz
);

create table if not exists public.audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  staff_id   uuid references public.staff(id) on delete set null,
  staff_name text,
  action     text not null,
  entity     text,
  entity_id  text,
  details    jsonb
);
create index if not exists audit_log_at_idx on public.audit_log (at desc);

-- ---------------------------------------------------------
-- 3. Права доступу (row level security)
--    Гості лише читають меню. Змінювати можна тільки через
--    серверні функції нижче, які перевіряють код персоналу.
-- ---------------------------------------------------------
alter table public.categories       enable row level security;
alter table public.dishes           enable row level security;
alter table public.opening_hours    enable row level security;
alter table public.hours_exceptions enable row level security;
alter table public.photos           enable row level security;
alter table public.settings         enable row level security;
alter table public.staff            enable row level security;
alter table public.staff_sessions   enable row level security;
alter table public.login_attempts   enable row level security;
alter table public.audit_log        enable row level security;

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on public.categories, public.dishes, public.opening_hours,
                public.hours_exceptions, public.photos, public.settings
  to anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['categories','dishes','opening_hours','hours_exceptions','photos','settings'] loop
    execute format('drop policy if exists "guests read" on public.%I', t);
    execute format('create policy "guests read" on public.%I for select to anon, authenticated using (true)', t);
  end loop;
end $$;
-- staff, staff_sessions, login_attempts, audit_log: жодної політики = жодного доступу через API.

-- ---------------------------------------------------------
-- 4. Службові функції
-- ---------------------------------------------------------

-- IP-адреса пристрою, з якого прийшов запит
create or replace function public._bz_client() returns text
language sql stable set search_path = public as $$
  select coalesce(
    nullif(trim(split_part(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ''), ',', 1)), ''),
    'unknown')
$$;

-- Хто увійшов: перевіряє токен сесії (12 годин) і що код ще активний
create or replace function public._bz_staff(p_token text) returns public.staff
language plpgsql stable security definer set search_path = public, extensions as $$
declare s public.staff;
begin
  select st.* into s
    from public.staff_sessions ss
    join public.staff st on st.id = ss.staff_id
   where ss.token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
     and ss.expires_at > now()
     and st.active;
  if not found then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
  return s;
end $$;

create or replace function public._bz_require_owner(s public.staff) returns void
language plpgsql as $$
begin
  if s.role <> 'owner' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end $$;

-- Запис у журнал змін
create or replace function public._bz_log(s public.staff, p_action text, p_entity text, p_entity_id text, p_details jsonb)
returns void
language sql security definer set search_path = public as $$
  insert into public.audit_log (staff_id, staff_name, action, entity, entity_id, details)
  values (s.id, s.name, p_action, p_entity, p_entity_id, p_details)
$$;

-- Лічильник помилок і блокування на 15 хвилин після 5 помилок поспіль
create or replace function public._bz_fail(p_client text) returns json
language plpgsql security definer set search_path = public as $$
declare a public.login_attempts;
begin
  insert into public.login_attempts as la (client, failed) values (p_client, 1)
  on conflict (client) do update set failed = la.failed + 1, locked_until = null
  returning * into a;
  if a.failed >= 5 then
    update public.login_attempts set failed = 0, locked_until = now() + interval '15 minutes' where client = p_client;
    return json_build_object('ok', false, 'error', 'locked', 'minutes', 15);
  end if;
  return json_build_object('ok', false, 'error', 'invalid', 'left', 5 - a.failed);
end $$;

create or replace function public._bz_locked(p_client text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('ok', false, 'error', 'locked',
         'minutes', ceil(extract(epoch from locked_until - now()) / 60))
    from public.login_attempts
   where client = p_client and locked_until > now()
$$;

-- ---------------------------------------------------------
-- 5. Вхід за кодом (пункт 8.1)
-- ---------------------------------------------------------

-- Увійти: повертає токен сесії або помилку «invalid» / «locked»
create or replace function public.bz_login(p_code text) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  c   text := public._bz_client();
  l   json := public._bz_locked(c);
  s   public.staff;
  tok text;
begin
  if l is not null then return l; end if;

  select * into s from public.staff
   where active and code_hash = crypt(coalesce(p_code, ''), code_hash)
   limit 1;
  if not found then
    return public._bz_fail(c);
  end if;

  delete from public.login_attempts where client = c;
  delete from public.staff_sessions where expires_at < now();

  tok := encode(gen_random_bytes(32), 'hex');
  insert into public.staff_sessions (token_hash, staff_id, expires_at)
  values (encode(digest(tok, 'sha256'), 'hex'), s.id, now() + interval '12 hours');

  perform public._bz_log(s, 'login', 'staff', s.id::text, null);
  return json_build_object('ok', true, 'token', tok, 'name', s.name, 'role', s.role, 'must_change', s.must_change);
end $$;

-- Хто я (перевірка, що сесія ще діє)
create or replace function public.bz_me(p_token text) returns json
language plpgsql stable security definer set search_path = public, extensions as $$
declare s public.staff := public._bz_staff(p_token);
begin
  return json_build_object('name', s.name, 'role', s.role, 'must_change', s.must_change);
end $$;

-- Вийти
create or replace function public.bz_logout(p_token text) returns void
language sql security definer set search_path = public, extensions as $$
  delete from public.staff_sessions where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
$$;

-- Змінити свій код (після першого входу — обов'язково)
create or replace function public.bz_change_code(p_token text, p_new text) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  s public.staff := public._bz_staff(p_token);
  c text := 'staff:' || s.id::text;
  l json := public._bz_locked(c);
begin
  if l is not null then return l; end if;
  if length(coalesce(p_new, '')) < 6 then
    return json_build_object('ok', false, 'error', 'too_short');
  end if;
  -- коди мають бути різними, бо вхід — лише за кодом
  if exists (select 1 from public.staff where id <> s.id and active and code_hash = crypt(p_new, code_hash)) then
    perform public._bz_fail(c);   -- захист від підбору чужих кодів
    return json_build_object('ok', false, 'error', 'taken');
  end if;

  update public.staff set code_hash = crypt(p_new, gen_salt('bf', 10)), must_change = false where id = s.id;
  delete from public.staff_sessions
   where staff_id = s.id and token_hash <> encode(digest(p_token, 'sha256'), 'hex');   -- вийти на інших пристроях
  perform public._bz_log(s, 'change_code', 'staff', s.id::text, null);
  return json_build_object('ok', true);
end $$;

-- ---------------------------------------------------------
-- 6. Перший код власника (і відновлення, якщо код забули)
--    Викликається ЛИШЕ в SQL Editor Supabase, з сайту — неможливо.
--    select public.bz_bootstrap_owner('Ім''я', 'ваш-код');
-- ---------------------------------------------------------
create or replace function public.bz_bootstrap_owner(p_name text, p_code text) returns text
language plpgsql volatile security definer set search_path = public, extensions as $$
declare oid uuid;
begin
  if length(coalesce(p_code, '')) < 6 then
    raise exception 'Код має бути не коротшим за 6 символів';
  end if;
  select id into oid from public.staff where role = 'owner' order by created_at limit 1;
  if oid is null then
    insert into public.staff (name, role, code_hash, must_change)
    values (p_name, 'owner', crypt(p_code, gen_salt('bf', 10)), true);
    return 'Власника створено. Після першого входу система попросить змінити код.';
  end if;
  update public.staff
     set name = p_name, code_hash = crypt(p_code, gen_salt('bf', 10)), must_change = true, active = true
   where id = oid;
  delete from public.staff_sessions where staff_id = oid;
  return 'Код власника оновлено. Після входу система попросить змінити його.';
end $$;

-- ---------------------------------------------------------
-- 7. Хто може викликати функції
-- ---------------------------------------------------------
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function public.bz_login(text)             to anon, authenticated;
grant execute on function public.bz_me(text)                to anon, authenticated;
grant execute on function public.bz_logout(text)            to anon, authenticated;
grant execute on function public.bz_change_code(text, text) to anon, authenticated;
-- bz_bootstrap_owner і службові _bz_* з сайту недоступні.
