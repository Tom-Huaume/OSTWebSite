import { DEFAULT_THEME } from './theme';
import {
  DEFAULT_CONTACT,
  DEFAULT_HOME,
  homeImages,
  isSiteImage,
  parseContactSettings,
  parseHomeSettings,
  parseSiteSettings,
} from './site-settings-data';

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe('réglages de l’accueil', () => {
  it('relit le contenu d’origine sans le modifier', () => {
    expect(parseHomeSettings(clone(DEFAULT_HOME))).toEqual(DEFAULT_HOME);
  });

  it('affiche toutes les sections si rien n’est précisé', () => {
    const content = clone(DEFAULT_HOME) as unknown as Record<string, unknown>;
    delete content.show;
    expect(parseHomeSettings(content).show).toEqual(DEFAULT_HOME.show);
    const hidden = parseHomeSettings({ ...content, show: { news: false } });
    expect(hidden.show.news).toBe(false);
    expect(hidden.show.map).toBe(true);
  });

  it('refuse liens et images douteux, borne le nombre de projets', () => {
    type Slides = { slides: { path: string; imageSrc: string }[] };
    const home = clone(DEFAULT_HOME) as unknown as Slides &
      Record<string, unknown>;
    expect(
      parseHomeSettings({
        ...home,
        projects: { ...DEFAULT_HOME.projects, latestCount: 99 },
      }).projects.latestCount,
    ).toBe(24);
    home.slides[0].path = 'javascript:alert(1)';
    expect(() => parseHomeSettings(home)).toThrow(/adresse invalide/);
    home.slides[0].path = '/projets/';
    home.slides[0].imageSrc = 'https://pirate.example/x.jpg';
    expect(() => parseHomeSettings(home)).toThrow(/image invalide/);
  });

  it('reconnaît les images du site et importées', () => {
    expect(isSiteImage('/public/images/slides/feval-rennes.jpg')).toBe(true);
    expect(
      isSiteImage('/uploads/site/0b7f7c9e-0000-4000-8000-000000000000.jpg'),
    ).toBe(true);
    expect(
      isSiteImage('/uploads/pages/0b7f7c9e-0000-4000-8000-000000000000.jpg'),
    ).toBe(false);
    expect(isSiteImage('/public/images/../secret.jpg')).toBe(false);
    const home = clone(DEFAULT_HOME);
    const uploaded = '/uploads/site/0b7f7c9e-0000-4000-8000-000000000000.jpg';
    (home.slides[0] as { imageSrc: string }).imageSrc = uploaded;
    expect(homeImages(home)).toEqual([uploaded]);
  });
});

describe('réglages de la page Contact', () => {
  it('relit les réglages par défaut (agences du pied de page)', () => {
    const contact = parseContactSettings(clone(DEFAULT_CONTACT));
    expect(contact).toEqual(DEFAULT_CONTACT);
    expect(contact.offices[0].name).toBe('Siège de Rennes');
  });

  it('valide destinataire et agences', () => {
    expect(() =>
      parseContactSettings({
        ...DEFAULT_CONTACT,
        recipient: 'pas-une-adresse',
      }),
    ).toThrow(/e-mail invalide/);
    expect(() =>
      parseContactSettings({ ...DEFAULT_CONTACT, title: '' }),
    ).toThrow(/obligatoire/);
    const contact = parseContactSettings({
      ...DEFAULT_CONTACT,
      confirmation: '',
      offices: [
        {
          name: 'Brest',
          addressLines: 'Rue A\n\n29200 Brest',
          phone: '02',
          email: '',
        },
      ],
    });
    expect(contact.offices[0].addressLines).toEqual(['Rue A', '29200 Brest']);
    // Message vide : message par défaut.
    expect(contact.confirmation).toBe(DEFAULT_CONTACT.confirmation);
  });
});

describe('fichier de réglages', () => {
  it('complète une page absente par son contenu d’origine', () => {
    const settings = parseSiteSettings({ contact: { title: 'Écrivez-nous' } });
    expect(settings.home).toEqual(DEFAULT_HOME);
    expect(settings.contact.title).toBe('Écrivez-nous');
    expect(settings.versions).toEqual({ home: '', contact: '', theme: '' });
    expect(settings.theme).toEqual(DEFAULT_THEME);
  });
});
