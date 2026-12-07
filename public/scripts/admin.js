/*
 * Administration : onglets des sections, recherche, horloge, confirmations,
 * enregistrement immédiat de la disposition, dépôt de photo et
 * réordonnancement par glisser-déposer. Tout fonctionne aussi sans
 * JavaScript (sections les unes sous les autres, boutons ↑ ↓, « Enregistrer »).
 */
(() => {
  'use strict';

  /* ---------- Horloge du menu latéral ---------- */
  const clock = document.querySelector('[data-clock]');
  if (clock) {
    const time = clock.querySelector('[data-clock-time]');
    const date = clock.querySelector('[data-clock-date]');
    const tick = () => {
      const now = new Date();
      time.textContent = now.toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const text = now.toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
      date.textContent = text.charAt(0).toUpperCase() + text.slice(1);
    };
    tick();
    setInterval(tick, 30_000);
  }

  /* ---------- Message de confirmation qui s'efface ---------- */
  document.querySelectorAll('[data-toast]').forEach((toast) => {
    setTimeout(() => toast.classList.add('is-hidden'), 4000);
    toast.addEventListener('transitionend', () => toast.remove());
  });

  /* ---------- Confirmation avant suppression ---------- */
  document.addEventListener('submit', (event) => {
    const message = event.target.dataset?.confirm;
    if (message && !window.confirm(message)) event.preventDefault();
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

  /* ---------- Photo : aperçu et dépôt par glisser ---------- */
  const photoInput = document.querySelector('[data-photo-input]');
  if (photoInput) {
    const preview = document.querySelector('[data-photo-preview]');
    const empty = document.querySelector('[data-photo-empty]');
    const change = document.querySelector('[data-photo-change]');
    const dropzone = document.querySelector('[data-dropzone]');
    const maxBytes = Number(photoInput.dataset.maxMb) * 1024 * 1024;

    photoInput.addEventListener('change', () => {
      const file = photoInput.files?.[0];
      photoInput.setCustomValidity(
        file && file.size > maxBytes
          ? `Photo trop lourde (${photoInput.dataset.maxMb} Mo maximum).`
          : '',
      );
      photoInput.reportValidity();
      if (!file) return;
      if (preview.src.startsWith('blob:')) URL.revokeObjectURL(preview.src);
      preview.src = URL.createObjectURL(file);
      preview.hidden = false;
      empty.hidden = true;
      change.hidden = false;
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
      if (!event.dataTransfer?.files.length) return;
      photoInput.files = event.dataTransfer.files;
      photoInput.dispatchEvent(new Event('change'));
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

  /** Taille de la ligne n : la dernière valeur de la disposition se répète. */
  const rowSize = (rows, index) => rows[Math.min(index, rows.length - 1)];

  /** Met à jour boutons ↑ ↓, repères « Ligne n » et aperçu après un déplacement. */
  function refresh(list) {
    const items = [...list.children];
    const rows = list.dataset.rows.split(',').map(Number);
    const grouped = [];
    let start = 0;
    while (start < items.length) {
      const size = rowSize(rows, grouped.length);
      grouped.push({ size, items: items.slice(start, start + size) });
      start += size;
    }
    items.forEach((item, index) => {
      item.querySelector('[data-move="-1"]').disabled = index === 0;
      item.querySelector('[data-move="1"]').disabled =
        index === items.length - 1;
    });
    grouped.forEach((row, index) => {
      row.items.forEach((item) => {
        const badge = item.querySelector('[data-row-badge]');
        badge.textContent = `Ligne ${index + 1}`;
        badge.className = `admin-status admin-status--row-${index + 1}`;
      });
    });
    const preview = document.querySelector(
      `[data-preview="${list.dataset.section}"]`,
    );
    if (!preview) return;
    preview.querySelectorAll('.admin-preview__row').forEach((line, index) => {
      const cells = line.querySelector('.admin-preview__cells');
      cells.replaceChildren(
        ...grouped[index].items.map((item) => {
          const cell = document.createElement('span');
          cell.className = 'admin-preview__cell';
          cell.textContent = item.querySelector(
            '.admin-member__name',
          ).textContent;
          cell.title = cell.textContent;
          return cell;
        }),
      );
    });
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
    document.querySelector('[data-order-status]')?.remove();
    const status = document.createElement('p');
    status.dataset.orderStatus = '';
    status.setAttribute('role', 'status');
    status.className = `admin-toast ${isError ? 'admin-toast--error' : 'admin-toast--success'}`;
    status.textContent = message;
    document.querySelector('.admin-main').prepend(status);
    if (!isError) {
      setTimeout(() => status.classList.add('is-hidden'), 3000);
      status.addEventListener('transitionend', () => status.remove());
    }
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
