/* =========================================================
   «Базилік» — service worker (крок 7)
   Після першого візиту оболонка сайту (HTML, CSS, JS, шрифти)
   береться з пам'яті телефона — меню відкривається миттєво,
   навіть зі слабким інтернетом у залі.
   Дані меню (ціни, стоп-лист) сюди НЕ потрапляють: їх оновлює js/api.js.
   Після зміни файлів сайту збільште VERSION — старий кеш видалиться.
   ========================================================= */
const VERSION = "bz-v8";
const SHELL = [
  "./", "index.html",
  "css/style.css", "css/menu.css",
  "js/config.js", "js/data.js", "js/api.js", "js/app.js",
  "img/favicon.svg", "img/leaf.svg", "img/icon-180.png", "img/cover.webp", "img/dishes/photos.json",
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Спершу з пам'яті, паралельно оновити з мережі (наступного разу — свіже)
function staleWhileRevalidate(req, e) {
  return caches.open(VERSION).then(cache => cache.match(req, { ignoreSearch: true }).then(hit => {
    const net = fetch(req).then(res => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  }));
}

// Назавжди з пам'яті (файли, що не змінюються: шрифти, фото з унікальними іменами)
function cacheFirst(req) {
  return caches.open(VERSION).then(cache => cache.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok || res.type === "opaque") cache.put(req, res.clone());
    return res;
  })));
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Адмінка — завжди з мережі, щоб персонал бачив найновішу версію
  if (url.origin === location.origin && /(^|\/)(admin\.html|js\/admin\.js|css\/admin\.css|sw\.js)$/.test(url.pathname)) return;

  // Фото страв мають незмінні імена — беремо з пам'яті без повторного запиту
  if (url.origin === location.origin && /\/img\/dishes\/[\w-]+\.webp$/.test(url.pathname)) {
    e.respondWith(cacheFirst(req));
    return;
  }

  if (url.origin === location.origin) {
    // Сторінка меню: будь-яка адреса з #, ?utm=… тощо — це той самий index.html
    if (req.mode === "navigate") {
      e.respondWith(staleWhileRevalidate(new Request(new URL("index.html", self.registration.scope)), e)
        .catch(() => caches.match("index.html")));
      return;
    }
    e.respondWith(staleWhileRevalidate(req, e));
    return;
  }
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(cacheFirst(req));
    return;
  }
  if (url.pathname.includes("/storage/v1/object/public/")) {
    e.respondWith(cacheFirst(req));
  }
  // Усе інше (запити до бази) — звичайним шляхом
});
