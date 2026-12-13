/* =========================================================
   «Базилік» — адмін-панель (крок 6)
   Усі зміни йдуть через серверні функції bz_* у Supabase:
   вони перевіряють код/сесію й роль і пишуть журнал змін.
   ========================================================= */
(async function () {
  "use strict";

  /* ---------- Підключення ---------- */
  const C = window.BZ_CONFIG || {};
  const BASE = (C.supabaseUrl || "").replace(/\/+$/, "");
  const KEY = C.supabaseKey || "";
  const SESSION_KEY = "bz-admin";
  let sess = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");

  function leave() { localStorage.removeItem(SESSION_KEY); location.replace("./"); }
  if (!BASE || !sess || !sess.token || !(sess.exp > Date.now())) return leave();

  const headers = extra => {
    const h = { apikey: KEY, ...extra };
    if (KEY.startsWith("eyJ")) h.Authorization = "Bearer " + KEY;
    return h;
  };
  async function rpc(name, args) {
    const r = await fetch(`${BASE}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: headers({ "Content-Type": "application/json" }),
      body: JSON.stringify({ p_token: sess.token, ...args }),
    });
    const body = await r.json().catch(() => null);
    if (!r.ok) {
      const msg = (body && body.message) || `HTTP ${r.status}`;
      if (msg === "unauthorized") { leave(); }
      throw new Error(msg);
    }
    return body;
  }
  async function rest(path) {
    const r = await fetch(`${BASE}/rest/v1/${path}`, { headers: headers() });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }

  /* ---------- Допоміжне ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = s => String(s || "").toLowerCase().replace(/[’'ʼ`]/g, "'").trim();
  const NB = " ";
  const DAYS = ["Понеділок", "Вівторок", "Середа", "Четвер", "П’ятниця", "Субота", "Неділя"];
  const ROLE = { owner: "Власник", manager: "Менеджер" };

  const ERR = {
    name_required: "Вкажіть назву.",
    price_invalid: "Перевірте ціну — ціле число від 0.",
    category_required: "Оберіть категорію.",
    time_invalid: "Перевірте час: формат 11:00.",
    date_invalid: "Вкажіть дату.",
    day_invalid: "Невірний день тижня.",
    forbidden: "Для цього потрібні права власника.",
    field_invalid: "Невірне значення поля.",
    taken: "Такий код уже використовується — оберіть інший.",
    too_short: "Код має бути не коротшим за 6 символів.",
    self_lockout: "Не можна вимкнути або понизити власний доступ.",
    not_found: "Запис не знайдено — оновіть сторінку.",
    upload_failed: "Не вдалося завантажити фото. Спробуйте ще раз.",
    image_failed: "Не вдалося обробити фото. Спробуйте інше.",
  };
  const errText = e => ERR[e.message] || `Помилка: ${e.message}`;

  let toastTimer;
  function toast(msg, isError) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.toggle("is-error", !!isError);
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, isError ? 5000 : 2200);
  }

  /* ---------- Хто увійшов ---------- */
  let me;
  try { me = await rpc("bz_me"); } catch (e) { return leave(); }
  const isOwner = me.role === "owner";
  $("#who").textContent = `${me.name} · ${ROLE[me.role] || me.role}`;
  $("#logout").addEventListener("click", async () => {
    try { await rpc("bz_logout"); } catch (e) { /* все одно виходимо */ }
    leave();
  });

  /* ---------- Дані ---------- */
  let D = {};
  async function loadData() {
    const [categories, dishes, hours, exceptions, settings] = await Promise.all([
      rest("categories?select=*&order=sort"),
      rest("dishes?select=*&order=sort"),
      rest("opening_hours?select=*&order=day"),
      rest("hours_exceptions?select=*&order=date"),
      rest("settings?select=data&id=eq.1"),
    ]);
    D = { categories, dishes, hours, exceptions, settings: (settings[0] && settings[0].data) || {} };
  }

  /* ---------- Модальне вікно ---------- */
  const modal = $("#modal");
  let modalSubmit = null;
  function openModal({ title, body, foot, onSubmit }) {
    $("#modal-title").textContent = title;
    $("#modal-body").innerHTML = body;
    $("#modal-foot").innerHTML = foot;
    $("#modal-error").textContent = "";
    modalSubmit = onSubmit;
    modal.showModal();
    const first = $("#modal-body input, #modal-body select, #modal-body textarea");
    if (first && matchMedia("(hover: hover)").matches) first.focus();
  }
  $("#modal-form").addEventListener("submit", async e => {
    const btn = e.submitter;
    if (!btn || btn.value === "cancel") return;           // закрити
    e.preventDefault();
    if (!modalSubmit) return;
    $("#modal-error").textContent = "";
    btn.disabled = true;
    try {
      const keepOpen = await modalSubmit(btn.value, new FormData($("#modal-form")));
      if (!keepOpen) modal.close();
    } catch (err) {
      $("#modal-error").textContent = errText(err);
    } finally {
      btn.disabled = false;
    }
  });
  const fv = (fd, k) => (fd.get(k) ?? "").toString().trim();
  const fb = (fd, k) => fd.get(k) === "on";

  /* ---------- Фото: стиснення в WebP, обрізання, завантаження ---------- */
  async function processImage(file, kind) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch (e) { throw new Error("image_failed"); }
    const target = kind === "cover" ? { w: 1600, ar: 16 / 9 } : kind === "dish" ? { w: 1200, ar: 4 / 3 } : null;
    let sx = 0, sy = 0, sw = bmp.width, sh = bmp.height, w, h;
    if (target) {                                     // обрізання по центру до потрібних пропорцій
      if (sw / sh > target.ar) { sw = sh * target.ar; sx = (bmp.width - sw) / 2; }
      else { sh = sw / target.ar; sy = (bmp.height - sh) / 2; }
      w = Math.min(target.w, Math.round(sw)); h = Math.round(w / target.ar);
    } else {                                          // логотип — без обрізання
      const k = Math.min(1, 600 / Math.max(sw, sh)); w = Math.round(sw * k); h = Math.round(sh * k);
    }
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const ctx = cv.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h);
    let blob = await new Promise(r => cv.toBlob(r, "image/webp", 0.82));
    if (!blob || blob.type !== "image/webp") blob = await new Promise(r => cv.toBlob(r, "image/jpeg", 0.85));
    if (!blob) throw new Error("image_failed");
    return blob;
  }
  async function deleteFile(path) {
    if (!path) return;
    await fetch(`${BASE}/storage/v1/object/photos`, {
      method: "DELETE",
      headers: headers({ "Content-Type": "application/json", "x-staff-token": sess.token }),
      body: JSON.stringify({ prefixes: [path] }),
    }).catch(() => {});
  }
  const pathFromUrl = url => (url && url.includes("/object/public/photos/")) ? url.split("/object/public/photos/")[1] : null;

  async function uploadPhoto(kind, dishId, file) {
    const blob = await processImage(file, kind);
    const ext = blob.type === "image/webp" ? "webp" : "jpg";
    const path = `${kind}/${dishId ? dishId + "-" : ""}${Date.now().toString(36)}.${ext}`;
    const r = await fetch(`${BASE}/storage/v1/object/photos/${path}`, {
      method: "POST",
      headers: headers({ "Content-Type": blob.type, "x-staff-token": sess.token, "cache-control": "max-age=31536000" }),
      body: blob,
    });
    if (!r.ok) throw new Error("upload_failed");
    const url = `${BASE}/storage/v1/object/public/photos/${path}`;
    let res;
    try { res = await rpc("bz_set_photo", { p_kind: kind, p_dish_id: dishId || null, p_path: path, p_url: url }); }
    catch (e) { await deleteFile(path); throw e; }
    await deleteFile(res.old_path);
    return url;
  }
  async function removePhoto(kind, dishId) {
    const res = await rpc("bz_set_photo", { p_kind: kind, p_dish_id: dishId || null, p_path: null, p_url: null });
    await deleteFile(res.old_path);
  }

  /* ---------- Вкладки ---------- */
  const TABS = [
    { id: "menu", label: "Меню" },
    { id: "prices", label: "Ціни" },
    { id: "hours", label: "Години" },
    { id: "info", label: "Заклад" },
    ...(isOwner ? [{ id: "staff", label: "Персонал" }, { id: "log", label: "Журнал" }] : []),
    { id: "code", label: "Мій код" },
  ];
  let tab = (location.hash.slice(1) && TABS.some(t => t.id === location.hash.slice(1))) ? location.hash.slice(1) : "menu";
  function renderTabs() {
    $("#tabs").innerHTML = TABS.map(t =>
      `<button class="adm-tab" type="button" data-tab="${t.id}"${t.id === tab ? ' aria-current="page"' : ""}>${t.label}</button>`).join("");
  }
  $("#tabs").addEventListener("click", e => {
    const b = e.target.closest("[data-tab]");
    if (!b) return;
    tab = b.dataset.tab;
    history.replaceState(null, "", "#" + tab);
    render();
  });
  const VIEWS = {};
  function render() {
    renderTabs();
    const v = $("#view");
    v.innerHTML = "";
    VIEWS[tab](v);
  }
  async function refresh() { await loadData(); render(); }

  /* =========================================================
     6.2. Зміна коду (обов'язково після першого входу)
     ========================================================= */
  VIEWS.code = (v, forced) => {
    v.innerHTML = `
      <div class="narrow">
        <h1>${forced ? "Змініть код" : "Мій код"}</h1>
        <p class="hint">${forced
          ? "Це перший вхід із цим кодом. Придумайте власний код — від 6 символів, краще 8+ цифр і літер."
          : "Новий код — від 6 символів. На інших пристроях вас буде виведено."}</p>
        <form id="code-form" novalidate>
          <label class="field"><span>Новий код</span><input type="password" name="c1" autocomplete="new-password" required></label>
          <label class="field"><span>Повторіть код</span><input type="password" name="c2" autocomplete="new-password" required></label>
          <p class="form-error" id="code-err" role="alert"></p>
          <button class="btn btn--primary" type="submit">Зберегти код</button>
        </form>
      </div>`;
    $("#code-form").addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(e.target), c1 = fd.get("c1"), c2 = fd.get("c2");
      const err = $("#code-err");
      if (c1.length < 6) { err.textContent = ERR.too_short; return; }
      if (c1 !== c2) { err.textContent = "Коди не збігаються."; return; }
      const r = await rpc("bz_change_code", { p_new: c1 }).catch(x => ({ ok: false, error: x.message }));
      if (!r.ok) {
        err.textContent = r.error === "locked" ? `Забагато спроб. Спробуйте через ${r.minutes} хв.` : (ERR[r.error] || errText(new Error(r.error)));
        return;
      }
      me.must_change = false;
      toast("Код змінено");
      if (forced) { tab = "menu"; renderTabs(); $("#tabs").hidden = false; render(); }
      else e.target.reset();
    });
  };

  /* =========================================================
     6.3. Меню: категорії, страви, стоп-лист
     ========================================================= */
  VIEWS.menu = v => {
    const q = VIEWS.menu.q || "";
    v.innerHTML = `
      <h1>Меню</h1>
      <p class="hint">Натисніть на страву, щоб змінити її. Перемикач праворуч — «Є в наявності» (стоп-лист). Порядок категорій змінюється перетягуванням за ⋮⋮.</p>
      <div class="toolbar">
        <input type="search" id="menu-q" placeholder="Знайти страву…" value="${esc(q)}" aria-label="Знайти страву">
        <button class="btn btn--primary" type="button" data-act="add-cat">+ Категорія</button>
      </div>
      <ul class="cat-list" id="cat-list">
        ${D.categories.map(c => {
          const list = D.dishes.filter(d => d.category_id === c.id);
          return `<li class="cat" data-cat="${c.id}">
            <div class="cat__head">
              <button class="drag" type="button" data-drag aria-label="Перетягнути категорію «${esc(c.name_uk)}» (або стрілки вгору/вниз)">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>
              </button>
              <h3>${esc(c.name_uk)}</h3>
              ${c.hidden ? '<span class="badge">прихована</span>' : ""}
              ${c.available_from ? `<span class="badge">${c.available_from}–${c.available_to}</span>` : ""}
              <button class="btn btn--ghost btn--sm" type="button" data-act="edit-cat" data-id="${c.id}">Змінити</button>
            </div>
            <ul class="dish-list">
              ${list.map(d => `
                <li class="arow${d.in_stock ? "" : " is-out"}" data-q="${esc(norm(d.name_uk + " " + (d.name_en || "")))}">
                  <button class="arow__main" type="button" data-act="edit-dish" data-id="${d.id}">
                    ${d.photo ? `<img class="arow__thumb" src="${esc(d.photo)}" alt="" loading="lazy">` : ""}
                    <span class="arow__text">
                      <span class="arow__name">${esc(d.name_uk)}</span>
                      <span class="arow__meta">
                        <b>${d.price}${NB}₴</b>${d.weight ? `<span>${esc(d.weight)}</span>` : ""}
                        ${d.is_hit ? '<span class="tag tag--hit">Хіт</span>' : ""}
                        ${d.is_new ? '<span class="tag tag--new">Новинка</span>' : ""}
                        ${d.hidden ? '<span class="badge">прихована</span>' : ""}
                        ${d.in_stock ? "" : '<span class="badge badge--warn">немає в наявності</span>'}
                      </span>
                    </span>
                  </button>
                  <label class="switch" title="Є в наявності">
                    <input type="checkbox" data-act="stock" data-id="${d.id}"${d.in_stock ? " checked" : ""} aria-label="«${esc(d.name_uk)}» є в наявності">
                    <span class="switch__track"></span>
                  </label>
                </li>`).join("") || '<li class="arow"><span class="hint" style="margin:12px 0">Поки порожньо — гості цієї категорії не бачать.</span></li>'}
            </ul>
            <div class="cat__add"><button class="btn btn--ghost btn--sm" type="button" data-act="add-dish" data-cat="${c.id}">+ Страва</button></div>
          </li>`;
        }).join("")}
      </ul>`;

    const filter = () => {
      const val = norm($("#menu-q").value);
      VIEWS.menu.q = $("#menu-q").value;
      $$(".cat", v).forEach(cat => {
        let n = 0;
        $$(".arow[data-q]", cat).forEach(li => { const ok = !val || li.dataset.q.includes(val); li.hidden = !ok; if (ok) n++; });
        cat.hidden = !!val && n === 0;
      });
    };
    $("#menu-q").addEventListener("input", filter);
    if (q) filter();
    enableCategoryDrag($("#cat-list"));
  };

  // Перетягування категорій (палець, миша) і стрілки на клавіатурі
  function enableCategoryDrag(list) {
    const save = async () => {
      const ids = $$(".cat", list).map(x => x.dataset.cat);
      if (ids.join() === D.categories.map(c => c.id).join()) return;
      try { await rpc("bz_reorder_categories", { p_ids: ids }); toast("Порядок збережено"); await loadData(); }
      catch (e) { toast(errText(e), true); refresh(); }
    };
    list.addEventListener("pointerdown", e => {
      const handle = e.target.closest("[data-drag]");
      if (!handle) return;
      e.preventDefault();
      const item = handle.closest(".cat");
      handle.setPointerCapture(e.pointerId);
      list.classList.add("is-sorting");
      item.classList.add("is-dragging");
      item.scrollIntoView({ block: "nearest" });
      const move = ev => {
        const y = ev.clientY;
        const others = $$(".cat", list).filter(x => x !== item);
        const before = others.find(o => { const r = o.getBoundingClientRect(); return y < r.top + r.height / 2; });
        if (before) { if (before !== item.nextElementSibling) list.insertBefore(item, before); }
        else if (item !== list.lastElementChild) list.appendChild(item);
      };
      const up = () => {
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", up);
        handle.removeEventListener("pointercancel", up);
        list.classList.remove("is-sorting");
        item.classList.remove("is-dragging");
        item.scrollIntoView({ block: "center" });
        save();
      };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", up);
      handle.addEventListener("pointercancel", up);
    });
    list.addEventListener("keydown", e => {
      const handle = e.target.closest("[data-drag]");
      if (!handle || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      e.preventDefault();
      const item = handle.closest(".cat");
      if (e.key === "ArrowUp" && item.previousElementSibling) list.insertBefore(item, item.previousElementSibling);
      if (e.key === "ArrowDown" && item.nextElementSibling) list.insertBefore(item.nextElementSibling, item);
      handle.focus();
      clearTimeout(enableCategoryDrag.t);
      enableCategoryDrag.t = setTimeout(save, 700);
    });
  }

  // Дії в меню
  $("#view").addEventListener("click", e => {
    const b = e.target.closest("[data-act]");
    if (!b || b.dataset.act === "stock") return;
    const act = b.dataset.act;
    if (act === "add-cat") catForm(null);
    if (act === "edit-cat") catForm(D.categories.find(c => c.id === b.dataset.id));
    if (act === "add-dish") dishForm(null, b.dataset.cat);
    if (act === "edit-dish") dishForm(D.dishes.find(d => d.id === b.dataset.id));
  });
  $("#view").addEventListener("change", async e => {
    const el = e.target;
    if (el.dataset.act !== "stock") return;
    el.disabled = true;
    try {
      await rpc("bz_set_stock", { p_id: el.dataset.id, p_in_stock: el.checked });
      const d = D.dishes.find(x => x.id === el.dataset.id);
      d.in_stock = el.checked;
      el.closest(".arow").classList.toggle("is-out", !el.checked);
      toast(el.checked ? "Є в наявності" : "Додано до стоп-листа");
    } catch (err) { el.checked = !el.checked; toast(errText(err), true); }
    finally { el.disabled = false; }
  });

  function catForm(c) {
    const isNew = !c;
    c = c || { name_uk: "", hidden: false };
    const count = isNew ? 0 : D.dishes.filter(d => d.category_id === c.id).length;
    openModal({
      title: isNew ? "Нова категорія" : "Категорія",
      body: `
        <label class="field"><span>Назва *</span><input type="text" name="name_uk" value="${esc(c.name_uk)}" required></label>
        <label class="field"><span>Назва англійською</span><input type="text" name="name_en" value="${esc(c.name_en)}"></label>
        <label class="field"><span>Коротка назва для кнопки в стрічці</span><input type="text" name="chip_uk" value="${esc(c.chip_uk)}"><small>Якщо порожньо — показується повна назва.</small></label>
        <fieldset><legend>Подається лише в певний час</legend>
          <p class="hint">Наприклад, сніданки 11:00–15:00. Залиште порожнім, якщо весь день.</p>
          <div class="row2">
            <label class="field"><span>З</span><input type="time" name="available_from" value="${esc(c.available_from)}"></label>
            <label class="field"><span>До</span><input type="time" name="available_to" value="${esc(c.available_to)}"></label>
          </div>
        </fieldset>
        <label class="check"><input type="checkbox" name="hidden"${c.hidden ? " checked" : ""}> Приховати від гостей</label>`,
      foot: `<button class="btn btn--primary" value="save">Зберегти</button>
             ${isNew ? "" : '<span class="spacer"></span><button class="btn btn--danger" value="delete">Видалити</button>'}`,
      onSubmit: async (action, fd) => {
        if (action === "delete") {
          const warn = count ? `Разом із категорією буде видалено ${count} страв(и). ` : "";
          if (!confirm(`Видалити категорію «${c.name_uk}»? ${warn}Цю дію не можна скасувати.`)) return true;
          const photos = D.dishes.filter(d => d.category_id === c.id).map(d => pathFromUrl(d.photo)).filter(Boolean);
          await rpc("bz_delete_category", { p_id: c.id });
          await Promise.all(photos.map(deleteFile));
          toast("Категорію видалено");
        } else {
          const from = fv(fd, "available_from"), to = fv(fd, "available_to");
          if (!!from !== !!to) throw new Error("time_invalid");
          await rpc("bz_save_category", { p: {
            id: c.id || null, name_uk: fv(fd, "name_uk"), name_en: fv(fd, "name_en"),
            chip_uk: fv(fd, "chip_uk"), chip_en: c.chip_en || "",
            available_from: from, available_to: to, hidden: fb(fd, "hidden"),
          } });
          toast("Збережено");
        }
        await refresh();
      },
    });
  }

  function dishForm(d, catId) {
    const isNew = !d;
    d = d || { category_id: catId, name_uk: "", price: "", in_stock: true };
    const photoBlock = isNew
      ? '<p class="hint">Фото можна додати одразу після збереження страви.</p>'
      : `<div class="photo-box">
           ${d.photo ? `<img src="${esc(d.photo)}" alt="Фото страви">` : '<span class="photo-box__empty">Фото немає</span>'}
           <label class="btn btn--ghost btn--sm file-btn">${d.photo ? "Замінити фото" : "Завантажити фото"}
             <input type="file" accept="image/*" data-photo="dish"></label>
           ${d.photo ? '<button class="btn btn--danger btn--sm" type="button" data-photo-remove="dish">Видалити фото</button>' : ""}
         </div>`;
    openModal({
      title: isNew ? "Нова страва" : "Страва",
      body: `
        <label class="field"><span>Назва *</span><input type="text" name="name_uk" value="${esc(d.name_uk)}" required></label>
        <label class="field"><span>Назва англійською</span><input type="text" name="name_en" value="${esc(d.name_en)}"><small>Якщо порожньо — в англійській версії показується українська назва.</small></label>
        <label class="field"><span>Категорія *</span><select name="category_id">
          ${D.categories.map(c => `<option value="${c.id}"${c.id === d.category_id ? " selected" : ""}>${esc(c.name_uk)}</option>`).join("")}
        </select></label>
        <div class="row2">
          <label class="field"><span>Ціна, ₴ *</span><input type="number" name="price" inputmode="numeric" min="0" step="1" value="${esc(d.price)}" required></label>
          <label class="field"><span>Вага / об’єм</span><input type="text" name="weight" value="${esc(d.weight)}" placeholder="300 г"></label>
        </div>
        <label class="field"><span>Опис</span><textarea name="description_uk">${esc(d.description_uk)}</textarea></label>
        <label class="field"><span>Опис англійською</span><textarea name="description_en">${esc(d.description_en)}</textarea></label>
        <div class="checks">
          <label class="check"><input type="checkbox" name="is_hit"${d.is_hit ? " checked" : ""}> Хіт</label>
          <label class="check"><input type="checkbox" name="is_chef"${d.is_chef ? " checked" : ""}> Від шефа</label>
          <label class="check"><input type="checkbox" name="is_new"${d.is_new ? " checked" : ""}> Новинка</label>
        </div>
        <div class="checks">
          <label class="check"><input type="checkbox" name="in_stock"${d.in_stock ? " checked" : ""}> Є в наявності</label>
          <label class="check"><input type="checkbox" name="hidden"${d.hidden ? " checked" : ""}> Приховати від гостей</label>
        </div>
        <fieldset><legend>Фото</legend>${photoBlock}</fieldset>`,
      foot: `<button class="btn btn--primary" value="save">Зберегти</button>
             ${isNew ? "" : '<span class="spacer"></span><button class="btn btn--danger" value="delete">Видалити страву</button>'}`,
      onSubmit: async (action, fd) => {
        if (action === "delete") {
          if (!confirm(`Видалити страву «${d.name_uk}»? Цю дію не можна скасувати.`)) return true;
          const r = await rpc("bz_delete_dish", { p_id: d.id });
          await deleteFile(pathFromUrl(r.photo));
          toast("Страву видалено");
          await refresh();
          return;
        }
        const r = await rpc("bz_save_dish", { p: {
          id: d.id || null, category_id: fd.get("category_id"),
          name_uk: fv(fd, "name_uk"), name_en: fv(fd, "name_en"),
          description_uk: fv(fd, "description_uk"), description_en: fv(fd, "description_en"),
          weight: fv(fd, "weight"), price: fv(fd, "price"),
          is_hit: fb(fd, "is_hit"), is_chef: fb(fd, "is_chef"), is_new: fb(fd, "is_new"),
          in_stock: fb(fd, "in_stock"), hidden: fb(fd, "hidden"),
        } });
        toast("Збережено");
        await refresh();
        if (isNew) {                                   // одразу дати змогу додати фото
          dishForm(D.dishes.find(x => x.id === r.id));
          return true;
        }
      },
    });
    bindPhotoInputs(() => d.id, async () => { await refresh(); dishForm(D.dishes.find(x => x.id === d.id)); });
  }

  // Завантаження/видалення фото в модальному вікні
  function bindPhotoInputs(getDishId, after) {
    const body = $("#modal-body");
    body.querySelectorAll("input[data-photo]").forEach(inp => inp.addEventListener("change", async () => {
      const file = inp.files && inp.files[0];
      if (!file) return;
      const label = inp.closest("label");
      label.firstChild.textContent = "Завантаження… ";
      try { await uploadPhoto(inp.dataset.photo, getDishId(), file); toast("Фото збережено"); await after(); }
      catch (e) { toast(errText(e), true); label.firstChild.textContent = "Спробувати ще раз "; }
    }));
    body.querySelectorAll("[data-photo-remove]").forEach(b => b.addEventListener("click", async () => {
      if (!confirm("Видалити фото?")) return;
      try { await removePhoto(b.dataset.photoRemove, getDishId()); toast("Фото видалено"); await after(); }
      catch (e) { toast(errText(e), true); }
    }));
  }

  /* =========================================================
     Швидка зміна цін одним списком
     ========================================================= */
  VIEWS.prices = v => {
    v.innerHTML = `
      <h1>Ціни</h1>
      <p class="hint">Змініть потрібні ціни й натисніть «Зберегти». Змінені поля підсвічуються.</p>
      <input type="search" id="price-q" placeholder="Знайти страву…" aria-label="Знайти страву" style="margin-bottom:8px">
      <form id="price-form" novalidate>
        ${D.categories.map(c => {
          const list = D.dishes.filter(d => d.category_id === c.id);
          if (!list.length) return "";
          return `<section data-sec><h2 class="price-cat">${esc(c.name_uk)}</h2>
            ${list.map(d => `<label class="price-row" data-q="${esc(norm(d.name_uk))}">
              <span>${esc(d.name_uk)}${d.weight ? ` <small class="muted">${esc(d.weight)}</small>` : ""}</span>
              <input type="number" inputmode="numeric" min="0" step="1" name="${d.id}" value="${d.price}" data-old="${d.price}" aria-label="Ціна «${esc(d.name_uk)}», гривень">
            </label>`).join("")}</section>`;
        }).join("")}
      </form>
      <div class="savebar"><button class="btn btn--primary" type="button" id="price-save" disabled>Зберегти</button></div>`;
    const form = $("#price-form"), btn = $("#price-save");
    const changed = () => $$("input", form).filter(i => i.value !== i.dataset.old);
    const update = () => {
      $$("input", form).forEach(i => i.closest(".price-row").classList.toggle("is-changed", i.value !== i.dataset.old));
      const n = changed().length;
      btn.disabled = !n;
      btn.textContent = n ? `Зберегти зміни (${n})` : "Зберегти";
    };
    form.addEventListener("input", update);
    $("#price-q").addEventListener("input", e => {
      const q = norm(e.target.value);
      $$(".price-row", form).forEach(r => { r.hidden = !!q && !r.dataset.q.includes(q); });
      $$("[data-sec]", form).forEach(s => { s.hidden = !$$(".price-row:not([hidden])", s).length; });
    });
    btn.addEventListener("click", async () => {
      const list = changed().map(i => ({ id: i.name, price: i.value === "" ? null : Number(i.value) }));
      if (list.some(x => x.price == null || !Number.isInteger(x.price) || x.price < 0)) { toast(ERR.price_invalid, true); return; }
      btn.disabled = true;
      try {
        const r = await rpc("bz_set_prices", { p: list });
        toast(`Збережено цін: ${r.changed}`);
        await refresh();
      } catch (e) { toast(errText(e), true); btn.disabled = false; }
    });
  };

  /* =========================================================
     6.4. Години роботи, особливі години, винятки
     ========================================================= */
  VIEWS.hours = v => {
    const hours = [1, 2, 3, 4, 5, 6, 7].map(day => D.hours.find(h => h.day === day) || { day, open: "11:00", close: "23:00", closed: false });
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Kyiv" }).format(new Date());
    const fmtDate = s => new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(s + "T12:00:00Z"));
    const special = D.categories.filter(c => c.available_from);
    v.innerHTML = `
      <h1>Години роботи</h1>
      <p class="hint">Час — київський. Якщо закриття після півночі (наприклад 02:00), статус рахується правильно.</p>
      <form id="hours-form" novalidate>
        ${hours.map(h => `
          <div class="hours-row" data-day="${h.day}">
            <span class="hours-row__day">${DAYS[h.day - 1]}</span>
            <div class="hours-row__inputs">
              <input type="time" name="open" value="${esc(h.open || "")}" aria-label="${DAYS[h.day - 1]}: відкриття"${h.closed ? " disabled" : ""}>
              <input type="time" name="close" value="${esc(h.close || "")}" aria-label="${DAYS[h.day - 1]}: закриття"${h.closed ? " disabled" : ""}>
              <label class="check"><input type="checkbox" name="closed"${h.closed ? " checked" : ""}> Вихідний</label>
            </div>
          </div>`).join("")}
        <div class="toolbar">
          <button class="btn btn--primary" type="submit">Зберегти графік</button>
          <button class="btn btn--ghost" type="button" id="apply-all">Застосувати понеділок до всіх днів</button>
        </div>
      </form>

      <h2>Особливі години</h2>
      <p class="hint">Категорії, які подаються лише в певний час. Змінюється в налаштуваннях категорії.</p>
      <ul class="list-plain">
        ${special.map(c => `<li><span>${esc(c.name_uk)} — ${c.available_from}–${c.available_to}</span><button class="btn btn--ghost btn--sm" type="button" data-act="edit-cat" data-id="${c.id}">Змінити</button></li>`).join("") || '<li class="muted">Немає</li>'}
      </ul>

      <h2>Свята й особливі дні</h2>
      <p class="hint">Мають перевагу над звичайним графіком: свята, санітарний день, скорочений день.</p>
      <ul class="list-plain">
        ${D.exceptions.map(x => `<li${x.date < today ? ' class="muted"' : ""}>
          <span><b>${fmtDate(x.date)}</b> — ${x.closed ? "зачинено" : `${x.open}–${x.close}`}${x.note_uk ? ` · ${esc(x.note_uk)}` : ""}</span>
          <button class="btn btn--danger btn--sm" type="button" data-del-ex="${x.date}">Видалити</button></li>`).join("") || '<li class="muted">Немає</li>'}
      </ul>
      <form id="ex-form" novalidate>
        <fieldset><legend>Додати особливий день</legend>
          <label class="field"><span>Дата</span><input type="date" name="date" min="${today}" required></label>
          <label class="check"><input type="checkbox" name="closed" checked> Зачинено весь день</label>
          <div class="row2" id="ex-times" hidden>
            <label class="field"><span>Відкриття</span><input type="time" name="open" value="11:00"></label>
            <label class="field"><span>Закриття</span><input type="time" name="close" value="18:00"></label>
          </div>
          <label class="field"><span>Пояснення для гостей</span><input type="text" name="note_uk" placeholder="Санітарний день"></label>
          <button class="btn btn--primary" type="submit">Додати</button>
        </fieldset>
      </form>`;

    const form = $("#hours-form");
    form.addEventListener("change", e => {
      if (e.target.name !== "closed") return;
      const row = e.target.closest(".hours-row");
      $$("input[type=time]", row).forEach(i => { i.disabled = e.target.checked; });
    });
    $("#apply-all").addEventListener("click", () => {
      const rows = $$(".hours-row", form), first = rows[0];
      const o = $("[name=open]", first).value, c = $("[name=close]", first).value, cl = $("[name=closed]", first).checked;
      rows.slice(1).forEach(r => {
        $("[name=open]", r).value = o; $("[name=close]", r).value = c; $("[name=closed]", r).checked = cl;
        $$("input[type=time]", r).forEach(i => { i.disabled = cl; });
      });
      toast("Застосовано — не забудьте зберегти");
    });
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const p = $$(".hours-row", form).map(r => ({
        day: Number(r.dataset.day),
        open: $("[name=open]", r).value, close: $("[name=close]", r).value,
        closed: $("[name=closed]", r).checked,
      }));
      try { await rpc("bz_save_hours", { p }); toast("Графік збережено"); await refresh(); }
      catch (err) { toast(errText(err), true); }
    });

    const exForm = $("#ex-form");
    $("[name=closed]", exForm).addEventListener("change", e => { $("#ex-times").hidden = e.target.checked; });
    exForm.addEventListener("submit", async e => {
      e.preventDefault();
      const fd = new FormData(exForm);
      try {
        await rpc("bz_save_exception", { p: {
          date: fd.get("date"), closed: fb(fd, "closed"),
          open: fb(fd, "closed") ? null : fd.get("open"), close: fb(fd, "closed") ? null : fd.get("close"),
          note_uk: fv(fd, "note_uk"),
        } });
        toast("Додано"); await refresh();
      } catch (err) { toast(errText(err), true); }
    });
    v.addEventListener("click", async e => {
      const b = e.target.closest("[data-del-ex]");
      if (!b) return;
      if (!confirm("Видалити цей особливий день?")) return;
      try { await rpc("bz_delete_exception", { p_date: b.dataset.delEx }); toast("Видалено"); await refresh(); }
      catch (err) { toast(errText(err), true); }
    });
  };

  /* =========================================================
     6.4. Інформація про заклад, тексти, оголошення, фото обкладинки
     ========================================================= */
  VIEWS.info = v => {
    const S = D.settings, a = S.announcement || {}, w = S.wifi || {};
    const dis = isOwner ? "" : " disabled";
    v.innerHTML = `
      <h1>Заклад</h1>
      ${isOwner ? "" : '<p class="hint">Менеджер може змінювати оголошення й фото обкладинки. Інше — лише власник.</p>'}
      <form id="info-form" novalidate>
        <fieldset><legend>Стрічка-оголошення</legend>
          <label class="check"><input type="checkbox" name="ann_on"${a.enabled ? " checked" : ""}> Показувати гостям</label>
          <label class="field"><span>Текст</span><input type="text" name="ann_uk" value="${esc(a.text_uk)}" placeholder="Сьогодні до 15:00 — сніданки"></label>
          <label class="field"><span>Текст англійською</span><input type="text" name="ann_en" value="${esc(a.text_en)}"></label>
        </fieldset>

        <fieldset><legend>Фото обкладинки</legend>
          <div class="photo-box photo-box--wide">
            ${S.cover_photo ? `<img src="${esc(S.cover_photo)}" alt="Фото обкладинки">` : '<span class="photo-box__empty">Немає — темний фон</span>'}
            <label class="btn btn--ghost btn--sm file-btn">${S.cover_photo ? "Замінити" : "Завантажити"}<input type="file" accept="image/*" data-photo="cover"></label>
            ${S.cover_photo ? '<button class="btn btn--danger btn--sm" type="button" data-photo-remove="cover">Видалити</button>' : ""}
          </div>
          <small class="hint">Фото автоматично обрізається до 16:9 і стискається.</small>
        </fieldset>

        <fieldset><legend>Назва й тексти</legend>
          <label class="field"><span>Назва</span><input type="text" name="name" value="${esc(S.name)}"${dis}></label>
          <label class="field"><span>Підпис під назвою</span><input type="text" name="sub" value="${esc(S.sub)}"${dis}></label>
          <label class="field"><span>Гасло</span><input type="text" name="tagline_uk" value="${esc(S.tagline_uk)}"${dis}></label>
          <label class="field"><span>Гасло англійською</span><input type="text" name="tagline_en" value="${esc(S.tagline_en)}"${dis}></label>
          ${isOwner ? `<div class="field"><span class="field-label">Логотип (необов’язково)</span>
            <div class="photo-box">
              ${S.logo ? `<img src="${esc(S.logo)}" alt="Логотип" style="object-fit:contain;background:#14261D">` : '<span class="photo-box__empty">Текстовий логотип</span>'}
              <label class="btn btn--ghost btn--sm file-btn">${S.logo ? "Замінити" : "Завантажити"}<input type="file" accept="image/png,image/webp,image/jpeg" data-photo="logo"></label>
              ${S.logo ? '<button class="btn btn--danger btn--sm" type="button" data-photo-remove="logo">Видалити</button>' : ""}
            </div></div>` : ""}
        </fieldset>

        <fieldset><legend>Контакти</legend>
          <label class="field"><span>Заголовок блоку контактів</span><input type="text" name="address_short_uk" value="${esc(S.address_short_uk)}"${dis}></label>
          <label class="field"><span>Адреса</span><input type="text" name="address_uk" value="${esc(S.address_uk)}"${dis}></label>
          <label class="field"><span>Заголовок блоку контактів англійською</span><input type="text" name="address_short_en" value="${esc(S.address_short_en)}"${dis}></label>
          <label class="field"><span>Адреса англійською</span><input type="text" name="address_en" value="${esc(S.address_en)}"${dis}></label>
          <div class="row2">
            <label class="field"><span>Телефон для дзвінка</span><input type="tel" name="phone" value="${esc(S.phone)}" placeholder="+380…"${dis}></label>
            <label class="field"><span>Як показувати</span><input type="text" name="phone_display" value="${esc(S.phone_display)}"${dis}></label>
          </div>
          <label class="field"><span>Посилання «Прокласти маршрут»</span><input type="url" name="maps_url" value="${esc(S.maps_url)}"${dis}></label>
          <label class="field"><span>Instagram</span><input type="url" name="instagram" value="${esc(S.instagram)}" placeholder="https://instagram.com/…"${dis}><small>Порожньо — гості не бачать.</small></label>
          <label class="field"><span>Facebook</span><input type="url" name="facebook" value="${esc(S.facebook)}" placeholder="https://facebook.com/…"${dis}></label>
          <label class="check"><input type="checkbox" name="accessible"${S.accessible ? " checked" : ""}${dis}> Вхід доступний для крісел колісних</label>
        </fieldset>

        <fieldset><legend>Wi‑Fi для гостей</legend>
          <div class="row2">
            <label class="field"><span>Назва мережі</span><input type="text" name="wifi_name" value="${esc(w.name)}"${dis}></label>
            <label class="field"><span>Пароль</span><input type="text" name="wifi_pass" value="${esc(w.password)}"${dis}></label>
          </div>
          <small class="hint">Порожньо — Wi‑Fi на сайті не показується.</small>
        </fieldset>

        <fieldset><legend>Стоп-лист</legend>
          <label class="field"><span>Страви, яких немає в наявності</span>
            <select name="stop_list_mode"${dis}>
              <option value="grey"${S.stop_list_mode !== "hide" ? " selected" : ""}>Показувати сірими з написом «Немає в наявності»</option>
              <option value="hide"${S.stop_list_mode === "hide" ? " selected" : ""}>Приховувати</option>
            </select></label>
        </fieldset>
      </form>
      <div class="savebar"><button class="btn btn--primary" type="button" id="info-save">Зберегти</button></div>`;

    bindPhotoInputsIn(v, async () => { await refresh(); });
    $("#info-save").addEventListener("click", async () => {
      const fd = new FormData($("#info-form"));
      const p = { announcement: { enabled: fb(fd, "ann_on"), text_uk: fv(fd, "ann_uk"), text_en: fv(fd, "ann_en") } };
      if (p.announcement.enabled && !p.announcement.text_uk) { toast("Введіть текст оголошення", true); return; }
      if (isOwner) {
        ["name", "sub", "tagline_uk", "tagline_en", "address_short_uk", "address_uk", "address_short_en", "address_en", "phone", "phone_display",
         "maps_url", "instagram", "facebook", "stop_list_mode"].forEach(k => { p[k] = fv(fd, k); });
        if (!p.name) { toast(ERR.name_required, true); return; }
        p.accessible = fb(fd, "accessible");
        p.wifi = fv(fd, "wifi_name") ? { name: fv(fd, "wifi_name"), password: fv(fd, "wifi_pass") } : null;
      }
      try { await rpc("bz_save_settings", { p }); toast("Збережено"); await refresh(); }
      catch (e) { toast(errText(e), true); }
    });
  };
  function bindPhotoInputsIn(root, after) {
    root.querySelectorAll("input[data-photo]").forEach(inp => inp.addEventListener("change", async () => {
      const file = inp.files && inp.files[0];
      if (!file) return;
      const label = inp.closest("label");
      label.firstChild.textContent = "Завантаження… ";
      try { await uploadPhoto(inp.dataset.photo, null, file); toast("Фото збережено"); await after(); }
      catch (e) { toast(errText(e), true); label.firstChild.textContent = "Спробувати ще раз "; }
    }));
    root.querySelectorAll("[data-photo-remove]").forEach(b => b.addEventListener("click", async () => {
      if (!confirm("Видалити фото?")) return;
      try { await removePhoto(b.dataset.photoRemove, null); toast("Фото видалено"); await after(); }
      catch (e) { toast(errText(e), true); }
    }));
  }

  /* =========================================================
     6.5. Персонал і коди (лише власник)
     ========================================================= */
  const genCode = () => {
    const a = new Uint32Array(1); crypto.getRandomValues(a);
    return String(a[0] % 100000000).padStart(8, "0");
  };
  VIEWS.staff = async v => {
    v.innerHTML = '<h1>Персонал</h1><p class="muted">Завантаження…</p>';
    let list;
    try { list = await rpc("bz_staff_list"); } catch (e) { v.innerHTML = `<p class="form-error">${esc(errText(e))}</p>`; return; }
    v.innerHTML = `
      <h1>Персонал</h1>
      <p class="hint">У кожної людини свій код. Коди зберігаються лише в зашифрованому вигляді — їх не бачить ніхто, навіть власник. Код працівника, який звільнився, вимикається перемикачем.</p>
      <div id="staff-list">
        ${list.map(s => `
          <div class="staff-row">
            <span class="staff-row__name">${esc(s.name)}${s.me ? " (ви)" : ""}
              <small>${ROLE[s.role]}${s.must_change ? " · ще не змінив(-ла) перший код" : ""}</small></span>
            ${s.me ? "" : `<label class="switch"><input type="checkbox" data-staff-active="${s.id}"${s.active ? " checked" : ""} aria-label="Доступ для ${esc(s.name)}"><span class="switch__track"></span>${s.active ? "активний" : "вимкнено"}</label>`}
            <button class="btn btn--ghost btn--sm" type="button" data-staff-edit="${s.id}">Змінити</button>
          </div>`).join("")}
      </div>
      <div class="toolbar"><button class="btn btn--primary" type="button" id="staff-add">+ Додати людину</button></div>`;

    const byId = id => list.find(s => s.id === id);
    $("#staff-add").addEventListener("click", () => staffForm(null));
    v.addEventListener("click", e => { const b = e.target.closest("[data-staff-edit]"); if (b) staffForm(byId(b.dataset.staffEdit)); });
    v.addEventListener("change", async e => {
      const el = e.target.closest("[data-staff-active]");
      if (!el) return;
      const s = byId(el.dataset.staffActive);
      if (!el.checked && !confirm(`Вимкнути доступ для ${s.name}? Людину буде одразу виведено з адмінки.`)) { el.checked = true; return; }
      try { await rpc("bz_staff_save", { p: { id: s.id, name: s.name, role: s.role, active: el.checked } }); toast(el.checked ? "Доступ увімкнено" : "Доступ вимкнено"); render(); }
      catch (err) { el.checked = !el.checked; toast(errText(err), true); }
    });

    function staffForm(s) {
      const isNew = !s;
      s = s || { name: "", role: "manager" };
      openModal({
        title: isNew ? "Нова людина" : s.name,
        body: `
          <label class="field"><span>Ім’я</span><input type="text" name="name" value="${esc(s.name)}" required></label>
          <label class="field"><span>Роль</span><select name="role"${s.me ? " disabled" : ""}>
            <option value="manager"${s.role === "manager" ? " selected" : ""}>Менеджер — меню, ціни, стоп-лист, фото, години, оголошення</option>
            <option value="owner"${s.role === "owner" ? " selected" : ""}>Власник — усе, коди персоналу, журнал</option>
          </select></label>
          ${s.me ? '<p class="hint">Свій код змінюйте у вкладці «Мій код».</p>' : `
          <label class="field"><span>${isNew ? "Код доступу" : "Новий код (якщо треба скинути)"}</span>
            <div style="display:flex;gap:8px"><input type="text" name="code" autocomplete="off" inputmode="numeric" ${isNew ? `value="${genCode()}"` : 'placeholder="залиште порожнім, щоб не змінювати"'}>
            <button class="btn btn--ghost btn--sm" type="button" id="gen">Згенерувати</button></div>
            <small>Передайте код людині особисто. Після першого входу система попросить змінити його.</small></label>`}`,
        foot: '<button class="btn btn--primary" value="save">Зберегти</button>',
        onSubmit: async (action, fd) => {
          const code = s.me ? null : (fv(fd, "code") || null);
          if (code && code.length < 6) throw new Error("too_short");
          await rpc("bz_staff_save", { p: {
            id: s.id || null, name: fv(fd, "name"), role: s.me ? s.role : fd.get("role"),
            active: s.active !== false, code,
          } });
          render();
          if (!code) { toast("Збережено"); return; }
          // Показати код, доки власник не натисне «Готово» — потім його не побачить ніхто
          $("#modal-title").textContent = isNew ? "Людину додано" : "Новий код";
          $("#modal-body").innerHTML = `
            <p>Код доступу для <b>${esc(fv(fd, "name"))}</b>:</p>
            <p class="code-show">${esc(code)}</p>
            <p class="hint">Запишіть або передайте його зараз — після закриття вікна код більше ніде не відображатиметься. Після першого входу система попросить змінити його.</p>`;
          $("#modal-foot").innerHTML = '<button class="btn btn--primary" value="cancel">Готово</button>';
          return true;
        },
      });
      const g = $("#gen");
      if (g) g.addEventListener("click", () => { $("#modal-body [name=code]").value = genCode(); });
    }
  };

  /* =========================================================
     6.5. Журнал змін (лише власник)
     ========================================================= */
  const FIELD = {
    name_uk: "назва", name_en: "назва EN", price: "ціна", weight: "вага", description_uk: "опис", description_en: "опис EN",
    category_id: "категорія", is_hit: "Хіт", is_chef: "Від шефа", is_new: "Новинка", in_stock: "наявність",
    hidden: "приховано", photo: "фото", chip_uk: "коротка назва", available_from: "час з", available_to: "час до",
    name: "назва закладу", sub: "підпис", tagline_uk: "гасло", tagline_en: "гасло EN", address_uk: "адреса", address_en: "адреса EN", address_short_en: "заголовок контактів EN",
    address_short_uk: "заголовок контактів", phone: "телефон", phone_display: "телефон (показ)", maps_url: "маршрут",
    instagram: "Instagram", facebook: "Facebook", wifi: "Wi‑Fi", accessible: "доступність", cover_photo: "фото обкладинки",
    logo: "логотип", announcement: "оголошення", stop_list_mode: "стоп-лист",
  };
  const val = x => x === null || x === undefined || x === "" ? "—" : typeof x === "boolean" ? (x ? "так" : "ні") : typeof x === "object" ? "…" : String(x);
  function describe(e) {
    const d = e.details || {}, n = d.name ? `«${esc(d.name)}»` : "";
    const changes = d.changes ? Object.entries(d.changes).map(([k, [a, b]]) =>
      ["price", "weight", "name_uk", "available_from", "available_to", "is_hit", "is_chef", "is_new", "in_stock", "hidden"].includes(k)
        ? `${FIELD[k] || k}: ${esc(val(a))} → ${esc(val(b))}` : (FIELD[k] || k)).join(", ") : "";
    const map = {
      "price/dish": `Ціна ${n}: ${d.from} → ${d.to}${NB}₴`,
      "create/dish": `Додано страву ${n} (${d.price}${NB}₴)`,
      "update/dish": `Змінено страву ${n}${changes ? `: ${changes}` : ""}`,
      "delete/dish": `Видалено страву ${n}`,
      "out_of_stock/dish": `${n} — немає в наявності`,
      "in_stock/dish": `${n} — знову в наявності`,
      "create/category": `Додано категорію ${n}`,
      "update/category": `Змінено категорію ${n}${changes ? `: ${changes}` : ""}`,
      "delete/category": `Видалено категорію ${n}${d.dishes_deleted ? ` (і ${d.dishes_deleted} страв)` : ""}`,
      "reorder/category": "Змінено порядок категорій",
      "update/hours": "Змінено графік роботи",
      "save/hours_exception": `Особливий день ${esc(e.entity_id)}: ${d.closed ? "зачинено" : `${esc(d.open)}–${esc(d.close)}`}`,
      "delete/hours_exception": `Видалено особливий день ${esc(e.entity_id)}`,
      "update/settings": `Змінено інформацію про заклад${changes ? `: ${changes}` : ""}`,
      "photo/dish": `Нове фото страви ${n}`, "photo_remove/dish": `Видалено фото страви ${n}`,
      "photo/cover": "Нове фото обкладинки", "photo_remove/cover": "Видалено фото обкладинки",
      "photo/logo": "Новий логотип", "photo_remove/logo": "Видалено логотип",
      "create/staff": `Додано: ${esc(d.name)} (${ROLE[d.role] || ""})`,
      "update/staff": `Змінено доступ: ${esc(d.name)} — ${ROLE[d.role] || ""}, ${d.active ? "активний" : "вимкнено"}`,
      "reset_code/staff": `Новий код для ${esc(d.name)}`,
      "change_code/staff": "Змінено власний код",
      "login/staff": "Вхід в адмінку",
    };
    return map[`${e.action}/${e.entity}`] || `${esc(e.action)} ${esc(e.entity || "")}`;
  }
  VIEWS.log = async v => {
    v.innerHTML = '<h1>Журнал змін</h1><p class="muted">Завантаження…</p>';
    let list;
    try { list = await rpc("bz_audit", { p_limit: 300 }); } catch (e) { v.innerHTML = `<p class="form-error">${esc(errText(e))}</p>`; return; }
    const fmt = new Intl.DateTimeFormat("uk-UA", { timeZone: "Europe/Kyiv", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    const hideLogins = VIEWS.log.hideLogins !== false;
    const shown = list.filter(e => !(hideLogins && e.action === "login"));
    v.innerHTML = `
      <h1>Журнал змін</h1>
      <p class="hint">Хто, коли й що змінив. Останні 300 записів.</p>
      <label class="check"><input type="checkbox" id="hide-logins"${hideLogins ? " checked" : ""}> Не показувати входи</label>
      <ul class="log">
        ${shown.map(e => `<li><span>${describe(e)}</span><span class="log__meta">${fmt.format(new Date(e.at))} · ${esc(e.staff_name || "—")}</span></li>`).join("") || '<li class="muted">Поки порожньо</li>'}
      </ul>`;
    $("#hide-logins").addEventListener("change", e => { VIEWS.log.hideLogins = e.target.checked; render(); });
  };

  /* ---------- Старт ---------- */
  try { await loadData(); } catch (e) { $("#view").innerHTML = `<p class="form-error">Не вдалося завантажити дані: ${esc(e.message)}</p>`; return; }
  if (me.must_change) {
    $("#tabs").hidden = true;
    VIEWS.code($("#view"), true);
  } else {
    render();
  }
})();
