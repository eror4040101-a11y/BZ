/* =========================================================
   «Базилік» — стартові дані (крок 3)
   Джерело: промт, пункти 2 і 5 (станом на 13.12.2026).
   Структура повторює майбутні таблиці Supabase:
   categories, dishes, opening_hours, hours_exceptions, settings.
   Після підключення Supabase цей файл стане seed-скриптом,
   а сайт читатиме дані з бази.
   ========================================================= */

window.BAZILIK_SEED = (function () {

  /* ---------- 1. Категорії (порядок як у стрічці, пункт 4.3) ---------- */
  // chip — коротка назва для кнопки в стрічці категорій
  // available_from / available_to — категорія подається лише в цей час
  // Англійські назви (так само записані в базу: supabase/05_english.sql)
  const EN_CATS = {
    chef: ["Chef’s specials", "Chef’s specials"],
    breakfast: ["Breakfast", "Breakfast"],
    starters: ["Starters", "Starters"],
    bruschetta: ["Bruschetta", "Bruschetta"],
    salads: ["Salads", "Salads"],
    soups: ["Soups", "Soups"],
    pasta: ["Homemade pasta", "Pasta"],
    pizza: ["Wood-fired pizza", "Pizza"],
    meat: ["Meat dishes", "Meat"],
    pans: ["Skillets", "Skillets"],
    quesadilla: ["Quesadillas", "Quesadillas"],
    fish: ["Fish & seafood", "Fish & seafood"],
    sides: ["Sides", "Sides"],
    desserts: ["Desserts", "Desserts"],
    bar: ["Bar", "Bar"],
    wine: ["Wine list", "Wine"],
  };
  const EN_DISHES = {
    d002: "Olivier salad with ham",
    d003: "Tuna tartare with mango chutney and avocado cream",
    d004: "Salade niçoise",
    d005: "Tuna steak on a bed of vegetables",
    d006: "Chalagach pork ribs with truffle mash and pepper sauce",
    d007: "Gnocchi al tartufo",
    d008: "Tiramisu",
    d009: "Scrambled egg toast with prawns and fresh salad",
    d010: "Salmon toast with avocado cream",
    d011: "Full English breakfast",
    d012: "Shakshuka with feta and sun-dried tomatoes",
    d013: "Parmesan omelette with fresh salad",
    d014: "Truffle oatmeal with roast beef",
    d015: "Syrnyky (cottage cheese pancakes) with custard and coffee cherries",
    d016: "Antipasto",
    d017: "Pâté with cranberry sauce",
    d018: "Lightly salted mackerel",
    d019: "Cured pork belly",
    d020: "Breaded Camembert with raspberry coulis",
    d021: "Buffalo chicken wings",
    d022: "Chicken nuggets",
    d023: "Basturma (cured beef)",
    d024: "Mini chicken burger",
    d025: "Bread basket",
    d026: "Prosciutto",
    d027: "Onion rings",
    d028: "Bruschetta with salmon and avocado cream",
    d029: "Bruschetta with Dorblu blue cheese, pear and Camembert",
    d030: "Bruschetta with prosciutto and pear chutney",
    d031: "Pear and Camembert salad",
    d032: "Seafood salad",
    d033: "Greek salad",
    d034: "Chicken Caesar salad",
    d035: "Chicken liver and apple salad",
    d036: "Beef salad with marinated aubergine",
    d037: "Prosciutto and Camembert salad",
    d038: "Noodle broth",
    d039: "Borscht with sour cream",
    d040: "Solyanka (meat soup with pickles and olives)",
    d041: "Cream of pea soup with beef tongue",
    d042: "Cream of mushroom soup",
    d043: "Carne platter (assorted meats)",
    d044: "Beer snack board",
    d045: "Chicken fillet with creamy spinach gnocchi",
    d046: "Umami beef tongue with mashed potatoes and mixed salad",
    d047: "Beef bourguignon with mashed potatoes",
    d048: "Chicken Kyiv with Caesar salad",
    d049: "Beef steak",
    d050: "Pasta with beef",
    d051: "Pasta carbonara",
    d052: "Seafood pasta",
    d053: "Pasta Alfredo",
    d054: "Lasagne",
    d055: "Chicken skillet",
    d056: "Turkey skillet",
    d057: "Pork skillet",
    d058: "Ham and cheese quesadilla",
    d059: "Hawaiian pizza",
    d060: "Pollo pesto pizza",
    d061: "Focaccia",
    d062: "Pesto focaccia",
    d063: "Focaccia with sun-dried tomatoes",
    d064: "Roast beef and sun-dried tomato pizza",
    d065: "Seafood pizza",
    d066: "Palermo pizza",
    d067: "Spinach and chicken pizza",
    d068: "Pizza Margherita",
    d069: "Ham pizza",
    d070: "Chicken and pineapple pizza",
    d071: "Pepperoni pizza",
    d072: "Caesar pizza",
    d073: "Carbonara pizza",
    d074: "Super Company pizza",
    d075: "Four cheese pizza",
    d076: "Prosciutto and rocket pizza",
    d077: "Mussels sautéed in creamy garlic sauce",
    d078: "French fries",
    d079: "Country-style potatoes",
    d080: "Mashed potatoes",
    d081: "Grilled vegetables",
    d082: "Chocolate fondant",
    d083: "Napoleon cake with salted caramel",
    d084: "Apple strudel",
    d085: "Ice cream",
    d086: "Basque cheesecake",
  };

  const categories = [
    { id: "chef",      name_uk: "Пропозиції від шефа",          chip_uk: "Від шефа" },
    { id: "breakfast", name_uk: "Сніданки",                     chip_uk: "Сніданки", available_from: "11:00", available_to: "15:00" },
    { id: "starters",  name_uk: "Закуски",                      chip_uk: "Закуски" },
    { id: "bruschetta",name_uk: "Брускети",                     chip_uk: "Брускети" },
    { id: "salads",    name_uk: "Салати",                       chip_uk: "Салати" },
    { id: "soups",     name_uk: "Перші страви",                 chip_uk: "Перші страви" },
    { id: "pasta",     name_uk: "Пасти власного виробництва",   chip_uk: "Паста" },
    { id: "pizza",     name_uk: "Піца з печі на дровах",        chip_uk: "Піца" },
    { id: "meat",      name_uk: "М’ясні страви",                chip_uk: "М’ясні страви" },
    { id: "pans",      name_uk: "Пательні",                     chip_uk: "Пательні" },
    { id: "quesadilla",name_uk: "Кесадильї",                    chip_uk: "Кесадильї" },
    { id: "fish",      name_uk: "Рибні страви",                 chip_uk: "Рибні страви" },
    { id: "sides",     name_uk: "Гарніри",                      chip_uk: "Гарніри" },
    { id: "desserts",  name_uk: "Десерти",                      chip_uk: "Десерти" },
    { id: "bar",       name_uk: "Бар",                          chip_uk: "Бар" },          // порожня — заповнить власник (5.4)
    { id: "wine",      name_uk: "Винна карта",                  chip_uk: "Винна карта" },  // порожня — заповнить власник (5.4)
  ].map((c, i) => ({ name_en: (EN_CATS[c.id] || [])[0] || null, chip_en: (EN_CATS[c.id] || [])[1] || null, available_from: null, available_to: null, hidden: false, ...c, sort: i + 1 }));

  /* ---------- 2. Страви (пункт 5.3; апостроф виправлено: Олів*є → Олів’є) ---------- */
  // [категорія, назва, вага (null — не показувати), ціна в ₴]
  const rows = [
    ["chef", "Олів’є з яловичим язиком", "300 г", 290],
    ["chef", "Олів’є з шинкою", "320 г", 200],
    ["chef", "Тар-тар тунця з манговим чатні та крем авокадо", "200 г", 260],
    ["chef", "Салат Нісуаз", "320 г", 320],
    ["chef", "Стейк з тунця на овочевій подушці", "340 г", 470],
    ["chef", "Чалагач з трюфельним пюре та перцевим соусом", "100 г", 145],
    ["chef", "Ньокі al tartufo", "350 г", 250],
    ["chef", "Тірамісу", "150 г", 150],

    ["breakfast", "Тост скрембл з креветками та фреш салатом", "350 г", 290],
    ["breakfast", "Тост з лососем та крем авокадо", "250 г", 290],
    ["breakfast", "Англійський сніданок", "400 г", 290],
    ["breakfast", "Шакшука з фетою та в’яленими томатами", "350 г", 230],
    ["breakfast", "Омлет з пармезаном та фреш салатом", "260 г", 220],
    ["breakfast", "Вівсянка трюфельна з ростбіфом", "330 г", 240],
    ["breakfast", "Сирники з заварним кремом та кавовою вишнею", "315 г", 175],

    ["starters", "Антипасто", "220 г", 340],
    ["starters", "Паштет з соусом із журавлини", "200 г", 175],
    ["starters", "Скумбрія малосолена", "220 г", 350],
    ["starters", "Підчеревина", "100 г", 230],
    ["starters", "Камамбер в паніровці з малиновим кюлі", "180 г", 220],
    ["starters", "Курячі крильця Баффало", "250 г", 185],
    ["starters", "Курячі нагетси", "170 г", 160],
    ["starters", "Бастурма", "50 г", 230],
    ["starters", "Міні бургер з курятиною", "330 г", 210],
    ["starters", "Хлібна корзина", "180 г", 45],
    ["starters", "Прошуто", "50 г", 140],
    ["starters", "Цибулеві кільця", "210 г", 130],

    ["bruschetta", "Брускети з лососем та крем-авокадо", "150 г", 265],
    ["bruschetta", "Брускети з Дорблю, грушею та камамбером", "200 г", 185],
    ["bruschetta", "Брускети з прошуто та грушевим чатні", "200 г", 185],

    ["salads", "Салат з грушею та камамбером", "300 г", 280],
    ["salads", "Салат з морепродуктами", "330 г", 410],
    ["salads", "Салат Грецький", "250 г", 220],
    ["salads", "Салат Цезар з куркою", "250 г", 320],
    ["salads", "Салат з курячою печінкою та яблуками", "250 г", 235],
    ["salads", "Салат з яловичиною та маринованим баклажаном", "230 г", 295],
    ["salads", "Салат з прошуто та камамбером", "190 г", 285],

    ["soups", "Бульйон з локшиною", "250 г", 145],
    ["soups", "Борщ зі сметаною", "300 г", 165],
    ["soups", "Солянка", "250 г", 180],
    ["soups", "Гороховий крем-суп з яловичим язиком", "350 мл", 250],
    ["soups", "Грибний крем-суп", "300 мл", 180],

    ["meat", "Сет Карне", "1000 г", 695],
    ["meat", "Пивна дошка", "650 г", 320],
    ["meat", "Куряче філе з вершково-шпинатними ньоками", "350 г", 295],
    ["meat", "Яловичий язик умамі з картопляним пюре та міксом салату", "320 г", 460],
    ["meat", "Beef bourguignon з картопляним пюре", "350 г", 420],
    ["meat", "Котлета по-київськи з салатом Цезар", "400 г", 310],
    ["meat", "Стейк з яловичини", "100 г", 240],

    ["pasta", "Паста з яловичиною", "300 г", 285],
    ["pasta", "Паста Карбонара", "320 г", 265],
    ["pasta", "Паста з морепродуктами", "330 г", 325],
    ["pasta", "Паста Альфредо", "320 г", 240],
    ["pasta", "Лазанья", "300 г", 275],

    ["pans", "Пательня з куркою", "415 г", 250],
    ["pans", "Пательня з індичкою", "300 г", 265],
    ["pans", "Пательня зі свининою", "300 г", 260],

    ["quesadilla", "Кесадилья з шинкою та сиром", "315 г", 180],

    ["pizza", "Піца Гавайська", "500 г", 280],
    ["pizza", "Піца Поло песто", null, 290],
    ["pizza", "Фокачо", null, 80],
    ["pizza", "Фокачо з песто", null, 110],
    ["pizza", "Фокачо з в’яленими томатами", null, 110],
    ["pizza", "Піца з ростбіфом та в’яленими томатами", null, 450],
    ["pizza", "Піца з морепродуктами", "500 г", 390],
    ["pizza", "Піца Палермо", null, 330],
    ["pizza", "Піца зі шпинатом та куркою", null, 290],
    ["pizza", "Піца Маргарита", null, 185],
    ["pizza", "Піца з шинкою", null, 285],
    ["pizza", "Піца з куркою та ананасами", null, 290],
    ["pizza", "Піца пепероні", null, 285],
    ["pizza", "Піца Цезар", null, 350],
    ["pizza", "Піца карбонара", null, 310],
    ["pizza", "Піца супер компанія", null, 315],
    ["pizza", "Піца 4 сира", null, 350],
    ["pizza", "Піца з прошуто та руколою", "450 г", 295],

    ["fish", "Соте мідій у вершково-часниковому соусі", "290 г", 380],

    ["sides", "Картопля фрі", "150 г", 115],
    ["sides", "Картопля по-селянськи", "200 г", 105],
    ["sides", "Картопляне пюре", "200 г", 90],
    ["sides", "Овочі гриль", "300 г", 220],

    ["desserts", "Шоколадний фондан", "150 г", 220],
    ["desserts", "Наполеон з солоною карамеллю", "100 г", 110],
    ["desserts", "Яблучний штрудель", "180 г", 155],
    ["desserts", "Морозиво", "150 г", 160],
    ["desserts", "Баський чізкейк", null, 180],
  ];

  /* ---------- 3. Хіти (пункт 5.2) — галочка «Хіт» ---------- */
  const hits = [
    "Піца з прошуто та руколою",
    "Піца 4 сира",
    "Борщ зі сметаною",
    "Паста Карбонара",
    "Лазанья",
    "Салат з грушею та камамбером",
    "Соте мідій у вершково-часниковому соусі",
    "Тірамісу",
  ];

  const dishes = rows.map(([category_id, name_uk, weight, price], i) => ({
    id: "d" + String(i + 1).padStart(3, "0"),
    category_id,
    name_uk,
    name_en: EN_DISHES["d" + String(i + 1).padStart(3, "0")] || null,
    description_uk: "",     // описів немає в промті — заповнить власник (8.5)
    description_en: "",
    weight,                 // null — вага не показується
    price,
    photo: null,            // фото завантажить власник (3.5)
    is_hit: hits.includes(name_uk),
    hit_sort: hits.indexOf(name_uk) + 1,   // порядок у каруселі «Що замовити вперше»
    is_chef: category_id === "chef",
    is_new: false,
    in_stock: true,         // стоп-лист
    hidden: false,
    sort: i + 1,
  }));

  /* ---------- 4. Години роботи (пункт 2.3) ---------- */
  // day: 1 = понеділок … 7 = неділя; closed: true — вихідний
  const opening_hours = [1, 2, 3, 4, 5, 6, 7].map(day => ({ day, open: "11:00", close: "23:00", closed: false }));

  // Винятки на дати (свята, скорочені дні) — додає власник в адмінці
  // приклад: { date: "2026-12-31", open: "11:00", close: "18:00", closed: false, note_uk: "Скорочений день" }
  const hours_exceptions = [];

  /* ---------- 5. Інформація про заклад (пункти 2.1, 2.2, 6.2) ---------- */
  const settings = {
    name: "Базилік",
    sub: "PASTA · PIZZA",
    logo: null,                                    // логотипу немає — текстовий
    tagline_uk: "Піца з печі на дровах, паста власного виробництва й фірмовий борщ",
    tagline_en: "Wood-fired pizza, homemade pasta and our signature borscht",
    address_uk: "вул. Київська, 29, ЖК «Набережний квартал», Вінниця, 21000",
    address_short_uk: "Чекаємо на Київській, 29",
    address_en: "29 Kyivska St, Naberezhnyi Kvartal residential complex, Vinnytsia 21000",
    address_short_en: "Find us at 29 Kyivska St",
    phone: "+380965533355",
    phone_display: "+380 96 553 33 55",
    maps_url: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("Базилік, вул. Київська, 29, Вінниця"),
    instagram: "",                                 // ЗАПОВНИТИ в адмінці (посилання не підтверджено)
    facebook: "",                                  // ЗАПОВНИТИ в адмінці (посилання не підтверджено)
    wifi: null,                                    // Wi-Fi гостям не показуємо
    accessible: true,                              // вхід доступний для крісел колісних (2.5)
    cover_photo: null,                             // фото обкладинки — завантажить власник
    announcement: { enabled: false, text_uk: "Сьогодні до 15:00 — сніданки", text_en: "Breakfast is served until 15:00 today" },
    stop_list_mode: "grey",                        // "grey" — сірі з написом, "hide" — приховані
    timezone: "Europe/Kyiv",
  };

  return { categories, dishes, opening_hours, hours_exceptions, settings };
})();
