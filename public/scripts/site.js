/*
 * Comportements de la page : carrousel, menu mobile, retour en haut,
 * bandeau cookies. JavaScript natif, sans dépendance.
 */
(() => {
  'use strict';

  const prefersReducedMotion = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Carrousel (défilement infini, flèches, clavier, glisser) ---------- */
  const SWIPE_THRESHOLD_PX = 50;
  const TRANSITION_FALLBACK_MS = 800;

  function initCarousel(root) {
    const track = root.querySelector('[data-carousel-track]');
    const prevButton = root.querySelector('[data-carousel-prev]');
    const nextButton = root.querySelector('[data-carousel-next]');
    const slides = [...root.querySelectorAll('[data-carousel-slide]')];
    if (!track || slides.length === 0) return;

    if (slides.length === 1) {
      prevButton?.remove();
      nextButton?.remove();
      return;
    }

    slides.forEach((slide, index) => {
      slide.setAttribute('aria-label', `${index + 1} sur ${slides.length}`);
    });

    // Copies de la dernière et de la première diapositive aux extrémités,
    // pour boucler sans retour visible en arrière.
    const createClone = (slide) => {
      const clone = slide.cloneNode(true);
      clone.removeAttribute('data-carousel-slide');
      clone.removeAttribute('aria-label');
      clone.setAttribute('aria-hidden', 'true');
      clone.inert = true;
      clone.querySelectorAll('img').forEach((img) => {
        img.removeAttribute('fetchpriority');
        img.loading = 'lazy';
      });
      return clone;
    };
    track.prepend(createClone(slides[slides.length - 1]));
    track.append(createClone(slides[0]));

    let position = 1; // index dans la piste, copies comprises
    let isAnimating = false;
    let fallbackTimer = null;

    const render = (animate) => {
      track.classList.toggle('is-jumping', !animate);
      track.style.transform = `translateX(${-position * 100}%)`;
    };

    const updateActiveSlide = () => {
      slides.forEach((slide, index) => {
        const isActive = index === position - 1;
        slide.inert = !isActive;
        slide.setAttribute('aria-hidden', String(!isActive));
      });
    };

    const settle = () => {
      if (!isAnimating) return;
      clearTimeout(fallbackTimer);
      if (position === 0) position = slides.length;
      if (position === slides.length + 1) position = 1;
      render(false);
      isAnimating = false;
      updateActiveSlide();
    };

    const move = (step) => {
      if (isAnimating) return;
      isAnimating = true;
      position += step;
      render(!prefersReducedMotion());
      if (prefersReducedMotion()) {
        settle();
        return;
      }
      fallbackTimer = setTimeout(settle, TRANSITION_FALLBACK_MS);
    };

    track.addEventListener('transitionend', (event) => {
      if (event.target === track) settle();
    });

    prevButton?.addEventListener('click', () => move(-1));
    nextButton?.addEventListener('click', () => move(1));

    root.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') move(-1);
      if (event.key === 'ArrowRight') move(1);
    });

    // Glisser au doigt / à la souris ; un glissement n'ouvre pas le lien.
    let pointerStartX = null;
    let suppressNextClick = false;
    track.addEventListener('pointerdown', (event) => {
      pointerStartX = event.clientX;
    });
    track.addEventListener('pointerup', (event) => {
      if (pointerStartX === null) return;
      const deltaX = event.clientX - pointerStartX;
      pointerStartX = null;
      if (Math.abs(deltaX) < SWIPE_THRESHOLD_PX) return;
      suppressNextClick = true;
      move(deltaX < 0 ? 1 : -1);
    });
    track.addEventListener('pointercancel', () => {
      pointerStartX = null;
    });
    track.addEventListener(
      'click',
      (event) => {
        if (!suppressNextClick) return;
        suppressNextClick = false;
        event.preventDefault();
      },
      true,
    );
    track.addEventListener('dragstart', (event) => event.preventDefault());

    render(false);
    updateActiveSlide();
  }

  /* ---------- Menu mobile ---------- */
  function initMobileMenu() {
    const dialog = document.getElementById('mobile-menu');
    const openButton = document.querySelector('[data-menu-open]');
    if (!dialog || !openButton || typeof dialog.showModal !== 'function') return;

    openButton.addEventListener('click', () => {
      dialog.showModal();
      openButton.setAttribute('aria-expanded', 'true');
    });
    dialog.querySelector('[data-menu-close]')?.addEventListener('click', () => dialog.close());
    // Un clic sur le fond (hors du panneau) ferme le menu.
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      openButton.setAttribute('aria-expanded', 'false');
    });
  }

  /* ---------- Retour en haut ---------- */
  function initBackToTop() {
    const button = document.querySelector('[data-back-to-top]');
    button?.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    });
  }

  /* ---------- Bandeau cookies ---------- */
  const COOKIE_NOTICE_KEY = 'ost-cookie-notice-accepted';

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null; // stockage indisponible (navigation privée, blocage)
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Sans stockage, le bandeau réapparaîtra à la prochaine visite.
    }
  }

  function initCookieNotice() {
    const notice = document.querySelector('[data-cookie-notice]');
    if (!notice || readStorage(COOKIE_NOTICE_KEY) === 'true') return;

    notice.hidden = false;
    notice.querySelector('[data-cookie-accept]')?.addEventListener('click', () => {
      writeStorage(COOKIE_NOTICE_KEY, 'true');
      notice.hidden = true;
    });
  }

  document.querySelectorAll('[data-carousel]').forEach(initCarousel);
  initMobileMenu();
  initBackToTop();
  initCookieNotice();
})();
