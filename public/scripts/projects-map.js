/*
 * Carte des projets réalisés (Google Maps + regroupement des marqueurs).
 * Reprend le style, les pictogrammes et le regroupement de la carte d'origine.
 * Dépend du script @googlemaps/markerclusterer chargé avant celui-ci.
 */
(() => {
  'use strict';

  const container = document.querySelector('[data-projects-map]');
  if (!container) return;

  const GOOGLE_MAPS_CALLBACK = '__ostProjectsMapReady';
  const CLUSTER_ICON_SIZE_PX = 32;
  const CLUSTER_GRID_SIZE_PX = 60;
  const CLUSTER_MAX_ZOOM = 17;

  const MAP_OPTIONS = {
    center: { lat: 48.0498079, lng: -1.5952371 },
    zoom: 6,
    minZoom: 5,
    maxZoom: 18,
    mapTypeId: 'roadmap',
    gestureHandling: 'auto',
    styles: [
      { featureType: 'administrative', elementType: 'labels.text.fill', stylers: [{ color: '#444444' }] },
      { featureType: 'landscape', elementType: 'all', stylers: [{ color: '#f2f2f2' }] },
      { featureType: 'poi', elementType: 'all', stylers: [{ visibility: 'off' }] },
      { featureType: 'road', elementType: 'all', stylers: [{ saturation: -100 }, { lightness: 45 }] },
      { featureType: 'road.highway', elementType: 'all', stylers: [{ visibility: 'simplified' }] },
      { featureType: 'road.arterial', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
      { featureType: 'transit', elementType: 'all', stylers: [{ visibility: 'off' }] },
      { featureType: 'water', elementType: 'all', stylers: [{ color: '#46bcec' }, { visibility: 'on' }] },
    ],
  };

  function loadGoogleMaps(apiKey) {
    return new Promise((resolve, reject) => {
      window[GOOGLE_MAPS_CALLBACK] = () => {
        delete window[GOOGLE_MAPS_CALLBACK];
        resolve(window.google.maps);
      };
      const params = new URLSearchParams({
        key: apiKey,
        callback: GOOGLE_MAPS_CALLBACK,
        loading: 'async',
        language: 'fr',
      });
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
      script.async = true;
      script.onerror = () => reject(new Error('Le script Google Maps n’a pas pu être chargé.'));
      document.head.append(script);
    });
  }

  async function fetchLocations(url) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Positions des projets indisponibles (HTTP ${response.status}).`);
    }
    const data = await response.json();
    if (!Array.isArray(data.locations)) {
      throw new Error('Format inattendu pour les positions des projets.');
    }
    return data.locations.map(([lat, lng]) => ({ lat, lng }));
  }

  function showFallback() {
    const message = document.createElement('p');
    message.className = 'projects-map__fallback';
    message.textContent = 'La carte des projets n’a pas pu être chargée.';
    container.replaceWith(message);
  }

  function addMarkers(maps, map, positions) {
    const markerIcon = { url: container.dataset.markerIcon };
    const markers = positions.map((position) => new maps.Marker({ position, icon: markerIcon }));

    const clusterer = window.markerClusterer;
    if (!clusterer) {
      markers.forEach((marker) => marker.setMap(map));
      return;
    }

    const clusterIcon = {
      url: container.dataset.clusterIcon,
      scaledSize: new maps.Size(CLUSTER_ICON_SIZE_PX, CLUSTER_ICON_SIZE_PX),
    };
    new clusterer.MarkerClusterer({
      map,
      markers,
      algorithm: new clusterer.GridAlgorithm({
        gridSize: CLUSTER_GRID_SIZE_PX,
        maxZoom: CLUSTER_MAX_ZOOM,
      }),
      // Pastille sans compteur, comme sur le site d'origine.
      renderer: {
        render: ({ position }) =>
          new maps.Marker({ position, icon: clusterIcon, zIndex: maps.Marker.MAX_ZINDEX + 1 }),
      },
    });
  }

  async function init() {
    const { apiKey, locationsUrl } = container.dataset;
    const [maps, positions] = await Promise.all([
      loadGoogleMaps(apiKey),
      fetchLocations(locationsUrl),
    ]);

    const map = new maps.Map(container, MAP_OPTIONS);
    if (positions.length > 0) {
      const bounds = new maps.LatLngBounds();
      positions.forEach((position) => bounds.extend(position));
      map.fitBounds(bounds);
    }
    addMarkers(maps, map, positions);
  }

  init().catch((error) => {
    console.error('[carte des projets]', error);
    showFallback();
  });
})();
