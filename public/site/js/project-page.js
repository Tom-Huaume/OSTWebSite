/*
 * Fiche projet : carte satellite (project-maps.js) et visionneuse de la
 * galerie. Sans JavaScript, chaque vignette ouvre simplement la photo.
 */
(() => {
  'use strict';

  /* ---------- Carte ---------- */

  const mapContainer = document.querySelector('[data-project-map]');
  if (mapContainer && window.OstMaps) {
    const { lat, lng, markerIcon } = mapContainer.dataset;
    window.OstMaps.createSiteMap(mapContainer, {
      point: { lat: Number(lat), lng: Number(lng) },
      markerIcon,
    }).catch((error) => {
      console.error('[carte du projet]', error);
      mapContainer.closest('.project-map')?.remove();
    });
  }

  /* ---------- Visionneuse ---------- */

  const links = [...document.querySelectorAll('[data-gallery-item]')];
  if (links.length === 0 || typeof HTMLDialogElement !== 'function') return;

  const SWIPE_MIN_PX = 50;
  let current = 0;

  const dialog = document.createElement('dialog');
  dialog.className = 'lightbox';
  dialog.setAttribute('aria-label', 'Galerie photos');
  dialog.innerHTML = `
    <figure class="lightbox__figure">
      <img class="lightbox__image" alt="" />
      <figcaption class="lightbox__counter" aria-live="polite"></figcaption>
    </figure>
    <button class="lightbox__button lightbox__button--close" type="button" aria-label="Fermer">×</button>
    <button class="lightbox__button lightbox__button--previous" type="button" aria-label="Photo précédente">‹</button>
    <button class="lightbox__button lightbox__button--next" type="button" aria-label="Photo suivante">›</button>
  `;
  document.body.append(dialog);

  const image = dialog.querySelector('.lightbox__image');
  const counter = dialog.querySelector('.lightbox__counter');
  const single = links.length === 1;
  dialog
    .querySelectorAll('.lightbox__button--previous, .lightbox__button--next')
    .forEach((button) => {
      button.hidden = single;
    });

  /** Précharge les photos voisines pour un défilement sans attente. */
  function preload(index) {
    new Image().src = links[(index + links.length) % links.length].href;
  }

  function show(index) {
    current = (index + links.length) % links.length;
    const link = links[current];
    image.src = link.href;
    image.alt = link.querySelector('img')?.alt ?? '';
    counter.textContent = single ? '' : `${current + 1} / ${links.length}`;
    if (!single) {
      preload(current + 1);
      preload(current - 1);
    }
  }

  function open(index) {
    show(index);
    if (!dialog.open) dialog.showModal();
  }

  links.forEach((link, index) => {
    link.addEventListener('click', (event) => {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.button !== 0
      )
        return;
      event.preventDefault();
      open(index);
    });
  });

  dialog.addEventListener('click', (event) => {
    const target = event.target;
    if (target.closest('.lightbox__button--close') || target === dialog)
      dialog.close();
    else if (target.closest('.lightbox__button--previous')) show(current - 1);
    else if (target.closest('.lightbox__button--next')) show(current + 1);
  });

  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') show(current - 1);
    else if (event.key === 'ArrowRight') show(current + 1);
  });

  // Glisser horizontalement (écrans tactiles) pour changer de photo.
  let startX = null;
  dialog.addEventListener('pointerdown', (event) => {
    startX = event.clientX;
  });
  dialog.addEventListener('pointerup', (event) => {
    if (startX === null || single) return;
    const distance = event.clientX - startX;
    startX = null;
    if (Math.abs(distance) >= SWIPE_MIN_PX)
      show(current + (distance < 0 ? 1 : -1));
  });

  dialog.addEventListener('close', () => {
    image.removeAttribute('src');
    links[current].focus();
  });
})();
