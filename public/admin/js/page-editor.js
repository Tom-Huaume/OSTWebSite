/*
 * Éditeur de pages par blocs (administration).
 *
 * La page est un objet JSON (titre, bandeau, liste de blocs). Chaque
 * modification est envoyée au serveur, qui renvoie le rendu HTML exact du
 * site : le canvas (iframe, même origine) affiche donc la page telle qu'elle
 * sera publiée. Rien n'est enregistré avant « Enregistrer » (Ctrl+S).
 */
(() => {
  'use strict';

  const root = document.querySelector('[data-page-editor]');
  if (!root) return;

  const config = JSON.parse(root.dataset.config);
  let page = JSON.parse(root.dataset.page);
  let version = config.version;
  let savedJson = JSON.stringify(page);
  /** Bloc sélectionné : identifiant, ou null (réglages de la page). */
  let selectedId = null;

  const ICONS = '/public/images/admin-icons.svg';
  const icon = (name) =>
    `<svg aria-hidden="true"><use href="${ICONS}#${name}"></use></svg>`;

  /** Création d'élément : h('div', { class: 'x', onclick: fn }, enfants…). */
  function h(tag, attributes = {}, ...children) {
    const element = document.createElement(tag);
    for (const [key, value] of Object.entries(attributes)) {
      if (value === undefined || value === null || value === false) continue;
      if (key.startsWith('on')) element.addEventListener(key.slice(2), value);
      else if (key === 'html') element.innerHTML = value;
      else if (key === 'dataset') Object.assign(element.dataset, value);
      else element.setAttribute(key, value === true ? '' : String(value));
    }
    element.append(
      ...children.flat().filter((c) => c !== null && c !== undefined),
    );
    return element;
  }

  /* ================= Blocs disponibles ================= */

  const RICH_DEFAULT = 'Rédigez votre texte ici.';
  const DEFAULT_LAYOUT = {
    width: 'auto',
    align: 'left',
    background: 'none',
    spacing: 'normal',
  };

  /** Palette, par familles. */
  const GROUPS = [
    ['Textes', ['heading', 'text', 'titleText', 'quote', 'faq']],
    ['Médias', ['image', 'imageText', 'gallery', 'video']],
    ['Mise en page', ['columns', 'stats', 'callout', 'button', 'spacer']],
    ['Contenu du site', ['projects']],
  ];

  const BLOCKS = {
    heading: {
      icon: 'heading',
      hint: 'Titre de section',
      create: () => ({ text: 'Titre de section', level: 2 }),
    },
    text: {
      icon: 'paragraph',
      hint: 'Paragraphes, listes et liens',
      create: () => ({ text: RICH_DEFAULT }),
    },
    titleText: {
      icon: 'title-text',
      hint: 'Grand titre bleu et texte',
      create: () => ({ title: 'Titre', text: RICH_DEFAULT }),
    },
    quote: {
      icon: 'quote',
      hint: 'Témoignage, parole de client',
      create: () => ({ text: 'Une citation marquante.', author: '', role: '' }),
    },
    faq: {
      icon: 'faq',
      hint: 'Questions repliables',
      create: () => ({
        title: 'Questions fréquentes',
        items: [
          { question: 'Première question ?', answer: 'La réponse.' },
          { question: 'Deuxième question ?', answer: 'La réponse.' },
        ],
      }),
    },
    image: {
      icon: 'image',
      hint: 'Photo avec légende',
      create: () => ({ image: null, caption: '' }),
    },
    imageText: {
      icon: 'image-text',
      hint: "Photo à côté d'un texte",
      create: () => ({
        image: null,
        title: 'Titre',
        text: RICH_DEFAULT,
        imageSide: 'left',
        imageWidth: 'half',
        verticalAlign: 'center',
      }),
    },
    gallery: {
      icon: 'gallery',
      hint: 'Grille de photos',
      create: () => ({ title: '', images: [] }),
    },
    video: {
      icon: 'video',
      hint: 'YouTube ou Vimeo',
      create: () => ({ url: '', caption: '' }),
    },
    columns: {
      icon: 'columns',
      hint: '2 à 4 colonnes de texte',
      create: () => ({
        columns: [1, 2, 3].map((n) => ({ title: `Colonne ${n}`, text: '' })),
      }),
    },
    stats: {
      icon: 'stats',
      hint: 'Grands chiffres et libellés',
      create: () => ({
        items: [
          { value: '30', label: 'Collaborateurs' },
          { value: '4', label: 'Agences' },
          { value: '25', label: "Années d'expérience" },
        ],
      }),
      layout: { align: 'center' },
    },
    callout: {
      icon: 'megaphone',
      hint: 'Encadré bleu avec bouton',
      create: () => ({
        title: 'Un projet ? Parlons-en.',
        text: '',
        buttonLabel: 'Nous contacter',
        buttonUrl: '/contact/',
      }),
    },
    button: {
      icon: 'button',
      hint: 'Lien mis en avant',
      create: () => ({
        label: 'Nous contacter',
        url: '/contact/',
        style: 'outline',
      }),
    },
    spacer: {
      icon: 'spacer',
      hint: 'Espace ou trait de séparation',
      create: () => ({ size: 'medium', line: true }),
    },
    projects: {
      icon: 'building',
      hint: 'Derniers projets du catalogue',
      create: () => ({
        title: 'Nos réalisations',
        count: 6,
        projectType: null,
      }),
    },
  };

  const newId = () => Math.random().toString(36).slice(2, 10);
  const createBlock = (type) => ({
    type,
    id: newId(),
    layout: { ...DEFAULT_LAYOUT, ...(BLOCKS[type].layout ?? {}) },
    ...BLOCKS[type].create(),
  });
  const label = (block) => config.labels[block.type] ?? block.type;

  /** Réglages de chaque bloc, affichés dans la colonne de droite. */
  const FIELDS = {
    heading: [
      { name: 'text', label: 'Texte', type: 'text' },
      {
        name: 'level',
        label: 'Taille',
        type: 'choice',
        options: [
          [2, 'Titre'],
          [3, 'Sous-titre'],
        ],
      },
    ],
    text: [{ name: 'text', label: 'Texte', type: 'rich' }],
    titleText: [
      { name: 'title', label: 'Titre', type: 'text' },
      { name: 'text', label: 'Texte', type: 'rich' },
    ],
    quote: [
      { name: 'text', label: 'Citation', type: 'rich' },
      {
        name: 'author',
        label: 'Auteur',
        type: 'text',
        placeholder: 'Prénom Nom',
      },
      {
        name: 'role',
        label: 'Fonction',
        type: 'text',
        placeholder: 'Architecte, maître d’ouvrage…',
      },
    ],
    faq: [
      { name: 'title', label: 'Titre', type: 'text', hint: 'Facultatif.' },
      {
        name: 'items',
        label: 'Questions',
        type: 'list',
        itemLabel: 'Question',
        min: 1,
        max: config.limits.maxFaq,
        create: (n) => ({ question: `Question ${n} ?`, answer: '' }),
        fields: [
          { name: 'question', label: 'Question', type: 'text' },
          { name: 'answer', label: 'Réponse', type: 'rich' },
        ],
      },
    ],
    image: [
      { name: 'image', label: 'Image', type: 'image' },
      {
        name: 'caption',
        label: 'Légende',
        type: 'text',
        hint: "Affichée sous l'image ; décrit aussi l'image pour les lecteurs d'écran.",
      },
    ],
    imageText: [
      { name: 'image', label: 'Image', type: 'image' },
      {
        name: 'imageSide',
        label: "Position de l'image",
        type: 'choice',
        options: [
          ['left', 'À gauche'],
          ['right', 'À droite'],
        ],
      },
      {
        name: 'imageWidth',
        label: "Largeur de l'image",
        type: 'choice',
        options: [
          ['third', '1/3'],
          ['half', '1/2'],
          ['twoThirds', '2/3'],
        ],
      },
      {
        name: 'verticalAlign',
        label: 'Alignement vertical',
        type: 'choice',
        options: [
          ['top', 'En haut'],
          ['center', 'Centré'],
        ],
      },
      { name: 'title', label: 'Titre', type: 'text' },
      { name: 'text', label: 'Texte', type: 'rich' },
    ],
    gallery: [
      { name: 'title', label: 'Titre', type: 'text', hint: 'Facultatif.' },
      { name: 'images', label: 'Photos', type: 'images' },
    ],
    video: [
      {
        name: 'url',
        label: 'Lien de la vidéo',
        type: 'text',
        placeholder: 'https://www.youtube.com/watch?v=…',
        hint: 'Lien YouTube ou Vimeo (bouton « Partager » de la vidéo).',
      },
      {
        name: 'caption',
        label: 'Légende',
        type: 'text',
        hint: 'Facultative ; sert aussi de titre au lecteur.',
      },
    ],
    columns: [
      {
        name: 'columns',
        label: 'Colonnes',
        type: 'list',
        itemLabel: 'Colonne',
        min: config.limits.minColumns,
        max: config.limits.maxColumns,
        create: (n) => ({ title: `Colonne ${n}`, text: '' }),
        fields: [
          { name: 'title', label: 'Titre', type: 'text' },
          { name: 'text', label: 'Texte', type: 'rich' },
        ],
      },
    ],
    stats: [
      {
        name: 'items',
        label: 'Chiffres',
        type: 'list',
        itemLabel: 'Chiffre',
        min: config.limits.minStats,
        max: config.limits.maxStats,
        create: () => ({ value: '10', label: 'Libellé' }),
        fields: [
          { name: 'value', label: 'Chiffre', type: 'text', placeholder: '350' },
          {
            name: 'label',
            label: 'Libellé',
            type: 'text',
            placeholder: 'Projets livrés',
          },
        ],
      },
    ],
    callout: [
      { name: 'title', label: 'Titre', type: 'text' },
      { name: 'text', label: 'Texte', type: 'rich' },
      {
        name: 'buttonLabel',
        label: 'Libellé du bouton',
        type: 'text',
        hint: 'Vide : pas de bouton.',
      },
      {
        name: 'buttonUrl',
        label: 'Lien du bouton',
        type: 'text',
        placeholder: '/contact/',
        hint: 'Page du site (/contact/), adresse complète (https://…), mailto: ou tel:.',
      },
    ],
    button: [
      { name: 'label', label: 'Libellé', type: 'text' },
      {
        name: 'url',
        label: 'Lien',
        type: 'text',
        placeholder: '/contact/',
        hint: 'Page du site (/contact/), adresse complète (https://…), mailto: ou tel:.',
      },
      {
        name: 'style',
        label: 'Style',
        type: 'choice',
        options: [
          ['outline', 'Contour'],
          ['filled', 'Plein'],
        ],
      },
    ],
    projects: [
      { name: 'title', label: 'Titre', type: 'text' },
      {
        name: 'projectType',
        label: 'Type de projet',
        type: 'select',
        options: () => [
          ['', 'Tous les projets'],
          ...config.projectTypes.map((type) => [type.slug, type.label]),
        ],
      },
      {
        name: 'count',
        label: 'Nombre de projets',
        type: 'number',
        min: config.limits.minProjects,
        max: config.limits.maxProjects,
        hint: 'Les plus récents, dans l’ordre de la page Projets.',
      },
    ],
    spacer: [
      {
        name: 'size',
        label: 'Hauteur',
        type: 'choice',
        options: [
          ['small', 'Petite'],
          ['medium', 'Moyenne'],
          ['large', 'Grande'],
        ],
      },
      { name: 'line', label: 'Trait de séparation', type: 'switch' },
    ],
  };

  /** Disposition, commune à tous les blocs. */
  const LAYOUT_FIELDS = [
    {
      name: 'layout.width',
      label: 'Largeur',
      type: 'choice',
      options: [
        ['auto', 'Auto'],
        ['narrow', 'Étroite'],
        ['normal', 'Texte'],
        ['wide', 'Large'],
        ['full', 'Pleine'],
      ],
    },
    {
      name: 'layout.align',
      label: 'Alignement',
      type: 'choice',
      options: [
        ['left', 'Gauche'],
        ['center', 'Centré'],
      ],
    },
    {
      name: 'layout.background',
      label: 'Fond',
      type: 'choice',
      options: [
        ['none', 'Aucun', '#ffffff'],
        ['light', 'Gris', '#edf0f4'],
        ['blue', 'Bleu', '#0086cb'],
        ['dark', 'Nuit', '#163d76'],
      ],
    },
    {
      name: 'layout.spacing',
      label: 'Espace au-dessus',
      type: 'choice',
      options: [
        ['none', 'Aucun'],
        ['small', 'Petit'],
        ['normal', 'Normal'],
        ['large', 'Grand'],
      ],
    },
  ];

  /** Réglages de la page (rien de sélectionné, ou clic sur le bandeau). */
  const PAGE_FIELDS = [
    { section: 'Page' },
    { name: 'title', label: 'Titre', type: 'text', required: true },
    {
      name: 'slug',
      label: 'Adresse',
      type: 'slug',
      hint: 'Lettres minuscules, chiffres et tirets.',
    },
    {
      name: 'published',
      label: 'En ligne',
      type: 'switch',
      hint: 'Décoché : brouillon, visible seulement ici.',
    },
    { section: 'Menu' },
    {
      name: 'showInMenu',
      label: 'Afficher dans le menu',
      type: 'switch',
      rerender: true,
      hint: 'Avant « Contact », dans l’ordre de la liste des pages.',
    },
    {
      name: 'menuLabel',
      label: 'Libellé du menu',
      type: 'text',
      placeholder: 'Titre de la page',
      when: () => page.showInMenu,
    },
    { section: 'Bandeau' },
    {
      name: 'heading.style',
      label: 'Style',
      type: 'choice',
      rerender: true,
      options: [
        ['simple', 'Simple'],
        ['image', 'Avec photo'],
      ],
    },
    {
      name: 'heading.image',
      label: 'Photo',
      type: 'image',
      when: () => page.heading.style === 'image',
    },
    {
      name: 'heading.intro',
      label: "Texte d'introduction",
      type: 'textarea',
      when: () => page.heading.style === 'image',
    },
    { section: 'Référencement' },
    {
      name: 'description',
      label: 'Description',
      type: 'textarea',
      hint: 'Résumé affiché par les moteurs de recherche (150 caractères environ).',
    },
  ];

  /* ================= État et historique ================= */

  const history = { past: [], future: [], key: null, at: 0 };
  const findBlock = (id) =>
    page.blocks.find((block) => block.id === id) ?? null;

  function getPath(object, path) {
    return path.split('.').reduce((value, key) => value?.[key], object);
  }

  function setPath(object, path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    keys.reduce((value, key) => value[key], object)[last] = value;
  }

  /**
   * Applique une modification. `coalesce` : saisies successives d'un même
   * champ regroupées en une seule étape d'annulation.
   */
  function change(mutate, { coalesce = null, structure = false } = {}) {
    const before = JSON.stringify(page);
    const next = structuredClone(page);
    mutate(next);
    if (JSON.stringify(next) === before) return;
    const now = Date.now();
    const sameTyping =
      coalesce !== null && coalesce === history.key && now - history.at < 1000;
    if (!sameTyping) {
      history.past.push(before);
      if (history.past.length > 100) history.past.shift();
    }
    history.key = coalesce;
    history.at = now;
    history.future = [];
    page = next;
    afterChange({ structure });
  }

  function restore(from, to) {
    if (from.length === 0) return;
    to.push(JSON.stringify(page));
    page = JSON.parse(from.pop());
    history.key = null;
    if (selectedId && !findBlock(selectedId)) selectedId = null;
    afterChange({ structure: true });
  }

  const undo = () => restore(history.past, history.future);
  const redo = () => restore(history.future, history.past);

  function afterChange({ structure }) {
    updateBar();
    renderStructure();
    if (structure) renderInspector();
    scheduleCanvas();
  }

  /* ================= Barre du haut ================= */

  const titleOutput = root.querySelector('[data-pe-title]');
  const statusOutput = root.querySelector('[data-pe-status]');
  const saveState = root.querySelector('[data-pe-save-state]');
  const saveButton = root.querySelector('[data-pe-save]');
  const previewLink = root.querySelector('[data-pe-preview]');
  const undoButton = root.querySelector('[data-pe-undo]');
  const redoButton = root.querySelector('[data-pe-redo]');
  let savedPublished = page.published;
  let savedSlug = page.slug;

  const isDirty = () => JSON.stringify(page) !== savedJson;

  function updateBar() {
    titleOutput.textContent = page.title || 'Sans titre';
    statusOutput.textContent = savedPublished ? 'En ligne' : 'Brouillon';
    statusOutput.classList.toggle('is-live', savedPublished);
    undoButton.disabled = history.past.length === 0;
    redoButton.disabled = history.future.length === 0;
    const dirty = isDirty();
    saveButton.disabled = !dirty;
    root.classList.toggle('is-dirty', dirty);
    if (dirty) saveState.textContent = 'Modifications non enregistrées';
    previewLink.href = savedPublished ? `/${savedSlug}/` : config.urls.preview;
    previewLink.title = savedPublished
      ? 'Voir la page publiée (version enregistrée)'
      : 'Aperçu de la version enregistrée';
  }

  undoButton.addEventListener('click', undo);
  redoButton.addEventListener('click', redo);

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

  /* ================= Enregistrement ================= */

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
        body: JSON.stringify({ page, version }),
      });
      if (response.status === 401) {
        toast(
          'Session expirée : reconnectez-vous (vos modifications sont perdues si vous quittez).',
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
      savedJson = JSON.stringify(page);
      savedPublished = page.published;
      savedSlug = data.slug ?? page.slug;
      const time = new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      });
      saveState.textContent = `Enregistré à ${time}`;
      toast(
        savedPublished
          ? `Page enregistrée et en ligne : /${savedSlug}/`
          : 'Brouillon enregistré.',
      );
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

  /* ================= Palette et structure ================= */

  /** Élément glissé : nouveau bloc (type) ou bloc existant (moveId). */
  let drag = null;

  function insertBlock(type, index) {
    const block = createBlock(type);
    change(
      (next) => {
        const at = index ?? insertionIndex(next);
        next.blocks.splice(at, 0, block);
      },
      { structure: true },
    );
    select(block.id, { scroll: true });
  }

  /** Après le bloc sélectionné, sinon à la fin. */
  function insertionIndex(target) {
    const index = target.blocks.findIndex((block) => block.id === selectedId);
    return index < 0 ? target.blocks.length : index + 1;
  }

  function moveBlock(id, toIndex) {
    change(
      (next) => {
        const from = next.blocks.findIndex((block) => block.id === id);
        if (from < 0) return;
        const [block] = next.blocks.splice(from, 1);
        next.blocks.splice(toIndex > from ? toIndex - 1 : toIndex, 0, block);
      },
      { structure: true },
    );
  }

  function stepBlock(id, step) {
    const index = page.blocks.findIndex((block) => block.id === id);
    const target = index + step;
    if (index < 0 || target < 0 || target >= page.blocks.length) return;
    moveBlock(id, step > 0 ? target + 1 : target);
  }

  function duplicateBlock(id) {
    const index = page.blocks.findIndex((block) => block.id === id);
    if (index < 0) return;
    const copy = { ...structuredClone(page.blocks[index]), id: newId() };
    change((next) => next.blocks.splice(index + 1, 0, copy), {
      structure: true,
    });
    select(copy.id, { scroll: true });
  }

  function removeBlock(id) {
    const block = findBlock(id);
    if (!block) return;
    change(
      (next) => {
        next.blocks = next.blocks.filter((item) => item.id !== id);
      },
      { structure: true },
    );
    if (selectedId === id) select(null);
    toast(`Bloc « ${label(block)} » supprimé. Ctrl+Z pour annuler.`);
  }

  const palette = root.querySelector('[data-pe-palette]');
  for (const [groupLabel, types] of GROUPS) {
    palette.append(
      h('h3', { class: 'pe-palette__group' }, groupLabel),
      h(
        'div',
        { class: 'pe-palette__grid' },
        types.map((type) =>
          h(
            'button',
            {
              type: 'button',
              class: 'pe-palette__item',
              draggable: 'true',
              title: `Ajouter : ${config.labels[type]}`,
              onclick: () => insertBlock(type),
              ondragstart: (event) => {
                drag = { type };
                event.dataTransfer.effectAllowed = 'copy';
                event.dataTransfer.setData('text/plain', type);
              },
              ondragend: endDrag,
            },
            h('span', {
              class: 'pe-palette__icon',
              html: icon(BLOCKS[type].icon),
            }),
            h('span', { class: 'pe-palette__label' }, config.labels[type]),
            h('span', { class: 'pe-palette__hint' }, BLOCKS[type].hint),
          ),
        ),
      ),
    );
  }

  /* Onglets Blocs / Structure. */
  root.querySelectorAll('[data-pe-tab]').forEach((tab) =>
    tab.addEventListener('click', () => {
      root.querySelectorAll('[data-pe-tab]').forEach((other) => {
        const active = other === tab;
        other.classList.toggle('is-active', active);
        other.setAttribute('aria-selected', String(active));
      });
      root.querySelectorAll('[data-pe-panel]').forEach((panel) => {
        panel.hidden = panel.dataset.pePanel !== tab.dataset.peTab;
      });
    }),
  );

  /** Court extrait du contenu d'un bloc (structure). */
  function excerpt(block) {
    const list = block.columns ?? block.items;
    const text =
      block.text ||
      block.title ||
      block.label ||
      block.caption ||
      block.url ||
      list
        ?.map((item) => item.title ?? item.question ?? item.value)
        .join(' · ') ||
      (block.images ? `${block.images.length} photo(s)` : '');
    return String(text ?? '')
      .replace(/[*#[\]()]/g, '')
      .slice(0, 60);
  }

  const structure = root.querySelector('[data-pe-structure]');
  let structureDrag = null;

  function renderStructure() {
    structure.replaceChildren(
      ...page.blocks.map((block) =>
        h(
          'li',
          {
            class: `pe-structure__item${block.id === selectedId ? ' is-selected' : ''}`,
            draggable: 'true',
            dataset: { id: block.id },
            onclick: () => select(block.id, { scroll: true }),
            ondragstart: (event) => {
              structureDrag = block.id;
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', block.id);
            },
            ondragend: () => {
              structureDrag = null;
              structure
                .querySelectorAll('.is-drop-before, .is-drop-after')
                .forEach((item) =>
                  item.classList.remove('is-drop-before', 'is-drop-after'),
                );
            },
          },
          h('span', {
            class: 'pe-structure__icon',
            html: icon(BLOCKS[block.type].icon),
          }),
          h(
            'span',
            { class: 'pe-structure__text' },
            h('strong', {}, label(block)),
            h('span', {}, excerpt(block)),
          ),
          h('span', { class: 'pe-structure__grip', html: icon('grip') }),
        ),
      ),
    );
    if (page.blocks.length === 0) {
      structure.append(
        h('li', { class: 'pe-structure__empty' }, 'Aucun bloc.'),
      );
    }
  }

  structure.addEventListener('dragover', (event) => {
    if (!structureDrag) return;
    const item = event.target.closest('.pe-structure__item');
    if (!item) return;
    event.preventDefault();
    const { top, height } = item.getBoundingClientRect();
    const after = event.clientY > top + height / 2;
    structure
      .querySelectorAll('.is-drop-before, .is-drop-after')
      .forEach((other) =>
        other.classList.remove('is-drop-before', 'is-drop-after'),
      );
    item.classList.add(after ? 'is-drop-after' : 'is-drop-before');
  });

  structure.addEventListener('drop', (event) => {
    if (!structureDrag) return;
    event.preventDefault();
    const item = event.target.closest('.pe-structure__item');
    if (!item) return;
    const index = page.blocks.findIndex(
      (block) => block.id === item.dataset.id,
    );
    const after = item.classList.contains('is-drop-after');
    moveBlock(structureDrag, index + (after ? 1 : 0));
    structureDrag = null;
  });

  /* ================= Sélection ================= */

  function select(id, { scroll = false } = {}) {
    selectedId = id === 'page' ? null : id;
    renderStructure();
    renderInspector();
    decorateCanvas({ scroll });
  }

  /* ================= Colonne de réglages ================= */

  const inspector = root.querySelector('[data-pe-inspector]');

  function renderInspector() {
    const block = selectedId ? findBlock(selectedId) : null;
    const content = block ? blockInspector(block) : pageInspector();
    inspector.replaceChildren(content);
  }

  function pageInspector() {
    const body = h('div', { class: 'pe-inspector' });
    body.append(
      h(
        'header',
        { class: 'pe-inspector__head' },
        h('span', { class: 'pe-inspector__icon', html: icon('page') }),
        h('h2', {}, 'Réglages de la page'),
      ),
    );
    let group = null;
    for (const field of PAGE_FIELDS) {
      if (field.section) {
        group = h('section', { class: 'pe-group' }, h('h3', {}, field.section));
        body.append(group);
        continue;
      }
      if (field.when && !field.when()) continue;
      group.append(
        fieldControl(field, getPath(page, field.name), (value, opts) =>
          change((next) => setPath(next, field.name, value), {
            coalesce: `page.${field.name}`,
            ...opts,
          }),
        ),
      );
    }
    body.append(
      h(
        'p',
        { class: 'pe-hint pe-hint--block' },
        'Cliquez sur un bloc de la page pour le modifier.',
      ),
    );
    return body;
  }

  function blockInspector(block) {
    const index = page.blocks.indexOf(block);
    const body = h('div', { class: 'pe-inspector' });
    const action = (name, title, handler, disabled = false) =>
      h('button', {
        type: 'button',
        class: `pe-tool${name === 'trash' ? ' pe-tool--danger' : ''}`,
        title,
        'aria-label': title,
        disabled,
        onclick: handler,
        html: icon(name),
      });
    body.append(
      h(
        'header',
        { class: 'pe-inspector__head' },
        h('span', {
          class: 'pe-inspector__icon',
          html: icon(BLOCKS[block.type].icon),
        }),
        h('h2', {}, label(block)),
        h(
          'div',
          { class: 'pe-inspector__actions' },
          action('up', 'Monter', () => stepBlock(block.id, -1), index === 0),
          action(
            'down',
            'Descendre',
            () => stepBlock(block.id, 1),
            index === page.blocks.length - 1,
          ),
          action('copy', 'Dupliquer', () => duplicateBlock(block.id)),
          action('trash', 'Supprimer', () => removeBlock(block.id)),
        ),
      ),
    );
    const control = (field) =>
      fieldControl(field, getPath(block, field.name), (value, opts) =>
        change(
          (next) => {
            const target = next.blocks.find((item) => item.id === block.id);
            if (target) setPath(target, field.name, value);
          },
          { coalesce: `${block.id}.${field.name}`, ...opts },
        ),
      );
    const content = h(
      'section',
      { class: 'pe-group' },
      FIELDS[block.type].map(control),
    );
    const layout = h(
      'section',
      { class: 'pe-group' },
      h('h3', {}, 'Disposition'),
      LAYOUT_FIELDS.map(control),
    );
    body.append(
      content,
      layout,
      h(
        'button',
        {
          type: 'button',
          class: 'pe-link',
          onclick: () => select(null),
        },
        '← Réglages de la page',
      ),
    );
    return body;
  }

  /* ---------- Champs ---------- */

  let fieldCount = 0;

  function fieldControl(field, value, set) {
    const id = `pe-champ-${++fieldCount}`;
    const commit = (next, opts = {}) => {
      set(next, opts);
      if (field.rerender) renderInspector();
    };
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

    switch (field.type) {
      case 'text':
        return wrap(
          h('input', {
            id,
            type: 'text',
            value: value ?? '',
            placeholder: field.placeholder,
            maxlength: config.limits.shortText,
            oninput: (event) => commit(event.target.value),
          }),
        );
      case 'slug':
        return wrap(
          h(
            'span',
            { class: 'admin-prefixed' },
            h('span', { class: 'admin-prefixed__prefix' }, '/'),
            h('input', {
              id,
              type: 'text',
              value: value ?? '',
              spellcheck: 'false',
              maxlength: config.limits.slug,
              oninput: (event) => commit(event.target.value),
              onchange: (event) => {
                const clean = slugify(event.target.value);
                event.target.value = clean;
                commit(clean);
              },
            }),
          ),
        );
      case 'textarea':
        return wrap(
          h(
            'textarea',
            {
              id,
              rows: 3,
              oninput: (event) => commit(event.target.value),
            },
            value ?? '',
          ),
        );
      case 'number':
        return wrap(
          h('input', {
            id,
            type: 'number',
            value,
            min: field.min,
            max: field.max,
            step: 1,
            oninput: (event) => {
              const number = Number(event.target.value);
              if (Number.isInteger(number)) {
                commit(Math.min(field.max, Math.max(field.min, number)));
              }
            },
          }),
        );
      case 'select': {
        const select = h(
          'select',
          {
            id,
            onchange: (event) => commit(event.target.value || null),
          },
          field.options().map(([optionValue, text]) =>
            h(
              'option',
              {
                value: optionValue,
                selected: String(value ?? '') === String(optionValue),
              },
              text,
            ),
          ),
        );
        return wrap(select);
      }
      case 'switch':
        return h(
          'label',
          { class: 'admin-switch pe-field' },
          h('input', {
            type: 'checkbox',
            checked: Boolean(value),
            onchange: (event) => commit(event.target.checked),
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
      case 'choice':
        return wrap(
          h(
            'div',
            {
              class: 'admin-segmented pe-choice',
              role: 'group',
              'aria-label': field.label,
            },
            field.options.map(([optionValue, text, color]) => {
              const active = String(value) === String(optionValue);
              return h(
                'button',
                {
                  type: 'button',
                  class: `admin-segmented__item${active ? ' is-active' : ''}`,
                  style: color ? `--swatch: ${color}` : null,
                  'data-swatch': color ? '' : null,
                  'aria-pressed': String(active),
                  onclick: (event) => {
                    event.currentTarget.parentElement
                      .querySelectorAll('button')
                      .forEach((button) => {
                        const on = button === event.currentTarget;
                        button.classList.toggle('is-active', on);
                        button.setAttribute('aria-pressed', String(on));
                      });
                    commit(optionValue);
                  },
                },
                text,
              );
            }),
          ),
          { labelFor: false },
        );
      case 'rich':
        return richField(field, value, commit, id);
      case 'image':
        return wrap(imageField(value, commit), { labelFor: false });
      case 'images':
        return wrap(imagesField(value ?? [], commit), { labelFor: false });
      case 'list':
        return listField(field, value ?? [], commit);
      default:
        return h('p', {}, `Champ inconnu : ${field.type}`);
    }
  }

  function slugify(text) {
    return text
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, config.limits.slug);
  }

  /* Texte mis en forme : barre d'outils qui insère la syntaxe. */
  function richField(field, value, commit, id) {
    const textarea = h(
      'textarea',
      {
        id,
        rows: 9,
        class: 'pe-rich__input',
        maxlength: config.limits.text,
        oninput: (event) => commit(event.target.value),
      },
      value ?? '',
    );

    function wrapSelection(before, after = before, placeholder = 'texte') {
      const {
        selectionStart: start,
        selectionEnd: end,
        value: text,
      } = textarea;
      const selected = text.slice(start, end) || placeholder;
      textarea.setRangeText(
        `${before}${selected}${after}`,
        start,
        end,
        'select',
      );
      textarea.setSelectionRange(
        start + before.length,
        start + before.length + selected.length,
      );
      textarea.focus();
      commit(textarea.value);
    }

    function prefixLines(prefix) {
      const {
        selectionStart: start,
        selectionEnd: end,
        value: text,
      } = textarea;
      const lineStart = text.lastIndexOf('\n', start - 1) + 1;
      const block = text.slice(lineStart, end) || 'élément';
      const lines = block
        .split('\n')
        .map(
          (line, index) =>
            `${typeof prefix === 'function' ? prefix(index) : prefix}${line.replace(/^(\s*([-*•]|\d+[.)]|#{2,3})\s+)/, '')}`,
        );
      textarea.setRangeText(
        lines.join('\n'),
        lineStart,
        Math.max(end, lineStart + block.length),
        'end',
      );
      textarea.focus();
      commit(textarea.value);
    }

    const tool = (name, title, handler) =>
      h('button', {
        type: 'button',
        class: 'pe-tool pe-tool--small',
        title,
        'aria-label': title,
        onclick: handler,
        html: icon(name),
      });

    return h(
      'div',
      { class: 'admin-field pe-field pe-rich' },
      h('label', { class: 'admin-field__label', for: id }, field.label),
      h(
        'div',
        {
          class: 'pe-rich__tools',
          role: 'toolbar',
          'aria-label': 'Mise en forme',
        },
        tool('bold', 'Gras', () => wrapSelection('**')),
        tool('italic', 'Italique', () => wrapSelection('*')),
        tool('link', 'Lien', () => {
          const url = window.prompt(
            'Adresse du lien (https://…, /page/, mailto:…)',
            'https://',
          );
          if (url) wrapSelection('[', `](${url.trim()})`, 'texte du lien');
        }),
        tool('subtitle', 'Sous-titre', () => prefixLines('## ')),
        tool('list', 'Liste à puces', () => prefixLines('- ')),
        tool('list-ol', 'Liste numérotée', () =>
          prefixLines((i) => `${i + 1}. `),
        ),
      ),
      textarea,
      h(
        'details',
        { class: 'pe-rich__help' },
        h('summary', {}, 'Aide à la mise en forme'),
        h(
          'ul',
          {},
          h('li', {}, 'Ligne vide : nouveau paragraphe'),
          h('li', {}, '**gras**, *italique*'),
          h('li', {}, '[texte du lien](https://…)'),
          h('li', {}, '- liste à puces, 1. liste numérotée'),
          h('li', {}, '## sous-titre'),
        ),
      ),
    );
  }

  /* ---------- Images ---------- */

  const MAX_SIDE = 2400;

  /** Photo réduite à MAX_SIDE px (JPEG) si elle est grande ou lourde. */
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
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.85),
    );
    return blob ? new File([blob], 'image.jpg', { type: 'image/jpeg' }) : file;
  }

  /** Image dans un format accepté par le serveur (JPEG, PNG ou WebP). */
  async function convert(file) {
    if (/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    );
    if (!blob) throw new Error('Format non reconnu : JPEG, PNG ou WebP.');
    return new File([blob], 'image.png', { type: 'image/png' });
  }

  async function upload(file) {
    if (!file.type.startsWith('image/')) {
      throw new Error('Ce fichier n’est pas une image.');
    }
    const usable = await convert(file).catch(() => {
      throw new Error('Format non reconnu : JPEG, PNG ou WebP.');
    });
    const ready = await shrink(usable).catch(() => usable);
    if (ready.size > config.maxImageMb * 1024 * 1024) {
      throw new Error(`Image trop lourde (${config.maxImageMb} Mo maximum).`);
    }
    const form = new FormData();
    form.append('image', ready, ready.name);
    const response = await fetch(config.urls.upload, {
      method: 'POST',
      body: form,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(data.message ?? "L'image n'a pas pu être importée.");
    return data.src;
  }

  function filePicker(multiple, onFiles) {
    const input = h('input', {
      type: 'file',
      accept: 'image/jpeg,image/png,image/webp',
      multiple,
      class: 'visually-hidden',
      onchange: () => {
        onFiles([...input.files]);
        input.value = '';
      },
    });
    return input;
  }

  function dropTarget(element, onFiles) {
    element.addEventListener('dragover', (event) => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      element.classList.add('is-over');
    });
    element.addEventListener('dragleave', () =>
      element.classList.remove('is-over'),
    );
    element.addEventListener('drop', (event) => {
      if (!event.dataTransfer?.files.length) return;
      event.preventDefault();
      element.classList.remove('is-over');
      onFiles([...event.dataTransfer.files]);
    });
  }

  function imageField(value, commit) {
    const box = h('div', { class: 'pe-image' });
    let current = value;
    const render = (src, busy = false) => {
      const input = filePicker(false, async (files) => {
        if (!files[0]) return;
        render(src, true);
        try {
          current = await upload(files[0]);
          commit(current);
          render(current);
        } catch (error) {
          toast(error.message, true);
          render(src);
        }
      });
      box.replaceChildren(
        src
          ? h('img', { class: 'pe-image__preview', src, alt: '' })
          : h('div', {
              class: 'pe-image__empty',
              html: `${icon('image')}<span>Glissez ou collez (Ctrl+V) une image ici</span>`,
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
              onclick: () => input.click(),
            },
            busy ? 'Import…' : src ? 'Remplacer' : 'Choisir une image',
          ),
          src
            ? h(
                'button',
                {
                  type: 'button',
                  class: 'admin-button admin-button--light admin-button--small',
                  onclick: () => {
                    current = null;
                    commit(null);
                    render(null);
                  },
                },
                'Retirer',
              )
            : null,
          input,
        ),
      );
    };
    dropTarget(box, async (files) => {
      if (!files[0]) return;
      render(current, true);
      try {
        current = await upload(files[0]);
        commit(current);
      } catch (error) {
        toast(error.message, true);
      }
      render(current);
    });
    render(value);
    return box;
  }

  function imagesField(images, commit) {
    let list = [...images];
    const box = h('div', { class: 'pe-images' });
    let dragIndex = null;

    function render(busy = 0) {
      const input = filePicker(true, add);
      box.replaceChildren(
        h(
          'ul',
          { class: 'pe-images__grid' },
          list.map((src, index) =>
            h(
              'li',
              {
                class: 'pe-images__item',
                draggable: 'true',
                ondragstart: (event) => {
                  dragIndex = index;
                  event.dataTransfer.effectAllowed = 'move';
                  event.dataTransfer.setData('text/plain', String(index));
                },
                ondragover: (event) => {
                  if (dragIndex === null) return;
                  event.preventDefault();
                },
                ondrop: (event) => {
                  if (dragIndex === null) return;
                  event.preventDefault();
                  const [moved] = list.splice(dragIndex, 1);
                  list.splice(index, 0, moved);
                  dragIndex = null;
                  commit([...list]);
                  render();
                },
                ondragend: () => {
                  dragIndex = null;
                },
              },
              h('img', { src, alt: `Photo ${index + 1}`, draggable: 'false' }),
              h('button', {
                type: 'button',
                class: 'pe-images__remove',
                title: 'Retirer',
                'aria-label': `Retirer la photo ${index + 1}`,
                html: icon('close'),
                onclick: () => {
                  list.splice(index, 1);
                  commit([...list]);
                  render();
                },
              }),
            ),
          ),
        ),
        h('button', {
          type: 'button',
          class: 'pe-images__add',
          disabled: busy > 0,
          onclick: () => input.click(),
          html: `${icon('plus')}<span>${busy > 0 ? `Import de ${busy} photo(s)…` : 'Ajouter des photos'}</span>`,
        }),
        input,
        h(
          'span',
          { class: 'admin-field__hint' },
          `${list.length} / ${config.limits.galleryImages} photos. Glissez pour réordonner.`,
        ),
      );
    }

    async function add(files) {
      const room = config.limits.galleryImages - list.length;
      const selected = files.slice(0, Math.max(0, room));
      if (files.length > selected.length) {
        toast(
          `${config.limits.galleryImages} photos au maximum : les suivantes sont ignorées.`,
          true,
        );
      }
      render(selected.length);
      for (const file of selected) {
        try {
          list.push(await upload(file));
          commit([...list]);
        } catch (error) {
          toast(`${file.name} : ${error.message}`, true);
        }
      }
      render();
    }

    dropTarget(box, add);
    render();
    return box;
  }

  /* ---------- Listes (colonnes, chiffres clés, questions) ---------- */

  function listField(field, items, commit) {
    let list = structuredClone(items);
    const box = h('div', { class: 'pe-columns' });
    const save = () => commit(structuredClone(list));

    function render() {
      box.replaceChildren(
        h('span', { class: 'admin-field__label' }, field.label),
        ...list.map((item, index) =>
          h(
            'fieldset',
            { class: 'pe-column' },
            h(
              'legend',
              {},
              `${field.itemLabel} ${index + 1}`,
              h(
                'span',
                { class: 'pe-column__tools' },
                h('button', {
                  type: 'button',
                  class: 'pe-tool pe-tool--small',
                  title: 'Monter',
                  'aria-label': `Monter ${field.itemLabel.toLowerCase()} ${index + 1}`,
                  disabled: index === 0,
                  html: icon('up'),
                  onclick: () => {
                    [list[index - 1], list[index]] = [
                      list[index],
                      list[index - 1],
                    ];
                    save();
                    render();
                  },
                }),
                list.length > field.min
                  ? h('button', {
                      type: 'button',
                      class: 'pe-tool pe-tool--small pe-tool--danger',
                      title: 'Retirer',
                      'aria-label': `Retirer ${field.itemLabel.toLowerCase()} ${index + 1}`,
                      html: icon('trash'),
                      onclick: () => {
                        list.splice(index, 1);
                        save();
                        render();
                      },
                    })
                  : null,
              ),
            ),
            field.fields.map((sub) =>
              fieldControl(sub, item[sub.name], (value) => {
                list[index][sub.name] = value;
                save();
              }),
            ),
          ),
        ),
        list.length < field.max
          ? h('button', {
              type: 'button',
              class: 'pe-images__add',
              onclick: () => {
                list.push(field.create(list.length + 1));
                save();
                render();
              },
              html: `${icon('plus')}<span>Ajouter : ${field.itemLabel.toLowerCase()}</span>`,
            })
          : null,
      );
    }

    render();
    return box;
  }

  /* ================= Canvas ================= */

  const frame = root.querySelector('[data-pe-frame]');
  const iframe = root.querySelector('[data-pe-canvas]');
  let doc = null;
  let toolbar = null;
  let dropLine = null;

  /*
   * Tailles d'écran : la page est rendue à la largeur réelle de l'écran
   * choisi (1280 px pour un ordinateur), puis réduite à l'échelle de la zone
   * disponible. Le canvas montre ainsi la mise en page exacte du site.
   */
  const stage = root.querySelector('[data-pe-stage]');
  const DEVICE_WIDTHS = { desktop: 1280, tablet: 768, mobile: 390 };
  let device = 'desktop';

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
    // Ordinateur : toute la largeur si elle suffit, sinon 1280 px réduits.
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
      frame.dataset.size = device;
      root.querySelectorAll('[data-device]').forEach((other) => {
        const active = other === button;
        other.classList.toggle('is-active', active);
        other.setAttribute('aria-pressed', String(active));
      });
      layoutFrame();
      setTimeout(() => decorateCanvas(), 100);
    }),
  );

  const CANVAS_CSS = `
    html { scroll-behavior: auto !important; }
    .cookie-notice, .back-to-top { display: none !important; }
    [data-block-id] { position: relative; cursor: pointer; }
    [data-block-id]::after {
      content: ''; position: absolute; inset: -6px; z-index: 30;
      border: 2px solid transparent; border-radius: 4px; pointer-events: none;
      transition: border-color .12s;
    }
    [data-block-id="page"]::after { inset: 0; }
    [data-block-id].pe-hover::after { border-color: rgba(0, 134, 203, .45); border-style: dashed; }
    [data-block-id].pe-selected::after { border-color: #0086cb; border-style: solid; }
    .pe-toolbar {
      position: absolute; z-index: 1000; display: flex; align-items: center; gap: 2px;
      padding: 3px; border-radius: 8px; background: #0086cb;
      box-shadow: 0 4px 14px rgba(29, 43, 79, .25); font: 600 12px/1 system-ui, sans-serif;
    }
    .pe-toolbar[hidden], .pe-drop-line[hidden] { display: none; }
    .pe-toolbar__label { padding: 0 8px; color: #fff; white-space: nowrap; }
    .pe-toolbar button, .pe-toolbar span[draggable] {
      display: inline-grid; place-items: center; width: 26px; height: 26px; padding: 0;
      border: 0; border-radius: 6px; background: transparent; color: #fff; cursor: pointer;
    }
    .pe-toolbar span[draggable] { cursor: grab; }
    .pe-toolbar button:hover, .pe-toolbar span[draggable]:hover { background: rgba(255,255,255,.2); }
    .pe-toolbar button:disabled { opacity: .35; cursor: default; }
    .pe-toolbar svg { width: 16px; height: 16px; }
    .pe-drop-line {
      position: absolute; z-index: 1001; height: 4px; border-radius: 2px;
      background: #0086cb; box-shadow: 0 0 0 3px rgba(0,134,203,.25); pointer-events: none;
    }
    .pe-drop-line::before {
      content: attr(data-label); position: absolute; top: -26px; left: 50%;
      transform: translateX(-50%); padding: 4px 10px; border-radius: 999px;
      background: #0086cb; color: #fff; font: 600 12px/1.2 system-ui, sans-serif; white-space: nowrap;
    }
    .pe-dragging [data-block-id] { cursor: copy; }
  `;

  iframe.addEventListener('load', () => {
    doc = iframe.contentDocument;
    if (!doc || !doc.querySelector('[data-canvas-root]')) {
      toast('Le canvas n’a pas pu être chargé : rechargez la page.', true);
      return;
    }
    doc.head.append(h('style', {}, CANVAS_CSS));
    toolbar = doc.createElement('div');
    toolbar.className = 'pe-toolbar';
    toolbar.hidden = true;
    dropLine = doc.createElement('div');
    dropLine.className = 'pe-drop-line';
    dropLine.hidden = true;
    doc.body.append(toolbar, dropLine);
    bindCanvas();
    decorateCanvas();
  });
  iframe.src = config.urls.canvas;

  function blockElements() {
    return [...doc.querySelectorAll('.site-page__content > [data-block-id]')];
  }

  function bindCanvas() {
    doc.addEventListener('mouseover', (event) => {
      doc
        .querySelectorAll('.pe-hover')
        .forEach((el) => el.classList.remove('pe-hover'));
      event.target.closest?.('[data-block-id]')?.classList.add('pe-hover');
    });
    doc.addEventListener('mouseleave', () =>
      doc
        .querySelectorAll('.pe-hover')
        .forEach((el) => el.classList.remove('pe-hover')),
    );
    doc.addEventListener('click', (event) => {
      if (event.target.closest('.pe-toolbar')) return;
      // Liens et boutons de la page inactifs dans l'éditeur.
      if (event.target.closest('a, button, summary')) event.preventDefault();
      const block = event.target.closest('[data-block-id]');
      select(block ? block.dataset.blockId : null);
    });
    doc.addEventListener('dblclick', () =>
      inspector.querySelector('input, textarea, select')?.focus(),
    );
    doc.addEventListener('submit', (event) => event.preventDefault());
    doc.addEventListener('paste', onPaste);
    doc.addEventListener('keydown', shortcuts);
    // Images chargées ou fenêtre redimensionnée : barre d'outils repositionnée.
    doc.addEventListener('load', () => placeToolbar(), true);
    iframe.contentWindow.addEventListener('resize', () => placeToolbar());

    /* Glisser-déposer : nouveau bloc (palette) ou déplacement. */
    doc.addEventListener('dragover', (event) => {
      if (!drag) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = drag.type ? 'copy' : 'move';
      showDropLine(dropIndex(event.clientY));
    });
    doc.addEventListener('dragleave', (event) => {
      if (!event.relatedTarget) dropLine.hidden = true;
    });
    doc.addEventListener('drop', (event) => {
      if (!drag) return;
      event.preventDefault();
      const index = dropIndex(event.clientY);
      const current = drag;
      endDrag();
      if (current.type) insertBlock(current.type, index);
      else moveBlock(current.moveId, index);
    });
  }

  function endDrag() {
    drag = null;
    if (dropLine) dropLine.hidden = true;
    doc?.documentElement.classList.remove('pe-dragging');
  }

  /** Position d'insertion selon la hauteur du pointeur. */
  function dropIndex(clientY) {
    const elements = blockElements();
    const index = elements.findIndex((element) => {
      const { top, height } = element.getBoundingClientRect();
      return clientY < top + height / 2;
    });
    return index < 0 ? elements.length : index;
  }

  function showDropLine(index) {
    const elements = blockElements();
    const content = doc.querySelector('.site-page__content');
    const view = doc.defaultView;
    let rect;
    let y;
    if (elements.length === 0) {
      rect = (
        doc.querySelector('[data-canvas-empty]') ?? content
      ).getBoundingClientRect();
      y = rect.top + 20;
    } else if (index < elements.length) {
      rect = elements[index].getBoundingClientRect();
      const previous = elements[index - 1]?.getBoundingClientRect();
      y = previous ? (previous.bottom + rect.top) / 2 : rect.top - 12;
    } else {
      rect = elements[elements.length - 1].getBoundingClientRect();
      y = rect.bottom + 12;
    }
    dropLine.hidden = false;
    dropLine.dataset.label = drag?.type
      ? `Ajouter : ${config.labels[drag.type]}`
      : 'Déplacer ici';
    Object.assign(dropLine.style, {
      top: `${y + view.scrollY - 2}px`,
      left: `${rect.left + view.scrollX}px`,
      width: `${rect.width}px`,
    });
  }

  /** Bloc ajouté pas encore rendu : on y défilera après le rendu. */
  let pendingScroll = false;

  /** Sélection, survol et barre d'outils dans le canvas. */
  function decorateCanvas({ scroll = false } = {}) {
    if (!doc) return;
    doc
      .querySelectorAll('.pe-selected')
      .forEach((el) => el.classList.remove('pe-selected'));
    const target = doc.querySelector(
      `[data-block-id="${CSS.escape(selectedId ?? 'page')}"]`,
    );
    if (selectedId && !target && scroll) pendingScroll = true;
    if (selectedId && target) {
      target.classList.add('pe-selected');
      if (scroll || pendingScroll) {
        pendingScroll = false;
        const { top, bottom } = target.getBoundingClientRect();
        const height = doc.defaultView.innerHeight;
        if (top < 60 || bottom > height)
          target.scrollIntoView({ block: 'center' });
      }
    }
    placeToolbar();
  }

  function placeToolbar() {
    if (!doc || !toolbar) return;
    const target = selectedId
      ? doc.querySelector(`[data-block-id="${CSS.escape(selectedId)}"]`)
      : null;
    if (!target) {
      toolbar.hidden = true;
      return;
    }
    const block = findBlock(selectedId);
    const index = page.blocks.indexOf(block);
    const button = (name, title, handler, disabled = false) => {
      const element = doc.createElement('button');
      element.type = 'button';
      element.title = title;
      element.setAttribute('aria-label', title);
      element.disabled = disabled;
      element.innerHTML = icon(name);
      element.addEventListener('click', (event) => {
        event.stopPropagation();
        handler();
      });
      return element;
    };
    const grip = doc.createElement('span');
    grip.draggable = true;
    grip.title = 'Glisser pour déplacer';
    grip.innerHTML = icon('move');
    grip.addEventListener('dragstart', (event) => {
      drag = { moveId: block.id };
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', block.id);
      doc.documentElement.classList.add('pe-dragging');
    });
    grip.addEventListener('dragend', endDrag);
    const name = doc.createElement('span');
    name.className = 'pe-toolbar__label';
    name.textContent = label(block);
    toolbar.replaceChildren(
      name,
      grip,
      button('up', 'Monter', () => stepBlock(block.id, -1), index === 0),
      button(
        'down',
        'Descendre',
        () => stepBlock(block.id, 1),
        index === page.blocks.length - 1,
      ),
      button('copy', 'Dupliquer', () => duplicateBlock(block.id)),
      button('trash', 'Supprimer', () => removeBlock(block.id)),
    );
    toolbar.hidden = false;
    const view = doc.defaultView;
    const rect = target.getBoundingClientRect();
    const width = toolbar.offsetWidth;
    toolbar.style.top = `${Math.max(0, rect.top + view.scrollY - 40)}px`;
    toolbar.style.left = `${Math.max(4, Math.min(rect.right + view.scrollX - width + 6, view.innerWidth + view.scrollX - width - 4))}px`;
  }

  /* Rendu par le serveur, après une courte pause dans la saisie. */
  let renderTimer = null;
  let renderSeq = 0;
  const canvasError = h('p', {
    class: 'pe-canvas-error',
    role: 'status',
    hidden: true,
  });
  stage.append(canvasError);

  function scheduleCanvas() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(refreshCanvas, 250);
  }

  async function refreshCanvas() {
    if (!doc) return;
    const seq = ++renderSeq;
    try {
      const response = await fetch(config.urls.render, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page }),
      });
      if (response.status === 401) {
        toast(
          'Session expirée : reconnectez-vous dans un autre onglet, puis enregistrez.',
          true,
        );
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (seq !== renderSeq) return;
      if (!response.ok) {
        canvasError.textContent = `Aperçu non mis à jour : ${data.message ?? 'erreur'}`;
        canvasError.hidden = false;
        return;
      }
      canvasError.hidden = true;
      const current = doc.querySelector('[data-canvas-root]');
      const template = doc.createElement('template');
      template.innerHTML = data.html.trim();
      current.replaceWith(template.content);
      decorateCanvas();
    } catch (error) {
      console.error('[canvas]', error);
      canvasError.textContent = 'Aperçu indisponible (connexion au serveur ?).';
      canvasError.hidden = false;
    }
  }

  /* ================= Raccourcis clavier ================= */

  // Sans instanceof : les éléments du canvas viennent d'un autre document.
  const isTyping = (target) =>
    Boolean(target?.isContentEditable) ||
    /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName ?? '');

  function shortcuts(event) {
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (mod && key === 's') {
      event.preventDefault();
      save();
      return;
    }
    if (isTyping(event.target)) return;
    if (mod && key === 'z' && !event.shiftKey) {
      event.preventDefault();
      undo();
    } else if (mod && (key === 'y' || (key === 'z' && event.shiftKey))) {
      event.preventDefault();
      redo();
    } else if (
      (event.key === 'Delete' || event.key === 'Backspace') &&
      selectedId
    ) {
      event.preventDefault();
      removeBlock(selectedId);
    } else if (event.key === 'Escape') {
      select(null);
    } else if (mod && key === 'd' && selectedId) {
      event.preventDefault();
      duplicateBlock(selectedId);
    }
  }

  document.addEventListener('keydown', shortcuts);

  /* ================= Coller une image (Ctrl+V) ================= */

  /** Image du presse-papiers (copie d'image, capture d'écran, fichier). */
  function clipboardImage(event) {
    const items = [...(event.clipboardData?.items ?? [])];
    const item = items.find(
      (entry) => entry.kind === 'file' && entry.type.startsWith('image/'),
    );
    return item?.getAsFile() ?? null;
  }

  /**
   * L'image va dans le bloc sélectionné qui en accepte une (image, image +
   * texte, galerie) ou dans le bandeau avec photo ; sinon un bloc Image est
   * ajouté après la sélection.
   */
  async function onPaste(event) {
    const file = clipboardImage(event);
    if (!file) return;
    // Texte collé dans un champ : comportement normal.
    const hasText = event.clipboardData.types.includes('text/plain');
    if (isTyping(event.target) && hasText) return;
    event.preventDefault();
    const block = selectedId ? findBlock(selectedId) : null;
    toast('Import de l’image collée…');
    let src;
    try {
      src = await upload(file);
    } catch (error) {
      toast(error.message, true);
      return;
    }
    if (block && (block.type === 'image' || block.type === 'imageText')) {
      change(
        (next) => {
          next.blocks.find((item) => item.id === block.id).image = src;
        },
        { structure: true },
      );
      toast(`Image placée dans le bloc « ${label(block)} ».`);
    } else if (block?.type === 'gallery') {
      change(
        (next) => {
          next.blocks.find((item) => item.id === block.id).images.push(src);
        },
        { structure: true },
      );
      toast('Photo ajoutée à la galerie.');
    } else if (!block && page.heading.style === 'image') {
      change((next) => (next.heading.image = src), { structure: true });
      toast('Photo du bandeau remplacée.');
    } else {
      const image = { ...createBlock('image'), image: src };
      change((next) => next.blocks.splice(insertionIndex(next), 0, image), {
        structure: true,
      });
      select(image.id, { scroll: true });
      toast('Bloc Image ajouté avec l’image collée.');
    }
  }

  document.addEventListener('paste', onPaste);

  /* ================= Démarrage ================= */

  updateBar();
  renderStructure();
  renderInspector();
  saveState.textContent = '';
})();
