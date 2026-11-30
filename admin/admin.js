(function () {
  var G = window.SHOP_CONFIG.github;
  var API = 'https://api.github.com/repos/' + G.owner + '/' + G.repo + '/contents/';
  var TOKEN_KEY = 'gurgshop_token';
  var state = { token: null, sha: null, data: null, newImages: {}, dirty: false, local: false };
  var $ = function (id) { return document.getElementById(id); };

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function b64encode(str) { return btoa(unescape(encodeURIComponent(str))); }
  function b64decode(b64) { return decodeURIComponent(escape(atob(b64.replace(/\n/g, '')))); }
  function slug(s) {
    var map = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'c',ч:'ch',ш:'sh',щ:'sch',ы:'y',э:'e',ю:'yu',я:'ya' };
    return String(s).toLowerCase().split('').map(function (c) { return map[c] != null ? map[c] : c; }).join('')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'item';
  }

  function setStatus(text, cls) { var s = $('status'); s.textContent = text; s.className = 'status' + (cls ? ' ' + cls : ''); }
  function markDirty() { state.dirty = true; setStatus('Есть несохранённые изменения'); }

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
    $('saveBtn').hidden = state.local;
    $('cats').value = (data.categories || []).join(', ');
    render();
    setStatus(state.local ? 'Режим проверки: изменения можно только скачать файлом' : 'Загружено с GitHub', state.local ? '' : 'ok');
  }

  function login(token) {
    state.token = token; state.local = false;
    $('loginStatus').textContent = 'Проверяю…'; $('loginStatus').className = 'status';
    gh('products.json').then(function (f) {
      lsSet(TOKEN_KEY, token);
      start(JSON.parse(b64decode(f.content)), f.sha);
    }).catch(function (e) {
      lsSet(TOKEN_KEY, null);
      $('loginStatus').textContent = 'Не получилось войти (' + e.message + '). Проверьте ключ.';
      $('loginStatus').className = 'status err';
    });
  }

  $('loginBtn').onclick = function () { var t = $('token').value.trim(); if (t) login(t); };
  $('token').onkeydown = function (e) { if (e.key === 'Enter') $('loginBtn').click(); };
  $('localBtn').onclick = function () {
    state.local = true;
    fetch('../products.json?t=' + Date.now()).then(function (r) { return r.json(); }).then(function (d) { start(d, null); });
  };
  $('logout').onclick = function (e) { e.preventDefault(); lsSet(TOKEN_KEY, null); location.reload(); };
  var saved = lsGet(TOKEN_KEY); if (saved) login(saved);

  // ---------- Список ----------
  function imgSrc(p) { return state.newImages[p.image] || ('../' + p.image); }

  function render() {
    var cats = state.data.categories || [];
    $('list').innerHTML = state.data.products.map(function (p, i) {
      var opts = cats.concat(cats.indexOf(p.category) < 0 && p.category ? [p.category] : [])
        .map(function (c) { return '<option' + (c === p.category ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('');
      return '<div class="row" data-i="' + i + '">' +
        '<div class="thumb" data-act="photo">' + (p.image ? '<img src="' + esc(imgSrc(p)) + '" alt="">' : '') + '<span>Сменить фото</span></div>' +
        '<div><div class="fields">' +
          '<div class="name"><label class="f">Название</label><input type="text" data-k="name" value="' + esc(p.name) + '"></div>' +
          '<div><label class="f">Цена, ₸</label><input type="number" min="0" step="100" data-k="price" value="' + esc(p.price) + '"></div>' +
          '<div><label class="f">Категория</label><select data-k="category">' + opts + '</select></div>' +
          '<div class="full"><label class="f">Описание</label><textarea data-k="description">' + esc(p.description) + '</textarea></div>' +
        '</div><div class="actions">' +
          '<label class="switch' + (p.inStock ? ' on' : '') + '"><input type="checkbox" data-k="inStock"' + (p.inStock ? ' checked' : '') + '>' + (p.inStock ? '✓ В наличии' : '✗ Нет в наличии') + '</label>' +
          '<button class="btn small" data-act="up" title="Выше">↑</button>' +
          '<button class="btn small" data-act="down" title="Ниже">↓</button>' +
          '<button class="btn small" data-act="del">Удалить</button>' +
        '</div></div></div>';
    }).join('') || '<p class="muted">Товаров пока нет.</p>';
  }

  $('list').addEventListener('input', function (e) {
    var k = e.target.dataset.k; if (!k) return;
    var p = state.data.products[e.target.closest('.row').dataset.i];
    if (k === 'inStock') { p.inStock = e.target.checked; render(); }
    else if (k === 'price') p.price = Number(e.target.value) || 0;
    else p[k] = e.target.value;
    markDirty();
  });

  var photoTarget = null;
  $('list').addEventListener('click', function (e) {
    var act = e.target.closest('[data-act]'); if (!act) return;
    var i = Number(e.target.closest('.row').dataset.i), list = state.data.products;
    var a = act.dataset.act;
    if (a === 'photo') { photoTarget = i; $('filePick').click(); return; }
    if (a === 'del') { if (!confirm('Удалить «' + list[i].name + '»?')) return; list.splice(i, 1); }
    if (a === 'up' && i > 0) list.splice(i - 1, 0, list.splice(i, 1)[0]);
    if (a === 'down' && i < list.length - 1) list.splice(i + 1, 0, list.splice(i, 1)[0]);
    render(); markDirty();
  });

  $('cats').addEventListener('change', function () {
    state.data.categories = $('cats').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    render(); markDirty();
  });

  $('addBtn').onclick = function () {
    var cat = (state.data.categories || [])[0] || '';
    state.data.products.unshift({ id: 'item-' + Date.now().toString(36), name: 'Новый товар', category: cat, price: 0, description: '', image: '', inStock: true });
    render(); markDirty();
    var first = document.querySelector('.row input[data-k=name]'); if (first) { first.focus(); first.select(); }
  };

  // Фото: уменьшаем до 1000px и сохраняем в webp/jpeg прямо в браузере
  $('filePick').onchange = function (e) {
    var file = e.target.files[0]; e.target.value = ''; if (!file || photoTarget == null) return;
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function () {
      var s = Math.min(1, 1000 / Math.max(img.width, img.height));
      var c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      var webp = c.toDataURL('image/webp', 0.82); var ok = webp.indexOf('data:image/webp') === 0;
      var dataUrl = ok ? webp : c.toDataURL('image/jpeg', 0.85);
      var p = state.data.products[photoTarget];
      var path = 'images/' + slug(p.name) + '-' + Date.now().toString(36) + (ok ? '.webp' : '.jpg');
      state.newImages[path] = dataUrl; p.image = path;
      URL.revokeObjectURL(url); render(); markDirty();
    };
    img.src = url;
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
    if (bad.length) { setStatus('У каждого товара должны быть название и фото', 'err'); return; }
    $('saveBtn').disabled = true;
    var used = {}; state.data.products.forEach(function (p) { used[p.image] = true; });
    var uploads = Object.keys(state.newImages).filter(function (k) { return used[k]; });
    var chain = Promise.resolve(), n = 0;
    uploads.forEach(function (path) {
      chain = chain.then(function () {
        setStatus('Загружаю фото ' + (++n) + ' из ' + uploads.length + '…');
        return gh(path, { method: 'PUT', body: JSON.stringify({ message: 'Фото товара', content: state.newImages[path].split(',')[1], branch: G.branch }) });
      });
    });
    chain.then(function () {
      setStatus('Сохраняю каталог…');
      return gh('products.json', { method: 'PUT', body: JSON.stringify({ message: 'Обновление каталога', content: b64encode(json()), sha: state.sha, branch: G.branch }) });
    }).then(function (r) {
      state.sha = r.content.sha; state.dirty = false;
      uploads.forEach(function (k) { delete state.newImages[k]; });
      setStatus('Сохранено ✓ Сайт обновится через 1–2 минуты', 'ok');
    }).catch(function (e) {
      setStatus('Ошибка сохранения: ' + e.message + (String(e.message).indexOf('409') === 0 ? ' (каталог изменили в другом окне, обновите страницу)' : ''), 'err');
    }).then(function () { $('saveBtn').disabled = false; });
  };

  window.addEventListener('beforeunload', function (e) { if (state.dirty) { e.preventDefault(); e.returnValue = ''; } });
})();
