-- =========================================================
-- «Базилік» — серверні функції адмін-панелі (крок 6)
-- Запуск: Supabase → SQL Editor → вставити весь файл → Run.
-- Можна запускати повторно.
--
-- Кожна функція спершу перевіряє токен сесії (_bz_staff),
-- потім роль, і лише тоді змінює дані та пише журнал змін.
-- Права ролей (пункт 8.2):
--   власник  — усе, коди персоналу, журнал;
--   менеджер — меню, ціни, стоп-лист, фото, години, оголошення.
-- =========================================================

-- ---------------------------------------------------------
-- Допоміжні
-- ---------------------------------------------------------
create or replace function public._bz_t(v text) returns text
language sql immutable as $$ select nullif(trim(v), '') $$;

create or replace function public._bz_b(v text, d boolean) returns boolean
language sql immutable as $$ select coalesce(v::boolean, d) $$;

-- Що саме змінилося: {"поле": [було, стало]}
create or replace function public._bz_diff(a jsonb, b jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(k, jsonb_build_array(a -> k, b -> k)), '{}'::jsonb)
    from (select jsonb_object_keys(coalesce(a, '{}'::jsonb)) as k
          union
          select jsonb_object_keys(coalesce(b, '{}'::jsonb))) keys
   where k not in ('updated_at', 'sort', 'hit_sort')
     and (a -> k) is distinct from (b -> k)
$$;

create or replace function public._bz_time_ok(v text) returns boolean
language sql immutable as $$ select v is null or v ~ '^([01]\d|2[0-3]):[0-5]\d$' $$;

-- ---------------------------------------------------------
-- Категорії
-- ---------------------------------------------------------
create or replace function public.bz_save_category(p_token text, p jsonb) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  s   public.staff := public._bz_staff(p_token);
  cid text := public._bz_t(p ->> 'id');
  v_new boolean := cid is null;
  old jsonb; nw jsonb;
begin
  if public._bz_t(p ->> 'name_uk') is null then raise exception 'name_required'; end if;
  if not public._bz_time_ok(public._bz_t(p ->> 'available_from')) or not public._bz_time_ok(public._bz_t(p ->> 'available_to')) then
    raise exception 'time_invalid';
  end if;

  if v_new then
    cid := 'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    insert into public.categories (id, name_uk, name_en, chip_uk, chip_en, available_from, available_to, hidden, sort)
    values (cid, public._bz_t(p ->> 'name_uk'), public._bz_t(p ->> 'name_en'),
            public._bz_t(p ->> 'chip_uk'), public._bz_t(p ->> 'chip_en'),
            public._bz_t(p ->> 'available_from'), public._bz_t(p ->> 'available_to'),
            public._bz_b(p ->> 'hidden', false),
            coalesce((select max(sort) from public.categories), 0) + 1);
  else
    select to_jsonb(c) into old from public.categories c where id = cid;
    if old is null then raise exception 'not_found'; end if;
    update public.categories set
      name_uk = public._bz_t(p ->> 'name_uk'),
      name_en = public._bz_t(p ->> 'name_en'),
      chip_uk = public._bz_t(p ->> 'chip_uk'),
      chip_en = public._bz_t(p ->> 'chip_en'),
      available_from = public._bz_t(p ->> 'available_from'),
      available_to   = public._bz_t(p ->> 'available_to'),
      hidden = public._bz_b(p ->> 'hidden', hidden)
    where id = cid;
  end if;

  select to_jsonb(c) into nw from public.categories c where id = cid;
  perform public._bz_log(s, case when v_new then 'create' else 'update' end, 'category', cid,
    jsonb_build_object('name', nw ->> 'name_uk') || case when v_new then '{}'::jsonb else jsonb_build_object('changes', public._bz_diff(old, nw)) end);
  return json_build_object('ok', true, 'id', cid);
end $$;

create or replace function public.bz_delete_category(p_token text, p_id text) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  s public.staff := public._bz_staff(p_token);
  nm text; n int;
begin
  select name_uk into nm from public.categories where id = p_id;
  if nm is null then raise exception 'not_found'; end if;
  delete from public.dishes where category_id = p_id;
  get diagnostics n = row_count;
  delete from public.categories where id = p_id;
  perform public._bz_log(s, 'delete', 'category', p_id, jsonb_build_object('name', nm, 'dishes_deleted', n));
  return json_build_object('ok', true, 'dishes_deleted', n);
end $$;

