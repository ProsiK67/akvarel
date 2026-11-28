/* =========================================================
   Акварель — мебель на заказ · Воронеж
   Общий скрипт: навигация, поиск, избранное, каталог,
   галереи, материалы, конструктор, формы.
   ========================================================= */
(function () {
  "use strict";

  var D = window.AKV_DATA || { products: [], reviews: [], materials: [], panoramas: [] };
  var PRODUCTS = (D.products || []).filter(function (p) { return p && p.title; });
  var CATS = {
    kuhni: { name: "Кухни", short: "Кухни на заказ", desc: "Линейные, угловые и П-образные гарнитуры под размеры вашей кухни." },
    shkafykupe: { name: "Шкафы-купе", short: "Шкафы-купе", desc: "Встроенные и корпусные шкафы с зеркалами, подсветкой и продуманным наполнением." },
    "vsya-mebel": { name: "Вся мебель", short: "Мебель для дома", desc: "Детские, спальни, прихожие, гостиные, столы и тумбы по индивидуальным размерам." },
    "vsya_mebel": { name: "Вся мебель", short: "Мебель для дома", desc: "Детские, спальни, прихожие, гостиные, столы и тумбы по индивидуальным размерам." },
    "torgovoe-oborudovanie": { name: "Торговое оборудование", short: "Торговое оборудование", desc: "Прилавки, витрины и стеллажи для магазинов, салонов и кафе." }
  };
  var FAV_KEY = "akv:favorites:v1";
  var SITE_EMAIL = "romalat@ya.ru";
  var FORM_ENDPOINT = "send.php";
  var FORM_FALLBACK = "https://formsubmit.co/ajax/" + SITE_EMAIL;
  var COOKIE_KEY = "akv_cookie_consent_v1";

  /* ---------------- helpers ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function num(v) { var n = Number(v); return isNaN(n) ? 0 : n; }
  function rub(n) { return Math.round(num(n)).toLocaleString("ru-RU") + " ₽"; }
  function money(n) { return Math.round(num(n)).toLocaleString("ru-RU"); }
  function catOf(slug) { return CATS[slug] || { name: "Мебель", short: "Мебель", desc: "" }; }
  function catName(slug) { return catOf(slug).name; }

  function priceNumber(p) {
    var s = String(p || "").replace(/\s+/g, " ");
    var m = s.match(/(\d[\d\s]{2,})/);
    return m ? num(m[1].replace(/\s/g, "")) : 0;
  }

  var toastTimer = null;
  function toast(msg, ok) {
    var el = $("#toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "toast";
      el.className = "toast";
      el.innerHTML = '<svg class="icon" viewBox="0 0 24 24"><path d="m20 6-11 11-5-5"/></svg><span></span>';
      document.body.appendChild(el);
    }
    $("span", el).textContent = msg;
    el.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("is-visible"); }, 3200);
  }

  /* ---------------- header ---------------- */
  function initHeader() {
    var header = $(".site-header");
    function onScroll() {
      if (!header) return;
      header.classList.toggle("is-scrolled", window.scrollY > 12);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    var burger = $(".burger");
    if (burger) {
      burger.addEventListener("click", function () {
        var open = document.body.classList.toggle("nav-open");
        burger.setAttribute("aria-expanded", open ? "true" : "false");
      });
      $$(".main-nav a").forEach(function (a) {
        a.addEventListener("click", function () {
          document.body.classList.remove("nav-open");
          burger.setAttribute("aria-expanded", "false");
        });
      });
    }
  }

  /* ---------------- favorites ---------------- */
  function favList() {
    try { return JSON.parse(localStorage.getItem(FAV_KEY) || "[]") || []; } catch (e) { return []; }
  }
  function favSave(list) {
    try { localStorage.setItem(FAV_KEY, JSON.stringify(list)); } catch (e) {}
    paintFavCount();
  }
  function isFav(slug) { return favList().indexOf(slug) !== -1; }
  function toggleFav(slug) {
    var list = favList(), i = list.indexOf(slug);
    if (i === -1) { list.push(slug); toast("Добавлено в избранное", true); }
    else { list.splice(i, 1); toast("Удалено из избранного"); }
    favSave(list);
    paintFavStates();
    renderFavDrawer();
  }
  function paintFavCount() {
    var n = favList().length;
    $$("[data-fav-count]").forEach(function (el) {
      el.textContent = n;
      el.classList.toggle("is-visible", n > 0);
    });
  }
  function paintFavStates() {
    $$("[data-fav]").forEach(function (btn) {
      var slug = btn.getAttribute("data-fav");
      var on = isFav(slug);
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.setAttribute("aria-label", on ? "Убрать из избранного" : "Добавить в избранное");
    });
    paintFavCount();
  }

  function favButton(slug, extraClass) {
    return '<button class="fav-btn ' + (extraClass || "") + '" type="button" data-fav="' + esc(slug) +
      '" aria-pressed="false" aria-label="Добавить в избранное">' +
      '<svg class="icon" viewBox="0 0 24 24"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/></svg></button>';
  }

  /* ---------------- drawer ---------------- */
  function ensureDrawer() {
    var drawer = $("#favoritesDrawer");
    if (drawer) return drawer;
    drawer = document.createElement("aside");
    drawer.id = "favoritesDrawer";
    drawer.className = "favorites-drawer";
    drawer.setAttribute("aria-label", "Избранное");
    drawer.innerHTML =
      '<div class="favorites-drawer__head"><h2>Избранное</h2>' +
      '<button class="icon-btn" type="button" data-fav-close aria-label="Закрыть">' +
      '<svg class="icon" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>' +
      '<div class="favorites-drawer__body" data-fav-body></div>' +
      '<div class="favorites-drawer__foot"><button class="btn btn--primary btn--block" type="button" data-fav-request>Обсудить проект</button></div>';
    document.body.appendChild(drawer);

    var overlay = document.createElement("div");
    overlay.id = "drawerOverlay";
    overlay.className = "overlay";
    document.body.appendChild(overlay);

    overlay.addEventListener("click", closeDrawer);
    $("[data-fav-close]", drawer).addEventListener("click", closeDrawer);
    $("[data-fav-request]", drawer).addEventListener("click", function () {
      closeDrawer();
      openForm({ title: "Обсудить проект", note: "Расскажите о задаче — мы посчитаем стоимость и предложим решение." });
    });
    return drawer;
  }
  function openDrawer() {
    ensureDrawer();
    renderFavDrawer();
    document.body.classList.add("drawer-open");
    $("#favoritesDrawer").classList.add("is-open");
    $("#drawerOverlay").classList.add("is-open");
  }
  function closeDrawer() {
    var d = $("#favoritesDrawer");
    if (d) d.classList.remove("is-open");
    var o = $("#drawerOverlay");
    if (o) o.classList.remove("is-open");
  }
  function renderFavDrawer() {
    ensureDrawer();
    var body = $("[data-fav-body]");
    if (!body) return;
    var list = favList();
    var items = list.map(function (slug) {
      return PRODUCTS.filter(function (p) { return p.slug === slug; })[0];
    }).filter(Boolean);

    if (!items.length) {
      body.innerHTML = '<div class="favorites-drawer__empty"><p>Пока пусто. Нажмите на сердечко на карточке проекта, чтобы сохранить его здесь.</p></div>';
      return;
    }
    body.innerHTML = items.map(function (p) {
      return '<div class="fav-item">' +
        '<img src="' + esc(p.cover) + '" alt="' + esc(p.title) + '" loading="lazy">' +
        '<div class="fav-item__body"><a href="project.html?slug=' + encodeURIComponent(p.slug) + '">' + esc(p.title) + '</a>' +
        '<span>' + esc(p.price || catName(p.category)) + '</span></div>' +
        '<button class="fav-item__remove" type="button" data-fav-remove="' + esc(p.slug) + '" aria-label="Удалить">' +
        '<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg></button>' +
        '</div>';
    }).join("");
    $$("[data-fav-remove]", body).forEach(function (b) {
      b.addEventListener("click", function () { toggleFav(b.getAttribute("data-fav-remove")); });
    });
  }

  /* ---------------- search ---------------- */
  function materialIndex() {
    var out = [];
    (D.materials || []).forEach(function (c) {
      (c.items || []).forEach(function (it) {
        out.push({ name: it.name, image: it.image, cat: c.name, kind: "material" });
      });
    });
    return out;
  }

  function ensureSearch() {
    var o = $("#searchOverlay");
    if (o) return o;
    o = document.createElement("div");
    o.id = "searchOverlay";
    o.className = "search-overlay";
    o.innerHTML =
      '<div class="search-panel" role="dialog" aria-modal="true" aria-label="Поиск по сайту">' +
      '<div class="search-panel__head">' +
      '<svg class="icon" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>' +
      '<input type="search" placeholder="Кухня, шкаф-купе, дуб сонома…" aria-label="Поиск">' +
      '<button class="search-panel__close" type="button" data-search-close aria-label="Закрыть">' +
      '<svg class="icon" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg></button>' +
      '</div><div class="search-results" data-search-results></div></div>';
    document.body.appendChild(o);

    var input = $("input", o);
    $("[data-search-close]", o).addEventListener("click", closeSearch);
    o.addEventListener("click", function (e) { if (e.target === o) closeSearch(); });
    input.addEventListener("input", function () { runSearch(input.value); });
    input.addEventListener("keydown", function (e) { if (e.key === "Escape") closeSearch(); });
    return o;
  }
  function openSearch() {
    var o = ensureSearch();
    o.classList.add("is-open");
    document.body.classList.add("no-scroll");
    var input = $("input", o);
    runSearch(input.value);
    setTimeout(function () { input.focus(); }, 120);
  }
  function closeSearch() {
    var o = $("#searchOverlay");
    if (!o) return;
    o.classList.remove("is-open");
    document.body.classList.remove("no-scroll");
  }
  function runSearch(q) {
    var box = $("[data-search-results]");
    if (!box) return;
    q = String(q || "").trim().toLowerCase();
    if (q.length < 2) {
      var hot = PRODUCTS.filter(function (p) { return /кухн/i.test(p.title); }).slice(0, 4)
        .concat(PRODUCTS.filter(function (p) { return /шкаф/i.test(p.title); }).slice(0, 2));
      box.innerHTML = '<div class="search-hint">Начните вводить запрос — например «кухня», «шкаф-купе», «дуб»</div>' +
        (hot.length ? '<div class="search-hint" style="padding-bottom:6px">Популярное</div>' + hot.map(resultRow).join("") : "");
      return;
    }
    var words = q.split(/\s+/).filter(Boolean);
    function score(text) {
      text = String(text || "").toLowerCase();
      var n = 0;
      words.forEach(function (w) { if (text.indexOf(w) !== -1) n++; });
      return n;
    }
    var found = [];
    PRODUCTS.forEach(function (p) {
      var s = score(p.title) * 3 + score(p.description) + score(p.short);
      if (s > 0) found.push({ s: s, item: p });
    });
    var mats = materialIndex().filter(function (m) {
      return score(m.name) > 0 || score(m.cat) > 0;
    }).slice(0, 6).map(function (m) { return { s: 1, mat: m }; });

    found.sort(function (a, b) { return b.s - a.s; });
    var rows = found.slice(0, 8).map(function (f) { return resultRow(f.item); }).join("") +
      mats.map(function (f) {
        return '<a class="search-result" href="materials.html#' + esc(slugify(f.mat.cat)) + '">' +
          (f.mat.image ? '<img src="' + esc(f.mat.image) + '" alt="" loading="lazy">' : "") +
          '<div><strong>' + esc(f.mat.name) + '</strong><span>Материал · ' + esc(f.mat.cat) + '</span></div></a>';
      }).join("");

    box.innerHTML = rows || '<div class="search-hint">Ничего не нашлось. Попробуйте другой запрос или <a href="contacts.html">напишите нам</a>.</div>';
  }
  function resultRow(p) {
    return '<a class="search-result" href="project.html?slug=' + encodeURIComponent(p.slug) + '">' +
      (p.cover ? '<img src="' + esc(p.cover) + '" alt="" loading="lazy">' : "") +
      '<div><strong>' + esc(p.title) + '</strong><span>' + esc(catName(p.category)) +
      (p.price ? " · " + esc(p.price) : "") + "</span></div></a>";
  }
  function slugify(s) {
    var map = { "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e", "ж": "zh", "з": "z", "и": "i", "й": "j", "к": "k", "л": "l", "м": "m", "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u", "ф": "f", "х": "h", "ц": "c", "ч": "ch", "ш": "sh", "щ": "sch", "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu", "я": "ya" };
    return String(s || "").toLowerCase().split("").map(function (ch) { return map[ch] !== undefined ? map[ch] : ch; })
      .join("").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }

  /* ---------------- lightbox ---------------- */
  var lbState = { items: [], index: 0, caption: "" };
  function ensureLightbox() {
    var lb = $("#lightbox");
    if (lb) return lb;
    lb = document.createElement("div");
    lb.id = "lightbox";
    lb.className = "lightbox";
    lb.innerHTML =
      '<img alt="">' +
      '<button class="lightbox__close" type="button" data-lb-close aria-label="Закрыть">' +
      '<svg class="icon" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg></button>' +
      '<button class="lightbox__prev" type="button" data-lb-prev aria-label="Предыдущее фото">' +
      '<svg class="icon" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button>' +
      '<button class="lightbox__next" type="button" data-lb-next aria-label="Следующее фото">' +
      '<svg class="icon" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg></button>' +
      '<div class="lightbox__caption"></div>';
    document.body.appendChild(lb);
    $("[data-lb-close]", lb).addEventListener("click", closeLightbox);
    $("[data-lb-prev]", lb).addEventListener("click", function () { stepLightbox(-1); });
    $("[data-lb-next]", lb).addEventListener("click", function () { stepLightbox(1); });
    lb.addEventListener("click", function (e) { if (e.target === lb) closeLightbox(); });
    document.addEventListener("keydown", function (e) {
      if (!lb.classList.contains("is-open")) return;
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") stepLightbox(-1);
      if (e.key === "ArrowRight") stepLightbox(1);
    });
    return lb;
  }
  function openLightbox(items, index, caption) {
    lbState.items = items || [];
    lbState.index = index || 0;
    lbState.caption = caption || "";
    var lb = ensureLightbox();
    paintLightbox();
    lb.classList.add("is-open");
    document.body.classList.add("no-scroll");
  }
  function paintLightbox() {
    var lb = $("#lightbox");
    if (!lb || !lbState.items.length) return;
    var src = lbState.items[lbState.index];
    $("img", lb).src = src;
    $(".lightbox__caption", lb).textContent = lbState.caption;
    var many = lbState.items.length > 1;
    $("[data-lb-prev]", lb).style.display = many ? "grid" : "none";
    $("[data-lb-next]", lb).style.display = many ? "grid" : "none";
  }
  function stepLightbox(dir) {
    if (lbState.items.length < 2) return;
    lbState.index = (lbState.index + dir + lbState.items.length) % lbState.items.length;
    paintLightbox();
  }
  function closeLightbox() {
    var lb = $("#lightbox");
    if (lb) lb.classList.remove("is-open");
    document.body.classList.remove("no-scroll");
  }

  /* ---------------- request form ---------------- */
  function ensureForm() {
    var m = $("#requestModal");
    if (m) return m;
    m = document.createElement("div");
    m.id = "requestModal";
    m.className = "modal";
    m.innerHTML =
      '<div class="modal__card" role="dialog" aria-modal="true" aria-label="Заявка">' +
      '<button class="modal__close" type="button" data-modal-close aria-label="Закрыть">' +
      '<svg class="icon" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg></button>' +
      '<div class="modal__eyebrow">Акварель · Воронеж</div>' +
      '<h2 data-form-title>Обсудить проект</h2>' +
      '<p data-form-note>Оставьте заявку — перезвоним в рабочее время и ответим на вопросы.</p>' +
      '<form class="form" novalidate data-form data-form-name="modal">' +
      '<div class="form-row"><div class="field"><label for="fName">Имя</label>' +
      '<input id="fName" name="name" type="text" placeholder="Как к вам обращаться" required></div>' +
      '<div class="field"><label for="fPhone">Телефон</label>' +
      '<input id="fPhone" name="phone" type="tel" placeholder="+7 (___) ___-__-__" required></div></div>' +
      '<div class="field"><label for="fMsg">Задача</label>' +
      '<textarea id="fMsg" name="message" placeholder="Что хотите заказать, размеры, сроки"></textarea></div>' +
      '<input type="text" name="_honey" class="hp-field" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<label class="checkbox"><input type="checkbox" name="agree" required>' +
      '<span>Я согласен на обработку персональных данных в соответствии с <a href="privacy.html" target="_blank" rel="noopener">Политикой</a> и <a href="consent.html" target="_blank" rel="noopener">Согласием</a></span></label>' +
      '<p class="form-legal">Отправляя заявку, вы подтверждаете, что ознакомлены с <a href="offer.html" target="_blank" rel="noopener">условиями публичной оферты</a>.</p>' +
      '<div class="form-status" data-form-status role="status"></div>' +
      '<button class="btn btn--primary btn--block" type="submit">Отправить заявку</button>' +
      '<p style="font-size:11px;color:var(--muted)">Или позвоните: <a href="tel:+74732584325" style="font-weight:700">+7 (473) 258-43-25</a></p>' +
      '</form></div>';
    document.body.appendChild(m);
    $("[data-modal-close]", m).addEventListener("click", closeForm);
    m.addEventListener("click", function (e) { if (e.target === m) closeForm(); });
    $("[data-form]", m).addEventListener("submit", function (e) {
      e.preventDefault();
      submitForm($("[data-form]", m), $("[data-form-status]", m));
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && m.classList.contains("is-open")) closeForm();
    });
    return m;
  }
  function openForm(opts) {
    opts = opts || {};
    var m = ensureForm();
    $("[data-form-title]", m).textContent = opts.title || "Обсудить проект";
    $("[data-form-note]", m).textContent = opts.note || "Оставьте заявку — перезвоним в рабочее время и ответим на вопросы.";
    var msg = $("[name=message]", m);
    if (opts.message) msg.value = opts.message;
    $("[data-form-status]", m).textContent = "";
    $("[data-form-status]", m).className = "form-status";
    m.classList.add("is-open");
    document.body.classList.add("no-scroll");
    setTimeout(function () { $("[name=name]", m).focus(); }, 150);
  }
  function closeForm() {
    var m = $("#requestModal");
    if (m) m.classList.remove("is-open");
    document.body.classList.remove("no-scroll");
  }
  function formPayload(form) {
    var name = form.elements.name.value.trim();
    var phone = form.elements.phone.value.trim();
    var msg = form.elements.message.value.trim();
    var honey = form.elements._honey ? form.elements._honey.value.trim() : "";
    return {
      name: name,
      phone: phone,
      message: msg,
      agree: form.elements.agree.checked ? "1" : "",
      page: location.href,
      form: form.getAttribute("data-form-name") || "site",
      _subject: "Заявка с сайта Акварель — " + name,
      _template: "table",
      _captcha: "false",
      _honey: honey
    };
  }

  function postForm(url, payload, timeout) {
    return new Promise(function (resolve, reject) {
      if (!window.fetch) { reject(new Error("fetch unavailable")); return; }
      var ctrl = window.AbortController ? new AbortController() : null;
      var timer = setTimeout(function () {
        if (ctrl) ctrl.abort();
        reject(new Error("timeout"));
      }, timeout);
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(payload),
        credentials: "omit",
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (res) {
        clearTimeout(timer);
        return res.text().then(function (text) {
          var data = null;
          try { data = JSON.parse(text); } catch (e) {}
          if (!res.ok) throw new Error("http " + res.status);
          if (!data) throw new Error("invalid response");
          if (data.ok === false) throw new Error(data.error || "rejected");
          if (data.success === false || data.success === "false") throw new Error("rejected");
          resolve(data);
        });
      }).catch(function (err) {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  function submitForm(form, status) {
    if (form.getAttribute("data-sending") === "1") return;
    var name = form.elements.name.value.trim();
    var phone = form.elements.phone.value.trim();
    var agree = form.elements.agree.checked;
    if (name.length < 2) { showStatus(status, "Укажите, как к вам обращаться", false); form.elements.name.focus(); return; }
    if (phone.replace(/\D/g, "").length < 10) { showStatus(status, "Проверьте номер телефона", false); form.elements.phone.focus(); return; }
    if (!agree) { showStatus(status, "Нужно согласие на обработку данных", false); return; }

    var payload = formPayload(form);
    var btn = form.querySelector('button[type="submit"]');
    var btnText = btn ? btn.textContent : "";
    form.setAttribute("data-sending", "1");
    if (btn) { btn.disabled = true; btn.textContent = "Отправляем…"; }
    showStatus(status, "Отправляем заявку…", "pending");

    function finish(ok, text, reset) {
      form.removeAttribute("data-sending");
      if (btn) { btn.disabled = false; btn.textContent = btnText; }
      showStatus(status, text, ok);
      if (reset) {
        form.reset();
        setTimeout(closeForm, 2600);
      }
    }

    function fallbackMailto() {
      var body = "Заявка с сайта Акварель\n\nИмя: " + name + "\nТелефон: " + phone +
        (payload.message ? "\nЗадача: " + payload.message : "") +
        "\nСтраница: " + location.href;
      var href = "mailto:" + SITE_EMAIL + "?subject=" + encodeURIComponent("Заявка с сайта — " + name) +
        "&body=" + encodeURIComponent(body);
      finish(false, "Не удалось отправить автоматически. Открываем почтовую программу — если она не открылась, напишите на " + SITE_EMAIL + ".", false);
      setTimeout(function () { window.location.href = href; }, 500);
    }

    postForm(FORM_ENDPOINT, payload, 8000)
      .then(function () {
        finish(true, "Спасибо! Заявка отправлена. Перезвоним в рабочее время.", true);
      })
      .catch(function () {
        postForm(FORM_FALLBACK, payload, 15000)
          .then(function () {
            finish(true, "Спасибо! Заявка отправлена. Перезвоним в рабочее время.", true);
          })
          .catch(fallbackMailto);
      });
  }
  function showStatus(el, text, ok) {
    if (!el) return;
    el.textContent = text;
    el.className = "form-status " + (ok === "pending" ? "is-pending" : ok ? "is-success" : "is-error");
  }

  /* ---------------- reveal ---------------- */
  var revealObserver = null;
  var revealPending = [];
  var revealTick = false;

  function revealNow(n) {
    if (!n || n.classList.contains("is-visible")) return;
    n.classList.add("is-visible");
    if (revealObserver) revealObserver.unobserve(n);
  }

  // подстраховка: при быстрой прокрутке/переходах по якорям показываем всё, что уже на экране
  function revealScan() {
    revealTick = false;
    if (!revealPending.length) return;
    var vh = window.innerHeight || 0;
    revealPending = revealPending.filter(function (n) {
      if (!n.isConnected) return false;
      var box = n.getBoundingClientRect();
      if (box.top < vh * 0.98) { revealNow(n); return false; }
      return true;
    });
  }

  function initReveal() {
    var nodes = $$(".reveal:not(.is-visible)");
    if (!nodes.length) return;
    if (!("IntersectionObserver" in window)) {
      nodes.forEach(revealNow);
      return;
    }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) revealNow(en.target);
        });
      }, { rootMargin: "0px 0px -6% 0px", threshold: 0.04 });
    }
    nodes.forEach(function (n) {
      // элементы, которые уже в зоне видимости, показываем сразу
      var box = n.getBoundingClientRect();
      if (box.top < (window.innerHeight || 0) && box.bottom > 0) { revealNow(n); return; }
      revealObserver.observe(n);
      if (revealPending.indexOf(n) === -1) revealPending.push(n);
    });

    if (!initReveal.bound) {
      initReveal.bound = true;
      window.addEventListener("scroll", function () {
        if (revealTick || !revealPending.length) return;
        revealTick = true;
        window.requestAnimationFrame(revealScan);
      }, { passive: true });
      window.addEventListener("resize", function () {
        if (revealTick) return;
        revealTick = true;
        window.requestAnimationFrame(revealScan);
      });
    }
  }

  /* ---------------- cards ---------------- */
  function projectCard(p, i) {
    return '<article class="project-card reveal" style="--d:' + ((i % 3) * 60) + 'ms">' +
      '<div class="project-card__media">' +
      '<img src="' + esc(p.cover || "") + '" alt="' + esc(p.title) + '" loading="lazy">' +
      '<span class="project-card__cat">' + esc(catName(p.category)) + "</span>" +
      favButton(p.slug) +
      "</div>" +
      '<div class="project-card__body">' +
      '<h3 class="project-card__title"><a href="project.html?slug=' + encodeURIComponent(p.slug) + '">' + esc(p.title) + "</a></h3>" +
      '<div class="project-card__meta">' +
      '<span class="project-card__price">' + esc(p.price || "Цена по проекту") + "</span>" +
      '<span class="project-card__more">Смотреть <svg class="icon" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>' +
      "</div></div></article>";
  }

  function bindFavButtons(root) {
    $$("[data-fav]", root).forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        toggleFav(btn.getAttribute("data-fav"));
      });
    });
    paintFavStates();
  }

  /* ---------------- home projects ---------------- */
  function initHomeProjects() {
    var grid = $("[data-home-projects]");
    if (!grid) return;
    var picked = [];
    ["kuhni", "shkafykupe", "vsya-mebel", "torgovoe-oborudovanie"].forEach(function (cat) {
      var key = cat === "vsya-mebel" ? "vsya_mebel" : cat;
      var list = PRODUCTS.filter(function (p) { return p.category === key && p.cover; });
      if (list[0]) picked.push(list[0]);
      if (list[3]) picked.push(list[3]);
    });
    while (picked.length < 6) {
      var extra = PRODUCTS.filter(function (p) { return p.cover && picked.indexOf(p) === -1; })[0];
      if (!extra) break;
      picked.push(extra);
    }
    grid.innerHTML = picked.slice(0, 6).map(projectCard).join("");
    bindFavButtons(grid);
    initReveal();
  }

  /* ---------------- home reviews ---------------- */
  function verifiedBadge() {
    return '<span class="verified" aria-hidden="true"><svg class="icon" viewBox="0 0 24 24"><path d="m5 13 4 4L19 7"/></svg></span>';
  }
  function initHomeReviews() {
    var root = $("[data-home-reviews]");
    if (!root) return;
    var items = (D.reviews || []).filter(function (r) {
      return String(r.text || r.short || "").length > 120;
    }).slice(0, 3);
    var stars = Array(5).fill('<svg viewBox="0 0 24 24"><path d="m12 2 3 6.5 7 .9-5 4.9 1.3 7L12 18l-6.3 3.3 1.3-7-5-4.9 7-.9z"/></svg>').join("");
    root.innerHTML = items.map(function (r) {
      var text = String(r.text || r.short || "");
      if (text.length > 300) text = text.slice(0, 297).replace(/[ ,.;:—-]+$/, "") + "…";
      var cover = (r.images || []).filter(Boolean)[0];
      return '<article class="review-card reveal">' +
        '<div class="review-card__stars">' + stars + "</div>" +
        (cover ? '<img class="review-card__photo" src="' + esc(cover) + '" alt="Работа для клиента: ' + esc(r.title) + '" loading="lazy">' : "") +
        '<p class="review-card__text">' + esc(text) + "</p>" +
        '<div class="review-card__author">' + verifiedBadge() +
        "<div><strong>" + esc(r.title) + "</strong><span>Клиент «Акварели»</span></div></div></article>";
    }).join("");
    initReveal();
  }

  /* ---------------- home materials ---------------- */
  function initHomeMaterials() {
    var root = $("[data-home-materials]");
    if (!root) return;
    var cats = (D.materials || []).filter(function (c) { return (c.items || []).length; }).slice(0, 6);
    root.innerHTML = cats.map(function (c) {
      var picks = (c.items || []).filter(function (it) { return it.image; }).slice(0, 4);
      return '<a class="mat-mini" href="materials.html#' + esc(slugify(c.name)) + '">' +
        '<span class="mat-mini__row">' + picks.map(function (it) {
          return '<img src="' + esc(it.image) + '" alt="' + esc(it.name) + '" loading="lazy">';
        }).join("") + "</span>" +
        '<span class="mat-mini__body"><strong>' + esc(c.name) + "</strong><small>" + c.items.length + " образцов</small></span></a>";
    }).join("");
  }

  /* ---------------- catalog page ---------------- */
  function initCatalogPage() {
    var grid = $("[data-catalog-grid]");
    if (!grid) return;

    var state = {
      cat: (new URLSearchParams(location.search).get("cat") || "all"),
      q: "",
      sort: "default",
      shown: 12
    };
    if (state.cat === "vsya-mebel") state.cat = "vsya_mebel";
    if (state.cat === "all" && new URLSearchParams(location.search).get("cat")) state.cat = "all";

    var chips = $$("[data-cat-chip]");
    var search = $("[data-catalog-search]");
    var sort = $("[data-catalog-sort]");
    var countEl = $("[data-catalog-count]");
    var moreBtn = $("[data-load-more]");
    var titleEl = $("[data-catalog-title]");

    chips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        state.cat = chip.getAttribute("data-cat-chip");
        state.shown = 12;
        chips.forEach(function (c) { c.classList.toggle("is-active", c === chip); });
        var meta = CATS[state.cat];
        if (titleEl) titleEl.textContent = meta ? meta.name : "Все проекты";
        render();
      });
    });
    if (search) {
      search.addEventListener("input", function () {
        state.q = search.value.trim().toLowerCase();
        state.shown = 12;
        render();
      });
    }
    if (sort) {
      sort.addEventListener("change", function () { state.sort = sort.value; render(); });
    }
    if (moreBtn) {
      moreBtn.addEventListener("click", function () { state.shown += 12; render(); });
    }

    function filtered() {
      var words = state.q.split(/\s+/).filter(Boolean);
      var list = PRODUCTS.filter(function (p) {
        if (state.cat !== "all" && p.category !== state.cat) return false;
        if (!words.length) return true;
        var hay = (p.title + " " + p.description + " " + p.price + " " + catName(p.category)).toLowerCase();
        return words.every(function (w) { return hay.indexOf(w) !== -1; });
      });
      if (state.sort === "price-asc") list.sort(function (a, b) { return priceNumber(a.price) - priceNumber(b.price); });
      if (state.sort === "price-desc") list.sort(function (a, b) { return priceNumber(b.price) - priceNumber(a.price); });
      if (state.sort === "title") list.sort(function (a, b) { return a.title.localeCompare(b.title, "ru"); });
      return list;
    }

    function render() {
      var list = filtered();
      var slice = list.slice(0, state.shown);
      grid.innerHTML = slice.length
        ? slice.map(projectCard).join("")
        : '<div class="empty-state"><h3>Ничего не найдено</h3><p>Попробуйте изменить запрос или посмотрите другую категорию.</p>' +
          '<button class="btn btn--ghost" type="button" data-reset>Сбросить фильтры</button></div>';
      if (countEl) countEl.textContent = "Найдено: " + list.length;
      if (moreBtn) moreBtn.parentNode.style.display = list.length > state.shown ? "flex" : "none";
      bindFavButtons(grid);
      var reset = $("[data-reset]", grid);
      if (reset) reset.addEventListener("click", function () {
        state.q = ""; state.cat = "all"; state.shown = 12;
        if (search) search.value = "";
        if (titleEl) titleEl.textContent = "Все проекты";
        chips.forEach(function (c) { c.classList.toggle("is-active", c.getAttribute("data-cat-chip") === "all"); });
        render();
      });
      initReveal();
    }

    chips.forEach(function (c) { c.classList.toggle("is-active", c.getAttribute("data-cat-chip") === state.cat); });
    if (titleEl) titleEl.textContent = CATS[state.cat] ? CATS[state.cat].name : "Все проекты";
    render();
  }

  /* ---------------- project page ---------------- */
  function initProjectPage() {
    var root = $("[data-project]");
    if (!root) return;
    var slug = new URLSearchParams(location.search).get("slug");
    var p = PRODUCTS.filter(function (it) { return it.slug === slug; })[0];
    if (!p) {
      root.innerHTML = '<div class="empty-state"><h3>Проект не найден</h3><p>Возможно, ссылка устарела.</p>' +
        '<a class="btn btn--primary" href="catalog.html">Перейти в каталог</a></div>';
      return;
    }
    document.title = p.title + " — Акварель, мебель на заказ в Воронеже";
    var desc = $('meta[name="description"]');
    if (desc) desc.setAttribute("content", (p.description || p.title).slice(0, 180));

    var images = (p.images && p.images.length ? p.images : [p.cover]).filter(Boolean);
    var features = [];
    (String(p.description || "")).split(/[.;]\s*/).forEach(function (s) {
      s = s.trim();
      if (s.length > 18 && s.length < 110 && features.length < 6) features.push(s);
    });
    while (features.length < 4) {
      features.push(["Индивидуальные размеры", "Замер и монтаж включены", "Фурнитура с гарантией", "Срок от 21 дня"][features.length] || "Подбор материалов в офисе");
    }

    root.innerHTML =
      '<div class="project-head">' +
      '<nav class="breadcrumbs"><a href="index.html">Главная</a><span>/</span><a href="catalog.html">Каталог</a><span>/</span>' +
      '<a href="catalog.html?cat=' + esc(p.category) + '">' + esc(catName(p.category)) + "</a></nav>" +
      '<div class="eyebrow">' + esc(catName(p.category)) + "</div>" +
      "<h1>" + esc(p.title) + "</h1>" +
      '<div class="project-price">' + esc(p.price || "Цена по проекту") + "<small>ориентировочно, зависит от размеров и материалов</small></div>" +
      "</div>" +

      '<div class="project-layout">' +
      '<div class="gallery">' +
      '<div class="gallery-main" data-gallery-open>' +
      '<img src="' + esc(images[0]) + '" alt="' + esc(p.title) + '" data-gallery-img>' +
      '<div class="gallery-main__nav">' +
      '<button type="button" data-gal-prev aria-label="Предыдущее фото"><svg class="icon" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button>' +
      '<button type="button" data-gal-next aria-label="Следующее фото"><svg class="icon" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg></button>' +
      '</div></div>' +
      '<div class="gallery-thumbs">' + images.map(function (src, i) {
        return '<button class="gallery-thumb' + (i === 0 ? " is-active" : "") + '" type="button" data-thumb="' + i + '">' +
          '<img src="' + esc(src) + '" alt="Фото ' + (i + 1) + '" loading="lazy"></button>';
      }).join("") + "</div></div>" +

      '<div class="project-info">' +
      '<p class="project-desc">' + esc(p.description || p.short) + "</p>" +
      '<div class="project-features">' + features.slice(0, 6).map(function (f) {
        return '<div class="project-feature"><svg class="icon" viewBox="0 0 24 24"><path d="m20 6-11 11-5-5"/></svg><span>' + esc(f) + "</span></div>";
      }).join("") + "</div>" +
      '<div class="project-actions">' +
      '<button class="btn btn--primary btn--lg" type="button" data-project-order>Рассчитать такой проект</button>' +
      '<div class="project-actions__row">' +
      '<a class="btn btn--ghost" href="tel:+74732584325">Позвонить</a>' +
      '<button class="btn btn--ghost" type="button" data-fav="' + esc(p.slug) + '">В избранное</button>' +
      "</div></div>" +
      '<div class="project-note"><svg class="icon" viewBox="0 0 24 24"><path d="M12 3l7 3v6c0 4.2-2.9 7.8-7 9-4.1-1.2-7-4.8-7-9V6z"/><path d="m9 12 2 2 4-4"/></svg>' +
      "<span>Бесплатный замер по Воронежу, договор и гарантия 24 месяца. Изготовление от 21 дня.</span></div>" +
      "</div></div>" +

      '<section class="project-section"><h2>Об этом проекте</h2>' +
      '<p class="body-text">' + esc(p.description || p.short || p.title) + "</p>" +
      '<div class="spec-grid">' +
      '<div class="spec-item"><span>Категория</span><strong>' + esc(catName(p.category)) + "</strong></div>" +
      '<div class="spec-item"><span>Стоимость</span><strong>' + esc(p.price || "по проекту") + "</strong></div>" +
      '<div class="spec-item"><span>Изготовление</span><strong>21–35 дней</strong></div>' +
      '<div class="spec-item"><span>Материалы</span><strong>ЛДСП, МДФ, акрилайн, массив</strong></div>' +
      '<div class="spec-item"><span>Замер и доставка</span><strong>Бесплатно по Воронежу</strong></div>' +
      '<div class="spec-item"><span>Гарантия</span><strong>24 месяца</strong></div>' +
      "</div></section>" +

      '<section class="project-section"><h2>Похожие проекты</h2><div class="projects-grid" data-related style="margin-top:24px"></div></section>';

    var idx = 0;
    function setImage(i) {
      idx = (i + images.length) % images.length;
      $("[data-gallery-img]").src = images[idx];
      $$(".gallery-thumb").forEach(function (t, n) { t.classList.toggle("is-active", n === idx); });
    }
    $$("[data-thumb]").forEach(function (t) {
      t.addEventListener("click", function () { setImage(Number(t.getAttribute("data-thumb"))); });
    });
    var prev = $("[data-gal-prev]"), next = $("[data-gal-next]");
    if (prev) prev.addEventListener("click", function (e) { e.stopPropagation(); setImage(idx - 1); });
    if (next) next.addEventListener("click", function (e) { e.stopPropagation(); setImage(idx + 1); });
    var main = $("[data-gallery-open]");
    if (main) main.addEventListener("click", function () { openLightbox(images, idx, p.title); });

    var order = $("[data-project-order]");
    if (order) order.addEventListener("click", function () {
      openForm({
        title: "Рассчитать проект",
        note: "Перезвоним, уточним размеры и подготовим расчёт.",
        message: "Интересует проект: «" + p.title + "» (" + location.href + ")"
      });
    });

    var related = $("[data-related]");
    if (related) {
      var same = PRODUCTS.filter(function (it) { return it.category === p.category && it.slug !== p.slug && it.cover; }).slice(0, 3);
      if (same.length < 3) {
        PRODUCTS.forEach(function (it) {
          if (same.length < 3 && it.slug !== p.slug && it.cover && same.indexOf(it) === -1) same.push(it);
        });
      }
      related.innerHTML = same.map(projectCard).join("");
    }

    bindFavButtons(root);
    initReveal();
  }

  /* ---------------- materials page ---------------- */
  function initMaterialsPage() {
    var root = $("[data-materials]");
    if (!root) return;
    var cats = (D.materials || []).filter(function (c) { return (c.items || []).length; });

    var nav = $("[data-materials-nav]");
    if (nav) {
      nav.innerHTML = cats.map(function (c) {
        return '<a class="chip" href="#' + esc(slugify(c.name)) + '">' + esc(c.name) +
          ' <span class="chip__count">' + c.items.length + "</span></a>";
      }).join("");
    }

    var tiles = $("[data-materials-tiles]");
    if (tiles) {
      tiles.innerHTML = cats.map(function (c) {
        return '<a class="mat-cat-card" href="#' + esc(slugify(c.name)) + '">' +
          (c.cover ? '<img src="' + esc(c.cover) + '" alt="' + esc(c.name) + '" loading="lazy">' : "") +
          '<div class="mat-cat-card__body"><h3>' + esc(c.name) + "</h3><span>" + c.items.length + " вариантов</span></div></a>";
      }).join("");
    }

    root.innerHTML = cats.map(function (c) {
      return '<section class="mat-section" id="' + esc(slugify(c.name)) + '">' +
        '<div class="mat-section__head"><h2>' + esc(c.name) + "</h2><span>" + c.items.length + " образцов</span></div>" +
        '<div class="mat-grid">' + c.items.map(function (it, i) {
          return '<button class="swatch" type="button" data-mat-cat="' + esc(c.name) + '" data-mat-i="' + i + '">' +
            '<span class="swatch__img"><img src="' + esc(it.image) + '" alt="' + esc(it.name) + '" loading="lazy"></span>' +
            "<span>" + esc(it.name) + "</span></button>";
        }).join("") + "</div></section>";
    }).join("");

    $$("[data-mat-i]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var cname = btn.getAttribute("data-mat-cat");
        var cat = cats.filter(function (c) { return c.name === cname; })[0];
        if (!cat) return;
        openLightbox(cat.items.map(function (i) { return i.image; }), Number(btn.getAttribute("data-mat-i")), cat.name);
      });
    });
  }

  /* ---------------- reviews page ---------------- */
  function initReviewsPage() {
    var root = $("[data-reviews]");
    if (!root) return;
    var items = D.reviews || [];
    root.innerHTML = items.map(function (r) {
      var imgs = (r.images || []).filter(Boolean);
      return '<article class="review-card review-big reveal">' +
        '<div class="review-card__stars">' + Array(5).fill('<svg viewBox="0 0 24 24"><path d="m12 2 3 6.5 7 .9-5 4.9 1.3 7L12 18l-6.3 3.3 1.3-7-5-4.9 7-.9z"/></svg>').join("") + "</div>" +
        '<div class="review-card__quote">“</div>' +
        '<p class="review-card__text">' + esc(r.text || r.short || "") + "</p>" +
        (imgs.length ? '<div class="review-big__gallery">' + imgs.map(function (src, i) {
          return '<img src="' + esc(src) + '" alt="Фото от клиента" data-review-img="' + i + '" data-review-slug="' + esc(r.slug) + '" loading="lazy">';
        }).join("") + "</div>" : "") +
        '<div class="review-card__author">' + verifiedBadge() +
        "<div><strong>" + esc(r.title) + "</strong><span>Клиент «Акварели»</span></div></div></article>";
    }).join("");

    $$("[data-review-img]").forEach(function (img) {
      img.addEventListener("click", function () {
        var r = items.filter(function (x) { return x.slug === img.getAttribute("data-review-slug"); })[0];
        if (!r) return;
        openLightbox((r.images || []).filter(Boolean), Number(img.getAttribute("data-review-img")), r.title);
      });
    });
    initReveal();
  }

  /* ---------------- panoramas ---------------- */
  function initPanoramas() {
    var root = $("[data-panoramas]");
    if (!root) return;
    var items = (D.panoramas || []);
    var FACES = ["f", "r", "b", "l", "u", "d"];

    root.innerHTML = items.map(function (p) {
      return '<article class="panorama-card" data-pano="' + esc(p.slug) + '" tabindex="0" role="button" aria-label="Открыть 3D-панораму: ' + esc(p.title) + '">' +
        (p.cover ? '<img src="' + esc(p.cover) + '" alt="' + esc(p.title) + '" loading="lazy" draggable="false">' : "") +
        '<span class="panorama-card__play"><svg class="icon" viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 1 3 6.2"/><path d="M4 20v-5h5"/></svg></span>' +
        '<div class="panorama-card__body"><h3>' + esc(p.title) + "</h3><span>Интерактивная панорама</span></div></article>";
    }).join("");

    var view, stage, cube, titleEl, loaderText;
    var S = 0, yaw = 0, pitch = 0, zoom = 1;
    var velYaw = 0, velPitch = 0;
    var dragging = false, lastX = 0, lastY = 0, lastT = 0;
    var pointers = {}, pinchDist = 0, pinchZoom = 1;
    var raf = 0, lastFrame = 0, engaged = false;
    var lastFocus = null, loadToken = 0;

    function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

    function build() {
      view = document.createElement("div");
      view.className = "pano-view";
      view.setAttribute("role", "dialog");
      view.setAttribute("aria-modal", "true");
      view.setAttribute("aria-label", "3D-панорама");
      view.innerHTML =
        '<div class="pano-view__stage">' +
          '<div class="pano-view__cube">' +
            FACES.map(function (f) {
              return '<div class="pano-face pano-face--' + f + '" data-face="' + f + '"></div>';
            }).join("") +
          "</div>" +
        "</div>" +
        '<div class="pano-view__bar">' +
          '<div class="pano-view__head"><h2 data-pano-title>3D-панорама</h2><p>Потяните в сторону, чтобы осмотреться</p></div>' +
          '<div class="pano-view__tools">' +
            '<button class="pano-btn" type="button" data-pano-act="out" aria-label="Отдалить"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button>' +
            '<button class="pano-btn" type="button" data-pano-act="in" aria-label="Приблизить"><svg viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></svg></button>' +
            '<button class="pano-btn" type="button" data-pano-act="reset" aria-label="Сбросить вид"><svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v5h5"/></svg></button>' +
            '<button class="pano-btn pano-btn--close" type="button" data-pano-act="close" aria-label="Закрыть панораму"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
          "</div>" +
        "</div>" +
        '<div class="pano-view__hint"><svg viewBox="0 0 24 24"><path d="M8 9l-4 3 4 3M16 9l4 3-4 3"/><path d="M4 12h16"/></svg><span>Тяните мышью или пальцем · колесо или щипок — масштаб</span></div>' +
        '<div class="pano-view__loader"><span class="pano-spinner"></span><span data-pano-loader>Загружаем панораму…</span></div>';
      document.body.appendChild(view);

      stage = view.querySelector(".pano-view__stage");
      cube = view.querySelector(".pano-view__cube");
      titleEl = view.querySelector("[data-pano-title]");
      loaderText = view.querySelector("[data-pano-loader]");

      stage.addEventListener("pointerdown", onPointerDown);
      stage.addEventListener("pointermove", onPointerMove);
      stage.addEventListener("pointerup", onPointerUp);
      stage.addEventListener("pointercancel", onPointerUp);
      stage.addEventListener("wheel", onWheel, { passive: false });
      stage.addEventListener("contextmenu", function (e) { e.preventDefault(); });
      stage.addEventListener("dblclick", function (e) { e.preventDefault(); });

      view.addEventListener("click", function (e) {
        var btn = e.target && e.target.closest ? e.target.closest("[data-pano-act]") : null;
        if (!btn) return;
        var act = btn.getAttribute("data-pano-act");
        if (act === "close") close();
        else if (act === "in") setZoom(zoom * 1.22);
        else if (act === "out") setZoom(zoom / 1.22);
        else if (act === "reset") resetView();
      });

      document.addEventListener("keydown", onKey);
      window.addEventListener("resize", onResize);
      window.addEventListener("orientationchange", onResize);
    }

    function degPerPx() {
      return (180 / Math.PI) / (S / 2);
    }

    function apply() {
      if (yaw > 360) yaw -= 360;
      if (yaw < -360) yaw += 360;
      cube.style.transform = "translateZ(" + (S / 2) + "px) rotateX(" + pitch + "deg) rotateY(" + yaw + "deg)";
    }

    function resize() {
      if (!view) return;
      var w = stage.clientWidth || window.innerWidth;
      var h = stage.clientHeight || window.innerHeight;
      var base = Math.max(w, h) * 1.02;
      S = Math.round(base * zoom);
      view.style.setProperty("--pano-size", S + "px");
      stage.style.perspective = (S / 2) + "px";
      apply();
    }

    function setZoom(z) {
      zoom = clamp(z, 1, 2.2);
      resize();
    }

    function resetView() {
      yaw = 0;
      pitch = 0;
      zoom = 1;
      velYaw = 0;
      velPitch = 0;
      resize();
    }

    function markEngaged() {
      if (!engaged) {
        engaged = true;
        view.classList.add("is-engaged");
      }
    }

    function pointerDistance(ids) {
      var a = pointers[ids[0]];
      var b = pointers[ids[1]];
      return Math.sqrt(Math.pow(a.x - b.x, 2) + Math.pow(a.y - b.y, 2));
    }

    function onPointerDown(e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(pointers);
      if (ids.length === 1) {
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        lastT = performance.now();
        velYaw = 0;
        velPitch = 0;
        stage.classList.add("is-dragging");
        try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      } else if (ids.length === 2) {
        dragging = false;
        stage.classList.remove("is-dragging");
        pinchDist = pointerDistance(ids);
        pinchZoom = zoom;
      }
      markEngaged();
    }

    function onPointerMove(e) {
      if (!pointers[e.pointerId]) return;
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(pointers);
      if (ids.length >= 2) {
        var dist = pointerDistance(ids);
        if (pinchDist > 0) setZoom(pinchZoom * (dist / pinchDist));
        return;
      }
      if (!dragging) return;
      var dx = e.clientX - lastX;
      var dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      var k = degPerPx();
      yaw -= dx * k;
      pitch = clamp(pitch + dy * k, -85, 85);
      var now = performance.now();
      var dt = Math.max(8, now - lastT);
      lastT = now;
      velYaw = clamp(-dx * k * (16 / dt), -1.6, 1.6);
      velPitch = clamp(dy * k * (16 / dt), -1.6, 1.6);
      apply();
    }

    function onPointerUp(e) {
      delete pointers[e.pointerId];
      var ids = Object.keys(pointers);
      if (ids.length === 0) {
        dragging = false;
        stage.classList.remove("is-dragging");
      } else if (ids.length === 1) {
        var id = ids[0];
        dragging = true;
        lastX = pointers[id].x;
        lastY = pointers[id].y;
        lastT = performance.now();
        velYaw = 0;
        velPitch = 0;
      }
      pinchDist = 0;
    }

    function onWheel(e) {
      e.preventDefault();
      var d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      setZoom(zoom * Math.exp(-d * 0.0012));
      markEngaged();
    }

    function onKey(e) {
      if (!view || !view.classList.contains("is-open")) return;
      var step = 3;
      switch (e.key) {
        case "Escape": close(); break;
        case "ArrowLeft": yaw -= step; apply(); break;
        case "ArrowRight": yaw += step; apply(); break;
        case "ArrowUp": pitch = clamp(pitch + step, -85, 85); apply(); break;
        case "ArrowDown": pitch = clamp(pitch - step, -85, 85); apply(); break;
        case "+": case "=": setZoom(zoom * 1.16); break;
        case "-": case "_": setZoom(zoom / 1.16); break;
        case "0": resetView(); break;
        default: return;
      }
      e.preventDefault();
      velYaw = 0;
      velPitch = 0;
      markEngaged();
    }

    function loop(t) {
      raf = 0;
      if (!view || !view.classList.contains("is-open")) return;
      if (!lastFrame) lastFrame = t;
      var dt = Math.min(48, t - lastFrame);
      lastFrame = t;
      var steps = dt / 16.667;

      if (!dragging) {
        if (Math.abs(velYaw) > 0.003 || Math.abs(velPitch) > 0.003) {
          yaw += velYaw * steps;
          pitch = clamp(pitch + velPitch * steps, -85, 85);
          var decay = Math.pow(0.9, steps);
          velYaw *= decay;
          velPitch *= decay;
          apply();
        }
      }
      raf = requestAnimationFrame(loop);
    }

    function open(slug, trigger) {
      var p = null;
      for (var i = 0; i < items.length; i++) {
        if (items[i].slug === slug) { p = items[i]; break; }
      }
      if (!p) return;
      if (!view) build();

      lastFocus = trigger || document.activeElement;
      yaw = 0;
      pitch = 0;
      zoom = 1;
      velYaw = 0;
      velPitch = 0;
      dragging = false;
      pointers = {};
      engaged = false;
      lastFrame = 0;
      view.classList.remove("is-ready", "is-engaged");
      view.classList.add("is-open");
      document.body.classList.add("pano-opened");
      document.documentElement.classList.add("pano-opened");
      titleEl.textContent = p.title;
      view.setAttribute("aria-label", "3D-панорама: " + p.title);

      var token = ++loadToken;
      var loaded = 0;
      var errors = 0;
      loaderText.textContent = "Загружаем панораму… 0/" + FACES.length;

      FACES.forEach(function (f) {
        var face = view.querySelector('[data-face="' + f + '"]');
        var url = "assets/img/panoramas/" + slug + "/" + f + ".jpg";
        face.style.backgroundImage = 'url("' + url + '")';
        var probe = new Image();
        probe.onload = probe.onerror = function () {
          if (token !== loadToken) return;
          if (probe.naturalWidth) loaded++; else errors++;
          var done = loaded + errors;
          loaderText.textContent = "Загружаем панораму… " + done + "/" + FACES.length;
          if (done === FACES.length) {
            if (errors) loaderText.textContent = "Не удалось загрузить панораму. Проверьте подключение к интернету.";
            else view.classList.add("is-ready");
          }
        };
        probe.src = url;
      });

      resize();
      if (!raf) raf = requestAnimationFrame(loop);
      var closeBtn = view.querySelector('[data-pano-act="close"]');
      if (closeBtn) closeBtn.focus({ preventScroll: true });
    }

    function close() {
      if (!view || !view.classList.contains("is-open")) return;
      loadToken++;
      view.classList.remove("is-open");
      document.body.classList.remove("pano-opened");
      document.documentElement.classList.remove("pano-opened");
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus({ preventScroll: true });
    }

    function onResize() {
      if (view && view.classList.contains("is-open")) resize();
    }

    $$("[data-pano]", root).forEach(function (card) {
      card.addEventListener("click", function () { open(card.getAttribute("data-pano"), card); });
      card.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(card.getAttribute("data-pano"), card); }
      });
    });
  }

  /* ---------------- PDF documents ---------------- */
  function initPdfLinks() {
    var links = $$("a[data-pdf]");
    if (!links.length) return;
    /* On file:// the real PDFs lie next to the site — keep the native link. */
    if (location.protocol === "file:") return;

    function loadDoc(key) {
      var cache = window.AKV_PDF || {};
      if (cache[key]) return Promise.resolve(cache[key]);
      return new Promise(function (resolve, reject) {
        var s = document.createElement("script");
        s.src = "assets/files/" + key + ".pdf.js";
        s.onload = function () {
          var data = (window.AKV_PDF || {})[key];
          if (data) resolve(data); else reject(new Error("pdf data missing"));
        };
        s.onerror = function () { reject(new Error("pdf script failed")); };
        document.head.appendChild(s);
      });
    }

    function toBlob(b64) {
      var bin = atob(b64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: "application/pdf" });
    }

    links.forEach(function (link) {
      link.addEventListener("click", function (e) {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        var key = link.getAttribute("data-pdf");
        /* Open the tab synchronously so the popup blocker lets it through. */
        var win = window.open("", "_blank");
        if (win) {
          try {
            win.document.write('<!doctype html><meta charset="utf-8"><title>Документ</title><p style="font:16px system-ui,sans-serif;padding:24px;color:#3d3c3f">Загружаем документ…</p>');
            win.document.close();
          } catch (err) {}
        }
        link.setAttribute("aria-busy", "true");
        loadDoc(key).then(function (b64) {
          var url = URL.createObjectURL(toBlob(b64));
          if (win && !win.closed) {
            win.location.href = url;
          } else {
            var a = document.createElement("a");
            a.href = url;
            a.download = link.getAttribute("data-pdf-name") || key + ".pdf";
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
          }
          setTimeout(function () { URL.revokeObjectURL(url); }, 300000);
        }).catch(function () {
          if (win && !win.closed) win.close();
          toast("Не удалось загрузить документ. Попробуйте позже.");
        }).then(function () {
          link.removeAttribute("aria-busy");
        });
      });
    });
  }

  /* ---------------- configurator ---------------- */
  function initConfigurator() {
    var form = $("[data-config]");
    if (!form) return;

    var state = {
      type: "wardrobe",
      width: 2400,
      height: 2500,
      depth: 600,
      doors: 3,
      material: "ldsp",
      fill: "standard",
      mirror: false,
      light: false,
      install: true
    };

    var MATERIALS = {
      ldsp: { name: "ЛДСП", k: 1.0, color1: "#e6d6bd", color2: "#cbb391", line: "#8a7658" },
      mdf: { name: "МДФ в плёнке", k: 1.25, color1: "#efe7db", color2: "#d9cdba", line: "#9a8a72" },
      acrylic: { name: "Акрилайн / глянец", k: 1.62, color1: "#4b5157", color2: "#23272b", line: "#171a1d" },
      array: { name: "Массив дуба", k: 2.15, color1: "#c99a63", color2: "#9a6f3f", line: "#6d4b28" }
    };
    var FILLS = {
      standard: { name: "Штанга + полки", price: 0 },
      boxes: { name: "Штанга, полки, 3 ящика", price: 5400 },
      max: { name: "Полное наполнение (ящики, обувница, корзины)", price: 11800 }
    };

    function calc() {
      var w = state.width / 1000;
      var h = state.height / 1000;
      var area = w * h;
      var rows = [], total = 0;

      if (state.type === "wardrobe") {
        var body = area * 6300 * MATERIALS[state.material].k;
        var doorsPrice = area * 4100 * (state.doors >= 3 ? 1.06 : 1) * (state.mirror ? 1.22 : 1) * MATERIALS[state.material].k;
        rows.push({ name: "Корпус " + w.toFixed(2) + " × " + h.toFixed(2) + " м", value: body });
        rows.push({ name: "Фасады (" + state.doors + " двери" + (state.mirror ? ", зеркало" : "") + ")", value: doorsPrice });
        if (FILLS[state.fill].price) rows.push({ name: "Наполнение: " + FILLS[state.fill].name, value: FILLS[state.fill].price * Math.max(1, Math.round(w)) });
        if (state.light) rows.push({ name: "Подсветка с датчиком", value: 4900 + state.doors * 700 });
      } else {
        var base = { eco: 27000, comfort: 42000, premium: 66000 }[state.material === "ldsp" ? "eco" : state.material === "mdf" ? "comfort" : "premium"];
        var run = Math.max(1.2, w);
        var kitchen = run * base;
        rows.push({ name: "Гарнитур, " + run.toFixed(2) + " п. м (" + MATERIALS[state.material].name + ")", value: kitchen });
        rows.push({ name: "Столешница и фартук", value: run * 9200 });
        if (FILLS[state.fill].price) rows.push({ name: "Наполнение: " + FILLS[state.fill].name, value: FILLS[state.fill].price });
        if (state.light) rows.push({ name: "Подсветка рабочей зоны", value: 6400 + run * 1200 });
      }

      if (state.install) rows.push({ name: "Доставка и монтаж", value: 4900 });

      total = rows.reduce(function (s, r) { return s + r.value; }, 0);
      return { rows: rows, total: total };
    }

    function doorPaths(x0, y0, w, h, doors) {
      var out = "";
      var line = MATERIALS[state.material].line;
      for (var i = 1; i < doors; i++) {
        var x = x0 + (w / doors) * i;
        out += '<line x1="' + x + '" y1="' + (y0 + 8) + '" x2="' + x + '" y2="' + (y0 + h - 8) + '" stroke="' + line + '" stroke-width="2"/>';
        out += '<rect x="' + (x - 12) + '" y="' + (y0 + h * 0.46) + '" width="4" height="' + Math.min(46, h * 0.14) + '" rx="2" fill="' + line + '"/>';
      }
      return out;
    }

    function draw() {
      var box = $("[data-config-preview]");
      if (!box) return;
      var m = MATERIALS[state.material];
      var W = 340, H = 260;
      var ratio = state.width / state.height;
      var w = Math.min(W, H * ratio * 1.15), h = w / ratio;
      if (h > H) { h = H; w = h * ratio; }
      var x = (W - w) / 2, y = (H - h) / 2;
      box.innerHTML =
        '<svg viewBox="0 0 340 260" width="100%" height="100%" role="img" aria-label="Предпросмотр шкафа">' +
        '<defs><linearGradient id="matGrad" x1="0" y1="0" x2="0.6" y2="1">' +
        '<stop offset="0" stop-color="' + m.color1 + '"/><stop offset="1" stop-color="' + m.color2 + '"/></linearGradient>' +
        '<linearGradient id="floorGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#efe7db"/><stop offset="1" stop-color="#e0d3bf"/></linearGradient></defs>' +
        '<rect x="0" y="0" width="340" height="260" fill="url(#floorGrad)"/>' +
        '<ellipse cx="170" cy="' + (y + h + 14) + '" rx="' + (w * 0.56) + '" ry="10" fill="rgba(80,60,40,.14)"/>' +
        '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="3" fill="url(#matGrad)" stroke="' + m.line + '" stroke-width="2"/>' +
        doorPaths(x, y, w, h, state.doors) +
        (state.light ? '<rect x="' + (x + 6) + '" y="' + (y + 6) + '" width="' + (w - 12) + '" height="3" rx="1.5" fill="#f6d9a8" opacity=".9"/>' : "") +
        "</svg>";
      var dim = $("[data-config-dims]");
      if (dim) dim.textContent = state.width + " × " + state.height + " × " + state.depth + " мм";
    }

    function paint() {
      var res = calc();
      var rows = $("[data-config-rows]");
      if (rows) {
        rows.innerHTML = res.rows.map(function (r) {
          return "<li><span>" + esc(r.name) + "</span><b>" + rub(r.value) + "</b></li>";
        }).join("");
      }
      var total = $("[data-config-total]");
      if (total) total.textContent = rub(res.total);
      $$("[data-w]").forEach(function (el) { if (el.tagName === "OUTPUT" || el.tagName === "B") el.textContent = state.width + " мм"; });
      var hOut = $("[data-h]"); if (hOut) hOut.textContent = state.height + " мм";
      draw();
    }

    // type tabs
    $$("[data-type]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.type = btn.getAttribute("data-type");
        $$("[data-type]").forEach(function (b) { b.classList.toggle("is-active", b === btn); });
        var wo = $("[data-wardrobe-only]");
        if (wo) wo.style.display = state.type === "wardrobe" ? "" : "none";
        paint();
      });
    });

    // ranges
    function paintRange(input) {
      var min = Number(input.min || 0), max = Number(input.max || 100);
      var pct = max > min ? ((Number(input.value) - min) / (max - min)) * 100 : 0;
      input.style.setProperty("--fill", pct.toFixed(2) + "%");
    }
    $$("[data-range]").forEach(function (input) {
      paintRange(input);
      input.addEventListener("input", function () {
        state[input.getAttribute("data-range")] = Number(input.value);
        var out = $('[data-out="' + input.getAttribute("data-range") + '"]');
        if (out) out.textContent = input.value + (input.getAttribute("data-unit") || "");
        paintRange(input);
        paint();
      });
    });

    // doors
    $$("[data-doors]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.doors = Number(btn.getAttribute("data-doors"));
        $$("[data-doors]").forEach(function (b) { b.classList.toggle("is-active", b === btn); });
        paint();
      });
    });

    // radio groups
    $$("[data-opt]").forEach(function (input) {
      input.addEventListener("change", function () {
        var key = input.getAttribute("data-opt");
        state[key] = input.value;
        paint();
      });
    });
    $$("[data-toggle]").forEach(function (input) {
      input.addEventListener("change", function () {
        state[input.getAttribute("data-toggle")] = input.checked;
        paint();
      });
    });

    var order = $("[data-config-order]");
    if (order) order.addEventListener("click", function () {
      var res = calc();
      var lines = res.rows.map(function (r) { return "• " + r.name + " — " + rub(r.value); }).join("\n");
      var spec = (state.type === "wardrobe" ? "Шкаф-купе" : "Кухня") +
        "\nРазмеры: " + state.width + " × " + state.height + " × " + state.depth + " мм" +
        "\nДвери: " + state.doors +
        "\nМатериал: " + MATERIALS[state.material].name +
        "\nНаполнение: " + FILLS[state.fill].name +
        "\nЗеркала: " + (state.mirror ? "да" : "нет") +
        "\nПодсветка: " + (state.light ? "да" : "нет") +
        "\n\nРасчёт:\n" + lines + "\nИтого: " + rub(res.total);
      openForm({
        title: "Сохранить расчёт",
        note: "Пришлём точную смету после замера — расчёт ниже уже прикреплён к заявке.",
        message: spec
      });
    });

    paint();
  }

  /* ---------------- contact page form ---------------- */
  function initInlineForm() {
    $$("[data-inline-form]").forEach(function (form) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        submitForm(form, $("[data-form-status]", form) || $(".form-status", form));
      });
    });
  }

  /* ---------------- cookie notice ---------------- */
  function initCookieNotice() {
    var el = $("[data-cookie-notice]");
    if (!el) return;
    var stored = null;
    try { stored = localStorage.getItem(COOKIE_KEY); } catch (e) {}
    if (stored) { el.hidden = true; return; }
    setTimeout(function () { el.hidden = false; }, 900);
    function choose(value) {
      try { localStorage.setItem(COOKIE_KEY, value); } catch (e) {}
      el.hidden = true;
    }
    var accept = $("[data-cookie-accept]", el);
    var necessary = $("[data-cookie-necessary]", el);
    if (accept) accept.addEventListener("click", function () { choose("all"); });
    if (necessary) necessary.addEventListener("click", function () { choose("necessary"); });
  }

  /* ---------------- global wiring ---------------- */
  function init() {
    document.documentElement.setAttribute("data-js-ready", "");
    initHeader();
    paintFavCount();

    $$("[data-open-search]").forEach(function (b) {
      b.addEventListener("click", function (e) { e.preventDefault(); openSearch(); });
    });
    $$("[data-open-fav]").forEach(function (b) {
      b.addEventListener("click", function (e) { e.preventDefault(); openDrawer(); });
    });
    $$("[data-open-form]").forEach(function (b) {
      b.addEventListener("click", function (e) {
        e.preventDefault();
        openForm({ title: b.getAttribute("data-form-title") || "Обсудить проект" });
      });
    });
    document.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openSearch(); }
      if (e.key === "Escape") { closeDrawer(); closeSearch(); }
    });

    initHomeProjects();
    initHomeReviews();
    initHomeMaterials();
    initCatalogPage();
    initProjectPage();
    initMaterialsPage();
    initReviewsPage();
    initPanoramas();
    initPdfLinks();
    initConfigurator();
    initInlineForm();
    initCookieNotice();
    initReveal();
    paintFavStates();

    var year = $("[data-year]");
    if (year) year.textContent = new Date().getFullYear();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
