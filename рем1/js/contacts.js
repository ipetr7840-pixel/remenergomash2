/* ============================================================
   contacts.js — локальный предпросмотр файлов чертежей и 3D
   FileReader / Three.js; бланк-спецификация и печать
   ============================================================ */
(function () {
  'use strict';
  if (!window.REM) return;
  var $ = REM.$, $$ = REM.$$, esc = REM.esc, fmt = REM.fmt;

  var drop = document.getElementById('dropzone');
  var input = document.getElementById('ct-files');
  var listHost = document.getElementById('file-list');
  var prevHost = document.getElementById('preview-host');
  var prevLabel = document.getElementById('preview-label');
  var rotBtn = document.getElementById('preview-rotate');
  var resetBtn = document.getElementById('preview-reset');
  if (!drop || !input) return;

  var files = [];          /* {file, url, kind} */
  var viewer = null;       /* активный 3D-просмотрщик */
  var MAX_PREVIEW = 25 * 1024 * 1024;

  var EXT = {
    stl: '3d', obj: '3d',
    svg: 'img',
    png: 'img', jpg: 'img', jpeg: 'img', gif: 'img', webp: 'img',
    pdf: 'pdf',
    dxf: 'dxf', step: 'step', stp: 'step', dwg: 'dwg'
  };

  function kindOf(name) {
    var e = String(name).split('.').pop().toLowerCase();
    return EXT[e] || 'other';
  }
  function extOf(name) {
    return String(name).split('.').pop().toUpperCase();
  }
  function sizeStr(b) {
    if (b < 1024) return b + ' Б';
    if (b < 1024 * 1024) return fmt(b / 1024, 0) + ' КБ';
    return fmt(b / 1024 / 1024, 1) + ' МБ';
  }

  /* ---------------- список файлов ---------------- */
  function renderList() {
    if (!files.length) { listHost.innerHTML = ''; return; }
    listHost.innerHTML = files.map(function (f, i) {
      var thumb = '';
      if (f.kind === 'img' && f.url) {
        thumb = '<img src="' + f.url + '" alt="">';
      } else {
        thumb = '<span>' + extOf(f.file.name) + '</span>';
      }
      return '<div class="file-row">' +
        '<div class="file-row__thumb">' + thumb + '</div>' +
        '<div><div class="file-row__name">' + esc(f.file.name) + '</div>' +
        '<div class="file-row__meta">' + sizeStr(f.file.size) + ' · ' + f.kind.toUpperCase() +
        (f.kind === '3d' ? ' · предпросмотр' : '') + '</div></div>' +
        '<button class="file-row__del" type="button" data-file-del="' + i + '">Убрать</button>' +
        '</div>';
    }).join('');
  }

  function clearFiles() {
    files.forEach(function (f) { if (f.url) URL.revokeObjectURL(f.url); });
    files = [];
    renderList();
    resetPreview();
    syncFilesNote();
  }

  function syncFilesNote() {
    /* примечание для бланка: перечень приложений */
    var note = files.map(function (f) { return f.file.name; }).join(', ');
    var form = document.getElementById('contact-form');
    if (!form) return;
    var hidden = form.querySelector('input[name="filesNote"]');
    if (!hidden) {
      hidden = document.createElement('input');
      hidden.type = 'hidden';
      hidden.name = 'filesNote';
      form.appendChild(hidden);
    }
    hidden.value = note ? 'Приложено файлов: ' + files.length + ' (' + note + ')' : '';
    updateMiniSheet();
  }

  function addFiles(fileList) {
    Array.prototype.forEach.call(fileList, function (file) {
      var kind = kindOf(file.name);
      var item = { file: file, url: null, kind: kind };
      if (kind === 'img') item.url = URL.createObjectURL(file);
      files.push(item);
    });
    renderList();
    syncFilesNote();

    /* предпросмотр первого добавленного 3D или изображения */
    var candidate = files.filter(function (f) { return f.kind === '3d' || f.kind === 'img'; }).pop();
    if (candidate) preview(candidate);
    else if (files.length) preview(files[files.length - 1]);
  }

  ['dragenter', 'dragover'].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('is-over'); });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('is-over'); });
  });
  drop.addEventListener('drop', function (e) {
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
      addFiles(e.dataTransfer.files);
    }
  });
  input.addEventListener('change', function () {
    if (input.files && input.files.length) addFiles(input.files);
    input.value = '';
  });

  document.addEventListener('click', function (e) {
    var del = e.target.closest('[data-file-del]');
    if (del) {
      var i = parseInt(del.getAttribute('data-file-del'), 10);
      if (files[i] && files[i].url) URL.revokeObjectURL(files[i].url);
      files.splice(i, 1);
      renderList();
      syncFilesNote();
      if (!files.length) resetPreview();
    }
  });

  /* ---------------- предпросмотр ---------------- */
  let engine, currentPreview;
  function resetPreview() {
    currentPreview = null;
    if (viewer && viewer.dispose) viewer.dispose();
    viewer = null;
    prevHost.innerHTML = '<p class="mono mono--dim" style="text-align:center;line-height:1.8;padding:24px;text-transform:none;letter-spacing:.02em">' +
      'Загрузите файл — здесь появится<br>предпросмотр геометрии или страницы</p>';
    prevLabel.textContent = 'файл не выбран';
    rotBtn.disabled = true;
    resetBtn.disabled = true;
  }

  function preview(item) {
    if (!item) return;
    if (viewer && viewer.dispose) viewer.dispose();
    viewer = null;

    currentPreview = item;
    var kind = item.kind;
    prevLabel.textContent = extOf(item.file.name) + ' · ' + sizeStr(item.file.size);
    rotBtn.disabled = true;
    resetBtn.disabled = true;

    if (item.file.size > MAX_PREVIEW) {
      prevHost.innerHTML = '<p class="mono mono--dim" style="text-align:center;padding:24px;text-transform:none">' +
        'Файл больше 25 МБ — предпросмотр отключён.<br>Файл останется в списке для бланка.</p>';
      return;
    }

    if (kind === 'img') {
      var img = document.createElement('img');
      img.src = item.url;
      img.alt = 'Предпросмотр ' + item.file.name;
      img.style.cssText = 'max-width:100%;max-height:420px;object-fit:contain;padding:10px';
      prevHost.innerHTML = '';
      prevHost.appendChild(img);
      return;
    }

    if (kind === 'pdf') {
      var obj = document.createElement('object');
      obj.type = 'application/pdf';
      obj.data = URL.createObjectURL(item.file);
      obj.style.cssText = 'width:100%;height:420px;border:0';
      obj.innerHTML = '<p class="mono mono--dim" style="padding:24px;text-transform:none">' +
        'Встроенный просмотр PDF недоступен в этом браузере.<br>' +
        'Файл останется в списке для передачи в ПТО.</p>';
      prevHost.innerHTML = '';
      prevHost.appendChild(obj);
      viewer = { dispose: function () { URL.revokeObjectURL(obj.data); } };
      return;
    }

    if (kind === '3d') {
      prevHost.textContent = "Загрузка модели…";
      if (!engine) engine = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "js/vendor/three.min.js";
        script.onload = resolve;
        script.onerror = () => { engine = null; reject(); };
        document.head.append(script);
      });
      engine.then(() => { if (currentPreview === item && !viewer) preview3D(item); })
        .catch(() => { if (currentPreview === item) prevHost.textContent = "Предпросмотр 3D недоступен. Файл остался в списке."; });
      return;
    }

    /* DXF / STEP / DWG / прочее */
    var msg = kind === 'dxf'
      ? 'DXF: контур без встроенной визуализации.<br>Для предпросмотра приложите SVG или PNG-экспорт.'
      : kind === 'step'
        ? 'STEP: точная геометрия без предпросмотра в браузере.<br>Приложите STL для просмотра формы.'
        : kind === 'dwg'
          ? 'DWG: формат САПР без предпросмотра в браузере.<br>Приложите PDF для просмотра чертежа.'
          : 'Для этого формата предпросмотр недоступен.<br>Файл останется в списке для передачи в ПТО.';
    prevHost.innerHTML = '<p class="mono mono--dim" style="text-align:center;padding:24px;text-transform:none;letter-spacing:.02em">' +
      msg.replace(/<br>/g, '<br>') + '</p>';
  }

  /* ---------------- предпросмотр 3D (STL / OBJ) ---------------- */
  function preview3D(item) {
    if (typeof THREE === 'undefined' || !window.WebGLRenderingContext) {
      prevHost.innerHTML = '<p class="mono mono--dim" style="padding:24px;text-transform:none">' +
        'Предпросмотр 3D недоступен в этом браузере.<br>Файл останется в списке для передачи в ПТО.</p>';
      return;
    }

    var w = prevHost.clientWidth || 420;
    var h = 380;

    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.setClearColor(0xece7dc, 1);

    var scene = new THREE.Scene();
    var cam = new THREE.PerspectiveCamera(38, w / h, 0.01, 20000);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x555a60, 1.0));
    var d1 = new THREE.DirectionalLight(0xffffff, 1.35); d1.position.set(3, 5, 4); scene.add(d1);
    var d2 = new THREE.DirectionalLight(0xffb27a, 0.7); d2.position.set(-4, 1, -3); scene.add(d2);

    var group = new THREE.Group();
    scene.add(group);

    prevHost.innerHTML = '';
    prevHost.style.background = '#ece7dc';
    prevHost.appendChild(renderer.domElement);

    var reader = new FileReader();
    var ext = extOf(item.file.name);

    viewer = { dispose() { reader.abort(); renderer.dispose(); } };
    reader.onload = function () {
      try {
        var geo = (ext === 'STL') ? parseSTL(reader.result) : parseOBJ(String(reader.result));
        if (!geo) throw new Error('empty');
        finish(geo);
      } catch (err) {
        prevHost.innerHTML = '<p class="mono mono--dim" style="padding:24px;text-transform:none">' +
          'Не удалось прочитать модель.<br>Проверьте формат файла или приложите STL.</p>';
      }
    };

    function parseSTL(buffer) {
      var dv = new DataView(buffer);
      var isAscii = false;
      try {
        var head = new Uint8Array(buffer, 0, Math.min(80, buffer.byteLength));
        var s = String.fromCharCode.apply(null, head);
        isAscii = s.indexOf('solid') === 0 || s.indexOf('facet') !== -1;
      } catch (e) { /* игнорируем */ }

      if (!isAscii && buffer.byteLength >= 84) {
        var n = dv.getUint32(80, true);
        if (84 + n * 50 <= buffer.byteLength) {
          var pos = new Float32Array(n * 9);
          var off = 84;
          for (var i = 0; i < n; i++) {
            off += 12;
            for (var v = 0; v < 9; v++) { pos[i * 9 + v] = dv.getFloat32(off, true); off += 4; }
            off += 2;
          }
          var g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          g.computeVertexNormals();
          return g;
        }
      }

      var text = new TextDecoder('utf-8').decode(new Uint8Array(buffer));
      var pts = [];
      var re = /vertex\s+(-?[\d.eE+-]+)\s+(-?[\d.eE+-]+)\s+(-?[\d.eE+-]+)/g;
      var mt;
      while ((mt = re.exec(text))) pts.push(parseFloat(mt[1]), parseFloat(mt[2]), parseFloat(mt[3]));
      if (!pts.length) return null;
      var ga = new THREE.BufferGeometry();
      ga.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      ga.computeVertexNormals();
      return ga;
    }

    function parseOBJ(text) {
      var verts = [], faces = [];
      var lines = text.split(/\r?\n/);
      for (var i = 0; i < lines.length; i++) {
        var ln = lines[i].trim();
        if (ln.indexOf('v ') === 0) {
          var p = ln.split(/\s+/);
          verts.push(parseFloat(p[1]), parseFloat(p[2]), parseFloat(p[3]));
        } else if (ln.indexOf('f ') === 0) {
          var f = ln.split(/\s+/).slice(1).map(function (tok) { return parseInt(tok.split('/')[0], 10); });
          for (var k = 1; k < f.length - 1; k++) faces.push(f[0], f[k], f[k + 1]);
        }
      }
      if (!verts.length || !faces.length) return null;
      var pos = new Float32Array(faces.length * 3);
      for (var j = 0; j < faces.length; j++) {
        var idx = (faces[j] - 1) * 3;
        pos[j * 3] = verts[idx]; pos[j * 3 + 1] = verts[idx + 1]; pos[j * 3 + 2] = verts[idx + 2];
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.computeVertexNormals();
      return g;
    }

    function finish(geo) {
      geo.computeBoundingBox();
      var bb = geo.boundingBox;
      var center = bb.getCenter(new THREE.Vector3());
      var size = bb.getSize(new THREE.Vector3());
      var maxDim = Math.max(size.x, size.y, size.z) || 1;

      geo.translate(-center.x, -center.y, -center.z);
      geo.scale(2.2 / maxDim, 2.2 / maxDim, 2.2 / maxDim);

      var mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        color: 0x9aa2aa, metalness: 0.85, roughness: 0.34, side: THREE.DoubleSide
      }));
      group.add(mesh);

      var wire = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        color: 0x4a4f55, wireframe: true, transparent: true, opacity: 0.16
      }));
      group.add(wire);

      var dist = 4.2;
      cam.position.set(dist * 0.72, dist * 0.55, dist);
      cam.lookAt(0, 0, 0);

      rotBtn.disabled = false;
      resetBtn.disabled = false;

      var drag = { on: false, x: 0, y: 0 };
      var rot = { x: 0.25, y: 0.55 };
      var el = renderer.domElement;
      el.style.cursor = 'grab';

      el.addEventListener('pointerdown', function (e) {
        drag.on = true; drag.x = e.clientX; drag.y = e.clientY;
        el.style.cursor = 'grabbing';
        el.setPointerCapture && el.setPointerCapture(e.pointerId);
      });
      el.addEventListener('pointerup', function () { drag.on = false; el.style.cursor = 'grab'; });
      el.addEventListener('pointermove', function (e) {
        if (!drag.on) return;
        requestDraw();
        rot.y += (e.clientX - drag.x) * 0.01;
        rot.x = Math.max(-1.4, Math.min(1.4, rot.x + (e.clientY - drag.y) * 0.01));
        drag.x = e.clientX; drag.y = e.clientY;
      });
      el.addEventListener('wheel', function (e) {
        e.preventDefault();
        requestDraw();
        var s = cam.position.length();
        cam.position.setLength(Math.max(1.4, Math.min(14, s * (e.deltaY > 0 ? 1.1 : 0.9))));
      }, { passive: false });

      var raf = 0;
      function requestDraw() { if (!raf) raf = requestAnimationFrame(loop); }
      function loop() {
        raf = 0;
        if (prevHost.clientWidth && prevHost.clientWidth !== w) {
          w = prevHost.clientWidth; renderer.setSize(w, h);
          cam.aspect = w / h; cam.updateProjectionMatrix();
        }
        group.rotation.x = rot.x;
        group.rotation.y = rot.y;
        renderer.render(scene, cam);
      }
      window.addEventListener("resize", requestDraw);
      loop();

      rotBtn.onclick = function () { rot.y += Math.PI / 6; requestDraw(); };
      resetBtn.onclick = function () {
        requestDraw();
        rot.x = 0.25; rot.y = 0.55;
        cam.position.set(dist * 0.72, dist * 0.55, dist);
      };

      viewer = {
        dispose: function () {
          window.removeEventListener("resize", requestDraw);
          cancelAnimationFrame(raf);
          group.traverse(function (o) {
            if (o.geometry) o.geometry.dispose();
            if (o.material) o.material.dispose();
          });
          renderer.dispose();
        }
      };
    }

    if (ext === 'STL') reader.readAsArrayBuffer(item.file);
    else reader.readAsText(item.file);
  }

  /* ---------------- мини-бланк и печать ---------------- */
  function updateMiniSheet() {
    var list = document.querySelector('[data-mini-list]');
    var cnt = document.querySelector('[data-mini-count]');
    var items = REM.readTZ();
    if (cnt) cnt.textContent = String(items.length);
    if (!list) return;
    if (!items.length) {
      list.innerHTML = '<li><i>—</i><span>Позиции появятся из сборщика ТЗ</span><em>0</em></li>';
      return;
    }
    list.innerHTML = items.slice(0, 8).map(function (it, i) {
      return '<li><i>' + (i + 1) + '</i>' +
        '<span>' + esc(it.name) + '</span>' +
        '<em>' + esc(it.group || '') + '</em></li>';
    }).join('') + (items.length > 8 ? '<li><i>…</i><span>и ещё ' + (items.length - 8) + '</span><em></em></li>' : '');
  }

  document.addEventListener('DOMContentLoaded', updateMiniSheet);
  window.addEventListener('storage', function (e) {
    if (e.key && e.key.indexOf('rem_tz') === 0) updateMiniSheet();
  });

  var miniPrint = document.getElementById('mini-print');
  if (miniPrint) {
    miniPrint.addEventListener('click', function () {
      var form = document.getElementById('contact-form');
      var data = {};
      if (form) {
        new FormData(form).forEach(function (v, k) { if (typeof v === 'string') data[k] = v; });
      }
      REM.printSheet({
        title: 'Заявка в ПТО',
        company: data.company || '',
        person: data.person || '',
        task: data.task || '',
        files: data.filesNote || ''
      });
    });
  }

  /* обновляем мини-бланк при любом изменении сборщика ТЗ */
  var origSync = REM.syncTZ;
  REM.syncTZ = function () {
    origSync();
    updateMiniSheet();
  };
})();