create or replace function public.bz_reorder_categories(p_token text, p_ids jsonb) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare s public.staff := public._bz_staff(p_token);
begin
  update public.categories c set sort = x.ord
    from jsonb_array_elements_text(p_ids) with ordinality as x(id, ord)
   where c.id = x.id;
  perform public._bz_log(s, 'reorder', 'category', null, jsonb_build_object('order', p_ids));
  return json_build_object('ok', true);
end $$;

-- ---------------------------------------------------------
-- Страви
-- ---------------------------------------------------------
create or replace function public.bz_save_dish(p_token text, p jsonb) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  s   public.staff := public._bz_staff(p_token);
  did text := public._bz_t(p ->> 'id');
  v_new boolean := did is null;
  old jsonb; nw jsonb;
  pr int;
begin
  if public._bz_t(p ->> 'name_uk') is null then raise exception 'name_required'; end if;
  begin pr := (p ->> 'price')::int; exception when others then pr := null; end;
  if pr is null or pr < 0 then raise exception 'price_invalid'; end if;
  if not exists (select 1 from public.categories where id = p ->> 'category_id') then raise exception 'category_required'; end if;

  if v_new then
    insert into public.dishes (category_id, name_uk, name_en, description_uk, description_en, weight, price, photo,
                               is_hit, hit_sort, is_chef, is_new, in_stock, hidden, sort)
    values (p ->> 'category_id', public._bz_t(p ->> 'name_uk'), public._bz_t(p ->> 'name_en'),
            coalesce(trim(p ->> 'description_uk'), ''), coalesce(trim(p ->> 'description_en'), ''),
            public._bz_t(p ->> 'weight'), pr, public._bz_t(p ->> 'photo'),
            public._bz_b(p ->> 'is_hit', false),
            case when public._bz_b(p ->> 'is_hit', false) then coalesce((select max(hit_sort) from public.dishes), 0) + 1 else 0 end,
            public._bz_b(p ->> 'is_chef', false), public._bz_b(p ->> 'is_new', false),
            public._bz_b(p ->> 'in_stock', true), public._bz_b(p ->> 'hidden', false),
            coalesce((select max(sort) from public.dishes), 0) + 1)
    returning id into did;
  else
    select to_jsonb(d) into old from public.dishes d where id = did;
    if old is null then raise exception 'not_found'; end if;
    update public.dishes set
      category_id    = p ->> 'category_id',
      name_uk        = public._bz_t(p ->> 'name_uk'),
      name_en        = public._bz_t(p ->> 'name_en'),
      description_uk = coalesce(trim(p ->> 'description_uk'), ''),
      description_en = coalesce(trim(p ->> 'description_en'), ''),
      weight         = public._bz_t(p ->> 'weight'),
      price          = pr,
      hit_sort       = case when public._bz_b(p ->> 'is_hit', is_hit) and not is_hit
                            then coalesce((select max(hit_sort) from public.dishes), 0) + 1 else hit_sort end,
      is_hit         = public._bz_b(p ->> 'is_hit', is_hit),
      is_chef        = public._bz_b(p ->> 'is_chef', is_chef),
      is_new         = public._bz_b(p ->> 'is_new', is_new),
      in_stock       = public._bz_b(p ->> 'in_stock', in_stock),
      hidden         = public._bz_b(p ->> 'hidden', hidden),
      updated_at     = now()
    where id = did;
  end if;

  select to_jsonb(d) into nw from public.dishes d where id = did;
  perform public._bz_log(s, case when v_new then 'create' else 'update' end, 'dish', did,
    jsonb_build_object('name', nw ->> 'name_uk') ||
    case when v_new then jsonb_build_object('price', nw -> 'price')
         else jsonb_build_object('changes', public._bz_diff(old, nw)) end);
  return json_build_object('ok', true, 'id', did);
end $$;

create or replace function public.bz_delete_dish(p_token text, p_id text) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  s public.staff := public._bz_staff(p_token);
  old public.dishes;
begin
  delete from public.dishes where id = p_id returning * into old;
  if old.id is null then raise exception 'not_found'; end if;
  perform public._bz_log(s, 'delete', 'dish', p_id, jsonb_build_object('name', old.name_uk, 'price', old.price));
  return json_build_object('ok', true, 'photo', old.photo);
end $$;

-- Стоп-лист: «Немає в наявності»
create or replace function public.bz_set_stock(p_token text, p_id text, p_in_stock boolean) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  s public.staff := public._bz_staff(p_token);
  nm text;
