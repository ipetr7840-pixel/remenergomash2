/* ============================================================
   machining.js — калькулятор массы заготовки + справочник ГОСТ
   ============================================================ */
(function () {
  'use strict';
  if (!window.REM) return;
  var $ = REM.$, $$ = REM.$$, fmt = REM.fmt;

  /* ---------------- калькулятор ---------------- */
  var calc = document.getElementById('calc-mass');
  if (calc) {
    var el = {
      d: $('#calc-d'), d2: $('#calc-d2'), a: $('#calc-a'),
      w: $('#calc-w'), h: $('#calc-h'), l: $('#calc-l'),
      qty: $('#calc-qty'), mat: $('#calc-material'),
      vol: $('#calc-vol'), mass: $('#calc-mass'),
      total: $('#calc-total'), rho: $('#calc-rho')
    };
    var fieldBox = {
      d: $('#f-d'), d2: $('#f-d2'), a: $('#f-a'), w: $('#f-w'), h: $('#f-h')
    };
    var shape = 'round';

    function num(inp, def) {
      if (!inp) return def;
      var v = parseFloat(String(inp.value || '').replace(',', '.'));
      return isFinite(v) && v > 0 ? v : def;
    }

    function showFields() {
      Object.keys(fieldBox).forEach(function (k) { if (fieldBox[k]) fieldBox[k].hidden = true; });
      var map = {
        round: ['d'],
        pipe: ['d', 'd2'],
        hex: ['a'],
        plate: ['w', 'h']
      };
      (map[shape] || ['d']).forEach(function (k) { if (fieldBox[k]) fieldBox[k].hidden = false; });
    }

    function compute() {
      var rho = parseFloat(el.mat.value) || 7.85;      /* г/см³ */
      var L = num(el.l, 0);                            /* мм */
      var volMm3 = 0;

      if (shape === 'round' || shape === 'pipe') {
        var D = num(el.d, 0);
        var dIn = shape === 'pipe' ? num(el.d2, 0) : 0;
        if (D > 0) {
          var rOut = D / 2;
          var area = Math.PI * rOut * rOut;
          if (shape === 'pipe' && dIn > 0 && dIn < D) {
            var rIn = dIn / 2;
            area -= Math.PI * rIn * rIn;
          }
          volMm3 = area * L;
        }
      } else if (shape === 'hex') {
        var S = num(el.a, 0);
        var side = S / Math.sqrt(3);
        volMm3 = (3 * Math.sqrt(3) / 2) * side * side * L;
      } else if (shape === 'plate') {
        volMm3 = num(el.w, 0) * num(el.h, 0) * L;
      }

      var volCm3 = volMm3 / 1000;
      var massOne = volCm3 * rho / 1000;
      var qty = Math.max(1, Math.round(num(el.qty, 1)));

      el.vol.textContent = volCm3 > 0 ? fmt(volCm3, 2) + ' см³' : '—';
      el.mass.textContent = massOne > 0 ? fmt(massOne, 3) + ' кг' : '—';
      el.total.textContent = massOne > 0 ? fmt(massOne * qty, 3) + ' кг' : '—';

      var opt = el.mat.options[el.mat.selectedIndex];
      var grade = opt ? opt.getAttribute('data-grade') : '';
      el.rho.textContent = fmt(rho, 2) + ' г/см³' + (grade ? ' · ' + grade : '');
    }

    $$('[data-shape]').forEach(function (b) {
      b.addEventListener('click', function () {
        shape = b.getAttribute('data-shape');
        $$('[data-shape]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        showFields();
        compute();
      });
    });

    ['input', 'change'].forEach(function (ev) {
      [el.d, el.d2, el.a, el.w, el.h, el.l, el.qty, el.mat].forEach(function (i) {
        if (i) i.addEventListener(ev, compute);
      });
    });

    showFields();
    compute();
  }

  /* ---------------- справочник: резьба (ГОСТ 24705-2004) ---------------- */
  var THREADS = [
    ['М6',  1.00, 6.000, 5.350, 4.917],
    ['М8',  1.25, 8.000, 7.188, 6.647],
    ['М10', 1.50, 10.000, 9.026, 8.376],
    ['М12', 1.75, 12.000, 10.863, 10.106],
    ['М14', 2.00, 14.000, 12.701, 11.835],
    ['М16', 2.00, 16.000, 14.701, 13.835],
    ['М18', 2.50, 18.000, 16.376, 15.294],
    ['М20', 2.50, 20.000, 18.376, 17.294],
    ['М22', 2.50, 22.000, 20.376, 19.294],
    ['М24', 3.00, 24.000, 22.051, 20.752],
    ['М27', 3.00, 27.000, 25.051, 23.752],
    ['М30', 3.50, 30.000, 27.727, 26.211],
    ['М33', 3.50, 33.000, 30.727, 29.211],
    ['М36', 4.00, 36.000, 33.402, 31.670],
    ['М39', 4.00, 39.000, 36.402, 34.670],
    ['М42', 4.50, 42.000, 39.077, 37.129],
    ['М45', 4.50, 45.000, 42.077, 40.129],
    ['М48', 5.00, 48.000, 44.752, 42.587]
  ];

  var RA = [
    ['▽1',  80,   'Черновое точение'],
    ['▽2',  40,   'Черновое точение'],
    ['▽3',  20,   'Получистовое точение'],
    ['▽4',  10,   'Получистовое точение'],
    ['▽5',  5.0,  'Чистовое точение'],
    ['▽6',  2.5,  'Чистовое точение и фрезерование'],
    ['▽7',  1.25, 'Шлифование'],
    ['▽8',  0.63, 'Шлифование и развёртывание'],
    ['▽9',  0.32, 'Тонкое шлифование'],
    ['▽10', 0.16, 'Доводка'],
    ['▽11', 0.08, 'Доводка и полирование'],
    ['▽12', 0.04, 'Полирование']
  ];

  var tbody = document.getElementById('thread-body');
  var raHost = document.getElementById('ra-scale');
  var qInput = document.getElementById('ref-q');
  var raRows = [];

  function raLabel(v) { return String(v).replace('.', ','); }

  if (tbody) {
    tbody.innerHTML = THREADS.map(function (t) {
      return '<tr data-search="' + t[0].toLowerCase() + ' резьба шаг ' + t[1] + '">' +
        '<td><b>' + t[0] + '</b></td>' +
        '<td class="num">' + raLabel(t[1].toFixed(2)) + '</td>' +
        '<td class="num">' + t[2].toFixed(3) + '</td>' +
        '<td class="num">' + t[3].toFixed(3) + '</td>' +
        '<td class="num">' + t[4].toFixed(3) + '</td></tr>';
    }).join('');
  }

  if (raHost) {
    var maxRa = 80, minRa = 0.04;
    raHost.innerHTML = RA.map(function (r) {
      var w = Math.max(8, (Math.log(maxRa / r[1]) / Math.log(maxRa / minRa)) * 100);
      return '<div class="ra-row" data-search="ra ' + raLabel(r[1]) + ' ' + r[2].toLowerCase() + '">' +
        '<b>' + r[0] + '</b>' +
        '<div class="ra-row__bar"><i style="width:' + w.toFixed(1) + '%"></i></div>' +
        '<span class="ra-row__val">Ra ' + raLabel(r[1]) + '</span></div>';
    }).join('');
    raRows = REM.$$('.ra-row', raHost);
  }

  function normQ(s) {
    return String(s || '').trim().toLowerCase()
      .replace(',', '.')
      .replace(/^m(?=[0-9])/, 'м')
      .replace(/^ra\s*/, '');
  }

  function filterRef() {
    var raw = String(qInput.value || '').trim().toLowerCase();
    var q = normQ(raw);
    var rows = REM.$$('#thread-body tr');

    rows.forEach(function (tr) {
      if (!q && !raw) { tr.hidden = false; return; }
      var hay = (tr.getAttribute('data-search') + ' ' +
        Array.prototype.map.call(tr.children, function (td) { return td.textContent; }).join(' ')).toLowerCase().replace(/,/g, '.');
      tr.hidden = hay.indexOf(q) === -1;
    });

    var numQ = parseFloat(q);
    raRows.forEach(function (row) {
      var hay = row.getAttribute('data-search').replace(/,/g, '.');
      var hit = q ? hay.indexOf(q) !== -1 : false;
      if (!hit && isFinite(numQ)) {
        var m = hay.match(/ra ([0-9.]+)/);
        if (m && Math.abs(parseFloat(m[1]) - numQ) < 0.0001) hit = true;
      }
      row.classList.toggle('is-hit', !!hit);
      row.style.opacity = (!q || hit) ? '1' : '.34';
    });

    var visible = rows.filter(function (tr) { return !tr.hidden; }).length;
    var empty = document.getElementById('ref-empty');
    if (!empty && q && visible === 0) {
      empty = document.createElement('div');
      empty.id = 'ref-empty';
      empty.className = 'ref-empty';
      empty.textContent = 'Совпадений нет — уточните запрос';
      var scroll = document.querySelector('.ref-scroll');
      if (scroll) scroll.parentNode.insertBefore(empty, scroll.nextSibling);
    } else if (empty && (!q || visible > 0)) {
      empty.remove();
    }
  }

  if (qInput) qInput.addEventListener('input', filterRef);

})();
