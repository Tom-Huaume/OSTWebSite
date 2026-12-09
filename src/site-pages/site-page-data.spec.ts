import {
  PageConflictError,
  PageDataError,
  addPage,
  duplicatePage,
  isPageImage,
  movePage,
  pageImages,
  parsePageContent,
  parseSitePages,
  removePage,
  updatePage,
} from './site-page-data';
import { SitePages } from './site-page.types';
import { withDefaultPages } from './default-pages';

const content = (overrides: Record<string, unknown> = {}) =>
  parsePageContent({
    title: 'Nos engagements',
    slug: 'nos-engagements',
    ...overrides,
  });

describe('pages créées : validation', () => {
  it('normalise une page et ses blocs', () => {
    const page = content({
      blocks: [
        { type: 'heading', text: '  Titre  ', level: 3, align: 'center' },
        { type: 'text', text: 'Ligne\r\nsuivante' },
        { type: 'spacer', size: 'énorme' },
        { type: 'projects', count: 99, projectType: '' },
      ],
    });
    // Ancien alignement du titre repris dans la disposition.
    expect(page.blocks[0]).toEqual(
      expect.objectContaining({
        text: 'Titre',
        level: 3,
        layout: {
          width: 'auto',
          align: 'center',
          background: 'none',
          spacing: 'normal',
        },
      }),
    );
    expect(page.blocks[1]).toEqual(
      expect.objectContaining({ text: 'Ligne\nsuivante' }),
    );
    expect(page.blocks[2]).toEqual(
      expect.objectContaining({ size: 'medium', line: false }),
    );
    expect(page.blocks[3]).toEqual(
      expect.objectContaining({ count: 12, projectType: null }),
    );
    expect(page.published).toBe(false);
    expect(page.heading.style).toBe('simple');
  });

  it('refuse adresses réservées, images et liens douteux', () => {
    expect(() => content({ slug: 'projets' })).toThrow(/réservée/);
    expect(() => content({ slug: 'admin' })).toThrow(/réservée/);
    expect(() => content({ slug: 'Avec Espaces' })).toThrow(/invalide/);
    expect(() => content({ title: '' })).toThrow(/obligatoire/);
    expect(() =>
      content({
        blocks: [{ type: 'image', image: 'https://pirate.example/x.jpg' }],
      }),
    ).toThrow(/image invalide/);
    expect(() =>
      content({
        blocks: [{ type: 'button', label: 'x', url: 'javascript:alert(1)' }],
      }),
    ).toThrow(/adresse invalide/);
    expect(() => content({ blocks: [{ type: 'script' }] })).toThrow(
      PageDataError,
    );
    expect(() =>
      content({ blocks: [{ type: 'columns', columns: [{ title: 'seule' }] }] }),
    ).toThrow(/colonnes/);
  });

  it('accepte les images du site, des médias et importées', () => {
    expect(
      isPageImage('/uploads/pages/0b7f7c9e-0000-4000-8000-000000000000.jpg'),
    ).toBe(true);
    expect(isPageImage('/public/images/team/equipe.jpg')).toBe(true);
    expect(isPageImage('/medias/2026/04/photo.jpg')).toBe(true);
    expect(isPageImage('/public/images/../../etc/passwd.jpg')).toBe(false);
    expect(isPageImage('/uploads/team/x.jpg')).toBe(false);
  });

  it('donne un identifiant unique à chaque bloc', () => {
    const page = content({
      blocks: [
        { type: 'text', id: 'a', text: 'x' },
        { type: 'text', id: 'a', text: 'y' },
      ],
    });
    expect(new Set(page.blocks.map((block) => block.id)).size).toBe(2);
  });
});

