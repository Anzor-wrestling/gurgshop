(function () {
  var C = window.SHOP_CONFIG;
  var S = Object.assign({}, C.defaults); // настройки сайта, дополняются из products.json → settings
  var WA_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.05 21.79h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.88 9.88m8.41-18.29A11.8 11.8 0 0 0 12.05 0C5.5 0 .16 5.33.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.31-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89 0-3.18-1.24-6.16-3.49-8.41"/></svg>';
  var CART_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm10 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM5.2 4l.6 3H21l-2.2 8.2a2 2 0 0 1-1.9 1.5H8.4a2 2 0 0 1-2-1.6L4.1 2H1V0h4.8l.4 2"/></svg>';
  var $ = function (id) { return document.getElementById(id); };

  function waLink(text) { return 'https://wa.me/' + String(S.whatsapp).replace(/\D/g, '') + (text ? '?text=' + encodeURIComponent(text) : ''); }
  function money(n) { return Number(n || 0).toLocaleString('ru-RU').replace(/,/g, ' ') + ' ' + S.currency; }
  function price(n) { return Number(n) > 0 ? money(n) : 'Цена по запросу'; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function plural(n, a, b, c) { var m = n % 10, mm = n % 100; return m === 1 && mm !== 11 ? a : (m >= 2 && m <= 4 && (mm < 12 || mm > 14)) ? b : c; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  // ---------- Применение настроек ----------
  function applySettings() {
    var r = document.documentElement.style;
    if (S.accent) r.setProperty('--primary', S.accent);
    if (S.pageBg) { r.setProperty('--background', S.pageBg); }
    r.setProperty('--hero-image', S.heroImage ? 'url("' + String(S.heroImage).replace(/"/g, '') + '")' : 'none');
    r.setProperty('--hero-dark', String(Math.min(95, Math.max(0, Number(S.heroDarkness) || 0)) / 100));
    document.body.classList.toggle('no-motion', !S.heroMotion);
    $('heroTag').textContent = S.heroTag || ''; $('heroTag').hidden = !S.heroTag;
    $('heroT1').textContent = S.heroTitle1 || ''; $('heroT2').textContent = S.heroTitle2 || '';
    $('heroText').textContent = S.heroText || '';
    $('catalogTitle').textContent = S.catalogTitle || 'Каталог';
    $('footerText').textContent = S.footerText || '';
    $('year').textContent = new Date().getFullYear();
    var q = waLink('Здравствуйте! Вопрос по магазину Gurg Shop.');
    $('headerWa').href = q; $('headerWa').innerHTML = WA_ICON;
    $('fab').href = q; $('fab').innerHTML = WA_ICON;
    var links = [[S.link1Title, S.link1Url], [S.link2Title, S.link2Url]].filter(function (l) { return l[0] && l[1]; });
    var html = links.map(function (l) { return '<a href="' + esc(l[1]) + '" target="_blank" rel="noopener">' + esc(l[0]) + '</a>'; }).join('');
    $('nav').innerHTML = html; $('nav').hidden = !links.length;
    $('footerLinks').innerHTML = html + (S.instagram ? '<a href="' + esc(S.instagram) + '" target="_blank" rel="noopener">Instagram</a>' : '');
    document.querySelectorAll('.cart-ico').forEach(function (el) { el.innerHTML = CART_ICON; });
  }

  var state = { data: null, cat: 'Все', onlyStock: false };
  function byId(id) { return state.data.products.filter(function (x) { return x.id === id; })[0]; }

  // ---------- Корзина (хранится в браузере покупателя) ----------
  var CART_KEY = 'gurgshop_cart';
  var cart = {};
  try { cart = JSON.parse(lsGet(CART_KEY) || '{}') || {}; } catch (e) { cart = {}; }
  function saveCart() { lsSet(CART_KEY, JSON.stringify(cart)); }
  function cartLines() {
    return Object.keys(cart).map(function (id) { var p = byId(id); return p && p.inStock && cart[id] > 0 ? { p: p, q: cart[id] } : null; }).filter(Boolean);
  }
  function cartTotals() {
    var lines = cartLines(), n = 0, sum = 0, ask = false;
    lines.forEach(function (l) { n += l.q; sum += (Number(l.p.price) || 0) * l.q; if (!(Number(l.p.price) > 0)) ask = true; });
    return { lines: lines, n: n, sum: sum, ask: ask };
  }
  function setQty(id, q) {
    q = Math.max(0, Math.min(99, q));
    if (q) cart[id] = q; else delete cart[id];
    saveCart(); updateCartUI(); refreshButtons(id);
  }

  function cardAction(p) {
    if (!p.inStock) return '<a class="btn-order ghost" target="_blank" rel="noopener" href="' + esc(waLink('Здравствуйте! Когда будет в наличии: ' + p.name + '?')) + '">Узнать о поступлении</a>';
    var q = cart[p.id] || 0;
    if (!q) return '<button class="btn-order" data-add="' + esc(p.id) + '">' + CART_ICON + '<span>В корзину</span></button>';
    return '<div class="stepper" data-id="' + esc(p.id) + '"><button data-dec aria-label="Меньше">−</button><span>' + q + ' шт.</span><button data-inc aria-label="Больше">+</button></div>';
  }
  function refreshButtons(id) {
    document.querySelectorAll('[data-slot="' + id + '"]').forEach(function (el) { el.innerHTML = cardAction(byId(id)); });
  }

  function updateCartUI() {
    var t = cartTotals();
    $('headerCount').hidden = !t.n; $('headerCount').textContent = t.n;
    $('cartbar').hidden = !t.n; $('fab').hidden = !!t.n;
    $('cbCount').textContent = t.n + ' ' + plural(t.n, 'товар', 'товара', 'товаров');
    $('cbSum').textContent = money(t.sum) + (t.ask ? ' +' : '');
    document.body.classList.toggle('has-cart', !!t.n);
    if (!$('drawer').hidden) renderDrawer();
  }

  function renderDrawer() {
    var t = cartTotals();
    $('cartItems').innerHTML = t.lines.length ? t.lines.map(function (l) {
      return '<div class="ci" data-id="' + esc(l.p.id) + '">' +
        '<div class="ci-img"><img src="' + esc(l.p.image) + '" alt=""></div>' +
        '<div class="ci-info"><div class="ci-name">' + esc(l.p.name) + '</div><div class="ci-price">' + price(l.p.price) + '</div>' +
        '<div class="stepper small"><button data-dec aria-label="Меньше">−</button><span>' + l.q + '</span><button data-inc aria-label="Больше">+</button></div></div>' +
        '<button class="ci-del" data-del aria-label="Убрать">✕</button></div>';
    }).join('') : '<p class="cart-empty">Корзина пуста. Добавьте товары кнопкой «В корзину».</p>';
    $('cartForm').hidden = !t.lines.length;
    $('cartTotal').textContent = money(t.sum) + (t.ask ? ' + цена по запросу' : '');
    $('sendOrder').innerHTML = WA_ICON + '<span>Отправить заказ в WhatsApp</span>';
    $('sendOrder').disabled = !t.lines.length; $('clearCart').hidden = !t.lines.length;
  }
  function openDrawer() {
    renderDrawer(); $('drawer').hidden = false; $('drawerBg').hidden = false; document.body.classList.add('locked');
    $('cName').value = lsGet('gurgshop_name') || $('cName').value;
  }
  function closeDrawer() { $('drawer').hidden = true; $('drawerBg').hidden = true; document.body.classList.remove('locked'); }

  function orderText() {
    var t = cartTotals(), lines = [S.orderGreeting || 'Здравствуйте! Хочу сделать заказ:', ''];
    t.lines.forEach(function (l, i) {
      var pr = Number(l.p.price) > 0;
      lines.push((i + 1) + '. ' + l.p.name + ' — ' + l.q + ' шт.' + (pr ? ' × ' + money(l.p.price) + ' = ' + money(l.p.price * l.q) : ' (цена по запросу)'));
    });
    lines.push('', 'Итого: ' + money(t.sum) + (t.ask ? ' + товары с ценой по запросу' : ''));
    var name = $('cName').value.trim(), note = $('cNote').value.trim();
    if (name) lines.push('Имя: ' + name);
    if (note) lines.push('Комментарий: ' + note);
    return lines.join('\n');
  }

  $('headerCart').onclick = openDrawer; $('cartbar').onclick = openDrawer;
  $('drawerClose').onclick = closeDrawer; $('drawerBg').onclick = closeDrawer;
  $('cName').onchange = function () { lsSet('gurgshop_name', $('cName').value.trim()); };
  $('cartItems').addEventListener('click', function (e) {
    var row = e.target.closest('.ci'); if (!row) return; var id = row.dataset.id;
    if (e.target.closest('[data-inc]')) setQty(id, (cart[id] || 0) + 1);
    if (e.target.closest('[data-dec]')) setQty(id, (cart[id] || 0) - 1);
    if (e.target.closest('[data-del]')) setQty(id, 0);
  });
  $('clearCart').onclick = function () { if (confirm('Очистить корзину?')) { cart = {}; saveCart(); updateCartUI(); renderGrid(); } };
  $('sendOrder').onclick = function () {
    if (!cartLines().length) return;
    window.open(waLink(orderText()), '_blank', 'noopener');
    $('sendOrder').querySelector('span').textContent = 'Открыли WhatsApp ✓ Нажмите там «Отправить»';
  };

  // ---------- Фильтры ----------
  function renderFilters() {
    var cats = ['Все'].concat(state.data.categories || []);
    var html = cats.map(function (c) {
      return '<button class="chip' + (c === state.cat ? ' active' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>';
    }).join('');
    if (S.showOutOfStock !== false) html += '<label class="stock-toggle"><input type="checkbox" id="onlyStock"' + (state.onlyStock ? ' checked' : '') + '> Только в наличии</label>';
    var el = $('filters'); el.innerHTML = html;
    el.querySelectorAll('.chip').forEach(function (b) { b.onclick = function () { state.cat = b.dataset.cat; renderFilters(); renderGrid(); }; });
    if ($('onlyStock')) $('onlyStock').onchange = function (e) { state.onlyStock = e.target.checked; renderGrid(); };
  }

  // ---------- Подробная карточка товара ----------
  var modal = $('modal');
  function openProduct(id) {
    var p = byId(id); if (!p) return;
    modal.querySelector('.modal-body').innerHTML =
      '<div class="modal-img"><img src="' + esc(p.image) + '" alt="' + esc(p.name) + '">' +
      '<span class="badge ' + (p.inStock ? 'in">В наличии' : 'out">Нет в наличии') + '</span></div>' +
      '<div class="modal-info"><span class="card-cat">' + esc(p.category) + '</span>' +
      '<h2 class="modal-title">' + esc(p.name) + '</h2>' +
      '<div class="card-price">' + price(p.price) + '</div>' +
      (p.description ? '<p class="modal-desc">' + esc(p.description) + '</p>' : '') +
      (S.orderNote ? '<p class="modal-note">' + esc(S.orderNote) + '</p>' : '') +
      '<div class="slot" data-slot="' + esc(p.id) + '">' + cardAction(p) + '</div>' +
      (p.inStock ? '<button class="link-btn open-cart" data-opencart>Перейти в корзину →</button>' : '') + '</div>';
    modal.hidden = false; document.body.classList.add('locked');
    history.pushState({ modal: 1 }, '');
  }
  function closeProduct(fromHistory) {
    if (modal.hidden) return;
    modal.hidden = true; document.body.classList.remove('locked');
    if (!fromHistory && history.state && history.state.modal) history.back();
  }
  modal.addEventListener('click', function (e) {
    if (e.target.closest('[data-opencart]')) { closeProduct(); openDrawer(); return; }
    if (e.target === modal || e.target.closest('[data-close]')) closeProduct();
  });
  window.addEventListener('popstate', function () { closeProduct(true); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeProduct(); closeDrawer(); } });

  // Кнопки «В корзину» и +/- работают и в сетке, и в окне товара
  document.addEventListener('click', function (e) {
    var add = e.target.closest('[data-add]');
    if (add) { e.stopPropagation(); setQty(add.dataset.add, 1); return; }
    var st = e.target.closest('.stepper[data-id]');
    if (st) {
      e.stopPropagation(); var id = st.dataset.id;
      if (e.target.closest('[data-inc]')) setQty(id, (cart[id] || 0) + 1);
      if (e.target.closest('[data-dec]')) setQty(id, (cart[id] || 0) - 1);
    }
  }, true);

  $('grid').addEventListener('click', function (e) {
    if (e.target.closest('a, button, .stepper')) return;
    var c = e.target.closest('.card'); if (c) openProduct(c.dataset.id);
  });
  $('grid').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.classList.contains('card')) openProduct(e.target.dataset.id);
  });

  function renderGrid() {
    var items = state.data.products.filter(function (p) {
      if (S.showOutOfStock === false && !p.inStock) return false;
      return (state.cat === 'Все' || p.category === state.cat) && (!state.onlyStock || p.inStock);
    });
    var n = items.length;
    $('count').textContent = n + ' ' + plural(n, 'товар', 'товара', 'товаров');
    items.sort(function (a, b) { return (b.inStock ? 1 : 0) - (a.inStock ? 1 : 0); });
    $('empty').hidden = n > 0;
    $('grid').innerHTML = items.map(function (p) {
      return '<article class="card' + (p.inStock ? '' : ' is-out') + '" data-id="' + esc(p.id) + '" tabindex="0">' +
        '<div class="card-img"><img loading="lazy" src="' + esc(p.image) + '" alt="' + esc(p.name) + '">' +
        '<span class="badge ' + (p.inStock ? 'in">В наличии' : 'out">Нет в наличии') + '</span></div>' +
        '<div class="card-body"><span class="card-cat">' + esc(p.category) + '</span>' +
        '<h3 class="card-title">' + esc(p.name) + '</h3>' +
        (p.description ? '<p class="card-desc">' + esc(p.description) + '</p>' : '') +
        '<div class="card-price">' + price(p.price) + '</div>' +
        '<div class="slot" data-slot="' + esc(p.id) + '">' + cardAction(p) + '</div></div></article>';
    }).join('');
  }

  applySettings();
  fetch('products.json?v=' + Date.now())
    .then(function (r) { return r.json(); })
    .then(function (d) {
      state.data = d;
      Object.keys(d.settings || {}).forEach(function (k) { if (d.settings[k] !== '' && d.settings[k] != null) S[k] = d.settings[k]; });
      ['heroTag', 'footerText', 'orderNote', 'link1Title', 'link2Title', 'instagram'].forEach(function (k) { if (d.settings && d.settings[k] === '') S[k] = ''; });
      applySettings(); renderFilters(); renderGrid(); updateCartUI();
    })
    .catch(function () {
      $('empty').hidden = false;
      $('empty').textContent = 'Не удалось загрузить каталог. Обновите страницу.';
    });
})();
