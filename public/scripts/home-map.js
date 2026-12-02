/*
 * Carte des projets réalisés de la page d'accueil.
 * Dépend de google-maps.js (window.OstGoogleMaps).
 */
(() => {
  'use strict';

  const container = document.querySelector('[data-projects-map]');
  if (!container || !window.OstGoogleMaps) return;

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

  async function init() {
    const { apiKey, locationsUrl, markerIcon, clusterIcon } = container.dataset;
    const [, locations] = await Promise.all([
      window.OstGoogleMaps.load(apiKey),
      fetchLocations(locationsUrl),
    ]);
    window.OstGoogleMaps.createProjectsMap(container, { markerIcon, clusterIcon }).setMarkers(
      locations,
    );
  }

  init().catch((error) => {
    console.error('[carte des projets]', error);
    showFallback();
  });
})();
