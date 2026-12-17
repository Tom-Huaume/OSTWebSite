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

  /* ---------- Confirmation avant une action irréversible ---------- */
  /*
   * Fenêtre de confirmation de l'administration (à la place de
   * window.confirm) : <dialog> natif, focus sur « Annuler », Échap ferme.
   * data-confirm donne le message ; data-confirm-title, data-confirm-button
   * et data-confirm-icon remplacent ceux d'une suppression.
   */
  const CONFIRM_DEFAULTS = {
    title: 'Confirmer la suppression',
    button: 'Supprimer',
    icon: 'trash',
  };
  const confirmDialog = document.createElement('dialog');
  confirmDialog.className = 'admin-confirm';
  confirmDialog.innerHTML = `
    <form method="dialog" class="admin-confirm__body">
      <span class="admin-confirm__icon" aria-hidden="true">
        <svg><use></use></svg>
      </span>
      <h2 class="admin-confirm__title"></h2>
      <p class="admin-confirm__message"></p>
      <div class="admin-confirm__actions">
        <button class="admin-button admin-button--light" value="annuler" autofocus>Annuler</button>
        <button class="admin-button admin-button--danger-solid admin-confirm__ok" value="ok"></button>
      </div>
    </form>`;
  document.body.append(confirmDialog);
  let pending = null;
  let confirmed = false;

  function showConfirm(message, options) {
    const part = (selector) => confirmDialog.querySelector(selector);
    part('.admin-confirm__message').textContent = message;
    part('.admin-confirm__title').textContent =
      options.confirmTitle || CONFIRM_DEFAULTS.title;
    part('.admin-confirm__ok').textContent =
      options.confirmButton || CONFIRM_DEFAULTS.button;
    part('.admin-confirm__icon use').setAttribute(
      'href',
      `/public/images/admin-icons.svg#${options.confirmIcon || CONFIRM_DEFAULTS.icon}`,
    );
    confirmDialog.showModal();
  }

  document.addEventListener('submit', (event) => {
    if (confirmed) {
      confirmed = false;
      return;
    }
    const form = event.target;
    const submitter = event.submitter ?? null;
    const source = submitter?.dataset.confirm ? submitter : form;
    const message = source.dataset?.confirm;
    if (!message) return;
    event.preventDefault();
    pending = { form, submitter };
    showConfirm(message, source.dataset);
  });

  confirmDialog.addEventListener('close', () => {
    if (confirmDialog.returnValue === 'ok' && pending) {
      // Nouvel envoi avec le même bouton (formaction, name/value conservés),
      // sans seconde confirmation.
      confirmed = true;
      pending.form.requestSubmit(pending.submitter);
    }
    pending = null;
    confirmDialog.returnValue = '';
  });

  // Clic sur le fond assombri : annule.
  confirmDialog.addEventListener('click', (event) => {
    if (event.target === confirmDialog) confirmDialog.close('annuler');
  });

  /* ---------- Menu du compte : se ferme au clic ailleurs et avec Échap ---------- */
  const accountMenu = document.querySelector('[data-account-menu]');
  if (accountMenu) {
    document.addEventListener('click', (event) => {
      if (!accountMenu.contains(event.target)) accountMenu.open = false;
    });
    accountMenu.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !accountMenu.open) return;
      accountMenu.open = false;
      accountMenu.querySelector('summary').focus();
    });
  }

  /* ---------- Réglage enregistré dès qu'il change ---------- */
  document.querySelectorAll('[data-autosubmit]').forEach((form) => {
    form
      .querySelector('[data-autosubmit-fallback]')
      ?.setAttribute('hidden', '');
    form.addEventListener('change', () => form.requestSubmit());
  });

  /* ---------- Copie d'une valeur affichée une seule fois (clé d'API) ---------- */
  /*
   * Sans JavaScript (ou sans presse-papiers), le champ reste sélectionnable :
   * le bouton n'apparaît que s'il peut fonctionner.
   */
  document.querySelectorAll('[data-copy-field]').forEach((field) => {
    // Page affichée après un POST : actualiser ne doit pas renvoyer le formulaire.
    if (field.dataset.replaceUrl) {
      history.replaceState(null, '', field.dataset.replaceUrl);
    }
    const input = field.querySelector('[data-copy-source]');
    const button = field.querySelector('[data-copy-button]');
    input.addEventListener('focus', () => input.select());
    if (!navigator.clipboard) return;
    button.hidden = false;
    button.addEventListener('click', async () => {
      const toast = document.createElement('p');
      toast.setAttribute('role', 'status');
      try {
        await navigator.clipboard.writeText(input.value);
        toast.className = 'admin-toast admin-toast--success';
        toast.textContent = 'Clé copiée.';
      } catch {
        input.select();
        toast.className = 'admin-toast admin-toast--error';
        toast.textContent =
          'Copie impossible : la clé est sélectionnée, copiez-la avec Ctrl+C.';
      }
      addToast(toast);
    });
  });

  /* ---------- Ajout d'un administrateur : mot de passe exigé s'il est provisoire ---------- */
  const addAccount = document.querySelector('[data-add-account]');
  if (addAccount) {
    const { acces, password } = addAccount.elements;
    const sync = () => {
      // Désactivé quand il est masqué : ne bloque pas l'envoi de l'invitation.
      password.disabled = acces.value !== 'provisoire';
      password.required = !password.disabled;
    };
    addAccount.addEventListener('change', sync);
    sync();
  }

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

  /* ---------- Préparation des fichiers avant l'envoi ---------- */
  /*
   * Certains champs transforment leurs fichiers juste avant l'envoi
   * (recadrage, réduction des photos). Chaque formulaire attend que toutes
   * ses préparations soient finies, puis part une seule fois.
   */
  const preparations = new WeakMap();

  function beforeSubmit(form, preparation) {
    if (preparations.has(form)) {
      preparations.get(form).push(preparation);
      return;
    }
    const list = [preparation];
    preparations.set(form, list);
    let submitting = false;
    form.addEventListener('submit', async (event) => {
      // Envoi annulé (confirmation…) ou déjà en cours.
      if (event.defaultPrevented || submitting) return;
      const tasks = list.filter((item) => item.needed());
      if (tasks.length === 0) return;
      event.preventDefault();
      submitting = true;
      const button = form.querySelector('button[type="submit"]:not([form])');
      if (button) {
        button.disabled = true;
        button.dataset.label = button.textContent;
        button.textContent = 'Préparation des images…';
      }
      for (const task of tasks) {
        try {
          await task.run();
        } catch (error) {
          // En cas d'échec, le fichier part tel quel.
          console.error('[préparation des images]', error);
        }
      }
      form.submit();
    });
  }

  /** Remplace les fichiers d'un champ <input type="file">. */
  function setFiles(input, files) {
    const transfer = new DataTransfer();
    files.forEach((file) => transfer.items.add(file));
    input.files = transfer.files;
  }

  const canvasToJpeg = (canvas, quality) =>
    new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('export'))),
        'image/jpeg',
        quality,
      ),
    );

  /* ---------- Image : choix, dépôt et recadrage ---------- */

  /*
   * L'image est cadrée dans un cadre au format final (data-crop-width ×
   * data-crop-height, 654 × 542 par défaut : vignettes 327 × 271 en double
   * densité). À l'envoi, seule la zone cadrée est transmise, en JPEG : le
   * serveur reçoit une image déjà au bon format.
   */
  function setupCropper(cropper) {
    const OUTPUT = {
      width: Number(cropper.dataset.cropWidth) || 654,
      height: Number(cropper.dataset.cropHeight) || 542,
    };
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

    /* Cadrage : zoom (1 = l'image couvre juste le cadre) et centre visé, en
       fractions de l'image : indépendant de la taille d'affichage. */
    let state = { zoom: 1, cx: 0.5, cy: 0.5 };
    let ready = false;
    let changed = false;

    const frameSize = () => ({
      width: frame.clientWidth,
      height: frame.clientHeight,
    });

    /** Échelle (px affichés par px de l'image) et position de l'image. */
    function geometry() {
      const { width, height } = frameSize();
      const cover = Math.max(
        width / image.naturalWidth,
        height / image.naturalHeight,
      );
      const scale = cover * state.zoom;
      const shownWidth = image.naturalWidth * scale;
      const shownHeight = image.naturalHeight * scale;
      // Centre borné : l'image couvre toujours tout le cadre.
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

    /** Image chargée : le cadre devient manipulable. */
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
          'Format non reconnu : choisissez une image JPEG, PNG ou WebP.',
        );
        return;
      }
      if (file.size > maxBytes) {
        window.alert(`Image trop lourde (${input.dataset.maxMb} Mo maximum).`);
        return;
      }
      if (image.src.startsWith('blob:')) URL.revokeObjectURL(image.src);
      show(URL.createObjectURL(file), true);
    }

    input.addEventListener('change', () => useFile(input.files?.[0]));

    // Image actuelle : recadrable elle aussi.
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

    /** Déplace l'image de (dx, dy) pixels affichés. */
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
      setFiles(input, [file]);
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
      return canvasToJpeg(canvas, 0.9);
    }

    beforeSubmit(form, {
      needed: () => ready && changed,
      run: async () => {
        const blob = await exportCrop();
        setFiles(input, [
          new File([blob], `${input.name}.jpg`, { type: 'image/jpeg' }),
        ]);
      },
    });
  }

  document.querySelectorAll('[data-cropper]').forEach(setupCropper);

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

  /* ================= Projets ================= */

  /* ---------- Liste : recherche, filtre de statut et pagination ---------- */
  /*
   * Tous les projets sont dans la page : recherche et filtres portent sur la
   * liste complète, la pagination n'affiche que la page en cours. Page et
   * taille de page sont gardées le temps de la session (retour après une
   * action) ; un projet ciblé (#projet-…) ouvre la page qui le contient.
   */
  const projectList = document.querySelector('[data-project-list]');
  if (projectList) {
    const searchInput = document.querySelector('[data-project-search]');
    const filterButtons = [
      ...document.querySelectorAll('[data-project-filter]'),
    ];
    const emptyState = document.querySelector('[data-project-empty]');
    const pager = document.querySelector('[data-project-pager]');
    const pagerSummary = pager.querySelector('[data-pager-summary]');
    const pagerPages = pager.querySelector('[data-pager-pages]');
    const pageSizeSelect = pager.querySelector('[data-pager-size]');
    const rows = [...projectList.children];
    const STORAGE_KEY = 'ost-admin-projets';
    let status = 'tous';
    let page = 1;

    const saved = (() => {
      try {
        return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}');
      } catch {
        return {};
      }
    })();
    if ([...pageSizeSelect.options].some((o) => o.value === saved.size)) {
      pageSizeSelect.value = saved.size;
    }
    const pageSize = () => Number(pageSizeSelect.value);

    function remember() {
      try {
        sessionStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ page, size: pageSizeSelect.value }),
        );
      } catch {
        // Stockage indisponible (navigation privée) : rien à garder.
      }
    }

    const matchesStatus = (row) =>
      status === 'tous' ||
      (status === 'publie' && row.dataset.published === 'oui') ||
      (status === 'masque' && row.dataset.published === 'non') ||
      (status === 'en-cours' && row.dataset.inProgress === 'oui');

    const normalize = (text) =>
      text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();

    function matchingRows() {
      const words = normalize(searchInput.value).split(/\s+/).filter(Boolean);
      return rows.filter((row) => {
        const text = (row.dataset.normalized ??= normalize(
          row.dataset.searchText,
        ));
        return matchesStatus(row) && words.every((word) => text.includes(word));
      });
    }

    /** Numéros affichés : 1 … 4 5 6 … 14 (null = points de suspension). */
    function pageNumbers(current, total) {
      const wanted = new Set([1, total, current - 1, current, current + 1]);
      const numbers = [...wanted]
        .filter((n) => n >= 1 && n <= total)
        .sort((a, b) => a - b);
      return numbers.flatMap((n, i) =>
        i > 0 && n - numbers[i - 1] > 1 ? [null, n] : [n],
      );
    }

    function pagerButton(label, target, options = {}) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `admin-pager__button${options.className ?? ''}`;
      button.innerHTML = label;
      if (options.ariaLabel)
        button.setAttribute('aria-label', options.ariaLabel);
      if (options.current) button.setAttribute('aria-current', 'page');
      button.disabled = Boolean(options.disabled);
      button.dataset.page = String(target);
      button.addEventListener('click', () => turnTo(target));
      return button;
    }

    /** Change de page en gardant la barre de pagination sous la souris. */
    function turnTo(target, afterRender) {
      const before = pager.getBoundingClientRect().top;
      goTo(target);
      afterRender?.();
      window.scrollBy({
        top: pager.getBoundingClientRect().top - before,
        behavior: 'instant',
      });
    }

    function render() {
      const matches = matchingRows();
      const size = pageSize();
      const totalPages = Math.max(1, Math.ceil(matches.length / size));
      page = Math.min(Math.max(1, page), totalPages);
      const start = (page - 1) * size;
      const shown = new Set(matches.slice(start, start + size));
      for (const row of rows) row.hidden = !shown.has(row);

      emptyState.hidden = matches.length > 0;
      pager.hidden = matches.length === 0;
      const filtered =
        matches.length === rows.length ? '' : ` (filtrés sur ${rows.length})`;
      pagerSummary.textContent = `${start + 1}–${start + shown.size} sur ${matches.length} projet${matches.length > 1 ? 's' : ''}${filtered}`;

      const icon = (name) =>
        `<svg aria-hidden="true"><use href="/public/images/admin-icons.svg#${name}"></use></svg>`;
      pagerPages.replaceChildren(
        pagerButton(icon('back'), page - 1, {
          className: ' admin-pager__button--arrow',
          ariaLabel: 'Page précédente',
          disabled: page === 1,
        }),
        ...pageNumbers(page, totalPages).map((n) => {
          if (n === null) {
            const gap = document.createElement('span');
            gap.className = 'admin-pager__gap';
            gap.textContent = '…';
            return gap;
          }
          return pagerButton(String(n), n, {
            className: n === page ? ' is-current' : '',
            ariaLabel: `Page ${n}`,
            current: n === page,
          });
        }),
        pagerButton(icon('back'), page + 1, {
          className: ' admin-pager__button--arrow admin-pager__button--next',
          ariaLabel: 'Page suivante',
          disabled: page === totalPages,
        }),
      );
      remember();
    }

    function goTo(target) {
      page = target;
      render();
    }

    /* Actions sans rechargement : déplacer, masquer ou publier. */
    const countOutputs = Object.fromEntries(
      [...document.querySelectorAll('[data-count]')].map((el) => [
        el.dataset.count,
        el,
      ]),
    );

    function refreshRows() {
      rows.forEach((row, index) => {
        row.querySelector('[data-row-number]').textContent = String(index + 1);
        const first = index === 0;
        row.querySelector('[name="sens"][value="haut"]').disabled = first;
        row.querySelector('[name="sens"][value="debut"]').disabled = first;
        row.querySelector('[name="sens"][value="bas"]').disabled =
          index === rows.length - 1;
      });
      const published = rows.filter((r) => r.dataset.published === 'oui');
      countOutputs.tous.textContent = String(rows.length);
      countOutputs.publie.textContent = String(published.length);
      countOutputs.masque.textContent = String(rows.length - published.length);
    }

    /** Repère passager : montre le projet modifié, puis s'efface. */
    const HIGHLIGHT_MS = 1500;
    let highlightTimer = 0;
    function highlight(row) {
      clearTimeout(highlightTimer);
      rows.forEach((other) => other.classList.remove('is-highlighted'));
      row.classList.add('is-highlighted');
      highlightTimer = setTimeout(
        () => row.classList.remove('is-highlighted'),
        HIGHLIGHT_MS,
      );
    }

    const titleOf = (row) =>
      row.querySelector('.admin-member__name').textContent;

    /** Place une ligne au rang `to` de la liste complète. */
    function placeRow(row, to) {
      rows.splice(rows.indexOf(row), 1);
      rows.splice(to, 0, row);
      projectList.insertBefore(row, rows[to + 1] ?? null);
      refreshRows();
      highlight(row);
    }

    function moveRow(row, direction) {
      const from = rows.indexOf(row);
      const to = {
        haut: from - 1,
        bas: from + 1,
        debut: 0,
        fin: rows.length - 1,
      }[direction];
      // La page ne défile pas : seul le projet change de place.
      placeRow(row, to);
      render();
      const title = titleOf(row);
      if (row.hidden) {
        const rowPage = Math.floor(to / pageSize()) + 1;
        showStatus(`« ${title} » est maintenant en page ${rowPage}.`, false);
      } else if (direction === 'debut') {
        showStatus(`« ${title} » est maintenant en tête de liste.`, false);
      } else {
        showStatus('Ordre enregistré.', false);
      }
    }

    function togglePublished(row, button) {
      const published = button.value === 'oui';
      const title = titleOf(row);
      row.dataset.published = published ? 'oui' : 'non';
      row.classList.toggle('is-hidden', !published);
      const status = row.querySelector('[data-publish-status]');
      status.className = `admin-status ${published ? 'admin-status--ok' : 'admin-status--muted'}`;
      status.textContent = published ? 'En ligne' : 'Masqué';
      button.value = published ? 'non' : 'oui';
      button.title = published ? 'Masquer du site' : 'Publier sur le site';
      button.setAttribute(
        'aria-label',
        `${published ? 'Masquer' : 'Publier'} ${title}`,
      );
      button.classList.toggle('admin-icon-button--muted', !published);
      button
        .querySelector('use')
        .setAttribute(
          'href',
          `/public/images/admin-icons.svg#${published ? 'eye' : 'eye-off'}`,
        );
      const link = row.querySelector('[data-view-link]');
      link.href = published
        ? link.dataset.publicHref
        : link.dataset.previewHref;
      link.title = published ? 'Voir sur le site' : 'Aperçu';
      link.setAttribute('aria-label', `${link.title} : ${title}`);
      refreshRows();
      highlight(row);
      showStatus(
        published ? 'Projet publié sur le site.' : 'Projet masqué du site.',
        false,
      );
    }

    /** Enregistre l'action d'une ligne, puis l'applique à la liste affichée. */
    async function submitAction(row, url, body, apply) {
      row.classList.add('is-busy');
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (response.status === 401) {
          window.location.assign('/admin/connexion');
          return;
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        apply();
      } catch (error) {
        console.error('[projets]', error);
        showStatus(
          "L'action n'a pas pu être enregistrée : la page va être rechargée.",
          true,
        );
        setTimeout(() => window.location.reload(), 2000);
      } finally {
        row.classList.remove('is-busy');
      }
    }

    projectList.addEventListener('click', (event) => {
      const button = event.target.closest('button[formaction]');
      if (!button || !['sens', 'publie'].includes(button.name)) return;
      // La suppression (confirmation) garde l'envoi classique du formulaire.
      event.preventDefault();
      const row = button.closest('.admin-project-row');
      if (row.classList.contains('is-busy')) return;
      submitAction(
        row,
        button.formAction,
        { [button.name]: button.value },
        () => {
          if (button.name === 'sens') moveRow(row, button.value);
          else togglePublished(row, button);
        },
      );
    });

    /* Glisser-déposer : la ligne suit la souris, l'ordre est enregistré au
     * dépôt. Échap ou un dépôt hors de la liste annule. S'arrêter sur un
     * bouton de pagination ouvre la page, pour déplacer un projet plus loin. */
    const PAGE_HOVER_MS = 600;
    let drag = null;

    for (const row of rows) {
      row.draggable = true;
      // Sinon le navigateur glisse l'image ou le lien à la place de la ligne.
      row.querySelectorAll('img, a').forEach((el) => (el.draggable = false));
    }

    projectList.addEventListener('dragstart', (event) => {
      const row = event.target.closest('.admin-project-row');
      // Un enregistrement à la fois : l'ordre affiché reste celui du site.
      if (!row || projectList.querySelector('.is-busy')) {
        event.preventDefault();
        return;
      }
      drag = { row, page, dropped: false, hovered: null, timer: 0 };
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', titleOf(row));
      requestAnimationFrame(() => drag?.row.classList.add('is-dragging'));
    });

    projectList.addEventListener('dragover', (event) => {
      if (!drag) return;
      event.preventDefault();
      const target = event.target.closest('.admin-project-row');
      if (!target || target === drag.row) return;
      const { top, height } = target.getBoundingClientRect();
      const after = event.clientY > top + height / 2;
      projectList.insertBefore(drag.row, after ? target.nextSibling : target);
    });

    projectList.addEventListener('drop', (event) => {
      if (!drag) return;
      event.preventDefault();
      drag.dropped = true;
    });

    function leavePagerButton() {
      if (!drag) return;
      clearTimeout(drag.timer);
      drag.hovered?.classList.remove('is-drop-hover');
      drag.hovered = null;
    }

    pager.addEventListener('dragover', (event) => {
      if (!drag) return;
      const button = event.target.closest('[data-page]');
      if (button === drag.hovered) return;
      leavePagerButton();
      if (!button || button.disabled) return;
      const target = Number(button.dataset.page);
      if (target === page) return;
      drag.hovered = button;
      button.classList.add('is-drop-hover');
      drag.timer = setTimeout(() => {
        leavePagerButton();
        turnTo(target, () => {
          // La ligne glissée suit sur la page ouverte, en bas : près de la souris.
          const last = rows.findLast((row) => !row.hidden && row !== drag.row);
          drag.row.hidden = false;
          last?.after(drag.row);
        });
      }, PAGE_HOVER_MS);
    });
    pager.addEventListener('dragleave', (event) => {
      if (!pager.contains(event.relatedTarget)) leavePagerButton();
    });

    /**
     * Ligne affichée servant de repère au dépôt, et côté où placer `row` ;
     * null si elle n'a pas bougé. Les écarts sont mesurés dans la liste
     * filtrée : deux voisins à l'écran peuvent être éloignés sur le site.
     */
    function dropAnchor(row) {
      const matches = matchingRows();
      const visible = [...projectList.children].filter((el) => !el.hidden);
      const at = visible.indexOf(row);
      const previous = visible[at - 1];
      const next = visible[at + 1];
      const gap = (other) => matches.indexOf(other) - matches.indexOf(row);
      const afterPrevious =
        previous && (gap(previous) > 0 || (!next && gap(previous) < -1));
      if (afterPrevious) return { anchor: previous, side: 'apres' };
      const beforeNext =
        next && (gap(next) < 0 || (!previous && gap(next) > 1));
      return beforeNext ? { anchor: next, side: 'avant' } : null;
    }

    projectList.addEventListener('dragend', () => {
      if (!drag) return;
      leavePagerButton();
      const { row, page: initialPage, dropped } = drag;
      drag = null;
      row.classList.remove('is-dragging');

      const move = dropped ? dropAnchor(row) : null;
      if (!move) {
        projectList.insertBefore(row, rows[rows.indexOf(row) + 1] ?? null);
        goTo(initialPage);
        return;
      }

      const { anchor, side } = move;
      submitAction(
        row,
        `/admin/projets/${encodeURIComponent(row.dataset.slug)}/deplacer`,
        { [side]: anchor.dataset.slug },
        () => {
          const others = rows.filter((other) => other !== row);
          placeRow(row, others.indexOf(anchor) + (side === 'apres' ? 1 : 0));
          goTo(Math.floor(matchingRows().indexOf(row) / pageSize()) + 1);
          row.scrollIntoView({ block: 'nearest' });
          showStatus(
            `« ${titleOf(row)} » est maintenant en position ${rows.indexOf(row) + 1}.`,
            false,
          );
        },
      );
    });

    // Toute nouvelle recherche repart de la première page.
    searchInput.addEventListener('input', () => goTo(1));
    pageSizeSelect.addEventListener('change', () => goTo(1));
    filterButtons.forEach((button) =>
      button.addEventListener('click', () => {
        status = button.dataset.projectFilter;
        filterButtons.forEach((other) => {
          const active = other === button;
          other.classList.toggle('is-active', active);
          other.setAttribute('aria-pressed', String(active));
        });
        goTo(1);
      }),
    );

    // Projet ciblé après une action (#projet-…) : sa page, mis en évidence.
    const target = window.location.hash
      ? document.getElementById(
          decodeURIComponent(window.location.hash.slice(1)),
        )
      : null;
    if (target?.parentElement === projectList) {
      goTo(Math.floor(rows.indexOf(target) / pageSize()) + 1);
      highlight(target);
      target.scrollIntoView({ block: 'center' });
    } else {
      goTo(Number(saved.page) || 1);
    }
  }

  /* ---------- Libellé de catégorie : bouton visible après modification ---------- */
  document.querySelectorAll('[data-choice-input]').forEach((input) => {
    const save = input.form.querySelector('[data-choice-save]');
    const initial = input.value;
    const sync = () =>
      save.classList.toggle('is-visible', input.value.trim() !== initial);
    input.addEventListener('input', sync);
    sync();
  });

  /* ---------- Adresse de la fiche, déduite du titre ---------- */
  const slugInput = document.querySelector('[data-slug]');
  const slugSource = document.querySelector('[data-slug-source]');
  if (slugInput && slugSource && !slugInput.hasAttribute('data-slug-locked')) {
    const slugify = (text) =>
      text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/œ/gi, 'oe')
        .replace(/æ/gi, 'ae')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 100);
    // Saisie manuelle de l'adresse : elle ne suit plus le titre.
    let manual = slugInput.value.trim() !== '';
    slugInput.addEventListener('input', () => {
      manual = slugInput.value.trim() !== '';
    });
    slugSource.addEventListener('input', () => {
      if (!manual) slugInput.value = slugify(slugSource.value);
    });
  }

  /* ---------- Partenaires : un nom = une étiquette ---------- */
  /*
   * Le <textarea> (un nom par ligne) reste la valeur envoyée ; il est
   * remplacé à l'écran par des étiquettes et un champ avec suggestions.
   */
  document.querySelectorAll('textarea[data-tags]').forEach((textarea) => {
    const values = () =>
      textarea.value
        .split('\n')
        .map((value) => value.trim())
        .filter(Boolean);
    const widget = document.createElement('div');
    widget.className = 'admin-tags';
    const list = document.createElement('ul');
    list.className = 'admin-tags__list';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'admin-tags__input';
    input.setAttribute('list', `liste-${textarea.dataset.tags}`);
    input.placeholder = 'Ajouter un nom…';
    input.autocomplete = 'off';
    const describedBy = textarea.getAttribute('aria-describedby');
    if (describedBy) input.setAttribute('aria-describedby', describedBy);
    // Le <label> englobant nomme le <textarea> masqué : nom repris ici.
    const label = textarea
      .closest('.admin-field')
      ?.querySelector('.admin-field__label')?.textContent;
    if (label) input.setAttribute('aria-label', label);
    widget.append(list, input);
    textarea.hidden = true;
    textarea.after(widget);

    function render() {
      list.replaceChildren(
        ...values().map((value, index) => {
          const item = document.createElement('li');
          item.className = 'admin-tag';
          const text = document.createElement('span');
          text.textContent = value;
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'admin-tag__remove';
          remove.setAttribute('aria-label', `Retirer ${value}`);
          remove.innerHTML =
            '<svg aria-hidden="true"><use href="/public/images/admin-icons.svg#close"></use></svg>';
          remove.addEventListener('click', () => {
            textarea.value = values()
              .filter((_, i) => i !== index)
              .join('\n');
            render();
            input.focus();
          });
          item.append(text, remove);
          return item;
        }),
      );
    }

    function commit() {
      const value = input.value.replace(/\s+/g, ' ').trim();
      input.value = '';
      if (!value) return;
      const current = values();
      if (!current.some((item) => item.toLowerCase() === value.toLowerCase())) {
        textarea.value = [...current, value].join('\n');
        render();
      }
    }

    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ',') {
        event.preventDefault();
        commit();
      } else if (event.key === 'Backspace' && input.value === '') {
        const current = values();
        if (current.length === 0) return;
        textarea.value = current.slice(0, -1).join('\n');
        render();
      }
    });
    // Choix dans les suggestions (événement « input » sans touche Entrée).
    input.addEventListener('change', commit);
    input.addEventListener('blur', commit);
    widget.addEventListener('click', (event) => {
      if (event.target === widget || event.target === list) input.focus();
    });
    render();
  });

  /* ---------- Galerie : ordre, retrait, nouvelles photos ---------- */
  const gallery = document.querySelector('[data-gallery]');
  if (gallery) {
    const form = gallery.closest('form');
    const count = document.querySelector('[data-gallery-count]');
    const newList = document.querySelector('[data-gallery-new]');
    const fileInput = document.querySelector('[data-gallery-input]');
    const dropzone = document.querySelector('[data-dropzone]');
    const maxFiles = Number(fileInput.dataset.maxFiles);
    /** Grand côté maximal des photos envoyées (affichage plein écran). */
    const MAX_SIDE = 2400;
    let added = [];

    function updateCount() {
      const kept = gallery.querySelectorAll(
        '[data-gallery-item]:not(.is-removed)',
      ).length;
      count.textContent = String(kept + added.length);
    }

    gallery.addEventListener('change', (event) => {
      const checkbox = event.target.closest('input[name="galleryRemove"]');
      if (!checkbox) return;
      checkbox
        .closest('[data-gallery-item]')
        .classList.toggle('is-removed', checkbox.checked);
      updateCount();
    });

    /* Glisser-déposer dans la grille (l'ordre des champs cachés suit). */
    let dragged = null;
    for (const item of gallery.children) item.draggable = true;
    gallery.addEventListener('dragstart', (event) => {
      dragged = event.target.closest('[data-gallery-item]');
      if (!dragged) return;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', '');
      requestAnimationFrame(() => dragged.classList.add('is-dragging'));
    });
    gallery.addEventListener('dragover', (event) => {
      if (!dragged) return;
      const target = event.target.closest('[data-gallery-item]');
      if (!target || target === dragged) return;
      event.preventDefault();
      const { left, width } = target.getBoundingClientRect();
      const after = event.clientX > left + width / 2;
      gallery.insertBefore(dragged, after ? target.nextSibling : target);
    });
    gallery.addEventListener('drop', (event) => {
      if (dragged) event.preventDefault();
    });
    gallery.addEventListener('dragend', () => {
      dragged?.classList.remove('is-dragging');
      dragged = null;
    });

    /* Nouvelles photos : aperçu, retrait, envoi groupé. */
    function renderAdded() {
      newList
        .querySelectorAll('img')
        .forEach((img) => URL.revokeObjectURL(img.src));
      newList.replaceChildren(
        ...added.map((file, index) => {
          const item = document.createElement('li');
          item.className = 'admin-gallery__item admin-gallery__item--new';
          const img = document.createElement('img');
          img.src = URL.createObjectURL(file);
          img.alt = file.name;
          const badge = document.createElement('span');
          badge.className = 'admin-gallery__badge';
          badge.textContent = 'Nouvelle';
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'admin-gallery__remove';
          remove.title = 'Ne pas ajouter';
          remove.innerHTML =
            '<svg aria-hidden="true"><use href="/public/images/admin-icons.svg#close"></use></svg>';
          remove.setAttribute('aria-label', `Ne pas ajouter ${file.name}`);
          remove.addEventListener('click', () => {
            added = added.filter((_, i) => i !== index);
            renderAdded();
          });
          item.append(img, badge, remove);
          return item;
        }),
      );
      newList.hidden = added.length === 0;
      setFiles(fileInput, added);
      updateCount();
    }

    function addFiles(files) {
      const images = [...files].filter((file) =>
        /^image\/(jpeg|png|webp)$/.test(file.type),
      );
      if (images.length < files.length) {
        window.alert('Seules les images JPEG, PNG ou WebP sont ajoutées.');
      }
      added = [...added, ...images];
      if (added.length > maxFiles) {
        window.alert(
          `${maxFiles} photos au maximum par enregistrement : les suivantes sont ignorées.`,
        );
        added = added.slice(0, maxFiles);
      }
      renderAdded();
    }

    fileInput.addEventListener('change', () => {
      // Le champ est réécrit par renderAdded : on lit la sélection d'abord.
      const files = [...fileInput.files];
      setFiles(fileInput, added);
      addFiles(files);
    });
    for (const type of ['dragenter', 'dragover']) {
      dropzone.addEventListener(type, (event) => {
        if (!event.dataTransfer?.types.includes('Files')) return;
        event.preventDefault();
        dropzone.classList.add('is-over');
      });
    }
    dropzone.addEventListener('dragleave', () =>
      dropzone.classList.remove('is-over'),
    );
    dropzone.addEventListener('drop', (event) => {
      event.preventDefault();
      dropzone.classList.remove('is-over');
      addFiles(event.dataTransfer?.files ?? []);
    });

    /** Photo réduite à MAX_SIDE px (JPEG), ou telle quelle si elle est petite. */
    async function shrink(file) {
      const bitmap = await createImageBitmap(file);
      const ratio = MAX_SIDE / Math.max(bitmap.width, bitmap.height);
      if (ratio >= 1 && file.size < 1.5 * 1024 * 1024) return file;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * Math.min(1, ratio));
      canvas.height = Math.round(bitmap.height * Math.min(1, ratio));
      const context = canvas.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await canvasToJpeg(canvas, 0.85);
      return new File([blob], file.name.replace(/\.\w+$/, '.jpg'), {
        type: 'image/jpeg',
      });
    }

    beforeSubmit(form, {
      needed: () => added.length > 0,
      run: async () => {
        const files = [];
        for (const file of added) {
          files.push(await shrink(file).catch(() => file));
        }
        setFiles(fileInput, files);
      },
    });
  }

  /* ---------- Localisation : recherche de lieu et carte ---------- */
  const locationCard = document.querySelector('[data-location]');
  if (locationCard) {
    const latInput = locationCard.querySelector('[data-lat]');
    const lngInput = locationCard.querySelector('[data-lng]');
    const mapElement = locationCard.querySelector('[data-location-map]');
    const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
    const FRANCE = { center: [-1.2, 47.6], zoom: 5.3 };
    const POINT_ZOOM = 13;
    let map = null;
    let marker = null;

    const parse = (text) => Number(text.trim().replace(',', '.'));
    function currentPoint() {
      if (!latInput.value.trim() || !lngInput.value.trim()) return null;
      const lat = parse(latInput.value);
      const lng = parse(lngInput.value);
      return Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        Math.abs(lat) <= 90 &&
        Math.abs(lng) <= 180
        ? { lat, lng }
        : null;
    }

    function placeMarker(point, { fly = false } = {}) {
      if (!map) return;
      if (!point) {
        marker?.remove();
        marker = null;
        return;
      }
      if (!marker) {
        marker = new window.maplibregl.Marker({
          color: '#0086cb',
          draggable: true,
        })
          .setLngLat([point.lng, point.lat])
          .addTo(map);
        marker.on('dragend', () => {
          const { lat, lng } = marker.getLngLat();
          setPoint({ lat, lng });
        });
      } else {
        marker.setLngLat([point.lng, point.lat]);
      }
      if (fly) {
        map.flyTo({
          center: [point.lng, point.lat],
          zoom: Math.max(map.getZoom(), POINT_ZOOM),
        });
      }
    }

    /** 5 décimales : précision d'un mètre environ. */
    function setPoint(point, options) {
      latInput.value = point.lat.toFixed(5);
      lngInput.value = point.lng.toFixed(5);
      placeMarker(point, options);
    }

    if (window.maplibregl) {
      const point = currentPoint();
      mapElement.hidden = false;
      map = new window.maplibregl.Map({
        container: mapElement,
        style: STYLE_URL,
        center: point ? [point.lng, point.lat] : FRANCE.center,
        zoom: point ? POINT_ZOOM : FRANCE.zoom,
        attributionControl: { compact: true },
        cooperativeGestures: true,
      });
      map.addControl(
        new window.maplibregl.NavigationControl({ showCompass: false }),
      );
      map.on('click', (event) => setPoint(event.lngLat));
      placeMarker(point);
    }

    for (const input of [latInput, lngInput]) {
      input.addEventListener('change', () =>
        placeMarker(currentPoint(), { fly: true }),
      );
    }
    locationCard
      .querySelector('[data-location-clear]')
      .addEventListener('click', () => {
        latInput.value = '';
        lngInput.value = '';
        placeMarker(null);
      });

    /* Recherche de lieu : géocodeur de l'IGN (Géoplateforme), sans clé. */
    const place = locationCard.querySelector('[data-place]');
    const placeInput = place.querySelector('[data-place-input]');
    const placeList = place.querySelector('[data-place-list]');
    const GEOCODER_URL = 'https://data.geopf.fr/geocodage/search';
    let results = [];
    let active = -1;
    let timer = null;
    let request = null;
    place.hidden = false;

    function closeList() {
      placeList.hidden = true;
      placeInput.setAttribute('aria-expanded', 'false');
      placeInput.removeAttribute('aria-activedescendant');
      active = -1;
    }

    function highlight(index) {
      active = index;
      [...placeList.children].forEach((option, i) =>
        option.setAttribute('aria-selected', String(i === index)),
      );
      if (index >= 0) {
        placeInput.setAttribute('aria-activedescendant', `lieu-${index}`);
      }
    }

    function choose(index) {
      const result = results[index];
      if (!result) return;
      placeInput.value = result.label;
      closeList();
      setPoint(result, { fly: true });
    }

    function renderResults() {
      placeList.replaceChildren(
        ...results.map((result, index) => {
          const option = document.createElement('li');
          option.id = `lieu-${index}`;
          option.setAttribute('role', 'option');
          option.setAttribute('aria-selected', 'false');
          option.className = 'admin-place__option';
          const label = document.createElement('span');
          label.textContent = result.label;
          const context = document.createElement('span');
          context.className = 'admin-place__context';
          context.textContent = result.context ?? '';
          option.append(label, context);
          option.addEventListener('mousedown', (event) => {
            event.preventDefault();
            choose(index);
          });
          return option;
        }),
      );
      placeList.hidden = results.length === 0;
      placeInput.setAttribute('aria-expanded', String(results.length > 0));
      active = -1;
    }

    placeInput.addEventListener('input', () => {
      clearTimeout(timer);
      request?.abort();
      const text = placeInput.value.trim();
      if (text.length < 3) {
        results = [];
        closeList();
        return;
      }
      timer = setTimeout(async () => {
        request = new AbortController();
        try {
          const params = new URLSearchParams({
            q: text,
            autocomplete: '1',
            limit: '5',
          });
          const response = await fetch(`${GEOCODER_URL}?${params}`, {
            signal: request.signal,
          });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const data = await response.json();
          results = data.features.map(({ properties, geometry }) => ({
            label: properties.label,
            context: properties.context,
            lat: geometry.coordinates[1],
            lng: geometry.coordinates[0],
          }));
          renderResults();
        } catch (error) {
          if (error.name !== 'AbortError') console.error('[lieu]', error);
        }
      }, 250);
    });

    placeInput.addEventListener('keydown', (event) => {
      if (placeList.hidden) {
        // Entrée dans la recherche : jamais l'envoi du formulaire.
        if (event.key === 'Enter') event.preventDefault();
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        highlight((active + 1) % results.length);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        highlight((active - 1 + results.length) % results.length);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        choose(active >= 0 ? active : 0);
      } else if (event.key === 'Escape') {
        closeList();
      }
    });
    placeInput.addEventListener('blur', closeList);
  }
})();
