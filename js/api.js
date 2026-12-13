/* =========================================================
   Шар даних.
   Якщо в config.js вказано Supabase — меню читається з бази
   (без бібліотек, звичайними запитами — так швидше).
   Якщо ні або база недоступна — показуються стартові дані з data.js.
   ========================================================= */
window.Api = (function () {
  "use strict";
  const C = window.BZ_CONFIG || {};
  const url = (C.supabaseUrl || "").replace(/\/+$/, "");
  const key = C.supabaseKey || "";
  const connected = Boolean(url && key);

  function headers(extra) {
    const h = { apikey: key, ...extra };
    if (key.startsWith("eyJ")) h.Authorization = "Bearer " + key;   // старий формат ключа (JWT)
    return h;
  }

  async function rest(path) {
    const r = await fetch(`${url}/rest/v1/${path}`, { headers: headers() });
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  }

  // Виклик серверної функції (вхід, адмінка)
  async function rpc(name, args) {
    if (!connected) throw new Error("not_connected");
    const r = await fetch(`${url}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify(args || {}),
    });
    const body = await r.json().catch(() => null);
    if (!r.ok) {
      const err = new Error((body && body.message) || `${name}: ${r.status}`);
      err.status = r.status;
      throw err;
    }
    return body;
  }

  async function fetchAll() {
    const [categories, dishes, opening_hours, hours_exceptions, settings] = await Promise.all([
      rest("categories?select=*&order=sort"),
      rest("dishes?select=*&order=sort"),
      rest("opening_hours?select=*&order=day"),
      rest("hours_exceptions?select=*&order=date"),
      rest("settings?select=data&id=eq.1"),
    ]);
    return {
      categories, dishes, opening_hours, hours_exceptions,
      settings: { ...(window.BAZILIK_SEED || {}).settings, ...(settings[0] && settings[0].data) },
    };
  }

  /* Миттєве відкриття (пункт 9): останнє меню зберігається на телефоні.
     При повторному відкритті воно показується одразу, а свіже
     підтягується у фоні; якщо щось змінилось — викликається onUpdate. */
  const CACHE_KEY = "bz-menu-v1";
  let lastJson = null, lastFetch = 0, onUpdate = null;

  function readCache() {
    try { const raw = localStorage.getItem(CACHE_KEY); if (raw) { lastJson = raw; return JSON.parse(raw); } }
    catch (e) { /* пошкоджений кеш — ігноруємо */ }
    return null;
  }
  async function refresh() {
    lastFetch = Date.now();
    const data = await fetchAll();
    const json = JSON.stringify(data);
    if (json === lastJson) return null;
    lastJson = json;
    try { localStorage.setItem(CACHE_KEY, json); } catch (e) { /* немає місця — не страшно */ }
    return data;
  }

  async function load(cb) {
    onUpdate = cb || null;
    if (!connected) return window.BAZILIK_SEED;
    const cached = readCache();
    if (cached) {
      refresh().then(d => { if (d && onUpdate) onUpdate(d); })
        .catch(e => console.warn("Немає зв’язку, показую збережене меню:", e.message));
      return cached;
    }
    try { return (await refresh()) || JSON.parse(lastJson); }
    catch (e) {
      console.warn("Supabase недоступна, показую стартові дані:", e.message);
      return window.BAZILIK_SEED;
    }
  }

  // Гість повернувся на вкладку — перевірити стоп-лист і ціни (не частіше ніж раз на хвилину)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !connected || Date.now() - lastFetch < 60000) return;
    refresh().then(d => { if (d && onUpdate) onUpdate(d); }).catch(() => {});
  });

  return { connected, load, rpc };
})();
