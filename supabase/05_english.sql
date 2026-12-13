-- =========================================================
-- «Базилік» — англійська версія меню (13.12.2026)
-- Назви категорій і страв, гасло, адреса, оголошення англійською.
-- Запускати один раз у Supabase → SQL Editor. Повторний запуск безпечний.
-- Надалі англійські назви редагуються в адмінці (поле «Назва англійською»).
-- =========================================================
begin;

-- ---------- Категорії: повна назва + коротка для стрічки ----------
update public.categories c set name_en = v.name_en, chip_en = v.chip_en
from (values
  ('chef',       'Chef’s specials',          'Chef’s specials'),
  ('breakfast',  'Breakfast',                'Breakfast'),
  ('starters',   'Starters',                 'Starters'),
  ('bruschetta', 'Bruschetta',               'Bruschetta'),
  ('salads',     'Salads',                   'Salads'),
  ('soups',      'Soups',                    'Soups'),
  ('pasta',      'Homemade pasta',           'Pasta'),
  ('pizza',      'Wood-fired pizza',         'Pizza'),
  ('meat',       'Meat dishes',              'Meat'),
  ('pans',       'Skillets',                 'Skillets'),
  ('quesadilla', 'Quesadillas',              'Quesadillas'),
  ('fish',       'Fish & seafood',           'Fish & seafood'),
  ('sides',      'Sides',                    'Sides'),
  ('desserts',   'Desserts',                 'Desserts'),
  ('bar',        'Bar',                      'Bar'),
  ('wine',       'Wine list',                'Wine')
) as v(id, name_en, chip_en)
where c.id = v.id;

-- ---------- Страви ----------
update public.dishes d set name_en = v.name_en
from (values
  ('d002', 'Olivier salad with ham'),
  ('d003', 'Tuna tartare with mango chutney and avocado cream'),
  ('d004', 'Salade niçoise'),
  ('d005', 'Tuna steak on a bed of vegetables'),
  ('d006', 'Chalagach pork ribs with truffle mash and pepper sauce'),
  ('d007', 'Gnocchi al tartufo'),
  ('d008', 'Tiramisu'),
  ('d009', 'Scrambled egg toast with prawns and fresh salad'),
  ('d010', 'Salmon toast with avocado cream'),
  ('d011', 'Full English breakfast'),
  ('d012', 'Shakshuka with feta and sun-dried tomatoes'),
  ('d013', 'Parmesan omelette with fresh salad'),
  ('d014', 'Truffle oatmeal with roast beef'),
  ('d015', 'Syrnyky (cottage cheese pancakes) with custard and coffee cherries'),
  ('d016', 'Antipasto'),
  ('d017', 'Pâté with cranberry sauce'),
  ('d018', 'Lightly salted mackerel'),
  ('d019', 'Cured pork belly'),
  ('d020', 'Breaded Camembert with raspberry coulis'),
  ('d021', 'Buffalo chicken wings'),
  ('d022', 'Chicken nuggets'),
  ('d023', 'Basturma (cured beef)'),
  ('d024', 'Mini chicken burger'),
  ('d025', 'Bread basket'),
  ('d026', 'Prosciutto'),
  ('d027', 'Onion rings'),
  ('d028', 'Bruschetta with salmon and avocado cream'),
  ('d029', 'Bruschetta with Dorblu blue cheese, pear and Camembert'),
  ('d030', 'Bruschetta with prosciutto and pear chutney'),
  ('d031', 'Pear and Camembert salad'),
  ('d032', 'Seafood salad'),
  ('d033', 'Greek salad'),
  ('d034', 'Chicken Caesar salad'),
  ('d035', 'Chicken liver and apple salad'),
  ('d036', 'Beef salad with marinated aubergine'),
  ('d037', 'Prosciutto and Camembert salad'),
  ('d038', 'Noodle broth'),
  ('d039', 'Borscht with sour cream'),
  ('d040', 'Solyanka (meat soup with pickles and olives)'),
  ('d041', 'Cream of pea soup with beef tongue'),
  ('d042', 'Cream of mushroom soup'),
  ('d043', 'Carne platter (assorted meats)'),
  ('d044', 'Beer snack board'),
  ('d045', 'Chicken fillet with creamy spinach gnocchi'),
  ('d046', 'Umami beef tongue with mashed potatoes and mixed salad'),
  ('d047', 'Beef bourguignon with mashed potatoes'),
  ('d048', 'Chicken Kyiv with Caesar salad'),
  ('d049', 'Beef steak'),
  ('d050', 'Pasta with beef'),
  ('d051', 'Pasta carbonara'),
  ('d052', 'Seafood pasta'),
  ('d053', 'Pasta Alfredo'),
  ('d054', 'Lasagne'),
  ('d055', 'Chicken skillet'),
  ('d056', 'Turkey skillet'),
  ('d057', 'Pork skillet'),
  ('d058', 'Ham and cheese quesadilla'),
  ('d059', 'Hawaiian pizza'),
  ('d060', 'Pollo pesto pizza'),
  ('d061', 'Focaccia'),
  ('d062', 'Pesto focaccia'),
  ('d063', 'Focaccia with sun-dried tomatoes'),
  ('d064', 'Roast beef and sun-dried tomato pizza'),
  ('d065', 'Seafood pizza'),
  ('d066', 'Palermo pizza'),
  ('d067', 'Spinach and chicken pizza'),
  ('d068', 'Pizza Margherita'),
  ('d069', 'Ham pizza'),
  ('d070', 'Chicken and pineapple pizza'),
  ('d071', 'Pepperoni pizza'),
  ('d072', 'Caesar pizza'),
  ('d073', 'Carbonara pizza'),
  ('d074', 'Super Company pizza'),
  ('d075', 'Four cheese pizza'),
  ('d076', 'Prosciutto and rocket pizza'),
  ('d077', 'Mussels sautéed in creamy garlic sauce'),
  ('d078', 'French fries'),
  ('d079', 'Country-style potatoes'),
  ('d080', 'Mashed potatoes'),
  ('d081', 'Grilled vegetables'),
  ('d082', 'Chocolate fondant'),
  ('d083', 'Napoleon cake with salted caramel'),
  ('d084', 'Apple strudel'),
  ('d085', 'Ice cream'),
  ('d086', 'Basque cheesecake')
) as v(id, name_en)
where d.id = v.id;

-- ---------- Тексти закладу ----------
update public.settings set data = data
  || jsonb_build_object(
       'tagline_en',       'Wood-fired pizza, homemade pasta and our signature borscht',
       'address_short_en', 'Find us at 29 Kyivska St',
       'address_en',       '29 Kyivska St, Naberezhnyi Kvartal residential complex, Vinnytsia 21000',
       'announcement',     coalesce(data -> 'announcement', '{}'::jsonb)
                             || jsonb_build_object('text_en', 'Breakfast is served until 15:00 today')),
  updated_at = now()
where id = 1;

-- ---------- Адмінка: власник може редагувати англійську адресу ----------
create or replace function public.bz_save_settings(p_token text, p jsonb) returns json
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  s public.staff := public._bz_staff(p_token);
  allowed text[] := array['name','sub','logo','tagline_uk','tagline_en','address_uk','address_short_uk',
                          'address_en','address_short_en',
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

-- Перевірка: скільки страв ще без англійської назви (має бути 0)
select count(*) as dishes_without_english from public.dishes where coalesce(name_en, '') = '';

commit;
