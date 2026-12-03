(function () {
  var C = window.SHOP_CONFIG;
  var WA_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.05 21.79h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.88 9.88m8.41-18.29A11.8 11.8 0 0 0 12.05 0C5.5 0 .16 5.33.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.31-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89 0-3.18-1.24-6.16-3.49-8.41"/></svg>';

  function waLink(text) {
    return 'https://wa.me/' + C.whatsapp + (text ? '?text=' + encodeURIComponent(text) : '');
  }
  function price(n) {
    return Number(n).toLocaleString('ru-RU').replace(/,/g, ' ') + ' ' + C.currency;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Шапка, подвал, плавающая кнопка
  document.getElementById('headerWa').href = waLink('Здравствуйте! Вопрос по магазину Gurg Shop.');
  document.getElementById('headerWa').innerHTML = WA_ICON;
  document.getElementById('fab').href = waLink('Здравствуйте! Вопрос по магазину Gurg Shop.');
  document.getElementById('fab').innerHTML = WA_ICON;
  document.getElementById('year').textContent = new Date().getFullYear();
  var linksHtml = C.links.map(function (l) {
    return '<a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.title) + '</a>';
  }).join('');
  document.getElementById('nav').innerHTML = linksHtml;
  document.getElementById('footerLinks').innerHTML = linksHtml +
    (C.instagram ? '<a href="' + esc(C.instagram) + '" target="_blank" rel="noopener">Instagram</a>' : '');

  var state = { data: null, cat: 'Все', onlyStock: false };

  function renderFilters() {
    var cats = ['Все'].concat(state.data.categories || []);
    var html = cats.map(function (c) {
      return '<button class="chip' + (c === state.cat ? ' active' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>';
    }).join('');
    html += '<label class="stock-toggle"><input type="checkbox" id="onlyStock"' + (state.onlyStock ? ' checked' : '') + '> Только в наличии</label>';
    var el = document.getElementById('filters');
    el.innerHTML = html;
    el.querySelectorAll('.chip').forEach(function (b) {
      b.onclick = function () { state.cat = b.dataset.cat; renderFilters(); renderGrid(); };
    });
    document.getElementById('onlyStock').onchange = function (e) { state.onlyStock = e.target.checked; renderGrid(); };
  }

  function orderBtn(p) {
    return p.inStock
      ? '<a class="btn-order" target="_blank" rel="noopener" href="' + esc(waLink('Здравствуйте! Хочу заказать: ' + p.name + ' (' + price(p.price) + ').')) + '">' + WA_ICON + '<span>Заказать<span class="long"> в WhatsApp</span></span></a>'
      : '<a class="btn-order ghost" target="_blank" rel="noopener" href="' + esc(waLink('Здравствуйте! Когда будет в наличии: ' + p.name + '?')) + '">Узнать о поступлении</a>';
  }

  // Подробная карточка товара (удобно на телефоне: большое фото и описание)
  var modal = document.getElementById('modal');
  function openProduct(id) {
    var p = state.data.products.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    modal.querySelector('.modal-body').innerHTML =
      '<div class="modal-img"><img src="' + esc(p.image) + '" alt="' + esc(p.name) + '">' +
      '<span class="badge ' + (p.inStock ? 'in">В наличии' : 'out">Нет в наличии') + '</span></div>' +
      '<div class="modal-info"><span class="card-cat">' + esc(p.category) + '</span>' +
      '<h2 class="modal-title">' + esc(p.name) + '</h2>' +
      '<div class="card-price">' + price(p.price) + '</div>' +
      (p.description ? '<p class="modal-desc">' + esc(p.description) + '</p>' : '') +
      '<p class="modal-note">Оплата при получении. Размер и доставку уточним в WhatsApp.</p>' +
      orderBtn(p) + '</div>';
    modal.hidden = false; document.body.classList.add('locked');
    history.pushState({ modal: 1 }, '');
  }
  function closeProduct(fromHistory) {
    if (modal.hidden) return;
    modal.hidden = true; document.body.classList.remove('locked');
    if (!fromHistory && history.state && history.state.modal) history.back();
  }
  modal.addEventListener('click', function (e) { if (e.target === modal || e.target.closest('[data-close]')) closeProduct(); });
  window.addEventListener('popstate', function () { closeProduct(true); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeProduct(); });
  document.getElementById('grid').addEventListener('click', function (e) {
    if (e.target.closest('a')) return;
    var c = e.target.closest('.card'); if (c) openProduct(c.dataset.id);
  });
  document.getElementById('grid').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.classList.contains('card')) openProduct(e.target.dataset.id);
  });

  function renderGrid() {
    var items = state.data.products.filter(function (p) {
      return (state.cat === 'Все' || p.category === state.cat) && (!state.onlyStock || p.inStock);
    });
    var cnt = document.getElementById('count');
    if (cnt) { var n = items.length, m = n % 10, mm = n % 100; cnt.textContent = n + ' ' + (m === 1 && mm !== 11 ? 'товар' : (m >= 2 && m <= 4 && (mm < 12 || mm > 14)) ? 'товара' : 'товаров'); }
    // Товары в наличии показываем первыми
    items.sort(function (a, b) { return (b.inStock ? 1 : 0) - (a.inStock ? 1 : 0); });
    document.getElementById('empty').hidden = items.length > 0;
    document.getElementById('grid').innerHTML = items.map(function (p) {
      var btn = orderBtn(p);
      return '<article class="card' + (p.inStock ? '' : ' is-out') + '" data-id="' + esc(p.id) + '" tabindex="0">' +
        '<div class="card-img"><img loading="lazy" src="' + esc(p.image) + '" alt="' + esc(p.name) + '">' +
        '<span class="badge ' + (p.inStock ? 'in">В наличии' : 'out">Нет в наличии') + '</span></div>' +
        '<div class="card-body"><span class="card-cat">' + esc(p.category) + '</span>' +
        '<h3 class="card-title">' + esc(p.name) + '</h3>' +
        (p.description ? '<p class="card-desc">' + esc(p.description) + '</p>' : '') +
        '<div class="card-price">' + price(p.price) + '</div>' + btn + '</div></article>';
    }).join('');
  }

  fetch('products.json?v=' + Date.now())
    .then(function (r) { return r.json(); })
    .then(function (d) { state.data = d; renderFilters(); renderGrid(); })
    .catch(function () {
      document.getElementById('empty').hidden = false;
      document.getElementById('empty').textContent = 'Не удалось загрузить каталог. Обновите страницу.';
    });
})();
