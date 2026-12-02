/*
 * Outils Google Maps partagés (carte de l'accueil, carte de la page Projets,
 * recherche de lieu) : chargement unique de l'API, style et regroupement des
 * marqueurs repris du site d'origine. Expose `window.OstGoogleMaps`.
 * Le regroupement utilise @googlemaps/markerclusterer s'il est chargé.
 */
(() => {
  'use strict';

  const CALLBACK = '__ostGoogleMapsReady';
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

  let loading = null;

  /** Charge l'API Google Maps (avec Places) une seule fois. */
  function load(apiKey) {
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      window[CALLBACK] = () => {
        delete window[CALLBACK];
        resolve(window.google.maps);
      };
      const params = new URLSearchParams({
        key: apiKey,
        callback: CALLBACK,
        libraries: 'places',
        loading: 'async',
        language: 'fr',
      });
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
      script.async = true;
      script.onerror = () => {
        loading = null;
        reject(new Error('Le script Google Maps n’a pas pu être chargé.'));
      };
      document.head.append(script);
    });
    return loading;
  }

  /** Bulle d'un projet : vignette et titre cliquables (contenu échappé). */
  function infoContent(item) {
    const link = document.createElement('a');
    link.className = 'map-info';
    link.href = item.href;
    if (item.thumbnail) {
      const image = document.createElement('img');
      image.src = item.thumbnail;
      image.alt = '';
      image.width = 164;
      image.height = 136;
      link.append(image);
    }
    const title = document.createElement('span');
    title.className = 'map-info__title';
    title.textContent = item.title;
    link.append(title);
    return link;
  }

  /**
   * Carte de projets dans `container`. `setMarkers(items)` remplace les
   * marqueurs ; un item porte lat, lng et, s'il est cliquable, title et href.
   */
  function createProjectsMap(container, { markerIcon, clusterIcon }) {
    const maps = window.google.maps;
    const map = new maps.Map(container, MAP_OPTIONS);
    const infoWindow = new maps.InfoWindow();
    const clusterLib = window.markerClusterer;
    const clusterer = clusterLib
      ? new clusterLib.MarkerClusterer({
          map,
          algorithm: new clusterLib.GridAlgorithm({
            gridSize: CLUSTER_GRID_SIZE_PX,
            maxZoom: CLUSTER_MAX_ZOOM,
          }),
          // Pastille sans compteur, comme sur le site d'origine.
          renderer: {
            render: ({ position }) =>
              new maps.Marker({
                position,
                icon: {
                  url: clusterIcon,
                  scaledSize: new maps.Size(CLUSTER_ICON_SIZE_PX, CLUSTER_ICON_SIZE_PX),
                },
                zIndex: maps.Marker.MAX_ZINDEX + 1,
              }),
          },
        })
      : null;
    let markers = [];

    function setMarkers(items) {
      infoWindow.close();
      if (clusterer) clusterer.clearMarkers();
      markers.forEach((marker) => marker.setMap(null));

      markers = items.map((item) => {
        const marker = new maps.Marker({
          position: { lat: item.lat, lng: item.lng },
          icon: { url: markerIcon },
          title: item.title || undefined,
        });
        if (item.href) {
          marker.addListener('click', () => {
            infoWindow.setContent(infoContent(item));
            infoWindow.open({ map, anchor: marker });
          });
        }
        return marker;
      });

      if (clusterer) clusterer.addMarkers(markers);
      else markers.forEach((marker) => marker.setMap(map));

      if (items.length > 0) {
        const bounds = new maps.LatLngBounds();
        items.forEach((item) => bounds.extend({ lat: item.lat, lng: item.lng }));
        map.fitBounds(bounds);
      }
    }

    return { setMarkers };
  }

  window.OstGoogleMaps = { load, createProjectsMap };
})();
