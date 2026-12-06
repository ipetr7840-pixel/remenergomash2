/* ============================================================
   quality.js — чек-лист готовности КД (ЕСКД)
   ============================================================ */
(function () {
  'use strict';
  if (!window.REM) return;
  var $ = REM.$;

  var ITEMS = [
    ['dwg',    'Чертёж в читаемом формате', 'PDF для чтения + исходник для работы', 'PDF'],
    ['step',   'Трёхмерная модель или контур', 'если требуется обработка по модели', 'STEP'],
    ['dxf',    '2D-контур для резки и ЧПУ', 'плоские детали и заготовки', 'DXF'],
    ['dwg2',   'Исходный чертёж в редактируемом виде', 'при необходимости правок размеров', 'DWG'],
    ['mat',    'Указана марка материала и ГОСТ', 'в основной надписи или технических требованиях', 'ТТ'],
    ['tol',    'Проставлены допуски и посадки', 'номиналы без допусков требуют уточнения', 'Размеры'],
    ['ra',     'Указана шероховатость Ra', 'по ГОСТ 2789-73', 'Ra'],
    ['heat',   'Задана термообработка и твёрдость', 'если требуется по конструкции', 'ТВЧ'],
    ['coat',   'Указано покрытие', 'или явно «без покрытия»', 'Покрытие'],
    ['control','Определены контрольные параметры', 'что именно проверяет ОТК и чем', 'ОТК'],
    ['qty',    'Указаны количество и периодичность', 'единично, партия, серия', 'Кол-во'],
    ['sign',   'Чертёж утверждён и имеет обозначение', 'подписи, номер, литера по ЕСКД', 'ЕСКД']
  ];

  var host = document.getElementById('kd-checklist');
  if (!host) return;

  host.innerHTML = ITEMS.map(function (it) {
    return '<label class="chk">' +
      '<input type="checkbox" data-chk="' + it[0] + '">' +
      '<span class="chk__box" aria-hidden="true"></span>' +
      '<span class="chk__txt">' + it[1] + '<small>' + it[2] + '</small></span>' +
      '<span class="chk__ext">' + it[3] + '</span>' +
      '</label>';
  }).join('');

  var inputs = Array.prototype.slice.call(host.querySelectorAll('input[type="checkbox"]'));
  var bar = document.getElementById('chk-bar');
  var count = document.getElementById('chk-count');

  function update() {
    var done = inputs.filter(function (i) { return i.checked; }).length;
    if (bar) bar.style.width = (done / inputs.length * 100) + '%';
    if (count) count.textContent = done + ' / ' + inputs.length;
  }

  inputs.forEach(function (i) { i.addEventListener('change', update); });
  update();

  function uncheckedNames() {
    return ITEMS.filter(function (it, idx) { return !inputs[idx].checked; })
      .map(function (it) { return it[1]; });
  }

  var addBtn = document.getElementById('chk-add');
  if (addBtn) {
    addBtn.addEventListener('click', function () {
      var miss = uncheckedNames();
      REM.tzAdd({
        name: 'Проверка готовности КД',
        group: 'Качество',
        spec: 'Отмечено ' + (ITEMS.length - miss.length) + ' из ' + ITEMS.length + ' пунктов',
        note: miss.length ? 'Не отмечено: ' + miss.join('; ') : 'Все пункты отмечены'
      });
    });
  }

  var printBtn = document.getElementById('chk-print');
  if (printBtn) {
    printBtn.addEventListener('click', function () {
      var miss = uncheckedNames();
      REM.printSheet({
        title: 'Акт проверки КД',
        task: 'Проверено пунктов: ' + (ITEMS.length - miss.length) + ' из ' + ITEMS.length +
          (miss.length ? '\nЗамечания: ' + miss.join('; ') : '\nЗамечаний нет')
      });
    });
  }
})();
