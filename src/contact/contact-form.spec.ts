import { CONTACT_LIMITS, isSpam, parseContactForm } from './contact-form';

const VALID = {
  firstName: 'Marie',
  lastName: 'Durand',
  email: 'marie@example.com',
  message: 'Bonjour, je souhaite un devis.',
  consent: '1',
};

describe('parseContactForm', () => {
  it('accepte un formulaire complet et nettoie les espaces', () => {
    const result = parseContactForm({ ...VALID, firstName: '  Marie ' });

    expect(result).toEqual({
      valid: true,
      values: {
        firstName: 'Marie',
        lastName: 'Durand',
        email: 'marie@example.com',
        message: 'Bonjour, je souhaite un devis.',
        consent: true,
      },
    });
  });

  it('accepte un nom vide et une case non cochée (champs facultatifs)', () => {
    const result = parseContactForm({
      email: VALID.email,
      message: VALID.message,
    });

    expect(result.valid).toBe(true);
    expect(result.values.consent).toBe(false);
  });

  it('exige l’adresse mail et le message', () => {
    const result = parseContactForm({});

    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.errors).toEqual({
      email: 'Ce champ est requis.',
      message: 'Ce champ est requis.',
    });
  });

  it.each(['pas-une-adresse', 'a@b', 'a b@exemple.fr'])(
    'refuse l’adresse « %s »',
    (email) => {
      const result = parseContactForm({ ...VALID, email });
      expect(result.valid).toBe(false);
    },
  );

  it('refuse les retours à la ligne dans le nom (injection d’en-tête)', () => {
    const result = parseContactForm({ ...VALID, lastName: 'Durand\r\nBcc: x' });

    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.errors.lastName).toBeDefined();
  });

  it('limite la longueur des champs', () => {
    const result = parseContactForm({
      ...VALID,
      firstName: 'a'.repeat(CONTACT_LIMITS.name + 1),
      message: 'a'.repeat(CONTACT_LIMITS.message + 1),
    });

    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(Object.keys(result.errors).sort()).toEqual(['firstName', 'message']);
  });

  it('ignore les valeurs qui ne sont pas du texte', () => {
    const result = parseContactForm({ ...VALID, email: ['a@b.fr'] });

    expect(result.valid).toBe(false);
    expect(result.values.email).toBe('');
  });

  it.each([null, undefined, 'texte', 42])('supporte un corps %p', (body) => {
    expect(parseContactForm(body).valid).toBe(false);
  });
});

describe('isSpam', () => {
  it('détecte le champ piège rempli', () => {
    expect(isSpam({ ...VALID, website: 'http://spam.example' })).toBe(true);
  });

  it('laisse passer un humain', () => {
    expect(isSpam({ ...VALID, website: '' })).toBe(false);
    expect(isSpam(VALID)).toBe(false);
  });
});
