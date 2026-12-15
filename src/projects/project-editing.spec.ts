import { fixtureCatalog } from '../../test/helpers/project-catalog';
import {
  ProjectDataError,
  ProjectFields,
  addChoice,
  addProject,
  choiceUsage,
  linkAffaire,
  moveProject,
  moveProjectNextTo,
  removeChoice,
  removeProject,
  renameChoice,
  reorderProjects,
  setIntro,
  setPublished,
  slugify,
  sortChoices,
  updateProject,
} from './project-editing';
import { parseProjectCatalog } from './project-catalog';

const fields = (overrides: Partial<ProjectFields> = {}): ProjectFields => ({
  slug: 'ecole-vitre-35',
  title: 'École VITRÉ (35)',
  inProgress: false,
  published: true,
  year: 2025,
  mission: 'EXE',
  cost: null,
  description: '',
  thumbnail: '/public/images/projects/feval-rennes-35.jpg',
  heroImage: null,
  gallery: [],
  types: ['tertiaire'],
  materials: [],
  architects: ['TVK'],
  owners: [],
  contractors: [],
  location: { lat: 48.12, lng: -1.2 },
  ...overrides,
});

const slugs = (catalog: { projects: readonly { slug: string }[] }) =>
  catalog.projects.map((project) => project.slug);

describe('project-editing', () => {
  it('fabrique une adresse lisible à partir du titre', () => {
    expect(slugify('Féval RENNES (35)')).toBe('feval-rennes-35');
    expect(slugify("  Cœur d'îlot — Saint-Malo ")).toBe(
      'coeur-d-ilot-saint-malo',
    );
    expect(slugify('***')).toBe('');
  });

  it('applique un ordre complet et refuse une liste partielle ou en double', () => {
    const catalog = fixtureCatalog();
    const reversed = slugs(catalog).reverse();

    expect(slugs(reorderProjects(catalog, reversed))).toEqual(reversed);
    expect(() => reorderProjects(catalog, reversed.slice(1))).toThrow(
      ProjectDataError,
    );
    expect(() =>
      reorderProjects(catalog, [reversed[0], ...reversed.slice(0, -1)]),
    ).toThrow(ProjectDataError);
    expect(() =>
      reorderProjects(catalog, ['inconnu', ...reversed.slice(1)]),
    ).toThrow(ProjectDataError);
  });

  it('ajoute un projet en tête avec un nouvel identifiant', () => {
    const catalog = fixtureCatalog();
    const { catalog: next, project } = addProject(catalog, fields());

    expect(slugs(next)[0]).toBe('ecole-vitre-35');
    expect(project.id).toBe(Math.max(...catalog.projects.map((p) => p.id)) + 1);
    // Le résultat reste un catalogue valide.
    expect(() => parseProjectCatalog(next)).not.toThrow();
  });

  it('refuse une adresse déjà prise, réservée ou mal formée', () => {
    const catalog = fixtureCatalog();
    expect(() =>
      addProject(catalog, fields({ slug: 'feval-rennes-35' })),
    ).toThrow(ProjectDataError);
    expect(() => addProject(catalog, fields({ slug: 'nouveau' }))).toThrow(
      /réservée/,
    );
    expect(() => addProject(catalog, fields({ slug: 'A b' }))).toThrow(
      /invalide/,
    );
    expect(() => addProject(catalog, fields({ types: ['inconnu'] }))).toThrow(
      /catégorie inconnue/,
    );
  });

  it('modifie un projet, y compris son adresse et sa position', () => {
    const catalog = fixtureCatalog();
    const original = catalog.projects[0];
    const next = updateProject(
      catalog,
      original.slug,
      fields({ slug: 'feval-renomme' }),
      2,
    );

    expect(slugs(next)[2]).toBe('feval-renomme');
    expect(next.projects[2].id).toBe(original.id);
    expect(next.projects).toHaveLength(catalog.projects.length);
  });

  it('garde son adresse à un projet modifié sans changement', () => {
    const catalog = fixtureCatalog();
    const slug = catalog.projects[1].slug;
    expect(() => updateProject(catalog, slug, fields({ slug }))).not.toThrow();
  });

  it('déplace, masque et supprime', () => {
    const catalog = fixtureCatalog();
    const [first, second] = slugs(catalog);
    const last = slugs(catalog).at(-1) as string;

    expect(slugs(moveProject(catalog, first, 'down')).slice(0, 2)).toEqual([
      second,
      first,
    ]);
    expect(slugs(moveProject(catalog, last, 'top'))[0]).toBe(last);
    expect(slugs(moveProject(catalog, first, 'up'))[0]).toBe(first);
    expect(slugs(moveProject(catalog, first, 'bottom')).at(-1)).toBe(first);

    expect(setPublished(catalog, first, false).projects[0].published).toBe(
      false,
    );
    expect(slugs(removeProject(catalog, first))).not.toContain(first);
    expect(() => removeProject(catalog, 'absent')).toThrow(/introuvable/);
  });

  it('place un projet avant ou après un autre, dans les deux sens', () => {
    const catalog = fixtureCatalog();
    const all = slugs(catalog);
    const [a, b, c] = all;
    const start = (slug: string, anchor: string, side: 'before' | 'after') =>
      slugs(moveProjectNextTo(catalog, slug, anchor, side)).slice(0, 3);

    expect(start(a, c, 'after')).toEqual([b, c, a]);
    expect(start(a, c, 'before')).toEqual([b, a, c]);
    expect(start(c, a, 'before')).toEqual([c, a, b]);
    expect(start(c, a, 'after')).toEqual([a, c, b]);
    expect(start(b, b, 'after')).toEqual([a, b, c]);
    expect(
      slugs(moveProjectNextTo(catalog, a, all.at(-1) as string, 'after')).at(
        -1,
      ),
    ).toBe(a);
    expect(() => moveProjectNextTo(catalog, a, 'absent', 'after')).toThrow(
      /introuvable/,
    );
  });

  it('enregistre une introduction non vide', () => {
    const catalog = fixtureCatalog();
    expect(setIntro(catalog, '  Nos références.\r\n ').intro).toBe(
      'Nos références.',
    );
    expect(() => setIntro(catalog, '   ')).toThrow(/vide/);
  });

  describe('catégories', () => {
    it('trie par ordre alphabétique, symboles à la fin', () => {
      expect(
        sortChoices([
          { slug: 'p', label: '★ Publiée dans la presse' },
          { slug: 'e', label: 'Équipements' },
          { slug: 'a', label: 'Abattoirs' },
          { slug: 'b', label: 'bureaux' },
        ]).map((choice) => choice.slug),
      ).toEqual(['a', 'b', 'e', 'p']);
    });

    it('ajoute une catégorie avec un identifiant unique', () => {
      const catalog = fixtureCatalog();
      const next = addChoice(catalog, 'materials', '  Pierre  massive ');
      expect(next.materials).toContainEqual({
        slug: 'pierre-massive',
        label: 'Pierre massive',
      });
      expect(() => addChoice(next, 'materials', 'pierre massive')).toThrow(
        /existe déjà/,
      );
    });

    it('renomme sans changer l’identifiant (liens conservés)', () => {
      const catalog = fixtureCatalog();
      const next = renameChoice(catalog, 'types', 'tertiaire', 'Bureaux');
      expect(next.types).toContainEqual({
        slug: 'tertiaire',
        label: 'Bureaux',
      });
      expect(next.projects[0].types).toEqual(['tertiaire']);
    });

    it('supprime une catégorie et la retire des projets', () => {
      const catalog = fixtureCatalog();
      expect(choiceUsage(catalog, 'materials').get('structure-bois')).toBe(2);

      const next = removeChoice(catalog, 'materials', 'structure-bois');
      expect(next.materials.map((c) => c.slug)).not.toContain('structure-bois');
      expect(
        next.projects.some((p) => p.materials.includes('structure-bois')),
      ).toBe(false);
      expect(() => parseProjectCatalog(next)).not.toThrow();
    });
  });
});

