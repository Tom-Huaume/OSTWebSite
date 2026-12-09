import { SiteContent } from './site.types';

/** Éléments communs à toutes les pages, repris de www.ouest-structures.com. */
export const SITE_CONTENT: SiteContent = {
  name: 'Ouest structures',
  linkedinUrl: 'https://www.linkedin.com/company/oueststructures/',
  // Les pages de l'éditeur affichées au menu (dont Compétences et
  // Recrutement) s'insèrent avant « Contact » (LayoutService).
  navigation: [
    { label: 'Projets', path: '/projets/' },
    { label: 'Equipe', path: '/equipe/' },
    { label: 'Contact', path: '/contact/' },
  ],
  footer: {
    companyName: 'Ouest Structures',
    offices: [
      {
        name: 'Siège de Rennes',
        addressLines: ['14 D Rue du Patis Tatelin,', '35700 Rennes'],
      },
      {
        name: 'Agence de Nantes',
        addressLines: ['22-24 mail Pablo Picasso,', '44000 Nantes'],
      },
      {
        name: 'Agence de Paris',
        addressLines: ['73 rue de Vaugirard', '75006 Paris'],
      },
      {
        name: 'Agence de Quimper',
        addressLines: ['64 av. de Kéradennec', '29000 Quimper'],
      },
    ],
    links: [
      { label: 'Contact', path: '/contact/' },
      { label: 'Plan du site', path: '/plan-du-site/' },
      { label: 'Mentions légales', path: '/mentions-legales/' },
      {
        label: 'Politique de confidentialité',
        path: '/politique-de-confidentialite/',
      },
    ],
    credit: { label: 'Réalisation : Voyelle', url: 'https://www.voyelle.fr' },
  },
  cookieNotice:
    'Nous utilisons des cookies pour vous garantir la meilleure expérience sur notre site web. Si vous continuez à utiliser ce site, nous supposerons que vous en êtes satisfait.',
};