begin
  update public.dishes set in_stock = p_in_stock, updated_at = now() where id = p_id returning name_uk into nm;
  if nm is null then raise exception 'not_found'; end if;
  perform public._bz_log(s, case when p_in_stock then 'in_stock' else 'out_of_stock' end, 'dish', p_id, jsonb_build_object('name', nm));
  return json_build_object('ok', true);
end $$;

-- Швидка зміна цін одним списком: [{"id":"d001","price":300}, …]
create or replace function public.bz_set_prices(p_token text, p jsonb) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  s public.staff := public._bz_staff(p_token);
  r record; n int := 0;
begin
  for r in
    select d.id, d.name_uk, d.price as old_price, (x ->> 'price')::int as new_price
      from jsonb_array_elements(p) x
      join public.dishes d on d.id = x ->> 'id'
     where (x ->> 'price')::int is distinct from d.price
  loop
    if r.new_price is null or r.new_price < 0 then raise exception 'price_invalid'; end if;
    update public.dishes set price = r.new_price, updated_at = now() where id = r.id;
    perform public._bz_log(s, 'price', 'dish', r.id, jsonb_build_object('name', r.name_uk, 'from', r.old_price, 'to', r.new_price));
    n := n + 1;
  end loop;
  return json_build_object('ok', true, 'changed', n);
end $$;

-- ---------------------------------------------------------
-- Години роботи
-- ---------------------------------------------------------
-- [{"day":1,"open":"11:00","close":"23:00","closed":false}, …]
create or replace function public.bz_save_hours(p_token text, p jsonb) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  s public.staff := public._bz_staff(p_token);
  old jsonb; nw jsonb; x jsonb;
begin
  select jsonb_agg(to_jsonb(h) order by day) into old from public.opening_hours h;
  for x in select * from jsonb_array_elements(p) loop
    if (x ->> 'day')::int not between 1 and 7 then raise exception 'day_invalid'; end if;
    if not public._bz_b(x ->> 'closed', false)
       and (public._bz_t(x ->> 'open') is null or public._bz_t(x ->> 'close') is null
            or not public._bz_time_ok(x ->> 'open') or not public._bz_time_ok(x ->> 'close')) then
      raise exception 'time_invalid';
    end if;
    insert into public.opening_hours (day, open, close, closed)
    values ((x ->> 'day')::int, public._bz_t(x ->> 'open'), public._bz_t(x ->> 'close'), public._bz_b(x ->> 'closed', false))
    on conflict (day) do update set open = excluded.open, close = excluded.close, closed = excluded.closed;
  end loop;
  select jsonb_agg(to_jsonb(h) order by day) into nw from public.opening_hours h;
  if old is distinct from nw then
    perform public._bz_log(s, 'update', 'hours', null, jsonb_build_object('from', old, 'to', nw));
  end if;
  return json_build_object('ok', true);
end $$;

-- Винятки на дати (свята, скорочені дні, тимчасове закриття)
create or replace function public.bz_save_exception(p_token text, p jsonb) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  s public.staff := public._bz_staff(p_token);
  dt date;
begin
  begin dt := (p ->> 'date')::date; exception when others then dt := null; end;
  if dt is null then raise exception 'date_invalid'; end if;
  if not public._bz_b(p ->> 'closed', false)
     and (public._bz_t(p ->> 'open') is null or public._bz_t(p ->> 'close') is null
          or not public._bz_time_ok(p ->> 'open') or not public._bz_time_ok(p ->> 'close')) then
    raise exception 'time_invalid';
  end if;
  insert into public.hours_exceptions (date, open, close, closed, note_uk, note_en)
  values (dt, public._bz_t(p ->> 'open'), public._bz_t(p ->> 'close'), public._bz_b(p ->> 'closed', false),
          public._bz_t(p ->> 'note_uk'), public._bz_t(p ->> 'note_en'))
  on conflict (date) do update set open = excluded.open, close = excluded.close, closed = excluded.closed,
                                  note_uk = excluded.note_uk, note_en = excluded.note_en;
  perform public._bz_log(s, 'save', 'hours_exception', dt::text, p);
  return json_build_object('ok', true);
end $$;

create or replace function public.bz_delete_exception(p_token text, p_date date) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare s public.staff := public._bz_staff(p_token);
begin
  delete from public.hours_exceptions where date = p_date;
  perform public._bz_log(s, 'delete', 'hours_exception', p_date::text, null);
  return json_build_object('ok', true);
end $$;

