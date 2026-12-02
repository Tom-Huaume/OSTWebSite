/*
 * Page Projets : filtres appliqués sans rechargement complet (la page reste
 * entièrement fonctionnelle sans JavaScript, via le formulaire GET), carte à
 * la demande, recherche de lieu (Google Places) et double curseur d'années.
 */
(() => {
  'use strict';

  const page = document.querySelector('[data-projects-page]');
  if (!page) return;

  const SEARCH_DELAY_MS = 500;
  const SELECTORS = {
    form: '[data-project-filters]',
    results: '[data-projects-results]',
  };

  const form = () => page.querySelector(SELECTORS.form);
  const results = () => page.querySelector(SELECTORS.results);

  /* ---------- URL de recherche ---------- */

  /** URL canonique du formulaire : sans valeurs vides ni valeurs par défaut. */
  function searchUrl() {
    const element = form();
    const data = new FormData(element);
    const params = new URLSearchParams();
    const yearMin = element.querySelector('[data-year-min]');
    const yearMax = element.querySelector('[data-year-max]');
    const hasPlace = data.get('lat') && data.get('lng');

    for (const [name, value] of data) {
      if (value === '') continue;
      if (name === 'annee_min' && value === yearMin.min) continue;
      if (name === 'annee_max' && value === yearMax.max) continue;
      if (['lieu', 'rayon', 'lat', 'lng'].includes(name) && !hasPlace) continue;
      params.append(name, value);
    }
    const query = params.toString();
    return `${element.getAttribute('action')}${query ? `?${query}` : ''}`;
  }

  /* ---------- Mise à jour sans rechargement ---------- */

  let pending = null;

  async function navigate(url, { push = true, scroll = false } = {}) {
    pending?.abort();
    pending = new AbortController();
    results().setAttribute('aria-busy', 'true');
    try {
      const response = await fetch(url, {
        signal: pending.signal,
        headers: { Accept: 'text/html' },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const next = new DOMParser().parseFromString(await response.text(), 'text/html');
      const focusedId = document.activeElement?.id;

      for (const selector of Object.values(SELECTORS)) {
        const fresh = next.querySelector(selector);
        if (fresh) page.querySelector(selector).replaceWith(fresh);
      }
      if (focusedId) document.getElementById(focusedId)?.focus();
      if (push) history.pushState(null, '', url);
      initYearRange();
      refreshMap();
      if (scroll) page.querySelector('.projects-page__results').scrollIntoView();
    } catch (error) {
      if (error.name === 'AbortError') return;
      // En cas d'échec, navigation classique : la page serveur fait foi.
      window.location.assign(url);
    } finally {
      results()?.removeAttribute('aria-busy');
    }
  }

  const applyFilters = () => navigate(searchUrl());

  page.addEventListener('submit', (event) => {
    if (!event.target.matches(SELECTORS.form)) return;
    event.preventDefault();
    applyFilters();
  });

  let searchTimer = null;
  page.addEventListener('input', (event) => {
    const target = event.target;
    if (target.matches('[data-search-input]')) {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(applyFilters, SEARCH_DELAY_MS);
    } else if (target.matches('[data-year-min], [data-year-max]')) {
      syncYearRange(target);
    } else if (target.matches('[data-place-input]')) {
      // Le texte saisi ne vaut que s'il correspond à un lieu choisi.
      setPlace(null);
    }
  });

  page.addEventListener('change', (event) => {
    const target = event.target;
    if (target.matches('[data-search-input], [data-place-input]')) return;
    if (target.name === 'rayon' && !form().querySelector('[data-place-lat]').value) return;
    applyFilters();
  });

  page.addEventListener('click', (event) => {
    const link = event.target.closest('[data-page-link], [data-filters-reset]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    navigate(link.href, { scroll: link.matches('[data-page-link]') });
  });

  window.addEventListener('popstate', () => navigate(window.location.href, { push: false }));

  /* ---------- Curseur d'années ---------- */

  function yearInputs() {
    const element = form();
    return {
      min: element.querySelector('[data-year-min]'),
      max: element.querySelector('[data-year-max]'),
      label: element.querySelector('[data-year-label]'),
    };
  }

  /** Empêche les curseurs de se croiser et met à jour « 2006 — 2026 ». */
  function syncYearRange(moved) {
    const { min, max, label } = yearInputs();
    if (Number(min.value) > Number(max.value)) {
      if (moved === min) min.value = max.value;
      else max.value = min.value;
    }
    label.textContent = `${min.value} — ${max.value}`;
  }

  function initYearRange() {
    const { min, max } = yearInputs();
    // Curseur du bas au-dessus quand il est poussé à droite (sinon inatteignable).
    min.style.zIndex = Number(min.value) >= Number(max.max) - 1 ? '2' : '1';
  }

  /* ---------- Filtres sur mobile ---------- */

  const filtersToggle = page.querySelector('[data-filters-toggle]');
  const filtersPanel = page.querySelector('[data-filters-panel]');
  filtersToggle?.addEventListener('click', () => {
    const open = filtersPanel.classList.toggle('is-open');
    filtersToggle.setAttribute('aria-expanded', String(open));
    filtersToggle.textContent = open ? 'Masquer les filtres' : 'Afficher les filtres';
  });

  /* ---------- Carte ---------- */

  const mapToggle = page.querySelector('[data-map-toggle]');
  const mapPanel = page.querySelector('[data-map-panel]');
  let projectsMap = null;

  async function loadMarkers() {
    const query = window.location.search;
    const response = await fetch(`${mapPanel.dataset.markersUrl}${query}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }

  async function refreshMap() {
    if (!projectsMap || mapPanel.hidden) return;
    try {
      projectsMap.setMarkers(await loadMarkers());
    } catch (error) {
      console.error('[carte des projets]', error);
    }
  }

  async function showMap() {
    if (!projectsMap) {
      const { apiKey, markerIcon, clusterIcon } = mapPanel.dataset;
      await window.OstGoogleMaps.load(apiKey);
      projectsMap = window.OstGoogleMaps.createProjectsMap(mapPanel, {
        markerIcon,
        clusterIcon,
      });
    }
    await refreshMap();
  }

  mapToggle?.addEventListener('click', () => {
    const show = mapPanel.hidden;
    mapPanel.hidden = !show;
    mapToggle.setAttribute('aria-expanded', String(show));
    mapToggle.textContent = show ? 'Masquer la carte' : 'Afficher la carte';
    if (show) {
      showMap().catch((error) => {
        console.error('[carte des projets]', error);
        mapPanel.textContent = 'La carte des projets n’a pas pu être chargée.';
      });
    }
  });

  /* ---------- Recherche de lieu ---------- */

  function setPlace(point) {
    const element = form();
    element.querySelector('[data-place-lat]').value = point ? point.lat : '';
    element.querySelector('[data-place-lng]').value = point ? point.lng : '';
  }

  /** Suggestions Google Places sur le champ de lieu (chargées au premier focus). */
  async function enablePlaceAutocomplete(input) {
    if (input.dataset.autocomplete || !mapPanel) return;
    input.dataset.autocomplete = 'pending';
    try {
      const maps = await window.OstGoogleMaps.load(mapPanel.dataset.apiKey);
      if (!maps.places?.Autocomplete) return;
      const autocomplete = new maps.places.Autocomplete(input, {
        fields: ['geometry', 'name'],
        types: ['geocode'],
      });
      autocomplete.addListener('place_changed', () => {
        const location = autocomplete.getPlace().geometry?.location;
        if (!location) return;
        setPlace({ lat: location.lat(), lng: location.lng() });
        applyFilters();
      });
      input.dataset.autocomplete = 'ready';
    } catch (error) {
      console.error('[recherche de lieu]', error);
    }
  }

  page.addEventListener('focusin', (event) => {
    if (event.target.matches('[data-place-input]')) {
      enablePlaceAutocomplete(event.target);
    }
  });

  page.addEventListener('click', (event) => {
    const button = event.target.closest('[data-locate-me]');
    if (!button || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        form().querySelector('[data-place-input]').value = 'Ma position';
        setPlace({ lat: coords.latitude.toFixed(5), lng: coords.longitude.toFixed(5) });
        applyFilters();
      },
      () => {
        button.setAttribute('aria-label', 'Position indisponible');
      },
    );
  });

  initYearRange();
})();
