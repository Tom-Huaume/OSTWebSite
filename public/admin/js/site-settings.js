/*
 * Réglages de l'accueil, de la page Contact et de l'apparence du site
 * (administration).
 *
 * Le formulaire est construit à partir du schéma envoyé par le serveur
 * (site-settings.schema.ts). Aperçu :
 * - accueil, contact : chaque modification est rendue par le serveur avec le
 *   vrai gabarit, puis affichée : la page y apparaît telle qu'elle sera publiée ;
 * - apparence : une vraie page du site est affichée, et chaque modification
 *   y remplace les variables CSS (générées par le serveur) et le logo.
 * Rien n'est enregistré avant « Enregistrer ».
 */
(() => {
  'use strict';

  const root = document.querySelector('[data-site-settings]');
  if (!root) return;

  const config = JSON.parse(root.dataset.config);
  let value = JSON.parse(root.dataset.value);
  let version = config.version;
  let savedJson = JSON.stringify(value);
  const past = [];
  let lastKey = null;
  let lastAt = 0;

  const ICONS = '/public/images/admin-icons.svg';
  const icon = (name) =>
    `<svg aria-hidden="true"><use href="${ICONS}#${name}"></use></svg>`;

  /** Création d'élément : h('div', { class: 'x', onclick: fn }, enfants…). */
  function h(tag, attributes = {}, ...children) {
    const element = document.createElement(tag);
    for (const [key, attr] of Object.entries(attributes)) {
      if (attr === undefined || attr === null || attr === false) continue;
      if (key.startsWith('on')) element.addEventListener(key.slice(2), attr);
      else if (key === 'html') element.innerHTML = attr;
      else element.setAttribute(key, attr === true ? '' : String(attr));
    }
    element.append(
      ...children
        .flat()
        .filter((child) => child !== null && child !== undefined),
    );
    return element;
  }

  const getPath = (object, path) =>
    path.split('.').reduce((current, key) => current?.[key], object);

  function setPath(object, path, next) {
    const keys = path.split('.');
    const last = keys.pop();
    let target = object;
    for (const key of keys) {
      target[key] ??= {};
      target = target[key];
    }
    target[last] = next;
  }

  /* ================= Modifications et historique ================= */

  /** Saisies successives d'un même champ : une seule étape d'annulation. */
  function change(path, next) {
    const before = JSON.stringify(value);
    const copy = structuredClone(value);
    setPath(copy, path, next);
    if (JSON.stringify(copy) === before) return;
    const now = Date.now();
    if (!(path === lastKey && now - lastAt < 1000)) {
      past.push(before);
      if (past.length > 100) past.shift();
    }
    lastKey = path;
    lastAt = now;
    value = copy;
    updateBar();
    schedulePreview();
  }

  function undo() {
    if (past.length === 0) return;
    value = JSON.parse(past.pop());
    lastKey = null;
    renderForm();
    updateBar();
    schedulePreview();
  }

  /* ================= Barre du haut ================= */

  const saveButton = root.querySelector('[data-se-save]');
  const saveState = root.querySelector('[data-se-save-state]');
  const undoButton = root.querySelector('[data-se-undo]');
  const isDirty = () => JSON.stringify(value) !== savedJson;

  function updateBar() {
    const dirty = isDirty();
    saveButton.disabled = !dirty;
    undoButton.disabled = past.length === 0;
    root.classList.toggle('is-dirty', dirty);
    if (dirty) saveState.textContent = 'Modifications non enregistrées';
  }

  undoButton.addEventListener('click', undo);

  function toast(message, isError = false) {
    const box = document.querySelector('.admin-toasts');
    if (!box) return;
    const item = h(
      'p',
      {
        class: `admin-toast admin-toast--${isError ? 'error' : 'success'}`,
        role: isError ? 'alert' : 'status',
      },
      message,
    );
    box.append(item);
    setTimeout(
      () => {
        item.classList.add('is-hidden');
        setTimeout(() => item.remove(), 350);
      },
      isError ? 7000 : 2500,
    );
  }

  let saving = false;

  async function save() {
    if (saving || !isDirty()) return;
    saving = true;
    saveButton.disabled = true;
    saveState.textContent = 'Enregistrement…';
    try {
      const response = await fetch(config.urls.save, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: value, version }),
      });
      if (response.status === 401) {
        toast(
          'Session expirée : reconnectez-vous dans un autre onglet, puis enregistrez.',
          true,
        );
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        saveState.textContent = 'Non enregistré';
        toast(data.message ?? "L'enregistrement a échoué.", true);
        return;
      }
      version = data.version;
      savedJson = JSON.stringify(value);
      const time = new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      saveState.textContent = `Enregistré à ${time}`;
      toast('Réglages enregistrés : la page est à jour sur le site.');
    } catch (error) {
      console.error('[enregistrement]', error);
      saveState.textContent = 'Non enregistré';
      toast("L'enregistrement a échoué (connexion ?).", true);
    } finally {
      saving = false;
      updateBar();
    }
  }

  saveButton.addEventListener('click', save);
  window.addEventListener('beforeunload', (event) => {
    if (!isDirty()) return;
    event.preventDefault();
    event.returnValue = '';
  });

  /* ================= Formulaire ================= */

  const form = root.querySelector('[data-se-form]');
  let fieldCount = 0;
  /** Section ouverte (gardée quand le formulaire est reconstruit). */
  const openSections = new Set([config.schema[0]?.id]);

  function renderForm() {
    const scroll = form.scrollTop;
    form.replaceChildren(
      ...config.schema.map((section) => {
        const details = h(
          'details',
          {
            class: 'se-section',
            open: openSections.has(section.id),
            ontoggle: () => {
              if (details.open) openSections.add(section.id);
              else openSections.delete(section.id);
            },
          },
          h(
            'summary',
            { class: 'se-section__head' },
            h('span', { class: 'se-section__icon', html: icon(section.icon) }),
            h('span', { class: 'se-section__title' }, section.title),
            section.toggle ? sectionToggle(section) : null,
            h('span', { class: 'se-section__chevron', html: icon('chevron') }),
          ),
          h(
            'div',
            { class: 'se-section__body' },
            section.description
              ? h('p', { class: 'pe-hint' }, section.description)
              : null,
            section.fields.map((field) =>
              fieldControl(field, getPath(value, field.name), (next) =>
                change(field.name, next),
              ),
            ),
          ),
        );
        if (section.toggle && getPath(value, section.toggle) === false) {
          details.classList.add('is-off');
        }
        return details;
      }),
    );
    form.scrollTop = scroll;
  }

  /** Case « Affichée » dans l'en-tête d'une section. */
  function sectionToggle(section) {
    const shown = getPath(value, section.toggle) !== false;
    return h(
      'label',
      {
        class: 'se-section__toggle',
        title: shown ? 'Section affichée sur le site' : 'Section masquée',
        onclick: (event) => event.stopPropagation(),
      },
      h('input', {
        type: 'checkbox',
        checked: shown,
        onchange: (event) => {
          change(section.toggle, event.target.checked);
          event.target
            .closest('.se-section')
            .classList.toggle('is-off', !event.target.checked);
          event.target.closest('label').title = event.target.checked
            ? 'Section affichée sur le site'
            : 'Section masquée';
        },
      }),
      h('span', { class: 'admin-switch__track', 'aria-hidden': 'true' }),
      h(
        'span',
        { class: 'visually-hidden' },
        `Afficher la section ${section.title}`,
      ),
    );
  }

  /** Champ d'après sa description ; `set` reçoit la nouvelle valeur. */
  function fieldControl(field, current, set) {
    const id = `se-champ-${++fieldCount}`;
    const wrap = (control, { labelFor = true } = {}) =>
      h(
        'div',
        { class: 'admin-field pe-field' },
        h(
          labelFor ? 'label' : 'span',
          { class: 'admin-field__label', for: labelFor ? id : null },
          field.label,
        ),
        control,
        field.hint
          ? h('span', { class: 'admin-field__hint' }, field.hint)
          : null,
      );
    const input = (type, attrs = {}) =>
      h('input', {
        id,
        type,
        value: current ?? '',
        placeholder: field.placeholder,
        oninput: (event) => set(event.target.value),
        ...attrs,
      });

    switch (field.type) {
      case 'text':
        return wrap(input('text'));
      case 'link':
        return wrap(
          input('text', { spellcheck: 'false', autocomplete: 'off' }),
        );
      case 'email':
        return wrap(
          input('email', { spellcheck: 'false', autocomplete: 'off' }),
        );
      case 'number':
        return wrap(
          input('number', {
            min: field.min,
            max: field.max,
            step: 1,
            oninput: (event) => {
              const number = Number(event.target.value);
              if (Number.isInteger(number)) set(number);
            },
          }),
        );
      case 'textarea':
      case 'rich':
        return wrap(
          h(
            'textarea',
            {
              id,
              rows: field.type === 'rich' ? 6 : 4,
              oninput: (event) => set(event.target.value),
            },
            current ?? '',
          ),
        );
      case 'lines':
        return wrap(
          h(
            'textarea',
            {
              id,
              rows: 3,
              oninput: (event) =>
                set(
                  event.target.value
                    .split('\n')
                    .map((line) => line.trim())
                    .filter(Boolean),
                ),
            },
            (current ?? []).join('\n'),
          ),
        );
      case 'paragraphs':
        return wrap(
          h(
            'textarea',
            {
              id,
              rows: 7,
              oninput: (event) =>
                set(
                  event.target.value
                    .split(/\n\s*\n/)
                    .map((paragraph) => paragraph.trim())
                    .filter(Boolean),
                ),
            },
            (current ?? []).join('\n\n'),
          ),
        );
      case 'switch':
        return h(
          'label',
          { class: 'admin-switch pe-field' },
          h('input', {
            type: 'checkbox',
            checked: Boolean(current),
            onchange: (event) => set(event.target.checked),
          }),
          h('span', { class: 'admin-switch__track', 'aria-hidden': 'true' }),
          h(
            'span',
            { class: 'admin-switch__text' },
            h('strong', {}, field.label),
            field.hint
              ? h('span', { class: 'admin-field__hint' }, field.hint)
              : null,
          ),
        );
      case 'image':
        return wrap(imageField(current, set, field), { labelFor: false });
      case 'color':
        return wrap(colorField(id, field, current, set));
      case 'select':
        return wrap(
          h(
            'select',
            { id, onchange: (event) => set(event.target.value) },
            field.options.map((option) =>
              h(
                'option',
                { value: option.value, selected: option.value === current },
                option.label,
              ),
            ),
          ),
        );
      case 'range':
        return wrap(rangeField(id, field, current, set));
      case 'list':
        return listField(field, current ?? [], set);
      default:
        return h('p', {}, `Champ inconnu : ${field.type}`);
    }
  }

  /* ---------- Couleurs et curseurs (apparence) ---------- */

  const HEX = /^#[0-9a-f]{6}$/i;

  /** Pastille de couleur + code #rrggbb ; « automatique » si autorisé. */
  function colorField(id, field, current, set) {
    const auto = Boolean(field.emptyLabel) && !current;
    const picker = h('input', {
      type: 'color',
      class: 'se-color__swatch',
      value: HEX.test(current ?? '') ? current : '#ffffff',
      'aria-label': `${field.label} (nuancier)`,
      oninput: (event) => {
        code.value = event.target.value;
        box.classList.remove('is-auto');
        set(event.target.value);
      },
    });
    const code = h('input', {
      id,
      type: 'text',
      class: 'se-color__code',
      value: auto ? '' : (current ?? ''),
      placeholder: auto ? field.emptyLabel : '#rrggbb',
      maxlength: 7,
      spellcheck: 'false',
      autocomplete: 'off',
      oninput: (event) => {
        let next = event.target.value.trim();
        if (/^[0-9a-f]{6}$/i.test(next)) next = `#${next}`;
        if (HEX.test(next)) {
          picker.value = next.toLowerCase();
          box.classList.remove('is-auto');
          set(next.toLowerCase());
        } else if (next === '' && field.emptyLabel) {
          box.classList.add('is-auto');
          set('');
        }
      },
      // Saisie incomplète abandonnée : retour à la valeur retenue.
      onblur: (event) => {
        event.target.value = getPath(value, field.name) ?? '';
      },
    });
    const box = h(
      'div',
      { class: `se-color${auto ? ' is-auto' : ''}` },
      picker,
      code,
      field.emptyLabel
        ? h(
            'button',
            {
              type: 'button',
              class: 'admin-button admin-button--light admin-button--small',
              title: `Revenir à : ${field.emptyLabel}`,
              onclick: () => {
                code.value = '';
                box.classList.add('is-auto');
                set('');
              },
            },
            'Auto',
          )
        : null,
    );
    return box;
  }

  /** Curseur avec la valeur affichée (et son unité). */
  function rangeField(id, field, current, set) {
    const step = field.step ?? 1;
    const decimals = String(step).split('.')[1]?.length ?? 0;
    const format = (number) =>
      `${Number(number).toFixed(decimals).replace('.', ',')}${field.unit ?? ''}`;
    const output = h('output', { class: 'se-range__value', for: id });
    output.textContent = format(current ?? field.min);
    return h(
      'div',
      { class: 'se-range' },
      h('input', {
        id,
        type: 'range',
        min: field.min,
        max: field.max,
        step,
        value: current ?? field.min,
        oninput: (event) => {
          const number = Number(event.target.value);
          output.textContent = format(number);
          set(number);
        },
      }),
      output,
    );
  }

  /* ---------- Listes (diapositives, parutions, agences…) ---------- */

  function listField(field, items, set) {
    const list = structuredClone(items);
    const box = h('div', { class: 'se-list' });
    const commit = () => set(structuredClone(list));
    // Élément ouvert : le dernier ajouté, ou celui en cours de modification.
    let open = -1;

    function summary(item, index) {
      const text = field.summary ? item[field.summary] : '';
      return text ? String(text) : `${field.itemLabel} ${index + 1}`;
    }

    function render() {
      box.replaceChildren(
        h(
          'span',
          { class: 'admin-field__label' },
          `${field.label} (${list.length})`,
        ),
        ...list.map((item, index) => {
          const title = h(
            'span',
            { class: 'se-item__title' },
            summary(item, index),
          );
          const tool = (name, label, handler, disabled = false) =>
            h('button', {
              type: 'button',
              class: `pe-tool pe-tool--small${name === 'trash' ? ' pe-tool--danger' : ''}`,
              title: label,
              'aria-label': `${label} : ${summary(item, index)}`,
              disabled,
              html: icon(name),
              onclick: (event) => {
                event.preventDefault();
                handler();
              },
            });
          const details = h(
            'details',
            {
              class: 'se-item',
              open: index === open,
              ontoggle: () => {
                if (details.open) open = index;
              },
            },
            h(
              'summary',
              { class: 'se-item__head' },
              item.imageSrc
                ? h('img', {
                    class: 'se-item__thumb',
                    src: item.imageSrc,
                    alt: '',
                  })
                : null,
              title,
              h(
                'span',
                { class: 'se-item__tools' },
                tool(
                  'up',
                  'Monter',
                  () => {
                    [list[index - 1], list[index]] = [
                      list[index],
                      list[index - 1],
                    ];
                    open = index - 1;
                    commit();
                    render();
                  },
                  index === 0,
                ),
                tool(
                  'down',
                  'Descendre',
                  () => {
                    [list[index + 1], list[index]] = [
                      list[index],
                      list[index + 1],
                    ];
                    open = index + 1;
                    commit();
                    render();
                  },
                  index === list.length - 1,
                ),
                tool('trash', 'Retirer', () => {
                  list.splice(index, 1);
                  open = -1;
                  commit();
                  render();
                }),
              ),
            ),
            h(
              'div',
              { class: 'se-item__body' },
              field.fields.map((sub) =>
                fieldControl(sub, item[sub.name], (next) => {
                  list[index][sub.name] = next;
                  if (sub.name === field.summary)
                    title.textContent = summary(list[index], index);
                  commit();
                }),
              ),
            ),
          );
          return details;
        }),
        !field.max || list.length < field.max
          ? h('button', {
              type: 'button',
              class: 'pe-images__add',
              html: `${icon('plus')}<span>Ajouter : ${field.itemLabel.toLowerCase()}</span>`,
              onclick: () => {
                list.push(structuredClone(field.create ?? {}));
                open = list.length - 1;
                commit();
                render();
              },
            })
          : null,
      );
    }

    render();
    return box;
  }

  /* ---------- Images ---------- */

  const MAX_SIDE = 2400;
  /** Dernier champ image utilisé : destination d'une image collée (Ctrl+V). */
  let activeImageField = null;

  /** `transparent` : logos, icône — PNG conservé (pas de JPEG sans alpha). */
  async function prepare(file, transparent = false) {
    if (!file.type.startsWith('image/'))
      throw new Error('Ce fichier n’est pas une image.');
    const bitmap = await createImageBitmap(file);
    const ratio = MAX_SIDE / Math.max(bitmap.width, bitmap.height);
    const usable = /^image\/(jpeg|png|webp)$/.test(file.type);
    if (usable && ratio >= 1 && file.size < 1.5 * 1024 * 1024) return file;
    if (transparent) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * Math.min(1, ratio));
      canvas.height = Math.round(bitmap.height * Math.min(1, ratio));
      canvas
        .getContext('2d')
        .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const png = await new Promise((resolve) =>
        canvas.toBlob(resolve, 'image/png'),
      );
      if (!png) throw new Error('Format non reconnu : PNG, JPEG ou WebP.');
      return new File([png], 'image.png', { type: 'image/png' });
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * Math.min(1, ratio));
    canvas.height = Math.round(bitmap.height * Math.min(1, ratio));
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.85),
    );
    if (!blob) throw new Error('Format non reconnu : JPEG, PNG ou WebP.');
    return new File([blob], 'image.jpg', { type: 'image/jpeg' });
  }

  async function upload(file, transparent = false) {
    const ready = await prepare(file, transparent);
    const body = new FormData();
    body.append('image', ready, ready.name);
    const response = await fetch(config.urls.upload, { method: 'POST', body });
    const data = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(data.message ?? "L'image n'a pas pu être importée.");
    return data.src;
  }

  /** `field.defaultSrc` : image d'origine, affichée tant que rien n'est importé. */
  function imageField(current, set, field = {}) {
    let src = current;
    const box = h('div', {
      class: [
        'pe-image',
        field.transparent ? 'pe-image--logo' : '',
        field.dark ? 'pe-image--dark' : '',
      ]
        .filter(Boolean)
        .join(' '),
      tabindex: '0',
      'data-image-field': '',
    });
    const picker = h('input', {
      type: 'file',
      accept: 'image/*',
      class: 'visually-hidden',
      onchange: () => {
        if (picker.files[0]) use(picker.files[0]);
        picker.value = '';
      },
    });

    async function use(file) {
      render(true);
      try {
        src = await upload(file, field.transparent);
        set(src);
      } catch (error) {
        toast(error.message, true);
      }
      render(false);
    }

    function render(busy) {
      const shown = src || field.defaultSrc;
      box.replaceChildren(
        shown
          ? h('img', { class: 'pe-image__preview', src: shown, alt: '' })
          : h('div', {
              class: 'pe-image__empty',
              html: `${icon('image')}<span>Glissez, collez (Ctrl+V) ou choisissez une image</span>`,
            }),
        h(
          'div',
          { class: 'pe-image__actions' },
          h(
            'button',
            {
              type: 'button',
              class: 'admin-button admin-button--light admin-button--small',
              disabled: busy,
              onclick: () => picker.click(),
            },
            busy ? 'Import…' : shown ? 'Remplacer' : 'Choisir une image',
          ),
          field.defaultSrc && src
            ? h(
                'button',
                {
                  type: 'button',
                  class: 'admin-button admin-button--light admin-button--small',
                  disabled: busy,
                  onclick: () => {
                    src = null;
                    set(null);
                    render(false);
                  },
                },
                'Image d’origine',
              )
            : null,
          picker,
        ),
      );
    }

    const activate = () => {
      activeImageField = { use };
      document
        .querySelectorAll('.pe-image.is-active')
        .forEach((el) => el.classList.remove('is-active'));
      box.classList.add('is-active');
    };
    box.addEventListener('focusin', activate);
    box.addEventListener('click', activate);
    box.addEventListener('dragover', (event) => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      box.classList.add('is-over');
    });
    box.addEventListener('dragleave', () => box.classList.remove('is-over'));
    box.addEventListener('drop', (event) => {
      if (!event.dataTransfer?.files.length) return;
      event.preventDefault();
      box.classList.remove('is-over');
      use(event.dataTransfer.files[0]);
    });
    render(false);
    return box;
  }

  document.addEventListener('paste', (event) => {
    const item = [...(event.clipboardData?.items ?? [])].find(
      (entry) => entry.kind === 'file' && entry.type.startsWith('image/'),
    );
    if (!item) return;
    if (
      /^(INPUT|TEXTAREA)$/.test(event.target?.tagName ?? '') &&
      event.clipboardData.types.includes('text/plain')
    )
      return;
    if (!activeImageField) {
      toast(
        "Cliquez d'abord sur le champ image qui doit recevoir l'image, puis collez.",
        true,
      );
      return;
    }
    event.preventDefault();
    activeImageField.use(item.getAsFile());
  });

  /* ================= Aperçu ================= */

  const stage = root.querySelector('[data-pe-stage]');
  const frame = root.querySelector('[data-pe-frame]');
  const iframe = root.querySelector('[data-se-preview]');
  const previewError = h('p', {
    class: 'pe-canvas-error',
    role: 'status',
    hidden: true,
  });
  stage.append(previewError);
  const DEVICE_WIDTHS = { desktop: 1280, tablet: 768, mobile: 390 };
  let device = 'desktop';

  /** Rendu à la largeur réelle de l'écran choisi, réduit à la zone disponible. */
  function layoutFrame() {
    const style = getComputedStyle(stage);
    const available =
      stage.clientWidth -
      parseFloat(style.paddingLeft) -
      parseFloat(style.paddingRight);
    const height =
      stage.clientHeight -
      parseFloat(style.paddingTop) -
      parseFloat(style.paddingBottom);
    const width =
      device === 'desktop'
        ? Math.max(DEVICE_WIDTHS.desktop, available)
        : DEVICE_WIDTHS[device];
    const scale = Math.min(1, available / width);
    Object.assign(iframe.style, {
      width: `${width}px`,
      height: `${height / scale}px`,
      transform: scale < 1 ? `scale(${scale})` : '',
    });
    Object.assign(frame.style, {
      width: `${width * scale}px`,
      height: `${height}px`,
    });
    frame.dataset.zoom = scale < 1 ? `${Math.round(scale * 100)} %` : '';
  }

  new ResizeObserver(layoutFrame).observe(stage);
  root.querySelectorAll('[data-device]').forEach((button) =>
    button.addEventListener('click', () => {
      device = button.dataset.device;
      root.querySelectorAll('[data-device]').forEach((other) => {
        const active = other === button;
        other.classList.toggle('is-active', active);
        other.setAttribute('aria-pressed', String(active));
      });
      layoutFrame();
    }),
  );

  let timer = null;
  let sequence = 0;
  let scrollToRestore = 0;

  /* Apparence : vraie page du site, choisie dans la barre du haut. */
  const themeMode = config.preview === 'theme';
  const pageSelect = root.querySelector('[data-se-page]');
  /** Dernier rendu des réglages : { css, logoSrc, typekitHref }. */
  let theme = null;

  /** Variables CSS, logo et police appliqués à la page affichée. */
  function applyTheme() {
    const doc = iframe.contentDocument;
    if (!theme || !doc?.head) return;
    let style = doc.getElementById('theme');
    if (!style) {
      style = doc.createElement('style');
      style.id = 'theme';
      doc.head.append(style);
    }
    style.textContent = theme.css;
    doc.querySelectorAll('[data-site-logo]').forEach((img) => {
      if (img.getAttribute('src') !== theme.logoSrc) img.src = theme.logoSrc;
    });
    if (
      theme.typekitHref &&
      !doc.querySelector(`link[href="${theme.typekitHref}"]`)
    ) {
      doc.head.append(
        h('link', { rel: 'stylesheet', href: theme.typekitHref }),
      );
    }
  }

  if (themeMode && pageSelect) {
    pageSelect.addEventListener('change', () => {
      scrollToRestore = 0;
      iframe.src = pageSelect.value;
    });
    iframe.src = pageSelect.value;
  }

  function schedulePreview() {
    clearTimeout(timer);
    timer = setTimeout(refreshPreview, 400);
  }

  async function refreshPreview() {
    const current = ++sequence;
    try {
      const response = await fetch(config.urls.preview, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: value }),
      });
      const data = await response.json().catch(() => ({}));
      if (current !== sequence) return;
      if (!response.ok) {
        previewError.textContent = `Aperçu non mis à jour : ${data.message ?? 'erreur'}`;
        previewError.hidden = false;
        return;
      }
      previewError.hidden = true;
      if (themeMode) {
        theme = data;
        applyTheme();
        return;
      }
      scrollToRestore = iframe.contentWindow?.scrollY ?? 0;
      iframe.srcdoc = data.html;
    } catch (error) {
      console.error('[aperçu]', error);
      previewError.textContent =
        'Aperçu indisponible (connexion au serveur ?).';
      previewError.hidden = false;
    }
  }

  iframe.addEventListener('load', () => {
    const doc = iframe.contentDocument;
    if (!doc) return;
    doc.head?.append(
      h(
        'style',
        {},
        'html{scroll-behavior:auto!important}.cookie-notice{display:none!important}',
      ),
    );
    // Aperçu : liens et formulaire inactifs.
    doc.addEventListener('click', (event) => {
      if (event.target.closest?.('a, button[type="submit"]'))
        event.preventDefault();
    });
    doc.addEventListener('submit', (event) => event.preventDefault());
    doc.addEventListener('keydown', shortcuts);
    if (themeMode) applyTheme();
    iframe.contentWindow.scrollTo(0, scrollToRestore);
  });

  /* ================= Raccourcis ================= */

  function shortcuts(event) {
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (mod && key === 's') {
      event.preventDefault();
      save();
    } else if (
      mod &&
      key === 'z' &&
      !/^(INPUT|TEXTAREA)$/.test(event.target?.tagName ?? '')
    ) {
      event.preventDefault();
      undo();
    }
  }

  document.addEventListener('keydown', shortcuts);

  renderForm();
  updateBar();
  refreshPreview();
})();