-- ---------------------------------------------------------
-- Інформація про заклад і тексти (settings)
-- Менеджер може змінювати лише оголошення й фото обкладинки.
-- ---------------------------------------------------------
create or replace function public.bz_save_settings(p_token text, p jsonb) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  s public.staff := public._bz_staff(p_token);
  allowed text[] := array['name','sub','logo','tagline_uk','tagline_en','address_uk','address_short_uk',
                          'phone','phone_display','maps_url','instagram','facebook','wifi','accessible',
                          'cover_photo','announcement','stop_list_mode'];
  manager_allowed text[] := array['announcement','cover_photo'];
  k text; clean jsonb := '{}'::jsonb; old jsonb; nw jsonb;
begin
  for k in select jsonb_object_keys(p) loop
    if not (k = any(allowed)) then raise exception 'field_invalid'; end if;
    if s.role <> 'owner' and not (k = any(manager_allowed)) then raise exception 'forbidden' using errcode = '42501'; end if;
    clean := clean || jsonb_build_object(k, p -> k);
  end loop;
  if clean ? 'stop_list_mode' and not (clean ->> 'stop_list_mode' in ('grey', 'hide')) then raise exception 'field_invalid'; end if;

  select data into old from public.settings where id = 1;
  insert into public.settings (id, data) values (1, clean)
  on conflict (id) do update set data = public.settings.data || excluded.data, updated_at = now();
  select data into nw from public.settings where id = 1;
  if public._bz_diff(old, nw) <> '{}'::jsonb then
    perform public._bz_log(s, 'update', 'settings', null, jsonb_build_object('changes', public._bz_diff(old, nw)));
  end if;
  return json_build_object('ok', true);
end $$;

-- ---------------------------------------------------------
-- Фото: файл завантажує адмінка у сховище «photos»,
-- а ця функція записує посилання (обкладинка, логотип, страва).
-- Повертає шлях старого файлу, щоб адмінка його видалила.
-- ---------------------------------------------------------
create or replace function public.bz_set_photo(p_token text, p_kind text, p_dish_id text, p_path text, p_url text) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  s public.staff := public._bz_staff(p_token);
  old_path text; nm text;
begin
  if p_kind not in ('cover', 'dish', 'logo') then raise exception 'field_invalid'; end if;
  if p_kind = 'logo' and s.role <> 'owner' then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_kind = 'dish' then
    select name_uk into nm from public.dishes where id = p_dish_id;
    if nm is null then raise exception 'not_found'; end if;
  end if;

  delete from public.photos
   where kind = p_kind and (p_kind <> 'dish' or dish_id = p_dish_id)
  returning path into old_path;

  if p_path is not null then
    insert into public.photos (kind, dish_id, path, url)
    values (p_kind, case when p_kind = 'dish' then p_dish_id end, p_path, p_url);
  end if;

  if p_kind = 'dish' then
    update public.dishes set photo = p_url, updated_at = now() where id = p_dish_id;
  elsif p_kind = 'cover' then
    update public.settings set data = data || jsonb_build_object('cover_photo', p_url), updated_at = now() where id = 1;
  else
    update public.settings set data = data || jsonb_build_object('logo', p_url), updated_at = now() where id = 1;
  end if;

  perform public._bz_log(s, case when p_path is null then 'photo_remove' else 'photo' end, p_kind, p_dish_id,
                         jsonb_build_object('name', nm));
  return json_build_object('ok', true, 'old_path', old_path);
end $$;

-- ---------------------------------------------------------
-- Персонал (лише власник)
-- ---------------------------------------------------------
create or replace function public.bz_staff_list(p_token text) returns json
language plpgsql stable security definer set search_path = public, extensions as $$
declare s public.staff := public._bz_staff(p_token);
begin
  perform public._bz_require_owner(s);
  return coalesce((select json_agg(json_build_object(
            'id', id, 'name', name, 'role', role, 'active', active,
            'must_change', must_change, 'created_at', created_at, 'me', id = s.id) order by role desc, created_at)
          from public.staff), '[]'::json);
end $$;

create or replace function public.bz_staff_save(p_token text, p jsonb) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  s    public.staff := public._bz_staff(p_token);
  sid  uuid := nullif(p ->> 'id', '')::uuid;
  code text := p ->> 'code';
  nm   text := public._bz_t(p ->> 'name');
  rl   text := coalesce(p ->> 'role', 'manager');
  act  boolean := public._bz_b(p ->> 'active', true);
