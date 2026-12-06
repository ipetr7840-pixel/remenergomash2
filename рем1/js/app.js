/* ============================================================
   app.js — общая логика сайта ООО «Ремэнергомаш»
   ТЗ (localStorage), drawer, тосты, копирование, модалки, печать
   ============================================================ */
(function () {
  'use strict';

  var COMPANY = {
    name: 'ООО «Ремэнергомаш»',
    inn: '2224164175',
    ogrn: '1132224007574',
    okved: '28.29',
    phone: '+7 (3852) 52-90-20',
    phoneRaw: '+73852529020',
    office: 'г. Барнаул, ул. П. С. Кулагина, зд. 28, офис 555',
    plant: 'г. Барнаул, ул. П. С. Кулагина, 28/7А'
  };

  var TZ_KEY = 'rem_tz_v1';
  var TZ_META_KEY = 'rem_tz_meta_v1';

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fmt(n, dec) {
    if (n == null || !isFinite(n)) return '—';
    return Number(n).toLocaleString('ru-RU', {
      minimumFractionDigits: dec || 0,
      maximumFractionDigits: dec == null ? 2 : dec
    });
  }

  var toastHost = null;
  function toast(msg, opts) {
    if (!toastHost) {
      toastHost = document.createElement('div');
      toastHost.className = 'toast-host';
      toastHost.setAttribute('role', 'status');
      toastHost.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastHost);
    }
    var el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = '<span aria-hidden="true" style="color:#e2622c">&#9679;</span><span>' + esc(msg) + '</span>';
    toastHost.appendChild(el);
    var ttl = (opts && opts.ttl) || 3200;
    setTimeout(function () {
      el.classList.add('toast--out');
      setTimeout(function () { el.remove(); }, 320);
    }, ttl);
  }

  function readTZ() {
    try {
      var raw = localStorage.getItem(TZ_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function writeTZ(items) {
    try { localStorage.setItem(TZ_KEY, JSON.stringify(items)); } catch (e) {}
    syncTZ();
  }
  function readMeta() {
    try {
      var raw = localStorage.getItem(TZ_META_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }
  function writeMeta(obj) {
    try { localStorage.setItem(TZ_META_KEY, JSON.stringify(obj)); } catch (e) {}
  }

  function tzAdd(item) {
    var items = readTZ();
    var key = item.group + '|' + item.name;
    var exists = items.some(function (x) { return x.group + '|' + x.name === key; });
    if (exists) { toast('Позиция уже в ТЗ: ' + item.name); return false; }
    item.id = 'tz_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    items.push(item);
    writeTZ(items);
    toast('В ТЗ добавлено: ' + item.name);
    return true;
  }
  function tzRemove(id) {
    var items = readTZ().filter(function (x) { return x.id !== id; });
    writeTZ(items);
  }
  function tzClear() { writeTZ([]); }

  function syncTZ() {
    var n = readTZ().length;
    $$('[data-tz-count]').forEach(function (el) {
      el.textContent = String(n);
      el.setAttribute('data-empty', n === 0 ? 'true' : 'false');
    });
    $$('[data-tz-open]').forEach(function (el) {
      el.setAttribute('aria-label', 'Сборщик ТЗ, позиций: ' + n);
    });
    renderTZDrawer();
  }

  /* ---------------- ТЗ: drawer ---------------- */
  function renderTZDrawer() {
    var list = $('#tz-list');
    if (!list) return;
    var items = readTZ();
    if (!items.length) {
      list.innerHTML = '<div class="tz-empty"><b>ТЗ пока пусто</b>Добавляйте операции, оборудование и решения ' +
        'из разделов сайта — здесь соберётся единая спецификация.</div>';
    } else {
      list.innerHTML = items.map(function (it, i) {
        var meta = [];
        if (it.spec) meta.push(esc(it.spec));
        if (it.note) meta.push(esc(it.note));
        return '<div class="tz-item">' +
          '<span class="tz-item__idx">' + (i + 1) + '</span>' +
          '<div><div class="tz-item__name">' + esc(it.name) + '</div>' +
          '<div class="tz-item__meta">' + esc(it.group || '') + (meta.length ? ' · ' + meta.join(' · ') : '') + '</div></div>' +
          '<button class="tz-item__del" data-tz-del="' + esc(it.id) + '" aria-label="Удалить позицию">Убрать</button>' +
          '</div>';
      }).join('');
    }
    var btn = $('#tz-print-btn');
    if (btn) btn.disabled = items.length === 0;
    var clr = $('#tz-clear-btn');
    if (clr) clr.disabled = items.length === 0;
  }

  /* ---------------- печатный бланк ---------------- */
  function buildPrintSheet(extra) {
    var items = readTZ();
    var meta = readMeta();
    var sheet = $('#print-sheet');
    if (!sheet) return;

    var today = new Date();
    var dateStr = today.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
    var docNo = 'ТЗ-' + today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' +
      String(Math.floor(Math.random() * 900) + 100);

    var opt = extra || {};
    var rows = items.map(function (it, i) {
      return '<tr><td class="idx">' + (i + 1) + '</td>' +
        '<td>' + esc(it.name) + '</td>' +
        '<td>' + esc(it.group || '—') + '</td>' +
        '<td class="note">' + esc([it.spec, it.note].filter(Boolean).join(' · ') || '—') + '</td></tr>';
    }).join('');

    if (!rows) {
      rows = '<tr><td class="idx">—</td><td colspan="3">Позиции не выбраны. Бланк сформирован как форма для заполнения.</td></tr>';
    }

    sheet.innerHTML =
      '<div class="ps-head">' +
        '<div class="ps-brand">РЕМЭНЕРГОМАШ<small>Машиностроительное предприятие · Барнаул</small></div>' +
        '<div class="ps-doc"><b>' + esc(opt.title || 'Бланк-спецификация') + '</b>' +
        '<span>№ ' + esc(docNo) + ' от ' + dateStr + '</span></div>' +
      '</div>' +
      '<div class="ps-meta">' +
        '<div><span>Заказчик</span>' + esc(meta.company || opt.company || '—') + '</div>' +
        '<div><span>Контактное лицо</span>' + esc(meta.person || opt.person || '—') + '</div>' +
        '<div><span>Телефон / e-mail</span>' + esc([meta.phone, meta.email].filter(Boolean).join(' · ') || '—') + '</div>' +
        '<div><span>Позиций в ТЗ</span>' + items.length + '</div>' +
      '</div>' +
      '<table class="ps-table"><caption>Перечень позиций</caption>' +
        '<thead><tr><th>№</th><th>Наименование</th><th>Раздел</th><th>Параметры / примечание</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table>' +
      (opt.task ? '<div class="ps-block"><h4>Задача / комментарий</h4><p>' + esc(opt.task) + '</p></div>' : '') +
      (opt.files ? '<div class="ps-block"><h4>Приложенные файлы</h4><p>' + esc(opt.files) + '</p></div>' : '') +
      '<div class="ps-sign">' +
        '<div><span>Заказчик, подпись</span><i></i></div>' +
        '<div><span>Принял, ООО «Ремэнергомаш»</span><i></i></div>' +
      '</div>' +
      '<div class="ps-foot">' +
        'Документ сформирован автоматически на сайте как черновик для согласования. ' +
        'Не является офертой, коммерческим предложением или подтверждением сроков. ' +
        'Перечень и параметры подлежат уточнению ПТО после получения конструкторской документации.' +
        '<div class="ps-req">' + esc(COMPANY.name) + ' · ИНН ' + COMPANY.inn + ' · ОГРН ' + COMPANY.ogrn +
        ' · ОКВЭД ' + COMPANY.okved + ' · ' + esc(COMPANY.phone) + '<br>' +
        'Офис и ПТО: ' + esc(COMPANY.office) + ' · Производственная площадка: ' + esc(COMPANY.plant) + '</div>' +
      '</div>';
  }

  function printSheet(extra) {
    buildPrintSheet(extra);
    window.print();
  }

  /* ---------------- копирование ---------------- */
  function copyText(text, label) {
    function done() { toast('Скопировано: ' + (label || text)); }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done).catch(fallback);
    } else { fallback(); }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); }
      catch (e) { toast('Не удалось скопировать — скопируйте вручную'); }
      ta.remove();
    }
  }

  /* ---------------- drawer / modal ---------------- */
  var lastFocus = null;

  function openDrawer() {
    var d = $('#tz-drawer'), s = $('#tz-scrim');
    if (!d) return;
    lastFocus = document.activeElement;
    d.setAttribute('data-open', 'true');
    if (s) s.setAttribute('data-open', 'true');
    document.body.style.overflow = 'hidden';
    renderTZDrawer();
    var close = $('.close-x', d);
    if (close) close.focus({ preventScroll: true });
  }
  function closeDrawer() {
    var d = $('#tz-drawer'), s = $('#tz-scrim');
    if (!d) return;
    d.setAttribute('data-open', 'false');
    if (s) s.setAttribute('data-open', 'false');
    if (!document.querySelector('.modal[data-open="true"]')) document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  function openModal(id) {
    var m = typeof id === 'string' ? document.getElementById(id) : id;
    if (!m) return;
    lastFocus = document.activeElement;
    ensureModalScrim();
    m.setAttribute('data-open', 'true');
    document.body.style.overflow = 'hidden';
    var f = m.querySelector('input,select,textarea,button');
    if (f) setTimeout(function () { f.focus({ preventScroll: true }); }, 60);
  }

  function ensureModalScrim() {
    var s = document.getElementById('modal-scrim');
    if (!s) {
      s = document.createElement('div');
      s.className = 'modal-scrim';
      s.id = 'modal-scrim';
      s.setAttribute('data-open', 'false');
      document.body.appendChild(s);
      s.addEventListener('click', function () {
        var modals = $$('.modal[data-open="true"]');
        if (modals.length) closeModal(modals[modals.length - 1]);
      });
    }
    s.setAttribute('data-open', 'true');
  }

  function syncModalScrim() {
    var s = document.getElementById('modal-scrim');
    if (!s) return;
    s.setAttribute('data-open', document.querySelector('.modal[data-open="true"]') ? 'true' : 'false');
  }

  function closeModal(m) {
    if (!m) return;
    m.setAttribute('data-open', 'false');
    if (!document.querySelector('.drawer[data-open="true"]')) document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    syncModalScrim();
  }

  /* ---------------- шапка / навигация ---------------- */
  function initHeader() {
    var head = $('.site-head');
    var burger = $('.burger');
    var mobile = $('.mobile-nav');

    if (head) {
      if (head.getAttribute('data-ink') === 'true') {
        head.classList.add('is-ink');
      } else {
        var onScroll = function () {
          head.classList.toggle('is-ink', window.scrollY > 24 && document.body.classList.contains('home'));
        };
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
      }
    }

    if (burger && mobile) {
      burger.addEventListener('click', function () {
        var open = burger.getAttribute('aria-expanded') === 'true';
        burger.setAttribute('aria-expanded', String(!open));
        mobile.setAttribute('data-open', String(!open));
        document.body.style.overflow = !open ? 'hidden' : '';
      });
      $$('a', mobile).forEach(function (a) {
        a.addEventListener('click', function () {
          burger.setAttribute('aria-expanded', 'false');
          mobile.setAttribute('data-open', 'false');
          document.body.style.overflow = '';
        });
      });
    }
  }

  /* ---------------- reveal ---------------- */
  function initReveal() {
    if (!window.IntersectionObserver || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Keep content visible by default, including deep links, print and no JS.
    const observer = new IntersectionObserver(entries => {
      for (const {target, isIntersecting, boundingClientRect} of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        if (boundingClientRect.top >= 0 && !target.matches(':focus-within')) target.classList.add('text-arrived');
      }
    }, {rootMargin: '0px 0px 12px'});
    $$('main h2, main h3, .sec-head p, .services-grid p, .plant-copy, .enquire p, .eq__desc, .op__desc, .cta-band p').forEach(el => {
      if (!el.closest('.film, .phero, .panel, form, dialog')) observer.observe(el);
    });
  }

  /* ---------------- глобальные обработчики ---------------- */
  function initGlobal() {
    document.addEventListener('click', function (e) {
      var openTZ = e.target.closest('[data-tz-open]');
      if (openTZ) { e.preventDefault(); openDrawer(); return; }

      var del = e.target.closest('[data-tz-del]');
      if (del) { tzRemove(del.getAttribute('data-tz-del')); return; }

      var addBtn = e.target.closest('[data-add-tz]');
      if (addBtn) {
        e.preventDefault();
        var ok = tzAdd({
          name: addBtn.getAttribute('data-name') || addBtn.textContent.trim(),
          group: addBtn.getAttribute('data-group') || 'Прочее',
          spec: addBtn.getAttribute('data-spec') || '',
          note: addBtn.getAttribute('data-note') || ''
        });
        if (ok) {
          addBtn.classList.add('is-added');
          addBtn.setAttribute('disabled', 'disabled');
          addBtn.textContent = addBtn.getAttribute('data-label-added') || 'В ТЗ';
        }
        return;
      }

      var copyBtn = e.target.closest('[data-copy]');
      if (copyBtn) {
        e.preventDefault();
        copyText(copyBtn.getAttribute('data-copy'), copyBtn.getAttribute('data-copy-label'));
        return;
      }

      var modalOpen = e.target.closest('[data-modal-open]');
      if (modalOpen) { e.preventDefault(); openModal(modalOpen.getAttribute('data-modal-open')); return; }

      var modalClose = e.target.closest('[data-modal-close]');
      if (modalClose) {
        e.preventDefault();
        closeModal(modalClose.closest('.modal'));
        return;
      }

      var printBtn = e.target.closest('[data-print]');
      if (printBtn) { e.preventDefault(); printSheet(); return; }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var modals = $$('.modal[data-open="true"]');
      if (modals.length) { closeModal(modals[modals.length - 1]); return; }
      if ($('#tz-drawer[data-open="true"]')) closeDrawer();
    });

    var scrim = $('#tz-scrim');
    if (scrim) scrim.addEventListener('click', closeDrawer);
    $$('[data-drawer-close]').forEach(function (b) { b.addEventListener('click', closeDrawer); });

    var clr = $('#tz-clear-btn');
    if (clr) clr.addEventListener('click', function () {
      if (!readTZ().length) return;
      if (window.confirm('Очистить сборщик ТЗ полностью?')) {
        tzClear();
        toast('Сборщик ТЗ очищен');
      }
    });

    var printAll = $('#tz-print-btn');
    if (printAll) printAll.addEventListener('click', function () {
      if (!readTZ().length) { toast('Сначала добавьте позиции в ТЗ'); return; }
      printSheet({ title: 'Техническое задание' });
    });

    /* отправка форм — локальная, без сервера */
    $$('form[data-local-form]').forEach(function (form) {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var required = $$('[required]', form);
        var bad = null;
        required.forEach(function (f) {
          var wrap = f.closest('.field');
          var ok = f.type === 'checkbox' ? f.checked : String(f.value || '').trim().length > 0;
          if (wrap && wrap.classList.contains('field')) wrap.classList.toggle('field--err', !ok);
          if (!ok && !bad) bad = f;
        });
        if (bad) { bad.focus(); toast('Заполните обязательные поля'); return; }
        var data = {};
        new FormData(form).forEach(function (v, k) {
          if (typeof v === 'string') data[k] = v;
        });
        writeMeta({
          company: data.company || '', person: data.person || '',
          phone: data.phone || '', email: data.email || ''
        });
        var cb = form.getAttribute('data-local-form');
        toast('Заявка сохранена локально — передайте её через бланк или ПТО');
        var status = form.querySelector('#' + (cb === 'contacts' ? 'contact-form-status' : 'drawing-status'));
        if (status) {
          status.hidden = false;
          status.textContent = 'Черновик заявки сохранён в этом браузере. Данные не отправлены на сервер: ' +
            'сформируйте бланк или свяжитесь с ПТО по телефону +7 (3852) 52-90-20.';
        }
        if (cb === 'contacts') {
          form.setAttribute('data-sent', 'true');
          var st = $('#contact-form-status');
          if (st) {
            st.textContent = 'Черновик заявки сохранён в браузере. Сформируйте бланк-спецификацию или свяжитесь с ПТО по телефону.';
            st.hidden = false;
          }
          buildPrintSheet({
            title: 'Заявка в ПТО',
            task: data.task || '',
            files: data.filesNote || ''
          });
        }
        if (cb === 'equipment') {
          buildPrintSheet({ title: 'Опросный лист оборудования', task: data.task || '' });
        }
        if (cb === 'quality') {
          buildPrintSheet({ title: 'Акт проверки КД', task: data.task || '' });
        }
      });
    });

    /* сброс ошибок при вводе */
    document.addEventListener('input', function (e) {
      var w = e.target.closest('.field--err');
      if (w && String(e.target.value || '').trim()) w.classList.remove('field--err');
    });
  }

  /* ---------------- экспорт ---------------- */
  window.REM = {
    COMPANY: COMPANY,
    $: $,
    $$: $$,
    esc: esc,
    fmt: fmt,
    toast: toast,
    tzAdd: tzAdd,
    tzRemove: tzRemove,
    tzClear: tzClear,
    readTZ: readTZ,
    readMeta: readMeta,
    writeMeta: writeMeta,
    openDrawer: openDrawer,
    closeDrawer: closeDrawer,
    openModal: openModal,
    closeModal: closeModal,
    copyText: copyText,
    printSheet: printSheet,
    buildPrintSheet: buildPrintSheet,
    syncTZ: syncTZ
  };

  document.addEventListener('DOMContentLoaded', function () {
    initHeader();
    initGlobal();
    initReveal();
    syncTZ();
  });

})();
