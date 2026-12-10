/*
 * Carte des projets réalisés de la page d'accueil.
 * Dépend de project-maps.js (window.OstMaps).
 */
(() => {
  'use strict';

  const container = document.querySelector('[data-projects-map]');
  if (!container || !window.OstMaps) return;

  /**
   * Cadrage fixe de la carte d'origine, identique quelle que soit la largeur
   * (zoom Google 7 = zoom MapLibre 6).
   */
  const HOME_VIEW = { center: { lat: 48.3291027, lng: 0.475686 }, zoom: 6 };

  async function fetchLocations(url) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(
        `Positions des projets indisponibles (HTTP ${response.status}).`,
      );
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

  async function init() {
    const { locationsUrl, markerIcon, clusterIcon } = container.dataset;
    const [map, locations] = await Promise.all([
      window.OstMaps.createProjectsMap(container, {
        markerIcon,
        clusterIcon,
        view: HOME_VIEW,
      }),
      fetchLocations(locationsUrl),
    ]);
    map.setMarkers(locations);
  }

  init().catch((error) => {
    console.error('[carte des projets]', error);
    showFallback();
  });
})();
