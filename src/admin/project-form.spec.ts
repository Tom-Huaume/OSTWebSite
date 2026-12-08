import { readProjectForm, validateProjectForm } from './project-form';

const body = (overrides: Record<string, unknown> = {}) => ({
  title: '  Groupe scolaire   RENNES (35) ',
  slug: '',
  year: '2024',
  mission: ' EXE ',
  cost: '',
  description: 'Ligne 1\r\nLigne 2',
  published: '1',
  position: '3',
  types: 'tertiaire',
  materials: ['paille', 'paille', 'structure-bois'],
  architects: 'TVK\n\n  Atelier  A \nTVK',
  owners: '',
  contractors: '',
  lat: '48,11',
  lng: '-1.68',
  ...overrides,
});

describe('formulaire projet', () => {
  it('normalise les champs saisis', () => {
    const result = validateProjectForm(readProjectForm(body()));
    if (!result.ok) throw new Error(result.errors.join(' '));

    expect(result.fields).toEqual(
      expect.objectContaining({
        title: 'Groupe scolaire RENNES (35)',
        slug: 'groupe-scolaire-rennes-35',
        year: 2024,
        mission: 'EXE',
        cost: null,
        description: 'Ligne 1\nLigne 2',
        published: true,
        inProgress: false,
        types: ['tertiaire'],
        materials: ['paille', 'structure-bois'],
        architects: ['TVK', 'Atelier A'],
        owners: [],
        location: { lat: 48.11, lng: -1.68 },
      }),
    );
    expect(result.position).toBe(2);
  });

  it('accepte une position absente et une adresse saisie', () => {
    const result = validateProjectForm(
      readProjectForm(
        body({ position: '', slug: 'Mon Projet', lat: '', lng: '' }),
      ),
    );
    if (!result.ok) throw new Error(result.errors.join(' '));
    expect(result.position).toBeNull();
    expect(result.fields.slug).toBe('mon-projet');
    expect(result.fields.location).toBeNull();
  });

  it('signale les erreurs', () => {
    const result = validateProjectForm(
      readProjectForm(
        body({ title: '', year: '19', lat: '200', position: '0' }),
      ),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual(
      expect.arrayContaining([
        'Le titre est obligatoire.',
        expect.stringContaining('Année'),
        expect.stringContaining('Localisation'),
        expect.stringContaining('Position'),
      ]),
    );
  });

  it('ignore les valeurs qui ne sont pas du texte', () => {
    const values = readProjectForm({ title: ['a', 'b'], types: [1, 'x'] });
    expect(values.title).toBe('');
    expect(values.types).toEqual(['x']);
  });
});
