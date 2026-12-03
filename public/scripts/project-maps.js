/*
 * Cartes de projets (accueil et page Projets) : MapLibre GL + fonds
 * OpenFreeMap (données OpenStreetMap), sans clé ni cookie. Le style, les
 * pictogrammes, le regroupement et le cadrage reprennent la carte Google
 * Maps du site d'origine. Expose `window.OstMaps`.
 *
 * Niveaux de zoom : MapLibre compte un cran de moins que Google Maps pour
 * la même échelle (tuiles de 512 px), d'où Google 7 → 6, 5 → 4, etc.
 */
(() => {
  'use strict';

  const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
  const SOURCE_ID = 'projects';
  const LAYERS = { clusters: 'project-clusters', points: 'project-points' };
  const IMAGES = { marker: 'ost-marker', cluster: 'ost-cluster' };

  const DEFAULT_VIEW = {
    center: { lat: 48.0498079, lng: -1.5952371 },
    zoom: 5,
  };
  const MIN_ZOOM = 4;
  const MAX_ZOOM = 17;
  /** Au-delà, chaque projet est affiché seul (Google : maxZoom 17). */
  const CLUSTER_MAX_ZOOM = 16;
  /** Même densité de groupes que la grille de 60 px de l’original. */
  const CLUSTER_RADIUS_PX = 60;
  const CLUSTER_ICON_SIZE_PX = 32;
  const FIT_PADDING_PX = 40;
  const FIT_MAX_ZOOM = 14;

  /** Palette de la carte d'origine (style « Blue water »). */
  const COLORS = {
    land: '#f2f2f2',
    water: '#46bcec',
    label: '#444444',
    labelHalo: '#ffffff',
  };

  /** Couches de fond masquées : relief, bâti, points d'intérêt, transports. */
  const HIDDEN_SOURCE_LAYERS = new Set([
    'park',
    'landcover',
    'landuse',
    'building',
    'aeroway',
    'aerodrome_label',
    'poi',
    'housenumber',
    'mountain_peak',
  ]);

  const LOCALE = {
    'AttributionControl.ToggleAttribution': 'Afficher/masquer les crédits',
    'CooperativeGesturesHandler.WindowsHelpText':
      'Utilisez Ctrl + molette pour zoomer sur la carte',
    'CooperativeGesturesHandler.MacHelpText':
      'Utilisez ⌘ + molette pour zoomer sur la carte',
    'CooperativeGesturesHandler.MobileHelpText':
      'Utilisez deux doigts pour déplacer la carte',
    'FullscreenControl.Enter': 'Plein écran',
    'FullscreenControl.Exit': 'Quitter le plein écran',
    'NavigationControl.ZoomIn': 'Zoom avant',
    'NavigationControl.ZoomOut': 'Zoom arrière',
    'Popup.Close': 'Fermer',
  };

  const EMPTY = { type: 'FeatureCollection', features: [] };

  /* ---------- Style ---------- */

  /** Adapte une couche du style Positron à la palette d'origine (ou la retire). */
  function restyle(layer) {
    const sourceLayer = layer['source-layer'];
    if (HIDDEN_SOURCE_LAYERS.has(sourceLayer)) return [];
    if (sourceLayer === 'transportation' && layer.id.includes('rail'))
      return [];
    if (sourceLayer === 'transportation_name' && layer.id.includes('shield'))
      return [];

    if (layer.type === 'background') {
      return [
        {
          ...layer,
          paint: { ...layer.paint, 'background-color': COLORS.land },
        },
      ];
    }
    if (sourceLayer === 'water' && layer.type === 'fill') {
      return [
        {
          ...layer,
          paint: {
            ...layer.paint,
            'fill-color': COLORS.water,
            'fill-outline-color': COLORS.water,
          },
        },
      ];
    }
    if (sourceLayer === 'waterway' && layer.type === 'line') {
      return [
        { ...layer, paint: { ...layer.paint, 'line-color': COLORS.water } },
      ];
    }
    if (sourceLayer === 'place' && layer.type === 'symbol') {
      return [
        {
          ...layer,
          layout: {
            ...layer.layout,
            'text-field': ['coalesce', ['get', 'name:fr'], ['get', 'name']],
          },
          paint: {
            ...layer.paint,
            'text-color': COLORS.label,
            'text-halo-color': COLORS.labelHalo,
          },
        },
      ];
    }
    return [layer];
  }

  let stylePromise = null;

  /** Style de fond, téléchargé une seule fois puis adapté. */
  function loadStyle() {
    stylePromise ??= fetch(STYLE_URL)
      .then((response) => {
        if (!response.ok)
          throw new Error(
            `Style de carte indisponible (HTTP ${response.status}).`,
          );
        return response.json();
      })
      .then((style) => ({ ...style, layers: style.layers.flatMap(restyle) }))
      .catch((error) => {
        stylePromise = null;
        throw error;
      });
    return stylePromise;
  }

  /* ---------- Bulle d'un projet ---------- */

  /** Vignette et titre cliquables (contenu inséré comme texte, donc échappé). */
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

  /* ---------- Carte ---------- */

  const toLngLat = ({ lat, lng }) => [lng, lat];

  function toGeoJson(items) {
    return {
      type: 'FeatureCollection',
      features: items.map((item, index) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: toLngLat(item) },
        properties: { index },
      })),
    };
  }

  async function addProjectLayers(map, markerIcon, clusterIcon) {
    const [marker, cluster] = await Promise.all([
      map.loadImage(markerIcon),
      map.loadImage(clusterIcon),
    ]);
    map.addImage(IMAGES.marker, marker.data);
    map.addImage(IMAGES.cluster, cluster.data);

    map.addSource(SOURCE_ID, {
      type: 'geojson',
      data: EMPTY,
      cluster: true,
      clusterRadius: CLUSTER_RADIUS_PX,
      clusterMaxZoom: CLUSTER_MAX_ZOOM,
    });
    const overlap = {
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    };
    // Pastille de groupe sans compteur, comme sur le site d'origine.
    map.addLayer({
      id: LAYERS.clusters,
      type: 'symbol',
      source: SOURCE_ID,
      filter: ['has', 'point_count'],
      layout: {
        'icon-image': IMAGES.cluster,
        'icon-size': CLUSTER_ICON_SIZE_PX / cluster.data.width,
        ...overlap,
      },
    });
    map.addLayer({
      id: LAYERS.points,
      type: 'symbol',
      source: SOURCE_ID,
      filter: ['!', ['has', 'point_count']],
      layout: {
        'icon-image': IMAGES.marker,
        'icon-anchor': 'bottom',
        ...overlap,
      },
    });
    return marker.data.height;
  }

  function requireMapLibre() {
    if (!window.maplibregl)
      throw new Error('MapLibre GL n’a pas pu être chargé.');
    return window.maplibregl;
  }

  /** Carte aux réglages communs : gestes « coopératifs », sans rotation. */
  function createBaseMap(
    maplibre,
    container,
    { style, center, zoom, maxZoom },
  ) {
    const map = new maplibre.Map({
      container,
      style,
      center: toLngLat(center),
      zoom,
      minZoom: MIN_ZOOM,
      maxZoom,
      cooperativeGestures: true,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      attributionControl: { compact: true },
      locale: LOCALE,
    });
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.addControl(new maplibre.FullscreenControl(), 'top-right');
    map.addControl(
      new maplibre.NavigationControl({ showCompass: false }),
      'bottom-right',
    );
    return map;
  }

  /**
   * Carte de projets dans `container`. Résout `{ setMarkers(items) }` une fois
   * la carte prête ; un item porte lat, lng et, s'il est cliquable, title,
   * href et thumbnail. Avec `view` ({ center: {lat, lng}, zoom }), le cadrage
   * est fixe ; sans, la carte s'ajuste aux marqueurs affichés.
   */
  async function createProjectsMap(
    container,
    { markerIcon, clusterIcon, view = null },
  ) {
    const maplibre = requireMapLibre();
    const initial = view ?? DEFAULT_VIEW;
    const map = createBaseMap(maplibre, container, {
      style: await loadStyle(),
      center: initial.center,
      zoom: initial.zoom,
      maxZoom: MAX_ZOOM,
    });

    await map.once('load');
    const markerHeight = await addProjectLayers(map, markerIcon, clusterIcon);

    const popup = new maplibre.Popup({
      className: 'map-popup',
      offset: [0, -markerHeight],
      maxWidth: 'none',
    });
    let items = [];

    map.on('click', LAYERS.clusters, async (event) => {
      const feature = event.features[0];
      const zoom = await map
        .getSource(SOURCE_ID)
        .getClusterExpansionZoom(feature.properties.cluster_id);
      map.easeTo({ center: feature.geometry.coordinates, zoom });
    });

    map.on('click', LAYERS.points, (event) => {
      const feature = event.features[0];
      const item = items[feature.properties.index];
      if (!item?.href) return;
      popup
        .setLngLat(feature.geometry.coordinates)
        .setDOMContent(infoContent(item))
        .addTo(map);
    });

    const canvas = map.getCanvas();
    map.on('mouseenter', LAYERS.clusters, () => {
      canvas.style.cursor = 'pointer';
    });
    map.on('mouseenter', LAYERS.points, (event) => {
      const item = items[event.features[0].properties.index];
      if (item?.href) canvas.style.cursor = 'pointer';
      if (item?.title) canvas.title = item.title;
    });
    for (const layer of Object.values(LAYERS)) {
      map.on('mouseleave', layer, () => {
        canvas.style.cursor = '';
        canvas.removeAttribute('title');
      });
    }

    function setMarkers(next) {
      items = next;
      popup.remove();
      map.getSource(SOURCE_ID).setData(toGeoJson(items));
      if (view || items.length === 0) return;
      const bounds = new maplibre.LngLatBounds();
      items.forEach((item) => bounds.extend(toLngLat(item)));
      map.fitBounds(bounds, {
        padding: FIT_PADDING_PX,
        maxZoom: FIT_MAX_ZOOM,
        duration: 0,
      });
    }

    return { setMarkers };
  }

  /* ---------- Carte d'une fiche projet ---------- */

  /** Photographies aériennes de l'IGN (Géoplateforme, libres et sans clé). */
  const SATELLITE_SOURCE = {
    type: 'raster',
    tiles: [
      'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0' +
        '&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM' +
        '&FORMAT=image/jpeg&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
    ],
    tileSize: 256,
    maxzoom: 19,
    attribution:
      '© <a href="https://www.ign.fr/">IGN</a> – photographies aériennes',
  };
  const SATELLITE_LAYER = 'satellite';
  /** Google : zoom 17, sans zoom avant possible (= MapLibre 16). */
  const SITE_ZOOM = 16;

  /** Boutons « Plan / Satellite », comme le sélecteur de Google Maps. */
  class MapTypeControl {
    onAdd(map) {
      this.map = map;
      this.container = document.createElement('div');
      this.container.className = 'maplibregl-ctrl map-type';
      this.buttons = [
        ['Plan', false],
        ['Satellite', true],
      ].map(([label, satellite]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'map-type__button';
        button.textContent = label;
        button.addEventListener('click', () => this.show(satellite));
        this.container.append(button);
        return { button, satellite };
      });
      this.show(true);
      return this.container;
    }

    show(satellite) {
      if (this.map.getLayer(SATELLITE_LAYER)) {
        this.map.setLayoutProperty(
          SATELLITE_LAYER,
          'visibility',
          satellite ? 'visible' : 'none',
        );
      }
      this.buttons.forEach(({ button, satellite: value }) =>
        button.setAttribute('aria-pressed', String(value === satellite)),
      );
    }

    onRemove() {
      this.container.remove();
    }
  }

  /**
   * Carte satellite centrée sur un projet, avec son marqueur (réglages de la
   * fiche d'origine). `point` : { lat, lng }.
   */
  async function createSiteMap(container, { point, markerIcon }) {
    const maplibre = requireMapLibre();
    const base = await loadStyle();
    const style = {
      ...base,
      sources: { ...base.sources, [SATELLITE_LAYER]: SATELLITE_SOURCE },
      layers: [
        ...base.layers,
        { id: SATELLITE_LAYER, type: 'raster', source: SATELLITE_LAYER },
      ],
    };
    const map = createBaseMap(maplibre, container, {
      style,
      center: point,
      zoom: SITE_ZOOM,
      maxZoom: SITE_ZOOM,
    });
    map.addControl(new MapTypeControl(), 'top-left');

    const marker = document.createElement('img');
    marker.src = markerIcon;
    marker.alt = '';
    marker.className = 'map-marker';
    new maplibre.Marker({ element: marker, anchor: 'bottom' })
      .setLngLat(toLngLat(point))
      .addTo(map);
    return map;
  }

  window.OstMaps = { createProjectsMap, createSiteMap };
})();
