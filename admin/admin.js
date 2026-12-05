(function () {
  var G = window.SHOP_CONFIG.github;
  var API = 'https://api.github.com/repos/' + G.owner + '/' + G.repo + '/contents/';
  var TOKEN_KEY = 'gurgshop_token';
  var state = { token: null, sha: null, data: null, newImages: {}, dirty: false, local: false, q: '', cat: 'Все', edit: -1, fresh: false };
  var $ = function (id) { return document.getElementById(id); };

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function b64encode(str) { return btoa(unescape(encodeURIComponent(str))); }
  function b64decode(b64) { return decodeURIComponent(escape(atob(b64.replace(/\n/g, '')))); }
  function money(n) { return Number(n || 0).toLocaleString('ru-RU').replace(/,/g, ' ') + ' ₸'; }
  function slug(s) {
    var map = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'c',ч:'ch',ш:'sh',щ:'sch',ы:'y',э:'e',ю:'yu',я:'ya' };
    return String(s).toLowerCase().split('').map(function (c) { return map[c] != null ? map[c] : c; }).join('')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'item';
  }

  function setStatus(text, cls) { var s = $('status'); s.textContent = text; s.className = 'status' + (cls ? ' ' + cls : ''); }
  function markDirty() {
    state.dirty = true;
    $('savebar').classList.add('dirty');
    setStatus(state.local ? 'Режим просмотра: сохранить нельзя' : 'Есть несохранённые изменения', 'warn');
  }

  function gh(path, opts) {
    opts = opts || {};
    opts.headers = { 'Authorization': 'Bearer ' + state.token, 'Accept': 'application/vnd.github+json' };
    return fetch(API + path + (opts.method ? '' : '?ref=' + G.branch + '&t=' + Date.now()), opts).then(function (r) {
      if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { throw new Error(r.status + ' ' + (j.message || '')); });
      return r.json();
    });
  }

  // ---------- Вход ----------
  function start(data, sha) {
    state.data = data; state.sha = sha;
    $('loginPanel').hidden = true; $('editor').hidden = false; $('savebar').hidden = false;
    $('saveBtn').hidden = state.local; $('downloadBtn').hidden = !state.local;
    $('cats').value = (data.categories || []).join(', ');
    data.settings = data.settings || {};
    render(); renderSettings();
    setStatus(state.local ? 'Режим просмотра без ключа' : 'Все изменения сохранены', state.local ? '' : 'ok');
  }

  // ---------- Вход по паролю ----------
  // Ключ GitHub лежит на сайте только в зашифрованном виде (admin/auth.json).
  // Пароль нигде не хранится: им ключ расшифровывается прямо в браузере (PBKDF2 + AES-GCM).
  var ITER = 600000;
  function u8(b64) { return Uint8Array.from(atob(b64), function (c) { return c.charCodeAt(0); }); }
  function b64(buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function deriveKey(pw, salt, iter) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']).then(function (k) {
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  function encryptToken(token, pw) {
    var salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    return deriveKey(pw, salt, ITER).then(function (key) {
      return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(token));
    }).then(function (ct) { return { v: 1, iter: ITER, salt: b64(salt), iv: b64(iv), data: b64(ct) }; });
  }
  function decryptToken(auth, pw) {
    return deriveKey(pw, u8(auth.salt), auth.iter).then(function (key) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8(auth.iv) }, key, u8(auth.data));
    }).then(function (pt) { return new TextDecoder().decode(pt); });
  }

  var auth = null;
  function show(box) { $('pwBox').hidden = box !== 'pw'; $('setupBox').hidden = box !== 'setup'; $('backToPw').hidden = !auth; }

  function useToken(token, remember) {
    state.token = token; state.local = false;
    return gh('products.json').then(function (f) {
      if (remember) lsSet(TOKEN_KEY, token);
      start(JSON.parse(b64decode(f.content)), f.sha);
    });
  }

  function msg(id, text, cls) { $(id).textContent = text; $(id).className = 'status' + (cls ? ' ' + cls : ''); }

  $('loginBtn').onclick = function () {
    var pw = $('password').value; if (!pw || !auth) return;
    $('loginBtn').disabled = true; msg('loginStatus', 'Проверяю пароль…');
    decryptToken(auth, pw).then(function (token) {
      return useToken(token, $('remember').checked).catch(function (e) {
        throw new Error('Пароль верный, но ключ GitHub не работает (' + e.message + '). Возможно, у ключа истёк срок: нажмите «Сменить пароль или ключ».');
      });
    }, function () { throw new Error('Неверный пароль'); })
    .catch(function (e) { msg('loginStatus', e.message, 'err'); })
    .then(function () { $('loginBtn').disabled = false; });
  };
  $('password').onkeydown = function (e) { if (e.key === 'Enter') $('loginBtn').click(); };
  $('showSetup').onclick = function (e) { e.preventDefault(); show('setup'); };
  $('backToPw').onclick = function (e) { e.preventDefault(); show('pw'); };

  $('setupBtn').onclick = function () {
    var token = $('token').value.trim(), pw = $('newPw').value, pw2 = $('newPw2').value;
    if (!token) return msg('setupStatus', 'Вставьте ключ GitHub', 'err');
    if (pw.length < 8) return msg('setupStatus', 'Пароль должен быть не короче 8 символов', 'err');
    if (pw !== pw2) return msg('setupStatus', 'Пароли не совпадают', 'err');
    $('setupBtn').disabled = true; msg('setupStatus', 'Проверяю ключ…');
    state.token = token;
    var authSha = null;
    gh('products.json').then(function () {
      return gh('admin/auth.json').then(function (f) { authSha = f.sha; }, function () {});
    }, function (e) { throw new Error('Ключ не подходит (' + e.message + ')'); })
    .then(function () { msg('setupStatus', 'Шифрую и сохраняю…'); return encryptToken(token, pw); })
    .then(function (enc) {
      var body = { message: 'Настройка входа в админку', content: b64encode(JSON.stringify(enc, null, 2) + '\n'), branch: G.branch };
      if (authSha) body.sha = authSha;
      return gh('admin/auth.json', { method: 'PUT', body: JSON.stringify(body) }).then(function () { auth = enc; });
    })
    .then(function () { return useToken(token, true); })
    .catch(function (e) { msg('setupStatus', e.message, 'err'); })
    .then(function () { $('setupBtn').disabled = false; });
  };

  $('logout').onclick = function (e) { e.preventDefault(); lsSet(TOKEN_KEY, null); location.reload(); };

  var saved = lsGet(TOKEN_KEY);
  fetch('auth.json?t=' + Date.now()).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (a) {
    auth = a && a.data ? a : null;
    if (saved) {
      useToken(saved, true).catch(function () { lsSet(TOKEN_KEY, null); show(auth ? 'pw' : 'setup'); });
    } else show(auth ? 'pw' : 'setup');
    if (!saved && auth) setTimeout(function () { $('password').focus(); }, 100);
  });

  // ---------- Список ----------
  function imgSrc(p) { return p.image ? (state.newImages[p.image] || ('../' + p.image)) : ''; }

  function renderCats() {
    var cats = ['Все'].concat(state.data.categories || []);
    $('catFilter').innerHTML = cats.map(function (c) {
      return '<button class="chip' + (c === state.cat ? ' active' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>';
    }).join('');
  }

  function render() {
    renderCats();
    var q = state.q.toLowerCase();
    var html = state.data.products.map(function (p, i) {
      if (state.cat !== 'Все' && p.category !== state.cat) return '';
      if (q && (p.name + ' ' + p.category).toLowerCase().indexOf(q) < 0) return '';
      var src = imgSrc(p);
      return '<div class="item' + (p.inStock ? '' : ' out') + '" data-i="' + i + '">' +
        '<div class="pic">' + (src ? '<img src="' + esc(src) + '" alt="" loading="lazy">' : 'нет фото') + '</div>' +
        '<div class="meta"><div class="n">' + esc(p.name || 'Без названия') + '</div>' +
        '<div class="p">' + money(p.price) + '</div><div class="c">' + esc(p.category) + '</div></div>' +
        '<button class="tgl' + (p.inStock ? ' on' : '') + '" data-tgl aria-label="Наличие"><span class="track"></span><small>' + (p.inStock ? 'Есть' : 'Нет') + '</small></button>' +
      '</div>';
    }).join('');
    $('list').innerHTML = html || '<p class="muted center">Ничего не найдено.</p>';
  }

  $('catFilter').onclick = function (e) { var b = e.target.closest('[data-cat]'); if (!b) return; state.cat = b.dataset.cat; render(); };
  $('search').oninput = function (e) { state.q = e.target.value.trim(); render(); };

  $('list').addEventListener('click', function (e) {
    var row = e.target.closest('.item'); if (!row) return;
    var i = Number(row.dataset.i), p = state.data.products[i];
    if (e.target.closest('[data-tgl]')) { p.inStock = !p.inStock; render(); markDirty(); return; }
    openSheet(i, false);
  });

  $('cats').addEventListener('change', function () {
    state.data.categories = $('cats').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    render(); markDirty();
  });

  $('addBtn').onclick = function () {
    var cat = state.cat !== 'Все' ? state.cat : ((state.data.categories || [])[0] || '');
    state.data.products.unshift({ id: 'item-' + Date.now().toString(36), name: '', category: cat, price: 0, description: '', image: '', inStock: true });
    state.q = ''; $('search').value = '';
    render(); markDirty(); openSheet(0, true);
  };

  // ---------- Окно товара ----------
  function cur() { return state.data.products[state.edit]; }

  function fillSheet() {
    var p = cur(), cats = state.data.categories || [];
    $('sheetTitle').textContent = state.fresh ? 'Новый товар' : (p.name || 'Товар');
    $('fName').value = p.name; $('fPrice').value = p.price ? String(p.price) : ''; $('fDesc').value = p.description || '';
    $('fCat').innerHTML = cats.concat(cats.indexOf(p.category) < 0 && p.category ? [p.category] : [])
      .map(function (c) { return '<option' + (c === p.category ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('');
    var src = imgSrc(p); $('photoImg').src = src; $('photoBox').classList.toggle('has', !!src);
    $('fStock').querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', (b.dataset.v === '1') === !!p.inStock); });
    $('upBtn').disabled = state.edit === 0; $('downBtn').disabled = state.edit === state.data.products.length - 1;
  }

  function openSheet(i, fresh) {
    state.edit = i; state.fresh = fresh; fillSheet();
    $('sheet').hidden = false; $('sheetBg').hidden = false; document.body.style.overflow = 'hidden';
    $('sheet').querySelector('.sheet-body').scrollTop = 0;
    if (fresh) setTimeout(function () { $('fName').focus(); }, 250);
  }

  function closeSheet() {
    var p = cur();
    // Пустой новый товар без названия и фото просто убираем
    if (p && state.fresh && !p.name.trim() && !p.image) state.data.products.splice(state.edit, 1);
    state.edit = -1; $('sheet').hidden = true; $('sheetBg').hidden = true; document.body.style.overflow = '';
    render();
  }
  $('sheetClose').onclick = closeSheet; $('sheetDone').onclick = closeSheet; $('sheetBg').onclick = closeSheet;
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && state.edit >= 0) closeSheet(); });

  $('fName').oninput = function (e) { cur().name = e.target.value; markDirty(); };
  $('fPrice').oninput = function (e) { var v = e.target.value.replace(/\D/g, ''); e.target.value = v; cur().price = Number(v) || 0; markDirty(); };
  $('fCat').onchange = function (e) { cur().category = e.target.value; markDirty(); };
  $('fDesc').oninput = function (e) { cur().description = e.target.value; markDirty(); };
  $('fStock').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; cur().inStock = b.dataset.v === '1'; fillSheet(); markDirty(); };

  function move(d) {
    var list = state.data.products, i = state.edit, j = i + d;
    if (j < 0 || j >= list.length) return;
    list.splice(j, 0, list.splice(i, 1)[0]); state.edit = j; fillSheet(); markDirty();
  }
  $('upBtn').onclick = function () { move(-1); };
  $('downBtn').onclick = function () { move(1); };
  $('delBtn').onclick = function () {
    if (!confirm('Удалить «' + (cur().name || 'товар') + '»?')) return;
    state.data.products.splice(state.edit, 1); state.fresh = false; state.edit = -1;
    $('sheet').hidden = true; $('sheetBg').hidden = true; document.body.style.overflow = '';
    render(); markDirty();
  };

  // Фото: уменьшаем до 1000px и сохраняем в webp/jpeg прямо на телефоне
  $('photoBox').onclick = function () { $('pickGallery').click(); };
  $('galBtn').onclick = function () { $('pickGallery').click(); };
  $('camBtn').onclick = function () { $('pickCamera').click(); };
  function onPick(e) {
    var file = e.target.files[0]; e.target.value = ''; if (!file || state.edit < 0) return;
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function () {
      var s = Math.min(1, 1000 / Math.max(img.width, img.height));
      var c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      var webp = c.toDataURL('image/webp', 0.82); var ok = webp.indexOf('data:image/webp') === 0;
      var dataUrl = ok ? webp : c.toDataURL('image/jpeg', 0.85);
      var p = cur();
      var path = 'images/' + slug(p.name || 'item') + '-' + Date.now().toString(36) + (ok ? '.webp' : '.jpg');
      state.newImages[path] = dataUrl; p.image = path;
      URL.revokeObjectURL(url); fillSheet(); markDirty();
    };
    img.onerror = function () { alert('Не удалось открыть фото. Попробуйте другое.'); };
    img.src = url;
  }
  $('pickGallery').onchange = onPick; $('pickCamera').onchange = onPick;


  // ---------- Настройки сайта ----------
  var D = window.SHOP_CONFIG.defaults;
  function sv(k) { var st = state.data.settings || {}; return st[k] != null ? st[k] : D[k]; }
  function setS(k, v) { state.data.settings[k] = v; markDirty(); updatePreview(); }
  var ACCENTS = ['#e31b1b', '#ff6a00', '#f5c02e', '#1f8cff', '#16a34a', '#ffffff'];
  var BGS = ['#0b0b0b', '#000000', '#141414', '#1a1010', '#0f1420'];

  function field(k, label, type, hint) {
    var v = sv(k);
    var input = type === 'area'
      ? '<textarea data-s="' + k + '" rows="2">' + esc(v) + '</textarea>'
      : '<input type="text" data-s="' + k + '"' + (type === 'tel' ? ' inputmode="tel"' : type === 'url' ? ' inputmode="url" autocapitalize="off"' : '') + ' value="' + esc(v) + '">';
    return '<label class="f">' + label + '</label>' + input + (hint ? '<p class="hint">' + hint + '</p>' : '');
  }
  function swatches(k, list) {
    var v = String(sv(k)).toLowerCase();
    return '<div class="swatches">' + list.map(function (c) {
      return '<button class="sw' + (c === v ? ' on' : '') + '" data-sw="' + k + '" data-c="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>';
    }).join('') + '<input type="color" data-color="' + k + '" value="' + esc(v) + '" style="width:44px;height:44px;padding:0;border:2px solid var(--border);background:none"></div>';
  }

  function renderSettings() {
    var bg = sv('heroImage');
    $('tabSettings').innerHTML =
      '<section class="set-group"><h3>Заказы</h3>' +
        field('whatsapp', 'Номер WhatsApp для заказов', 'tel', 'Только цифры с кодом страны, например 77009000498. На этот номер приходят заказы из корзины.') +
        field('orderGreeting', 'Первая строка заказа в WhatsApp', 'text') +
        field('orderNote', 'Подсказка в карточке товара', 'area') +
        field('currency', 'Валюта', 'text') +
      '</section>' +
      '<section class="set-group"><h3>Первый экран и фон</h3>' +
        '<div class="hero-prev" id="heroPrev"><div class="ov" id="prevOv"></div><span class="tg" id="prevTag"></span><span class="t"><span id="prevT1" style="color:var(--primary)"></span> <span id="prevT2"></span></span><span class="tx" id="prevTx"></span></div>' +
        '<div class="photo-btns"><button class="btn" id="bgPick">🖼 Сменить фон</button><button class="btn" id="bgReset">Вернуть фото команды</button></div>' +
        '<label class="f">Затемнение фона: <b id="darkVal">' + sv('heroDarkness') + '%</b></label><input type="range" min="0" max="95" step="1" data-range="heroDarkness" value="' + sv('heroDarkness') + '">' +
        '<label class="check"><input type="checkbox" data-check="heroMotion"' + (sv('heroMotion') ? ' checked' : '') + '> Медленное приближение фона</label>' +
        field('heroTag', 'Плашка над заголовком', 'text', 'Оставьте пустым, чтобы убрать плашку.') +
        '<div class="row2"><div>' + field('heroTitle1', 'Заголовок (красная часть)', 'text') + '</div><div>' + field('heroTitle2', 'Заголовок (белая часть)', 'text') + '</div></div>' +
        field('heroText', 'Текст под заголовком', 'area') +
      '</section>' +
      '<section class="set-group"><h3>Цвета</h3>' +
        '<label class="f">Главный цвет (кнопки, линии)</label>' + swatches('accent', ACCENTS) +
        '<label class="f">Цвет фона страницы</label>' + swatches('pageBg', BGS) +
      '</section>' +
      '<section class="set-group"><h3>Каталог</h3>' +
        field('catalogTitle', 'Заголовок каталога', 'text') +
        '<label class="check"><input type="checkbox" data-check="showOutOfStock"' + (sv('showOutOfStock') !== false ? ' checked' : '') + '> Показывать товары, которых нет в наличии</label>' +
      '</section>' +
      '<section class="set-group"><h3>Ссылки и подвал</h3>' +
        '<div class="row2"><div>' + field('link1Title', 'Кнопка 1: текст', 'text') + '</div><div>' + field('link1Url', 'Кнопка 1: ссылка', 'url') + '</div></div>' +
        '<div class="row2"><div>' + field('link2Title', 'Кнопка 2: текст', 'text') + '</div><div>' + field('link2Url', 'Кнопка 2: ссылка', 'url') + '</div></div>' +
        field('instagram', 'Instagram', 'url', 'Оставьте пустым, чтобы убрать ссылку.') +
        field('footerText', 'Текст в подвале', 'text') +
      '</section>' +
      '<button class="btn block" id="resetSettings">Сбросить все настройки по умолчанию</button>';
    updatePreview();
  }

  function updatePreview() {
    if (!$('heroPrev')) return;
    var img = sv('heroImage'), src = img ? (state.newImages[img] || ('../' + img)) : '';
    $('heroPrev').style.backgroundImage = src ? 'url("' + src + '")' : 'none';
    $('prevOv').style.opacity = (Number(sv('heroDarkness')) || 0) / 100;
    $('prevTag').textContent = sv('heroTag'); $('prevTag').hidden = !sv('heroTag');
    $('prevT1').textContent = sv('heroTitle1'); $('prevT2').textContent = sv('heroTitle2'); $('prevTx').textContent = sv('heroText');
    $('heroPrev').style.backgroundColor = sv('pageBg');
    document.documentElement.style.setProperty('--primary', sv('accent'));
  }

  $('tabSettings').addEventListener('input', function (e) {
    var t = e.target;
    if (t.dataset.s) setS(t.dataset.s, t.dataset.s === 'whatsapp' ? t.value.replace(/[^\d]/g, '') : t.value);
    if (t.dataset.range) { setS(t.dataset.range, Number(t.value)); $('darkVal').textContent = t.value + '%'; }
    if (t.dataset.color) { setS(t.dataset.color, t.value); t.parentNode.querySelectorAll('.sw').forEach(function (b) { b.classList.toggle('on', b.dataset.c === t.value); }); }
  });
  $('tabSettings').addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset.check) setS(t.dataset.check, t.checked);
    if (t.dataset.s === 'whatsapp') t.value = sv('whatsapp');
  });
  $('tabSettings').addEventListener('click', function (e) {
    var sw = e.target.closest('[data-sw]');
    if (sw) { setS(sw.dataset.sw, sw.dataset.c); renderSettings(); return; }
    if (e.target.id === 'bgPick') $('pickBg').click();
    if (e.target.id === 'bgReset') { setS('heroImage', D.heroImage); }
    if (e.target.id === 'resetSettings' && confirm('Вернуть все настройки сайта по умолчанию? Товары не изменятся.')) { state.data.settings = {}; markDirty(); renderSettings(); }
  });
  $('pickBg').onchange = function (e) {
    var file = e.target.files[0]; e.target.value = ''; if (!file) return;
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function () {
      var s = Math.min(1, 1800 / Math.max(img.width, img.height));
      var c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      var webp = c.toDataURL('image/webp', 0.78), ok = webp.indexOf('data:image/webp') === 0;
      var path = 'images/bg-' + Date.now().toString(36) + (ok ? '.webp' : '.jpg');
      state.newImages[path] = ok ? webp : c.toDataURL('image/jpeg', 0.82);
      URL.revokeObjectURL(url); setS('heroImage', path);
    };
    img.onerror = function () { alert('Не удалось открыть фото. Попробуйте другое.'); };
    img.src = url;
  };

  $('tabs').onclick = function (e) {
    var b = e.target.closest('[data-tab]'); if (!b) return;
    document.querySelectorAll('.tab').forEach(function (x) { x.classList.toggle('active', x === b); });
    $('tabProducts').hidden = b.dataset.tab !== 'products'; $('tabSettings').hidden = b.dataset.tab !== 'settings';
    window.scrollTo(0, 0);
  };

  // ---------- Сохранение ----------
  function json() { return JSON.stringify(state.data, null, 2) + '\n'; }

  $('downloadBtn').onclick = function () {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json()], { type: 'application/json' }));
    a.download = 'products.json'; a.click();
  };

  $('saveBtn').onclick = function () {
    var bad = state.data.products.filter(function (p) { return !p.name.trim() || !p.image; });
    if (bad.length) { setStatus('У каждого товара нужны название и фото', 'err'); return; }
    $('saveBtn').disabled = true;
    var used = {}; state.data.products.forEach(function (p) { used[p.image] = true; });
    if (state.data.settings && state.data.settings.heroImage) used[state.data.settings.heroImage] = true;
    var uploads = Object.keys(state.newImages).filter(function (k) { return used[k]; });
    var chain = Promise.resolve(), n = 0;
    uploads.forEach(function (path) {
      chain = chain.then(function () {
        setStatus('Загружаю фото ' + (++n) + ' из ' + uploads.length + '…');
        return gh(path, { method: 'PUT', body: JSON.stringify({ message: 'Фото товара', content: state.newImages[path].split(',')[1], branch: G.branch }) });
      });
    });
    chain.then(function () {
      setStatus('Сохраняю…');
      if (state.data.settings && !Object.keys(state.data.settings).length) delete state.data.settings;
      return gh('products.json', { method: 'PUT', body: JSON.stringify({ message: 'Обновление каталога', content: b64encode(json()), sha: state.sha, branch: G.branch }) });
    }).then(function (r) {
      state.sha = r.content.sha; state.dirty = false; state.data.settings = state.data.settings || {}; $('savebar').classList.remove('dirty');
      uploads.forEach(function (k) { delete state.newImages[k]; });
      setStatus('Сохранено ✓ На сайте через 1–2 мин', 'ok');
    }).catch(function (e) {
      setStatus('Ошибка: ' + e.message + (String(e.message).indexOf('409') === 0 ? ' (каталог изменили с другого устройства, обновите страницу)' : ''), 'err');
    }).then(function () { $('saveBtn').disabled = false; });
  };

  window.addEventListener('beforeunload', function (e) { if (state.dirty && !state.local) { e.preventDefault(); e.returnValue = ''; } });
})();
