/* ============================================================
   equipment.js — пошаговый конфигуратор опросного листа
   ============================================================ */
(function () {
  'use strict';
  if (!window.REM) return;
  var $ = REM.$, $$ = REM.$$;

  var host = document.getElementById('cfg-steps');
  if (!host) return;

  var data = {};            /* выбранные значения по ключам */
  var steps = $$('.cfg-step', host);

  function summarize() {
    /* подписи в шапках шагов */
    var sums = {
      type: data.type || 'не выбран',
      task: data.task || 'не выбран',
      geo: (data.d || data.l || data.mass)
        ? [data.d ? 'Ø' + data.d : '', data.l ? 'L' + data.l : '', data.mass ? data.mass + ' кг' : '']
            .filter(Boolean).join(' · ')
        : 'не задано',
      mat: data.mat || 'не выбран',
      prod: data.prod || 'не выбран'
    };
    Object.keys(sums).forEach(function (k) {
      var el = host.querySelector('[data-sum="' + k + '"]');
      if (el) el.textContent = sums[k];
    });

    /* правая сводка */
    var list = document.getElementById('cfg-summary-list');
    if (list) {
      $$('[data-s]', list).forEach(function (dd) {
        dd.textContent = sums[dd.getAttribute('data-s')] || '—';
      });
    }

    /* прогресс: 5 шагов */
    var filled = 0;
    if (data.type) filled++;
    if (data.task || data.taskNote) filled++;
    if (data.d || data.l || data.mass) filled++;
    if (data.mat) filled++;
    if (data.prod) filled++;
    var prog = document.getElementById('cfg-progress');
    if (prog) prog.style.width = (filled / 5 * 100) + '%';

    /* завершённые шаги */
    var doneMap = {
      1: !!data.type,
      2: !!data.task,
      3: !!(data.d || data.l || data.mass),
      4: !!data.mat,
      5: !!data.prod
    };
    steps.forEach(function (s) {
      var n = parseInt(s.getAttribute('data-step'), 10);
      s.classList.toggle('is-done', !!doneMap[n]);
    });
  }

  /* открыть/закрыть шаг */
  steps.forEach(function (step) {
    var btn = step.querySelector('.cfg-step__btn');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var open = step.classList.contains('is-open');
      steps.forEach(function (s) { s.classList.remove('is-open'); });
      $$('.cfg-step__btn', host).forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });

      if (!open) {
        step.classList.add('is-open');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  });

  /* одиночный выбор в группах-кнопках */
  $$('.cfg-options', host).forEach(function (grp) {
    var key = grp.getAttribute('data-key');
    grp.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-val]');
      if (!b) return;
      var val = b.getAttribute('data-val');
      var was = data[key] === val;
      $$('button', grp).forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });

      if (was) {
        /* повторный клик снимает выбор */
        delete data[key];
      } else {
        data[key] = val;
        b.setAttribute('aria-pressed', 'true');
        /* автопереход к следующему шагу */
        var cur = grp.closest('.cfg-step');
        var next = cur && cur.nextElementSibling;
        if (next && next.classList.contains('cfg-step') && key !== 'req') {
          cur.classList.remove('is-open');
          cur.querySelector('.cfg-step__btn').setAttribute('aria-expanded', 'false');
          next.classList.add('is-open');
          var nb = next.querySelector('.cfg-step__btn');
          if (nb) nb.setAttribute('aria-expanded', 'true');
        }
      }
      summarize();
    });
  });

  /* числовые поля и комментарий */
  $$('[data-k]', host).forEach(function (inp) {
    inp.addEventListener('input', function () {
      var k = inp.getAttribute('data-k');
      var v = String(inp.value || '').trim();
      if (k === 'task') {
        data.taskNote = v;
      } else if (k === 'd' || k === 'l' || k === 'mass') {
        var n = parseFloat(v.replace(',', '.'));
        if (isFinite(n) && n > 0) data[k] = n; else delete data[k];
      }
      summarize();
    });
  });

  function plainSummary() {
    var parts = [];
    if (data.type) parts.push('процесс: ' + data.type);
    if (data.task) parts.push('задача: ' + data.task);
    if (data.req) parts.push('требование: ' + data.req);
    if (data.d) parts.push('Ø ' + data.d + ' мм');
    if (data.l) parts.push('L ' + data.l + ' мм');
    if (data.mass) parts.push(data.mass + ' кг');
    if (data.mat) parts.push('материал: ' + data.mat);
    if (data.prod) parts.push('режим: ' + data.prod);
    return parts.join(' · ');
  }

  var addBtn = document.getElementById('cfg-add');
  if (addBtn) {
    addBtn.addEventListener('click', function () {
      if (!data.type && !data.task) {
        REM.toast('Выберите хотя бы тип процесса');
        return;
      }
      REM.tzAdd({
        name: 'Опросный лист: ' + (data.type || 'оборудование'),
        group: 'Оборудование',
        spec: plainSummary(),
        note: data.taskNote || ''
      });
      summarize();
    });
  }

  var printBtn = document.getElementById('cfg-print');
  if (printBtn) {
    printBtn.addEventListener('click', function () {
      REM.printSheet({
        title: 'Опросный лист оборудования',
        task: plainSummary() + (data.taskNote ? '\n' + data.taskNote : '')
      });
    });
  }

  summarize();
})();