begin
  perform public._bz_require_owner(s);
  if nm is null then raise exception 'name_required'; end if;
  if rl not in ('owner', 'manager') then raise exception 'field_invalid'; end if;
  if code is not null then
    if length(code) < 6 then raise exception 'too_short'; end if;
    if exists (select 1 from public.staff where active and id is distinct from sid and code_hash = crypt(code, code_hash)) then
      raise exception 'taken';
    end if;
  end if;

  if sid is null then
    if code is null then raise exception 'too_short'; end if;
    insert into public.staff (name, role, code_hash, active, must_change)
    values (nm, rl, crypt(code, gen_salt('bf', 10)), true, true)
    returning id into sid;
    perform public._bz_log(s, 'create', 'staff', sid::text, jsonb_build_object('name', nm, 'role', rl));
  else
    if sid = s.id and (rl <> 'owner' or not act) then raise exception 'self_lockout'; end if;
    update public.staff set name = nm, role = rl, active = act,
           code_hash   = case when code is not null then crypt(code, gen_salt('bf', 10)) else code_hash end,
           must_change = case when code is not null then true else must_change end
     where id = sid;
    if not found then raise exception 'not_found'; end if;
    if code is not null or not act then
      delete from public.staff_sessions where staff_id = sid;   -- новий код або вимкнено — вийти з усіх пристроїв
    end if;
    perform public._bz_log(s, case when code is not null then 'reset_code' else 'update' end, 'staff', sid::text,
                           jsonb_build_object('name', nm, 'role', rl, 'active', act));
  end if;
  return json_build_object('ok', true, 'id', sid);
end $$;

-- Журнал змін (лише власник)
create or replace function public.bz_audit(p_token text, p_limit int default 200) returns json
language plpgsql stable security definer set search_path = public, extensions as $$
declare s public.staff := public._bz_staff(p_token);
begin
  perform public._bz_require_owner(s);
  return coalesce((select json_agg(a) from (
           select at, staff_name, action, entity, entity_id, details
             from public.audit_log order by at desc limit least(greatest(p_limit, 1), 1000)) a), '[]'::json);
end $$;

-- ---------------------------------------------------------
-- Сховище фото: публічне читання, запис — лише з дійсним токеном
-- (адмінка передає його в заголовку x-staff-token)
-- ---------------------------------------------------------
create or replace function public._bz_header_staff_ok() returns boolean
language plpgsql stable security definer set search_path = public, extensions as $$
declare t text := nullif(current_setting('request.headers', true), '')::json ->> 'x-staff-token';
begin
  return t is not null and exists (
    select 1 from public.staff_sessions ss join public.staff st on st.id = ss.staff_id
     where ss.token_hash = encode(digest(t, 'sha256'), 'hex') and ss.expires_at > now() and st.active);
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
                               allowed_mime_types = excluded.allowed_mime_types;

-- прибрати тимчасову перевірку заголовка, якщо вона була
drop policy if exists "bz header test"     on storage.objects;
drop policy if exists "bz header test del" on storage.objects;
drop policy if exists "bz header test sel" on storage.objects;
drop function if exists public._bz_header_test();

drop policy if exists "bz photos read"   on storage.objects;
drop policy if exists "bz photos insert" on storage.objects;
drop policy if exists "bz photos delete" on storage.objects;
create policy "bz photos read"   on storage.objects for select to anon, authenticated using (bucket_id = 'photos');
create policy "bz photos insert" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'photos' and public._bz_header_staff_ok());
create policy "bz photos delete" on storage.objects for delete to anon, authenticated
  using (bucket_id = 'photos' and public._bz_header_staff_ok());

-- ---------------------------------------------------------
-- Хто може викликати
-- ---------------------------------------------------------
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.bz_login(text), public.bz_me(text), public.bz_logout(text), public.bz_change_code(text, text),
  public.bz_save_category(text, jsonb), public.bz_delete_category(text, text), public.bz_reorder_categories(text, jsonb),
  public.bz_save_dish(text, jsonb), public.bz_delete_dish(text, text), public.bz_set_stock(text, text, boolean),
  public.bz_set_prices(text, jsonb), public.bz_save_hours(text, jsonb), public.bz_save_exception(text, jsonb),
  public.bz_delete_exception(text, date), public.bz_save_settings(text, jsonb),
  public.bz_set_photo(text, text, text, text, text),
  public.bz_staff_list(text), public.bz_staff_save(text, jsonb), public.bz_audit(text, int),
  public._bz_header_staff_ok()
to anon, authenticated;