describe('lien avec une affaire de la base de gestion', () => {
  it('se pose à la création et survit aux modifications du formulaire', () => {
    const { catalog } = addProject(fixtureCatalog(), fields(), 0, '21-407');
    const updated = updateProject(
      catalog,
      'ecole-vitre-35',
      fields({ title: 'École VITRÉ' }),
    );
    expect(updated.projects[0].affaireCode).toBe('21-407');
    expect(updated.projects[0].title).toBe('École VITRÉ');
  });

  it('relie, refuse une affaire déjà prise, puis délie', () => {
    const linked = linkAffaire(fixtureCatalog(), 'feval-rennes-35', '26-223');
    expect(linked.projects[0].affaireCode).toBe('26-223');
    expect(() => linkAffaire(linked, 'velodrome-loudeac-35', '26-223')).toThrow(
      ProjectDataError,
    );
    // Relier de nouveau à la même affaire est sans effet.
    expect(
      linkAffaire(linked, 'feval-rennes-35', '26-223').projects[0].affaireCode,
    ).toBe('26-223');
    expect(
      linkAffaire(linked, 'feval-rennes-35', null).projects[0].affaireCode,
    ).toBeNull();
  });

  it('est relu et contrôlé avec le catalogue', () => {
    const linked = linkAffaire(fixtureCatalog(), 'feval-rennes-35', 'P1540');
    const json = JSON.parse(JSON.stringify(linked)) as {
      projects: { affaireCode: string }[];
    };
    expect(parseProjectCatalog(json).projects[0].affaireCode).toBe('P1540');
    json.projects[1].affaireCode = 'P1540';
    expect(() => parseProjectCatalog(json)).toThrow('reliée à deux projets');
    json.projects[1].affaireCode = '123';
    expect(() => parseProjectCatalog(json)).toThrow(
      "numéro d'affaire invalide",
    );
  });
});
