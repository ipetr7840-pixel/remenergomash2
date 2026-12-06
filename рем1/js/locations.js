(() => {
  const element = document.querySelector('#locations-map');
  if (!element) return;
  const root = element.closest('.contact-map');
  const status = element.querySelector('.map-status');
  const controls = [...root.querySelectorAll('[data-map-place]')];
  const locations = {
    office: { point: [53.3735, 83.780316], label: 'Офис и ПТО', address: 'Кулагина, 28, офис 555' },
    production: { point: [53.373111, 83.773748], label: 'Производство', address: 'Кулагина, 28/7А' }
  };

  let map;
  let bounds;
  const markers = {};
  function show(place) {
    for (const control of controls) control.setAttribute('aria-pressed', String(control.dataset.mapPlace === place));
    if (place === 'all') {
      map.closePopup();
      map.fitBounds(bounds, {padding: [42, 42], maxZoom: 16, animate: false});
      return;
    }
    map.setView(locations[place].point, 17, {animate: false});
    markers[place].openPopup();
  }

  function initialize() {
    if (map) return;
    if (!window.L) {
      const script = document.createElement("script");
      script.src = "map/leaflet.js";
      script.onload = initialize;
      script.onerror = () => { status.hidden = false; };
      document.head.append(script);
      return;
    }
    map = L.map(element, { scrollWheelZoom: false });
    map.attributionControl.setPrefix(false);
    boundZoomTitles();
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    });
    tiles.on('tileload', () => { status.hidden = true; });
    tiles.on('load', () => {
      if (!element.querySelector('.leaflet-tile-loaded')) status.hidden = false;
    });
    tiles.addTo(map);

    for (const [key, place] of Object.entries(locations)) {
      const icon = L.divIcon({className:'location-pin',iconSize:[24,24],iconAnchor:[12,12]});
      const popup = document.createElement('div');
      const label = document.createElement('strong');
      label.textContent = place.label;
      popup.append(label, document.createElement('br'), document.createTextNode(place.address));
      markers[key] = L.marker(place.point, {icon, title: place.label, alt: place.label})
        .addTo(map).bindPopup(popup, {offset:[0,-8]});
    }
    bounds = L.latLngBounds(Object.values(locations).map(place => place.point));
    show('all');
    for (const control of controls) control.hidden = false;
  }

  function boundZoomTitles() {
    const zoom = map.getContainer().querySelector('.leaflet-control-zoom');
    for (const [name, label] of [['in','Приблизить'],['out','Отдалить']]) {
      const button = zoom.querySelector('.leaflet-control-zoom-' + name);
      button.setAttribute('title', label);
      button.setAttribute('aria-label', label);
    }
  }

  for (const control of controls) {
    control.addEventListener('click', () => {
      show(control.dataset.mapPlace);
      if (element.getBoundingClientRect().bottom < 180) element.scrollIntoView({block:'start', behavior:'auto'});
    });
  }
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      initialize();
    }, {rootMargin:'300px'});
    observer.observe(element);
  } else {
    initialize();
  }
})();
