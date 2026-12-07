/*
 * Administration : onglets des sections, recherche, confirmations,
 * enregistrement immédiat de la disposition, dépôt de photo et
 * réordonnancement par glisser-déposer. Tout fonctionne aussi sans
 * JavaScript (sections les unes sous les autres, boutons ↑ ↓, « Enregistrer »).
 */
(() => {
  'use strict';

  /* ---------- Notifications flottantes ---------- */

  /*
   * Les messages s'affichent par-dessus la page, en haut à droite : leur
   * apparition ou leur disparition ne décale jamais le contenu. Succès :
   * effacé après quelques secondes ; erreur : reste jusqu'au clic.
   */
  const toasts = document.createElement('div');
  toasts.className = 'admin-toasts';
  document.body.append(toasts);

  function dismiss(toast) {
    toast.classList.add('is-hidden');
    // Retrait après le fondu (ou tout de suite si les animations sont réduites).
    setTimeout(() => toast.remove(), 350);
  }

  function addToast(toast) {
    toast.title = 'Cliquer pour fermer';
    toast.addEventListener('click', () => dismiss(toast));
    toasts.append(toast);
    if (toast.classList.contains('admin-toast--success')) {
      setTimeout(() => dismiss(toast), 4000);
    }
  }

  document.querySelectorAll('.admin-main > .admin-toast').forEach(addToast);

  /* ---------- Confirmation avant suppression ---------- */
  /*
   * Fenêtre de confirmation de l'administration (à la place de
   * window.confirm) : <dialog> natif, focus sur « Annuler », Échap ferme.
   */
  const confirmDialog = document.createElement('dialog');
  confirmDialog.className = 'admin-confirm';
  confirmDialog.innerHTML = `
    <form method="dialog" class="admin-confirm__body">
      <span class="admin-confirm__icon" aria-hidden="true">
        <svg><use href="/public/images/admin-icons.svg#trash"></use></svg>
      </span>
      <h2 class="admin-confirm__title">Confirmer la suppression</h2>
      <p class="admin-confirm__message"></p>
      <div class="admin-confirm__actions">
        <button class="admin-button admin-button--light" value="annuler" autofocus>Annuler</button>
        <button class="admin-button admin-button--danger-solid" value="ok">Supprimer</button>
      </div>
    </form>`;
  document.body.append(confirmDialog);
  let pendingForm = null;

  document.addEventListener('submit', (event) => {
    const form = event.target;
    const message = form.dataset?.confirm;
    if (!message) return;
    event.preventDefault();
    pendingForm = form;
    confirmDialog.querySelector('.admin-confirm__message').textContent =
      message;
    confirmDialog.showModal();
  });

  confirmDialog.addEventListener('close', () => {
    if (confirmDialog.returnValue === 'ok' && pendingForm) {
      // submit() ne redéclenche pas l'événement : pas de seconde confirmation.
      pendingForm.submit();
    }
    pendingForm = null;
    confirmDialog.returnValue = '';
  });

  // Clic sur le fond assombri : annule.
  confirmDialog.addEventListener('click', (event) => {
    if (event.target === confirmDialog) confirmDialog.close('annuler');
  });

  /* ---------- Réglage enregistré dès qu'il change ---------- */
  document.querySelectorAll('[data-autosubmit]').forEach((form) => {
    form
      .querySelector('[data-autosubmit-fallback]')
      ?.setAttribute('hidden', '');
    form.addEventListener('change', () => form.requestSubmit());
  });

  /* ---------- Onglets des sections ---------- */
  const tabs = [...document.querySelectorAll('[data-tab]')];
  const panels = [...document.querySelectorAll('[data-tabpanel]')];

  function activate(panelId, { updateHash = false } = {}) {
    const panel = panels.find((item) => item.id === panelId) ?? panels[0];
    if (!panel) return;
    panels.forEach((item) =>
      item.classList.toggle('is-active', item === panel),
    );
    tabs.forEach((tab) => {
      const active = tab.dataset.tab === panel.id;
      tab.classList.toggle('is-active', active);
      if (active) tab.setAttribute('aria-current', 'true');
      else tab.removeAttribute('aria-current');
    });
    if (updateHash) history.replaceState(null, '', `#${panel.id}`);
    // « Ajouter une vignette » : dans la section ouverte.
    const add = document.querySelector('[data-add-member]');
    if (add) {
      const url = new URL(add.href);
      url.searchParams.set('section', panel.id.replace(/^section-/, ''));
      add.href = url.pathname + url.search;
    }
  }

  if (panels.length > 0) {
    // #section-… ou #vignette-… (retour après une action) : bon onglet ouvert.
    const target = window.location.hash
      ? document.querySelector(window.location.hash)
      : null;
    activate(target?.closest('[data-tabpanel]')?.id);
    target?.scrollIntoView({ block: 'center' });
    tabs.forEach((tab) =>
      tab.addEventListener('click', (event) => {
        event.preventDefault();
        activate(tab.dataset.tab, { updateHash: true });
        filterMembers();
      }),
    );
  }

  /* ---------- Recherche dans la section ouverte ---------- */
  const search = document.querySelector('[data-member-search]');

  function filterMembers() {
    if (!search) return;
    const query = search.value.trim().toLocaleLowerCase('fr');
    document.querySelectorAll('[data-sortable]').forEach((list) => {
      let visible = 0;
      for (const item of list.children) {
        const match =
          !query ||
          item.dataset.searchText.toLocaleLowerCase('fr').includes(query);
        item.hidden = !match;
        if (match) visible += 1;
      }
      const empty = list.parentElement.querySelector('[data-no-result]');
      if (empty) empty.hidden = visible > 0;
    });
  }

  search?.addEventListener('input', filterMembers);

  /* ---------- Photo : choix, dépôt et recadrage ---------- */

  /*
   * La photo est cadrée dans un cadre au format des vignettes (327 × 271).
   * À l'envoi, seule la zone cadrée est transmise (JPEG 654 × 542, deux fois
   * la taille affichée pour les écrans haute densité) : le serveur reçoit
   * une photo déjà au bon format.
   */
  const cropper = document.querySelector('[data-cropper]');
  if (cropper) {
    const OUTPUT = { width: 654, height: 542 };
    const MAX_ZOOM = 4;
    const KEY_STEP_PX = 10;

    const form = cropper.closest('form');
    const frame = cropper.querySelector('[data-crop-frame]');
    const image = cropper.querySelector('[data-crop-image]');
    const empty = cropper.querySelector('[data-crop-empty]');
    const tools = cropper.querySelector('[data-crop-tools]');
    const zoomInput = cropper.querySelector('[data-crop-zoom]');
    const reset = cropper.querySelector('[data-crop-reset]');
    const change = cropper.querySelector('[data-crop-change]');
    const input = cropper.querySelector('[data-photo-input]');
    const maxBytes = Number(input.dataset.maxMb) * 1024 * 1024;

    /* Cadrage : zoom (1 = la photo couvre juste le cadre) et centre visé, en
       fractions de la photo : indépendant de la taille d'affichage. */
    let state = { zoom: 1, cx: 0.5, cy: 0.5 };
    let ready = false;
    let changed = false;

    const frameSize = () => ({
      width: frame.clientWidth,
      height: frame.clientHeight,
    });

    /** Échelle (px affichés par px de la photo) et position de la photo. */
    function geometry() {
      const { width, height } = frameSize();
      const cover = Math.max(
        width / image.naturalWidth,
        height / image.naturalHeight,
      );
      const scale = cover * state.zoom;
      const shownWidth = image.naturalWidth * scale;
      const shownHeight = image.naturalHeight * scale;
      // Centre borné : la photo couvre toujours tout le cadre.
      const x = Math.min(
        0,
        Math.max(width - shownWidth, width / 2 - state.cx * shownWidth),
      );
      const y = Math.min(
        0,
        Math.max(height - shownHeight, height / 2 - state.cy * shownHeight),
      );
      return { scale, x, y, shownWidth, shownHeight, width, height };
    }

    function render() {
      if (!ready) return;
      const { scale, x, y, shownWidth, shownHeight, width, height } =
        geometry();
      // Recalcule le centre après bornage (évite un « ressort » au glisser suivant).
      state.cx = (width / 2 - x) / shownWidth;
      state.cy = (height / 2 - y) / shownHeight;
      image.style.width = `${image.naturalWidth}px`;
      image.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
      zoomInput.value = String(state.zoom);
    }

    /** Photo chargée : le cadre devient manipulable. */
    function onReady(isNewFile) {
      ready = true;
      state = { zoom: 1, cx: 0.5, cy: 0.5 };
      changed = isNewFile;
      image.hidden = false;
      empty.hidden = true;
      tools.hidden = false;
      reset.hidden = false;
      if (change) change.hidden = false;
      frame.tabIndex = 0;
      frame.classList.add('is-ready');
      render();
    }

    function show(src, isNewFile) {
      ready = false;
      image.onload = () => onReady(isNewFile);
      image.src = src;
    }

    function useFile(file) {
      if (!file) return;
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
        window.alert(
          'Format non reconnu : choisissez une photo JPEG, PNG ou WebP.',
        );
        return;
      }
      if (file.size > maxBytes) {
        window.alert(`Photo trop lourde (${input.dataset.maxMb} Mo maximum).`);
        return;
      }
      if (image.src.startsWith('blob:')) URL.revokeObjectURL(image.src);
      show(URL.createObjectURL(file), true);
    }

    input.addEventListener('change', () => useFile(input.files?.[0]));

    // Photo actuelle : recadrable elle aussi.
    if (image.getAttribute('src')) {
      if (image.complete && image.naturalWidth) onReady(false);
      else image.onload = () => onReady(false);
    }

    function update(next) {
      state = { ...state, ...next };
      changed = true;
      render();
    }

    function zoomTo(zoom) {
      update({ zoom: Math.min(MAX_ZOOM, Math.max(1, zoom)) });
    }

    zoomInput.addEventListener('input', () => zoomTo(Number(zoomInput.value)));
    reset.addEventListener('click', () =>
      update({ zoom: 1, cx: 0.5, cy: 0.5 }),
    );

    frame.addEventListener(
      'wheel',
      (event) => {
        if (!ready) return;
        event.preventDefault();
        zoomTo(state.zoom * (event.deltaY < 0 ? 1.08 : 1 / 1.08));
      },
      { passive: false },
    );

    /** Déplace la photo de (dx, dy) pixels affichés. */
    function pan(dx, dy) {
      const { shownWidth, shownHeight } = geometry();
      update({
        cx: state.cx - dx / shownWidth,
        cy: state.cy - dy / shownHeight,
      });
    }

    let drag = null;
    frame.addEventListener('pointerdown', (event) => {
      if (!ready || event.button !== 0) return;
      drag = { x: event.clientX, y: event.clientY };
      frame.setPointerCapture(event.pointerId);
      frame.classList.add('is-dragging');
    });
    frame.addEventListener('pointermove', (event) => {
      if (!drag) return;
      pan(event.clientX - drag.x, event.clientY - drag.y);
      drag = { x: event.clientX, y: event.clientY };
    });
    for (const type of ['pointerup', 'pointercancel']) {
      frame.addEventListener(type, () => {
        drag = null;
        frame.classList.remove('is-dragging');
      });
    }

    frame.addEventListener('keydown', (event) => {
      if (!ready) return;
      const moves = {
        ArrowLeft: [KEY_STEP_PX, 0],
        ArrowRight: [-KEY_STEP_PX, 0],
        ArrowUp: [0, KEY_STEP_PX],
        ArrowDown: [0, -KEY_STEP_PX],
      };
      if (moves[event.key]) {
        event.preventDefault();
        pan(...moves[event.key]);
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        zoomTo(state.zoom + 0.1);
      } else if (event.key === '-') {
        event.preventDefault();
        zoomTo(state.zoom - 0.1);
      }
    });

    new ResizeObserver(render).observe(frame);

    /* Dépôt d'un fichier sur le cadre. */
    for (const type of ['dragenter', 'dragover']) {
      frame.addEventListener(type, (event) => {
        if (!event.dataTransfer?.types.includes('Files')) return;
        event.preventDefault();
        frame.classList.add('is-over');
      });
    }
    frame.addEventListener('dragleave', () =>
      frame.classList.remove('is-over'),
    );
    frame.addEventListener('drop', (event) => {
      event.preventDefault();
      frame.classList.remove('is-over');
      const file = event.dataTransfer?.files[0];
      if (!file) return;
      const transfer = new DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
      useFile(file);
    });

    /** Zone cadrée, en JPEG. */
    function exportCrop() {
      const { scale, x, y, width, height } = geometry();
      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT.width;
      canvas.height = OUTPUT.height;
      const context = canvas.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(
        image,
        -x / scale,
        -y / scale,
        width / scale,
        height / scale,
        0,
        0,
        OUTPUT.width,
        OUTPUT.height,
      );
      return new Promise((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.9),
      );
    }

    let submitting = false;
    form.addEventListener('submit', async (event) => {
      // La confirmation éventuelle (data-confirm) a déjà été traitée.
      if (event.defaultPrevented || submitting || !ready || !changed) return;
      event.preventDefault();
      try {
        const blob = await exportCrop();
        if (!blob) throw new Error('export impossible');
        const transfer = new DataTransfer();
        transfer.items.add(
          new File([blob], 'photo.jpg', { type: 'image/jpeg' }),
        );
        input.files = transfer.files;
      } catch (error) {
        // En cas d'échec, la photo est envoyée telle quelle (recadrée au centre).
        console.error('[recadrage]', error);
      }
      submitting = true;
      form.submit();
    });
  }

  /* ---------- Compteur de caractères ---------- */
  document.querySelectorAll('[data-counter]').forEach((field) => {
    const output = field
      .closest('.admin-field')
      ?.querySelector('[data-counter-output]');
    if (!output) return;
    const update = () => {
      output.textContent = `${field.value.length} / ${field.maxLength} caractères.`;
    };
    field.addEventListener('input', update);
    update();
  });

  /* ---------- Glisser-déposer ---------- */

  /* ---------- Disposition : vignettes par ligne ---------- */

  /** Taille de la ligne n : la dernière valeur de la disposition se répète. */
  const rowSize = (rows, index) => rows[Math.min(index, rows.length - 1)];

  /** Répartit des éléments en lignes ({ size, items }). */
  function splitIntoRows(items, rows) {
    const lines = [];
    let start = 0;
    while (start < items.length) {
      const size = rowSize(rows, lines.length);
      lines.push({ size, items: items.slice(start, start + size) });
      start += size;
    }
    return lines;
  }

  /** Une valeur par ligne affichée (au moins une), comme côté serveur. */
  const fitRows = (rows, count) =>
    rows.slice(
      0,
      Math.max(1, splitIntoRows(Array(count).fill(0), rows).length),
    );

  const layouts = new Map();

  document.querySelectorAll('[data-layout]').forEach((form) => {
    const section = form.dataset.layout;
    const max = Number(form.dataset.max);
    const linesList = form.querySelector('[data-layout-lines]');
    const list = document.querySelector(
      `[data-sortable][data-section="${section}"]`,
    );
    let rows = [...form.querySelectorAll('input[name="rows"]')].map((input) =>
      Number(input.value),
    );
    let saveTimer = null;

    /** Vignettes de la section, dans l'ordre actuel de la liste. */
    const members = () =>
      list
        ? [...list.children].map((item) => ({
            item,
            name: item.querySelector('.admin-member__name').textContent.trim(),
            photo: item.querySelector('.admin-avatar').getAttribute('src'),
            overlay: item.hasAttribute('data-overlay'),
          }))
        : [];

    function button(label, action, text, disabled) {
      const element = document.createElement('button');
      element.type = 'button';
      element.dataset.step = action;
      element.textContent = text;
      element.setAttribute('aria-label', label);
      element.disabled = disabled;
      return element;
    }

    function render() {
      const people = members();
      const lines = splitIntoRows(people, rows);
      if (lines.length === 0) lines.push({ size: rows[0], items: [] });

      linesList.replaceChildren(
        ...lines.map((line, index) => {
          const number = index + 1;
          const li = document.createElement('li');
          li.className = 'admin-line';

          const head = document.createElement('div');
          head.className = 'admin-line__head';
          const name = document.createElement('span');
          name.className = 'admin-line__name';
          name.textContent = `Ligne ${number}`;
          const stepper = document.createElement('div');
          stepper.className = 'admin-stepper';
          stepper.setAttribute('role', 'group');
          stepper.setAttribute(
            'aria-label',
            `Vignettes sur la ligne ${number}`,
          );
          const output = document.createElement('output');
          output.setAttribute('aria-live', 'polite');
          output.textContent = `${line.size} vignette${line.size > 1 ? 's' : ''}`;
          stepper.append(
            button(
              `Une vignette de moins sur la ligne ${number}`,
              `${index}:-1`,
              '−',
              line.size <= 1,
            ),
            output,
            button(
              `Une vignette de plus sur la ligne ${number}`,
              `${index}:1`,
              '+',
              line.size >= max,
            ),
          );
          head.append(name, stepper);

          const cards = document.createElement('div');
          cards.className = 'admin-line__cards';
          cards.style.setProperty('--size', String(line.size));
          if (line.items.length === 0) {
            const empty = document.createElement('span');
            empty.className = 'admin-line__empty';
            empty.textContent = 'Aucune vignette';
            cards.append(empty);
          }
          for (const person of line.items) {
            const card = document.createElement('span');
            card.className = `admin-mini-card${person.overlay ? ' admin-mini-card--overlay' : ''}`;
            card.title = person.name;
            const image = document.createElement('img');
            image.src = person.photo;
            image.alt = '';
            const label = document.createElement('span');
            label.textContent = person.name;
            card.append(image, label);
            cards.append(card);
          }
          li.append(head, cards);
          return li;
        }),
      );

      // Repères « Ligne n » de la liste.
      lines.forEach((line, index) =>
        line.items.forEach((person) => {
          const badge = person.item.querySelector('[data-row-badge]');
          badge.textContent = `Ligne ${index + 1}`;
          badge.className = `admin-status admin-status--row-${index + 1}`;
        }),
      );
    }

    async function save() {
      try {
        const response = await fetch(form.action, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rows }),
        });
        if (response.status === 401) {
          window.location.assign('/admin/connexion');
          return;
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        showStatus('Disposition enregistrée.', false);
      } catch (error) {
        console.error('[disposition]', error);
        showStatus(
          "La disposition n'a pas pu être enregistrée : la page va être rechargée.",
          true,
        );
        setTimeout(() => window.location.reload(), 2000);
      }
    }

    form.addEventListener('click', (event) => {
      const control = event.target.closest('button');
      if (!control || !form.contains(control)) return;
      event.preventDefault();
      // Bouton rendu par le serveur (value « plus-2 ») ou par ce script (« 2:1 »).
      const match = /^(?:(plus|moins)-(\d+)|(\d+):(-?1))$/.exec(
        control.dataset.step ?? control.value,
      );
      if (!match) return;
      const index = Number(match[2] ?? match[3]);
      const delta = match[1]
        ? match[1] === 'plus'
          ? 1
          : -1
        : Number(match[4]);
      const next = [...rows];
      while (next.length <= index) next.push(next[next.length - 1]);
      next[index] = Math.min(max, Math.max(1, next[index] + delta));
      rows = fitRows(next, members().length);
      render();
      clearTimeout(saveTimer);
      saveTimer = setTimeout(save, 500);
    });

    form.addEventListener('submit', (event) => event.preventDefault());

    layouts.set(section, { render });
  });

  /** Après un déplacement : boutons ↑ ↓, repères et aperçu de la disposition. */
  function refresh(list) {
    const items = [...list.children];
    items.forEach((item, index) => {
      item.querySelector('[data-move="-1"]').disabled = index === 0;
      item.querySelector('[data-move="1"]').disabled =
        index === items.length - 1;
    });
    layouts.get(list.dataset.section)?.render();
  }

  async function saveOrder(list) {
    const response = await fetch('/admin/equipe-ordre', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        section: list.dataset.section,
        ids: [...list.children].map((item) => item.dataset.id),
      }),
    });
    if (response.status === 401) {
      window.location.assign('/admin/connexion');
      return;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }

  function showStatus(message, isError) {
    // Un seul message de ce type à la fois (clics répétés sur − / +).
    toasts.querySelector('[data-order-status]')?.remove();
    const status = document.createElement('p');
    status.dataset.orderStatus = '';
    status.setAttribute('role', isError ? 'alert' : 'status');
    status.className = `admin-toast ${isError ? 'admin-toast--error' : 'admin-toast--success'}`;
    status.textContent = message;
    addToast(status);
  }

  document.querySelectorAll('[data-sortable]').forEach((list) => {
    let dragged = null;
    let initialOrder = '';

    for (const item of list.children) {
      item.draggable = true;
    }

    list.addEventListener('dragstart', (event) => {
      dragged = event.target.closest('.admin-member');
      if (!dragged) return;
      initialOrder = [...list.children]
        .map((item) => item.dataset.id)
        .join(',');
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', dragged.dataset.id);
      requestAnimationFrame(() => dragged.classList.add('is-dragging'));
    });

    list.addEventListener('dragover', (event) => {
      if (!dragged) return;
      const target = event.target.closest('.admin-member');
      if (!target || target === dragged || target.parentElement !== list)
        return;
      event.preventDefault();
      const { top, height } = target.getBoundingClientRect();
      const after = event.clientY > top + height / 2;
      list.insertBefore(dragged, after ? target.nextSibling : target);
    });

    list.addEventListener('drop', (event) => {
      if (dragged) event.preventDefault();
    });

    list.addEventListener('dragend', async () => {
      if (!dragged) return;
      dragged.classList.remove('is-dragging');
      dragged = null;
      const order = [...list.children].map((item) => item.dataset.id).join(',');
      if (order === initialOrder) return;
      refresh(list);
      try {
        await saveOrder(list);
        showStatus('Ordre enregistré.', false);
      } catch (error) {
        console.error('[ordre des vignettes]', error);
        showStatus(
          "L'ordre n'a pas pu être enregistré : la page va être rechargée.",
          true,
        );
        setTimeout(() => window.location.reload(), 2000);
      }
    });
  });
})();
