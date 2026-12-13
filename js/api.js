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

  async function load() {
    if (!connected) return window.BAZILIK_SEED;
    try {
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
    } catch (e) {
      console.warn("Supabase недоступна, показую стартові дані:", e.message);
      return window.BAZILIK_SEED;
    }
  }

  return { connected, load, rpc };
})();
