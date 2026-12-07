import { validateMemberForm } from './member-form';

const valid = {
  name: '  Marie   Durand ',
  roles: 'Ingénieure\r\n\r\n  Projeteuse  \n',
  biography: ' Parcours. \r\n',
  groupId: 'associes',
};

describe('validateMemberForm', () => {
  it('normalise les champs (espaces, une fonction par ligne)', () => {
    expect(validateMemberForm(valid)).toEqual({
      ok: true,
      groupId: 'associes',
      fields: {
        name: 'Marie Durand',
        roles: ['Ingénieure', 'Projeteuse'],
        biography: 'Parcours.',
      },
    });
  });

  it.each([
    [{ name: '   ' }, 'Le nom est obligatoire.'],
    [{ name: 'x'.repeat(81) }, 'Le nom ne doit pas dépasser 80 caractères.'],
    [
      { roles: 'a\nb\nc\nd\ne\nf\ng' },
      '6 fonctions au maximum (une par ligne).',
    ],
    [
      { biography: 'x'.repeat(2001) },
      'Le parcours ne doit pas dépasser 2000 caractères.',
    ],
    [{ groupId: '' }, 'Choisissez une section.'],
  ])('refuse %j', (change, message) => {
    const result = validateMemberForm({ ...valid, ...change });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors).toContain(message);
  });
});