describe('pages créées : nouveaux blocs et disposition', () => {
  it('valide la disposition et reprend la largeur d’une ancienne image', () => {
    const page = content({
      blocks: [
        { type: 'image', width: 'wide' },
        {
          type: 'text',
          text: 'x',
          layout: {
            width: 'full',
            background: 'dark',
            spacing: 'large',
            align: 'x',
          },
        },
      ],
    });
    expect(page.blocks[0].layout.width).toBe('wide');
    expect(page.blocks[1].layout).toEqual({
      width: 'full',
      align: 'left',
      background: 'dark',
      spacing: 'large',
    });
  });

  it('accepte vidéo, citation, chiffres, questions et bandeau', () => {
    const page = content({
      blocks: [
        { type: 'video', url: 'https://youtu.be/dQw4w9WgXcQ' },
        { type: 'quote', text: 'Bravo', author: 'A. B.' },
        {
          type: 'stats',
          items: [
            { value: '30', label: 'Collaborateurs' },
            { value: '4', label: 'Agences' },
          ],
        },
        { type: 'faq', items: [{ question: 'Où ?', answer: 'Rennes' }] },
        {
          type: 'callout',
          title: 'Un projet ?',
          buttonLabel: 'Écrire',
          buttonUrl: '/contact/',
        },
      ],
    });
    expect(page.blocks.map((block) => block.type)).toEqual([
      'video',
      'quote',
      'stats',
      'faq',
      'callout',
    ]);
  });

  it('refuse un lien vidéo inconnu et des listes hors limites', () => {
    expect(() =>
      content({ blocks: [{ type: 'video', url: 'https://pirate.example/v' }] }),
    ).toThrow(/YouTube ou Vimeo/);
    expect(() =>
      content({ blocks: [{ type: 'stats', items: [{ value: '1' }] }] }),
    ).toThrow(/chiffres/);
    expect(() => content({ blocks: [{ type: 'faq', items: [] }] })).toThrow(
      /questions/,
    );
    expect(() =>
      content({
        blocks: [{ type: 'callout', buttonUrl: 'javascript:alert(1)' }],
      }),
    ).toThrow(/adresse invalide/);
  });
});

describe('pages créées : modifications', () => {
  const empty: SitePages = { pages: [], imported: [] };

  it('ajoute, modifie, déplace, duplique et supprime', () => {
    const first = addPage(empty, content());
    const second = addPage(
      first.data,
      content({ slug: 'autre', title: 'Autre' }),
    );
    expect(() => addPage(second.data, content())).toThrow(/déjà utilisée/);

    const moved = movePage(second.data, second.page.id, -1);
    expect(moved.pages.map((p) => p.slug)).toEqual([
      'autre',
      'nos-engagements',
    ]);

    const copy = duplicatePage(moved, first.page.id);
    expect(copy.page).toEqual(
      expect.objectContaining({
        slug: 'nos-engagements-copie',
        published: false,
      }),
    );
    expect(duplicatePage(copy.data, first.page.id).page.slug).toBe(
      'nos-engagements-copie-2',
    );

    const removed = removePage(copy.data, second.page.id);
    expect(removed.pages.map((p) => p.slug)).not.toContain('autre');
    expect(() =>
      parseSitePages(JSON.parse(JSON.stringify(removed))),
    ).not.toThrow();
  });

  it('refuse d’écraser une version enregistrée entre-temps', () => {
    const { data, page } = addPage(empty, content());
    const updated = updatePage(
      data,
      page.id,
      content({ title: 'Nouveau' }),
      page.updatedAt,
    );
    expect(updated.pages[0].title).toBe('Nouveau');
    expect(() =>
      updatePage(updated, page.id, content(), '2000-01-01T00:00:00.000Z'),
    ).toThrow(PageConflictError);
  });

  it('liste les images importées d’une page', () => {
    const uploaded = '/uploads/pages/0b7f7c9e-0000-4000-8000-000000000000.jpg';
    const page = content({
      heading: { style: 'image', image: uploaded },
      blocks: [
        {
          type: 'gallery',
          images: [uploaded, '/public/images/team/equipe.jpg'],
        },
      ],
    });
    expect(pageImages(page)).toEqual([uploaded, uploaded]);
  });
});

describe('pages par défaut (Compétences, Recrutement)', () => {
  it('les crée une seule fois, en tête, sans écraser une adresse prise', () => {
    const once = withDefaultPages({ pages: [], imported: [] }, '2026-01-01');
    expect(once.pages.map((page) => page.slug)).toEqual([
      'competences',
      'recrutement',
    ]);
    expect(withDefaultPages(once, '2026-01-02')).toBe(once);

    // Supprimées ensuite : jamais recréées.
    const removed = { ...once, pages: [] };
    expect(withDefaultPages(removed, '2026-01-03').pages).toEqual([]);

    const taken = addPage(
      { pages: [], imported: [] },
      content({ slug: 'competences', title: 'Ma page' }),
    ).data;
    const merged = withDefaultPages(taken, '2026-01-01');
    expect(merged.pages.map((page) => page.title)).toEqual([
      'Recrutement',
      'Ma page',
    ]);
    // Le contenu reste valide.
    expect(() =>
      parseSitePages(JSON.parse(JSON.stringify(once))),
    ).not.toThrow();
  });
});
