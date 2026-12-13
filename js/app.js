/* =========================================================
   «Базилік» — QR-меню для гостей (крок 4)
   ========================================================= */
(async function () {
  "use strict";

  // Меню з кешу — одразу; свіже з бази — коли прийде (тоді перемальовуємо).
  // Паралельно — список фото страв з папки сайту (автор і ліцензія кожного фото).
  const [D0, PH] = await Promise.all([
    window.Api.load(fresh => { D = fresh; S = D.settings; renderAll(); }),
    fetch("img/dishes/photos.json").then(r => (r.ok ? r.json() : {})).catch(() => ({})),
  ]);
  let D = D0;
  let S = D.settings;
  const TZ = S.timezone || "Europe/Kyiv";
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Тексти інтерфейсу (UA / EN) ---------- */
  const DAYS = {
    uk: ["Понеділок", "Вівторок", "Середа", "Четвер", "П’ятниця", "Субота", "Неділя"],
    en: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  };
  const DAYS_ON = {
    uk: ["у понеділок", "у вівторок", "у середу", "у четвер", "у п’ятницю", "у суботу", "у неділю"],
    en: ["on Monday", "on Tuesday", "on Wednesday", "on Thursday", "on Friday", "on Saturday", "on Sunday"],
  };
  // «об 11:00», але «о 10:00»
  const at = t => (/^(01|1|11):/.test(t) ? "об " : "о ") + t;

  const T = {
    uk: {
      skip: "До меню", search: "Пошук", searchPh: "Знайти страву…", close: "Закрити",
      langSwitch: "Switch to English", catsNav: "Категорії меню",
      hits: "Що замовити вперше", hoursBtn: "Години роботи", hoursTitle: "Години роботи",
      notFound: "Такої страви немає, спробуйте інше слово",
      out: "Немає в наявності", hit: "Хіт", chef: "Від шефа", new: "Новинка",
      openUntil: t => `Відчинено до ${t}`,
      opensToday: t => `Зачинено · відкриємося ${at(t)}`,
      opensTomorrow: t => `Зачинено · відкриємося завтра ${at(t)}`,
      opensOn: (d, t) => `Зачинено · відкриємося ${DAYS_ON.uk[d - 1]} ${at(t)}`,
      closed: "Зачинено",
      today: "сьогодні", dayOff: "Вихідний",
      served: (f, t) => `Подаємо ${f}–${t}`,
      special: "Особливі години", exceptions: "Святкові та особливі дні",
      call: "Подзвонити", route: "Прокласти маршрут",
      accessible: "Вхід доступний для крісел колісних",
      about: "Про заклад",
      hitsKicker: "Хіти закладу", menuBtn: "Дивитися меню",
      photoBy: "Фото", coverBy: "Фото обкладинки", photoNote: "Фото страв ілюстративні — подача в закладі може відрізнятися.",
    },
    en: {
      skip: "Skip to menu", search: "Search", searchPh: "Search dishes…", close: "Close",
      langSwitch: "Перейти на українську", catsNav: "Menu categories",
      hits: "Where to start", hoursBtn: "Opening hours", hoursTitle: "Opening hours",
      notFound: "No dishes found — try another word",
      out: "Sold out", hit: "Bestseller", chef: "Chef’s pick", new: "New",
      openUntil: t => `Open until ${t}`,
      opensToday: t => `Closed · opens at ${t}`,
      opensTomorrow: t => `Closed · opens tomorrow at ${t}`,
      opensOn: (d, t) => `Closed · opens ${DAYS_ON.en[d - 1]} at ${t}`,
      closed: "Closed",
      today: "today", dayOff: "Closed",
      served: (f, t) => `Served ${f}–${t}`,
      special: "Special hours", exceptions: "Holidays and special days",
      call: "Call us", route: "Get directions",
      accessible: "Wheelchair accessible entrance",
      about: "About us",
      hitsKicker: "House favourites", menuBtn: "See the menu",
      photoBy: "Photo", coverBy: "Cover photo", photoNote: "Dish photos are illustrative — the actual serving may differ.",
    },
  };

  let lang = localStorage.getItem("bz-lang") === "en" ? "en" : "uk";
  const t = (key, ...a) => { const v = T[lang][key]; return typeof v === "function" ? v(...a) : v; };

  /* ---------- Допоміжне ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const NB = " ";
  const fmtPrice = p => `${p}${NB}₴`;
  const fmtWeight = w => (w ? esc(lang === "en" ? w.replace(/\sг$/, " g").replace(/\sмл$/, " ml") : w).replace(" ", NB) : "");
  const dash = (a, b) => `${a}–${b}`;
  const pick = (o, f) => (lang === "en" && o[f + "_en"]) || o[f + "_uk"] || "";
  const dishName = d => pick(d, "name");
  const catName = c => pick(c, "name");
  const chipName = c => (lang === "en" && (c.chip_en || c.name_en)) || c.chip_uk || c.name_uk;
  const norm = s => String(s || "").toLowerCase().replace(/[’'ʼ`*]/g, "'").replace(/ё/g, "е").trim();

  const ICON = {
    scale: '<path d="M12 3v18M7 21h10M5 7h14M12 5l0 2"/><path d="M5 7l-3 7a3 3 0 0 0 6 0L5 7zM19 7l-3 7a3 3 0 0 0 6 0l-3-7z"/>',
    leaf: '<path d="M5 19C5 11 10 5.2 19.5 4.5 19.5 13 14 19 5 19Z"/><path d="M5 19c2.6-3.6 6-7 10-9.6"/>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    nav: '<polygon points="3 11 22 2 13 21 11 13 3 11"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    access: '<circle cx="16" cy="4" r="1"/><path d="m18 19 1-7-6 1"/><path d="m5 8 3-3 5.5 3-2.36 3.5"/><path d="M4.24 14.5a5 5 0 0 0 6.88 6"/><path d="M13.76 17.5a5 5 0 0 0-6.88-6"/>',
    insta: '<rect width="20" height="20" x="2" y="2" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><path d="M17.5 6.5h.01"/>',
    fb: '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    wifi: '<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.86a10 10 0 0 1 14 0"/><path d="M8.5 16.43a5 5 0 0 1 7 0"/>',
  };
  const icon = (n, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

  /* ---------- Час у Києві й статус (пункт 7.2) ---------- */
  function kyivNow() {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date());
    const g = k => parts.find(p => p.type === k).value;
    const date = `${g("year")}-${g("month")}-${g("day")}`;
    return { date, day: dayOf(date), min: +g("hour") * 60 + +g("minute") };
  }
  const toMin = s => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
  function addDays(date, n) { const d = new Date(date + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function dayOf(date) { const w = new Date(date + "T12:00:00Z").getUTCDay(); return w === 0 ? 7 : w; }

  // Винятки на дати мають перевагу над звичайним графіком
  function scheduleFor(date) {
    return D.hours_exceptions.find(e => e.date === date)
      || D.opening_hours.find(h => h.day === dayOf(date))
      || { closed: true };
  }
  // Інтервал роботи в хвилинах від півночі цієї дати; кінець > 1440 — після півночі
  function interval(date) {
    const s = scheduleFor(date);
    if (!s || s.closed || !s.open || !s.close) return null;
    const o = toMin(s.open), c = toMin(s.close);
    return { from: o, to: c <= o ? c + 1440 : c, s };
  }
  function getStatus() {
    const now = kyivNow();
    const y = interval(addDays(now.date, -1));                 // учорашня зміна після півночі
    if (y && y.to > 1440 && now.min < y.to - 1440) return { open: true, until: y.s.close };
    const today = interval(now.date);
    if (today && now.min >= today.from && now.min < today.to) return { open: true, until: today.s.close };
    if (today && now.min < today.from) return { open: false, inDays: 0, at: today.s.open };
    for (let i = 1; i <= 14; i++) {
      const d = addDays(now.date, i), n = interval(d);
      if (n) return { open: false, inDays: i, at: n.s.open, day: dayOf(d) };
    }
    return { open: false };
  }
  function renderStatus() {
    const st = getStatus();
    const el = $("#status");
    el.classList.toggle("is-open", st.open);
    el.classList.toggle("is-closed", !st.open);
    $("#status-text").textContent =
      st.open ? t("openUntil", st.until)
      : st.at == null ? t("closed")
      : st.inDays === 0 ? t("opensToday", st.at)
      : st.inDays === 1 ? t("opensTomorrow", st.at)
      : t("opensOn", st.day, st.at);
  }

  /* ---------- Дані меню ---------- */
  const isVisible = d => !d.hidden && (S.stop_list_mode !== "hide" || d.in_stock);
  const dishesOf = c => D.dishes.filter(d => d.category_id === c.id && isVisible(d)).sort((a, b) => a.sort - b.sort);
  const cats = () => D.categories.filter(c => !c.hidden && dishesOf(c).length).sort((a, b) => a.sort - b.sort);

  const tags = d => [
    d.is_hit ? `<span class="tag tag--hit">${t("hit")}</span>` : "",
    d.is_chef && d.category_id !== "chef" ? `<span class="tag tag--chef">${t("chef")}</span>` : "",
    d.is_new ? `<span class="tag tag--new">${t("new")}</span>` : "",
  ].join("");
  /* Фото страви: з бази (завантажене в адмінці), інакше — з папки сайту img/dishes.
     Для карток у списку беремо зменшену копію «-s.webp» (в 4 рази легша). */
  const photoOf = d => d.photo || (PH[d.id] ? `img/dishes/${PH[d.id].file}` : "");
  const thumbOf = d => {
    const u = photoOf(d);
    return /(^|\/)img\/dishes\/[\w-]+\.webp$/.test(u) ? u.replace(/\.webp$/, "-s.webp") : u;
  };
  const creditOf = d => {
    const file = photoOf(d).split("/").pop();
    return Object.values(PH).find(p => p.file === file) || null;
  };
  const img = (d, src, eager) => `<img src="${esc(src)}" alt="${esc(dishName(d))}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" width="480" height="360">`;
  const media = (d, eager) => {
    const src = thumbOf(d);
    return src ? img(d, src, eager) : `<span class="ph-empty">${icon("leaf", 1.5)}</span>`;
  };

  /* ---------- 4.2. Обкладинка ---------- */
  function renderHero() {
    $("#hero-name").innerHTML = S.logo ? `<img src="${esc(S.logo)}" alt="${esc(S.name)}">` : esc(S.name);
    $("#hero-sub").textContent = S.sub || "";
    $("#hero-tagline").textContent = pick(S, "tagline");
    const hero = $("#top");
    hero.classList.toggle("has-photo", !!S.cover_photo);
    if (S.cover_photo) hero.style.setProperty("--cover", `url("${S.cover_photo}")`);
    else hero.style.removeProperty("--cover");
    const a = S.announcement, text = a && a.enabled && pick(a, "text");
    const box = $("#announce");
    box.hidden = !text;
    if (text) box.innerHTML = icon("bell") + `<span>${esc(text)}</span>`;
  }

  /* ---------- 4.3. Стрічка категорій ---------- */
  function renderChips() {
    $("#cats-list").innerHTML = cats()
      .map(c => `<a class="chip" href="#cat-${c.id}" data-cat="${c.id}">${esc(chipName(c))}</a>`).join("");
  }

  /* ---------- 4.4. Хіти ---------- */
  function renderHits() {
    const list = D.dishes.filter(d => d.is_hit && isVisible(d)).sort((a, b) => (a.hit_sort || 99) - (b.hit_sort || 99) || a.sort - b.sort);
    $("#hits").hidden = !list.length;
    $("#hits-track").innerHTML = list.map((d, i) => `
      <button class="hit${d.in_stock ? "" : " is-out"}" type="button" data-dish="${d.id}">
        <span class="hit__media">${media(d, i < 2)}</span>
        <span class="hit__body">
          ${d.in_stock ? "" : `<span><span class="dish__out" style="position:static">${t("out")}</span></span>`}
          <span class="hit__name">${esc(dishName(d))}</span>
          <span class="hit__foot"><span>${fmtWeight(d.weight)}</span><span class="price">${fmtPrice(d.price)}</span></span>
        </span>
      </button>`).join("");
  }

  /* ---------- 4.5. Меню по категоріях ---------- */
  function renderMenu() {
    $("#menu-list").innerHTML = cats().map(c => `
      <section class="menu-cat" id="cat-${c.id}" data-cat="${c.id}" aria-labelledby="h-${c.id}">
        <div class="menu-cat__head">
          <h2 id="h-${c.id}">${esc(catName(c))}</h2>
          ${c.available_from && c.available_to ? `<span class="menu-cat__note">${t("served", c.available_from, c.available_to)}</span>` : ""}
        </div>
        <ul class="dishes">
          ${dishesOf(c).map(d => `
            <li data-search="${esc(norm(d.name_uk + " " + (d.name_en || "")))}">
              <button class="dish${d.in_stock ? "" : " is-out"}" type="button" data-dish="${d.id}">
                <span class="dish__body">
                  <span class="dish__name">${esc(dishName(d))}</span>
                  <span class="price">${fmtPrice(d.price)}</span>
                  ${pick(d, "description") ? `<span class="dish__desc">${esc(pick(d, "description"))}</span>` : ""}
                  ${d.weight ? `<span class="dish__weight">${icon("scale", 1.6)}${fmtWeight(d.weight)}</span>` : ""}
                  ${tags(d) || !d.in_stock ? `<span class="dish__tags">${tags(d)}${d.in_stock ? "" : `<span class="dish__out">${t("out")}</span>`}</span>` : ""}
                </span>
                <span class="dish__media">${media(d)}</span>
              </button>
            </li>`).join("")}
        </ul>
      </section>`).join("");
  }

  /* ---------- 4.7. Години роботи ---------- */
  function renderHours() {
    const now = kyivNow();
    $("#hours-table").innerHTML = "<tbody>" + [1, 2, 3, 4, 5, 6, 7].map(day => {
      const h = D.opening_hours.find(x => x.day === day);
      const isToday = day === now.day;
      const time = !h || h.closed ? t("dayOff") : dash(h.open, h.close);
      return `<tr${isToday ? ' class="is-today" aria-current="date"' : ""}>
        <th scope="row">${DAYS[lang][day - 1]}${isToday ? `<span class="today-mark">· ${t("today")}</span>` : ""}</th>
        <td>${time}</td></tr>`;
    }).join("") + "</tbody>";

    const special = D.categories.filter(c => !c.hidden && c.available_from && c.available_to && dishesOf(c).length);
    const fmtDate = new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "uk-UA", { day: "numeric", month: "long", timeZone: "UTC" });
    const ex = D.hours_exceptions.filter(e => e.date >= now.date).sort((a, b) => a.date.localeCompare(b.date));
    $("#hours-extra").className = "hours-extra";
    $("#hours-extra").innerHTML =
      (special.length ? `<h3>${t("special")}</h3><ul class="leaf-list">${special.map(c =>
        `<li>${esc(catName(c))} — ${dash(c.available_from, c.available_to)}</li>`).join("")}</ul>` : "") +
      (ex.length ? `<h3 style="margin-top:22px">${t("exceptions")}</h3><ul class="leaf-list">${ex.map(e =>
        `<li>${fmtDate.format(new Date(e.date + "T12:00:00Z"))} — ${e.closed ? t("dayOff") : dash(e.open, e.close)}${pick(e, "note") ? ` · ${esc(pick(e, "note"))}` : ""}</li>`).join("")}</ul>` : "");
  }

  /* ---------- 4.8. Про заклад і контакти ---------- */
  function renderAbout() {
    const social = [
      S.instagram && `<a href="${esc(S.instagram)}" target="_blank" rel="noopener">Instagram</a>`,
      S.facebook && `<a href="${esc(S.facebook)}" target="_blank" rel="noopener">Facebook</a>`,
    ].filter(Boolean);
    $("#about-body").innerHTML = `<div class="about__card">
      <h2 id="about-title">${esc(pick(S, "address_short") || t("about"))}</h2>
      <p class="about__addr">${esc(pick(S, "address"))}</p>
      <div class="about__actions">
        <a class="btn btn--mint" href="tel:${esc(S.phone)}">${icon("phone")}<span>${t("call")}</span></a>
        <a class="btn btn--outline" href="${esc(S.maps_url)}" target="_blank" rel="noopener">${icon("nav")}<span>${t("route")}</span></a>
      </div>
      <div class="about__facts">
        <p class="about__fact">${icon("phone")}<a href="tel:${esc(S.phone)}">${esc(S.phone_display)}</a></p>
        ${S.accessible ? `<p class="about__fact">${icon("access")}<span>${t("accessible")}</span></p>` : ""}
        ${social.length ? `<p class="about__fact">${icon("insta")}${social.join(" · ")}</p>` : ""}
        ${S.wifi && S.wifi.name ? `<p class="about__fact">${icon("wifi")}<span>Wi‑Fi: ${esc(S.wifi.name)}${S.wifi.password ? ` · ${lang === "en" ? "password" : "пароль"} <b>${esc(S.wifi.password)}</b>` : ""}</span></p>` : ""}
      </div></div>`;
    // Обкладинка за замовчуванням (img/cover.webp) — фото за ліцензією CC BY-SA, автора вказуємо
    $("#footer-credits").innerHTML = (Object.keys(PH).length ? esc(t("photoNote")) : "") + (S.cover_photo ? "" :
      ` ${t("coverBy")}: <a href="https://www.flickr.com/photos/95268887@N00/281406925" target="_blank" rel="noopener">Ozchin</a>, <a href="https://creativecommons.org/licenses/by-sa/2.0/" target="_blank" rel="noopener license">CC BY-SA 2.0</a>${lang === "en" ? ", cropped" : ", обрізано"}.`);
  }

  /* ---------- Статичні тексти й мова ---------- */
  function applyI18n() {
    document.documentElement.lang = lang === "en" ? "en" : "uk";
    document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll("[data-i18n-aria]").forEach(el => el.setAttribute("aria-label", t(el.dataset.i18nAria)));
    document.querySelectorAll("[data-i18n-ph]").forEach(el => el.setAttribute("placeholder", t(el.dataset.i18nPh)));
    document.querySelectorAll("#lang [data-lang]").forEach(el => el.classList.toggle("is-active", el.dataset.lang === lang));
    const logoHtml = S.logo ? `<img src="${esc(S.logo)}" alt="${esc(S.name)}">` : esc(S.name);
    $("#topbar-logo").innerHTML = logoHtml;
    $("#footer-logo").innerHTML = logoHtml;
    $("#footer-copy").textContent = `© 2026 ${S.name}`;
  }

  function renderAll() {
    applyI18n();
    renderStatus();
    renderHero();
    renderChips();
    renderHits();
    renderMenu();
    renderHours();
    renderAbout();
    applySearch();
    observeReveal();
    updateActiveChip();
    renderJsonLd();
  }

  $("#lang").addEventListener("click", () => {
    lang = lang === "uk" ? "en" : "uk";
    localStorage.setItem("bz-lang", lang);
    renderAll();
  });

  /* ---------- Висота шапки для липких блоків ---------- */
  const topbar = $("#topbar");
  const setTopbarH = () => document.documentElement.style.setProperty("--topbar-h", topbar.offsetHeight + "px");
  new ResizeObserver(setTopbarH).observe(topbar);
  setTopbarH();
  // Стрічка категорій на ПК може бути у два рядки — міряємо її висоту, щоб заголовки не ховалися під нею
  const catsBar = $("#cats");
  const setCatsH = () => document.documentElement.style.setProperty("--cats-h", catsBar.offsetHeight + "px");
  new ResizeObserver(setCatsH).observe(catsBar);
  setCatsH();

  /* ---------- Підсвічування поточної категорії ---------- */
  let activeCat = null, ticking = false;
  function updateActiveChip() {
    const offset = topbar.offsetHeight + $("#cats").offsetHeight + 12;
    let cur = null;
    for (const s of document.querySelectorAll(".menu-cat")) {
      if (s.offsetParent === null) continue;            // приховані пошуком
      if (s.getBoundingClientRect().top - offset <= 0) cur = s.dataset.cat; else break;
    }
    if (cur === activeCat) return;
    activeCat = cur;
    const list = $("#cats-list");
    list.querySelectorAll(".chip").forEach(ch => {
      const on = ch.dataset.cat === cur;
      ch.classList.toggle("is-active", on);
      if (on) {
        ch.setAttribute("aria-current", "true");
        list.scrollTo({ left: ch.offsetLeft - list.clientWidth / 2 + ch.offsetWidth / 2, behavior: reduceMotion ? "auto" : "smooth" });
      } else ch.removeAttribute("aria-current");
    });
  }
  addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; updateActiveChip(); });
  }, { passive: true });

  /* ---------- Пошук з миттєвим фільтром ---------- */
  const searchBar = $("#searchbar"), searchInput = $("#search"), searchBtn = $("#search-open");
  function applySearch() {
    const q = norm(searchInput.value);
    const searching = q.length > 0;
    $("#hits").hidden = searching || !$("#hits-track").children.length;
    $("#cats").hidden = searching;
    let found = 0;
    document.querySelectorAll(".menu-cat").forEach(sec => {
      let n = 0;
      sec.querySelectorAll("li[data-search]").forEach(li => {
        const ok = !searching || li.dataset.search.includes(q);
        li.hidden = !ok; if (ok) n++;
      });
      sec.hidden = n === 0;
      found += n;
    });
    $("#search-empty").hidden = !searching || found > 0;
  }
  function openSearch() {
    searchBar.hidden = false;
    searchBtn.setAttribute("aria-expanded", "true");
    searchInput.focus();
  }
  function closeSearch() {
    searchInput.value = "";
    searchBar.hidden = true;
    searchBtn.setAttribute("aria-expanded", "false");
    applySearch();
    searchBtn.focus();
  }
  searchBtn.addEventListener("click", () => (searchBar.hidden ? openSearch() : closeSearch()));
  $("#search-close").addEventListener("click", closeSearch);
  searchInput.addEventListener("input", () => {
    applySearch();
    const first = document.querySelector(".menu-cat:not([hidden])");
    if (searchInput.value && first) scrollTo({ top: first.getBoundingClientRect().top + scrollY - topbar.offsetHeight - 8, behavior: "auto" });
  });
  searchInput.addEventListener("keydown", e => { if (e.key === "Escape") closeSearch(); });

  /* ---------- 4.6. Картка страви (панель знизу) ---------- */
  const sheet = $("#sheet"), panel = $("#sheet-panel");
  let lastFocus = null;
  function openSheet(id) {
    const d = D.dishes.find(x => x.id === id);
    if (!d) return;
    const desc = pick(d, "description");
    const full = photoOf(d), cr = creditOf(d);
    // Поки вантажиться велике фото, видно зменшене (воно вже є з картки)
    $("#sheet-body").innerHTML = `
      ${full ? `<div class="photo sheet__photo" style="background:url('${esc(thumbOf(d))}') center/cover"><img src="${esc(full)}" alt="${esc(dishName(d))}"></div>` : ""}
      <div class="sheet__content">
        <h2 class="sheet__title" id="sheet-title">${esc(dishName(d))}</h2>
        ${tags(d) || !d.in_stock ? `<div class="sheet__tags">${tags(d)}${d.in_stock ? "" : `<span class="dish__out">${t("out")}</span>`}</div>` : ""}
        ${desc ? `<p class="sheet__desc">${esc(desc)}</p>` : ""}
        <div class="sheet__row"><span class="muted">${fmtWeight(d.weight)}</span><span class="price">${fmtPrice(d.price)}</span></div>
        ${cr ? `<p class="sheet__credit">${t("photoBy")}: <a href="${esc(cr.source)}" target="_blank" rel="noopener">${esc(cr.author)}</a>,
          <a href="${esc(cr.license_url)}" target="_blank" rel="noopener license">${esc(cr.license)}</a>${cr.changed ? (lang === "en" ? ", cropped" : ", обрізано") : ""}</p>` : ""}
      </div>`;
    lastFocus = document.activeElement;
    panel.style.transform = "";
    sheet.showModal();
    document.body.style.overflow = "hidden";
  }
  function closeSheet() { if (sheet.open) sheet.close(); }
  sheet.addEventListener("close", () => {
    document.body.style.overflow = "";
    // Якщо поки картка була відкрита меню оновилось — кнопка страви вже нова, шукаємо її заново
    if (lastFocus && !lastFocus.isConnected && lastFocus.dataset && lastFocus.dataset.dish) {
      lastFocus = document.querySelector(`[data-dish="${lastFocus.dataset.dish}"]`);
    }
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  });
  $("#sheet-close").addEventListener("click", closeSheet);
  sheet.addEventListener("click", e => { if (e.target === sheet) closeSheet(); });   // клік по затемненню
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-dish]");
    if (b) openSheet(b.dataset.dish);
  });

  // Закриття свайпом униз
  let startY = null, dy = 0;
  panel.addEventListener("touchstart", e => {
    startY = panel.scrollTop <= 0 ? e.touches[0].clientY : null;
    dy = 0;
  }, { passive: true });
  panel.addEventListener("touchmove", e => {
    if (startY == null) return;
    dy = Math.max(0, e.touches[0].clientY - startY);
    panel.style.transition = "none";
    panel.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  panel.addEventListener("touchend", () => {
    if (startY == null) return;
    panel.style.transition = "transform .2s";
    if (dy > 90) closeSheet(); else panel.style.transform = "";
    startY = null;
  });

  /* ---------- Поява блоків під час прокрутки (один раз) ---------- */
  let io = null;
  function observeReveal() {
    const els = document.querySelectorAll(".reveal:not(.is-visible)");
    if (reduceMotion || !("IntersectionObserver" in window)) { els.forEach(el => el.classList.add("is-visible")); return; }
    io = io || new IntersectionObserver(entries => entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add("is-visible"); io.unobserve(en.target); }
    }), { rootMargin: "0px 0px -40px 0px" });
    els.forEach(el => io.observe(el));
  }

  /* ---------- Прихований вхід для персоналу (пункт 8.1) ----------
     5 швидких натискань на логотип у футері відкривають поле коду.
     Код перевіряє лише сервер (функція bz_login). */
  const SESSION_KEY = "bz-admin";
  const loginForm = $("#staff-login"), codeInput = $("#staff-code"), loginMsg = $("#staff-msg");
  let taps = [];
  $("#footer-logo").addEventListener("click", () => {
    const now = Date.now();
    taps = taps.filter(x => now - x < 3000).concat(now);
    if (taps.length < 5) return;
    taps = [];
    const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
    if (saved && saved.token && saved.exp > now) { location.href = "admin.html"; return; }
    loginForm.hidden = false;
    codeInput.focus();
  });
  loginForm.addEventListener("submit", async e => {
    e.preventDefault();
    const code = codeInput.value;
    if (!code) return;
    const btn = loginForm.querySelector("button");
    btn.disabled = true;
    loginMsg.textContent = "";
    try {
      const r = await window.Api.rpc("bz_login", { p_code: code });
      if (r && r.ok) {
        localStorage.setItem(SESSION_KEY, JSON.stringify({
          token: r.token, name: r.name, role: r.role, exp: Date.now() + 12 * 3600 * 1000,
        }));
        location.href = "admin.html";
        return;
      }
      loginMsg.textContent = r && r.error === "locked"
        ? `Забагато спроб. Вхід заблоковано на ${r.minutes} хв.`
        : "Невірний код";
      codeInput.select();
    } catch (err) {
      loginMsg.textContent = err.message === "not_connected" ? "Немає зв’язку з сервером" : "Не вдалося увійти. Спробуйте ще раз.";
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------- SEO: структуровані дані для Google (пункт 9) ----------
     Ресторан, адреса, телефон, години й меню з цінами — з актуальних даних. */
  function renderJsonLd() {
    const DAY = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    const base = location.href.split("#")[0].split("?")[0];
    const ld = {
      "@context": "https://schema.org",
      "@type": "Restaurant",
      name: S.name,
      description: S.tagline_uk || undefined,
      url: base,
      telephone: S.phone || undefined,
      image: S.cover_photo || new URL("img/og.png", base).href,
      currenciesAccepted: "UAH",
      address: {
        "@type": "PostalAddress",
        streetAddress: String(S.address_uk || "").split(", Вінниця")[0],
        addressLocality: "Вінниця",
        postalCode: "21000",
        addressCountry: "UA",
      },
      hasMap: S.maps_url || undefined,
      sameAs: [S.instagram, S.facebook].filter(Boolean),
      openingHoursSpecification: D.opening_hours.filter(h => !h.closed).map(h => ({
        "@type": "OpeningHoursSpecification", dayOfWeek: DAY[h.day - 1], opens: h.open, closes: h.close,
      })).concat(D.hours_exceptions.filter(e => e.date >= kyivNow().date).map(e => ({
        "@type": "OpeningHoursSpecification", validFrom: e.date, validThrough: e.date,
        opens: e.closed ? "00:00" : e.open, closes: e.closed ? "00:00" : e.close,
      }))),
      hasMenu: {
        "@type": "Menu",
        name: "Меню",
        inLanguage: "uk",
        hasMenuSection: cats().map(c => ({
          "@type": "MenuSection",
          name: c.name_uk,
          hasMenuItem: dishesOf(c).map(d => ({
            "@type": "MenuItem",
            name: d.name_uk,
            description: d.description_uk || undefined,
            image: photoOf(d) ? new URL(photoOf(d), base).href : undefined,
            offers: { "@type": "Offer", price: d.price, priceCurrency: "UAH",
                      availability: d.in_stock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" },
          })),
        })),
      },
    };
    $("#ld-restaurant").textContent = JSON.stringify(ld);
  }

  /* ---------- Офлайн і миттєве відкриття (service worker) ---------- */
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }

  /* ---------- Старт ---------- */
  renderAll();
  setInterval(() => { renderStatus(); renderHours(); }, 30000);
})();
