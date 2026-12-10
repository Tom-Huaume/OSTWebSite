/*
 * Page Projets : filtres appliqués sans rechargement complet (la page reste
 * entièrement fonctionnelle sans JavaScript, via le formulaire GET), carte à
 * la demande, recherche de lieu (Géoplateforme de l'IGN) et double curseur
 * d'années.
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
      const next = new DOMParser().parseFromString(
        await response.text(),
        'text/html',
      );
      const focusedId = document.activeElement?.id;

      for (const selector of Object.values(SELECTORS)) {
        const fresh = next.querySelector(selector);
        if (fresh) page.querySelector(selector).replaceWith(fresh);
      }
      if (focusedId) document.getElementById(focusedId)?.focus();
      if (push) history.pushState(null, '', url);
      initYearRange();
      refreshMap();
      if (scroll)
        page.querySelector('.projects-page__results').scrollIntoView();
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
      suggestPlaces(target.value);
    }
  });

  page.addEventListener('change', (event) => {
    const target = event.target;
    if (target.matches('[data-search-input], [data-place-input]')) return;
    if (
      target.name === 'rayon' &&
      !form().querySelector('[data-place-lat]').value
    )
      return;
    applyFilters();
  });

  page.addEventListener('click', (event) => {
    const link = event.target.closest('[data-page-link], [data-filters-reset]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    navigate(link.href, { scroll: link.matches('[data-page-link]') });
  });

  window.addEventListener('popstate', () =>
    navigate(window.location.href, { push: false }),
  );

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
    filtersToggle.textContent = open
      ? 'Masquer les filtres'
      : 'Afficher les filtres';
  });

  /* ---------- Carte ---------- */

  const mapToggle = page.querySelector('[data-map-toggle]');
  const mapPanel = page.querySelector('[data-map-panel]');
  let projectsMap = null;
  let mapLoading = null;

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
      const { markerIcon, clusterIcon } = mapPanel.dataset;
      mapLoading ??= window.OstMaps.createProjectsMap(mapPanel, {
        markerIcon,
        clusterIcon,
      });
      projectsMap = await mapLoading;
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

  /*
   * Suggestions de lieux (communes, voies) de la Géoplateforme de l'IGN :
   * service public, gratuit et sans clé. Liste accessible au clavier
   * (motif ARIA « combobox » : flèches, Entrée, Échap).
   */
  const GEOCODER_URL = 'https://data.geopf.fr/geocodage/search';
  const PLACE_MIN_LENGTH = 3;
  const PLACE_DELAY_MS = 250;
  const PLACE_LIMIT = 5;
  let placeTimer = null;
  let placeRequest = null;
  let placeResults = [];

  function placeElements() {
    const element = form();
    return {
      input: element.querySelector('[data-place-input]'),
      list: element.querySelector('[data-place-suggestions]'),
    };
  }

  async function fetchPlaces(text, signal) {
    const params = new URLSearchParams({
      q: text,
      autocomplete: '1',
      limit: String(PLACE_LIMIT),
    });
    const response = await fetch(`${GEOCODER_URL}?${params}`, { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    return data.features.map(({ properties, geometry }) => ({
      label: properties.label,
      context: properties.context,
      lat: geometry.coordinates[1],
      lng: geometry.coordinates[0],
    }));
  }

  function renderSuggestions(places) {
    const { input, list } = placeElements();
    placeResults = places;
    list.replaceChildren(
      ...places.map((place, index) => {
        const option = document.createElement('li');
        option.id = `filtre-lieu-option-${index}`;
        option.className = 'place-suggestions__option';
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        option.dataset.placeIndex = String(index);
        const label = document.createElement('span');
        label.textContent = place.label;
        const context = document.createElement('span');
        context.className = 'place-suggestions__context';
        context.textContent = place.context;
        option.append(label, context);
        return option;
      }),
    );
    const open = places.length > 0;
    list.hidden = !open;
    input.setAttribute('aria-expanded', String(open));
    input.removeAttribute('aria-activedescendant');
  }

  const closeSuggestions = () => {
    clearTimeout(placeTimer);
    placeRequest?.abort();
    renderSuggestions([]);
  };

  function suggestPlaces(text) {
    clearTimeout(placeTimer);
    placeRequest?.abort();
    const query = text.trim();
    if (query.length < PLACE_MIN_LENGTH) {
      renderSuggestions([]);
      return;
    }
    placeTimer = setTimeout(async () => {
      placeRequest = new AbortController();
      try {
        renderSuggestions(await fetchPlaces(query, placeRequest.signal));
      } catch (error) {
        if (error.name === 'AbortError') return;
        console.error('[recherche de lieu]', error);
        renderSuggestions([]);
      }
    }, PLACE_DELAY_MS);
  }

  function choosePlace(index) {
    const place = placeResults[index];
    if (!place) return;
    placeElements().input.value = place.label;
    closeSuggestions();
    setPlace(place);
    applyFilters();
  }

  /** Index de l'option active, ou -1. */
  function activeIndex() {
    const { list } = placeElements();
    return [...list.children].findIndex(
      (option) => option.getAttribute('aria-selected') === 'true',
    );
  }

  function moveActive(step) {
    const { input, list } = placeElements();
    const options = [...list.children];
    const current = activeIndex();
    const next =
      current === -1
        ? step > 0
          ? 0
          : options.length - 1
        : (current + step + options.length) % options.length;
    options.forEach((option, index) =>
      option.setAttribute('aria-selected', String(index === next)),
    );
    input.setAttribute('aria-activedescendant', options[next].id);
    options[next].scrollIntoView({ block: 'nearest' });
  }

  page.addEventListener('keydown', (event) => {
    if (!event.target.matches('[data-place-input]')) return;
    const { list } = placeElements();
    if (list.hidden) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      moveActive(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter') {
      // Sans option active, Entrée retient la première suggestion.
      event.preventDefault();
      choosePlace(Math.max(activeIndex(), 0));
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeSuggestions();
    }
  });

  page.addEventListener('mousedown', (event) => {
    // Garde le focus dans le champ pendant le clic sur une suggestion.
    if (event.target.closest('[data-place-index]')) event.preventDefault();
  });

  page.addEventListener('click', (event) => {
    const option = event.target.closest('[data-place-index]');
    if (option) choosePlace(Number(option.dataset.placeIndex));
  });

  page.addEventListener('focusout', (event) => {
    if (event.target.matches('[data-place-input]')) closeSuggestions();
  });

  page.addEventListener('click', (event) => {
    const button = event.target.closest('[data-locate-me]');
    if (!button || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        form().querySelector('[data-place-input]').value = 'Ma position';
        setPlace({
          lat: coords.latitude.toFixed(5),
          lng: coords.longitude.toFixed(5),
        });
        applyFilters();
      },
      () => {
        button.setAttribute('aria-label', 'Position indisponible');
      },
    );
  });

  initYearRange();
})();
