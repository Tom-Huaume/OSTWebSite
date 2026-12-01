import { HomeContent, Image } from './home.types';

const IMAGES = '/public/images';

/** Vignette de projet, au format des vignettes du site d'origine. */
function projectImage(name: string): Image {
  return { src: `${IMAGES}/projects/${name}.jpg`, width: 327, height: 271 };
}

function slideImage(name: string): string {
  return `${IMAGES}/slides/${name}.jpg`;
}

/** Contenu de la page d'accueil, repris de www.ouest-structures.com. */
export const HOME_CONTENT: HomeContent = {
  title:
    "Ouest Structures,Bureau d'études structure (béton armé, bois et métal)",
  seoHeading: "Bureau d'études Structures Rennes Nantes Paris Quimper",
  navigation: [
    { label: 'Projets', path: '/projets/' },
    { label: 'Equipe', path: '/equipe/' },
    { label: 'Compétences', path: '/competences/' },
    { label: 'Recrutement', path: '/recrutement/' },
    { label: 'Contact', path: '/contact/' },
  ],
  linkedinUrl: 'https://www.linkedin.com/company/oueststructures/',
  slides: [
    {
      title: 'EMERGENCE – Triangle Alma RENNES (35)',
      path: '/projet/emergence-triangle-alma-rennes-35/',
      imageSrc: slideImage('emergence-triangle-alma-rennes'),
    },
    {
      title: 'La Ruche – C4 ZAC Via Silva TR1 RENNES',
      path: '/projet/la-ruche-c4-zac-via-silva-tr1-rennes/',
      imageSrc: slideImage('la-ruche-via-silva-rennes'),
    },
    {
      title: 'Ecole Primaire et CLSH – KERNIOL KNL VANNES (56)',
      path: '/projet/ecole-primaire-et-clsh-kerniol-knl-vannes-56-2/',
      imageSrc: slideImage('kerniol-vannes'),
    },
    {
      title: 'Lycée Saint Joseph Equipement sportif SAVENAY',
      path: '/projet/lycee-saint-joseph-equipement-sportif-savenay/',
      imageSrc: slideImage('lycee-saint-joseph-savenay'),
    },
    {
      title: 'Collège Public MELESSE (35)',
      path: '/projet/college-public-melesse-35/',
      imageSrc: slideImage('college-melesse'),
    },
    {
      title: 'École Boulevard Davout PARIS (75)',
      path: '/projet/ecole-boulevard-davout-paris-75/',
      imageSrc: slideImage('ecole-davout-paris'),
    },
    {
      title: 'Vélodrome LOUDEAC (35)',
      path: '/projet/velodrome-loudeac-35/',
      imageSrc: slideImage('velodrome-loudeac'),
    },
    {
      title: 'Féval RENNES (35)',
      path: '/projet/feval-rennes-35/',
      imageSrc: slideImage('feval-rennes'),
    },
  ],
  intro: {
    title: 'Bureau d’études structure',
    text: 'Bureau d’études techniques spécialiste des structures du bâtiment, Ouest Structures intervient de l’esquisse à l’exécution en accompagnant Architectes, Maîtres d’Ouvrages et Entreprises. Nous disposons de trois agences, à Rennes, Nantes, Paris et Quimper.',
  },
  news: {
    title: 'Actualités',
    paragraphs: [
      'Ouest Structures accompagne la société Materrup, spécialisé en béton obtenu à partir du ciment d’argile crue, sur l’obtention d’un Atex.',
      'Le nouvel Atex pour un plancher mixte bois-béton (utilisé notamment sur le R+11 Horizon Bois à Rennes) référence Ouest Structures comme bureau d’étude agrée. Nous mettons déjà en place ce procédé sur une opération de bureaux à Cesson-Sévigné (Partenaire : Architecture Plurielle).',
    ],
    pressIntro: 'Nos dernières parutions presse :',
    press: [
      {
        publication: 'Dans Le Moniteur',
        articles: [
          {
            label: 'Office de Tourisme de Versailles (78)',
            path: '/projet/office-de-tourisme-versailles-78/',
          },
          {
            label: 'Centrale de Mobilité à l’ILE SAINT-DENIS (93)',
            path: '/projet/centrale-de-mobilite-ile-saint-denis-93/',
          },
          {
            label: 'La rénovation du musée Dobrée à NANTES (44)',
            path: '/projet/renovation-du-musee-dobree-nantes-44/',
          },
          {
            label: 'La plaine des sports au PETIT-QUEVILLY (76)',
            path: '/projet/plaine-des-sports-le-petit-quevilly-76/',
          },
        ],
      },
      {
        publication: 'Dans AMC',
        articles: [
          {
            label: 'Les coursives d’Utopia à BRUZ (35)',
            path: '/projet/utopia-la-herverie-bruz-35/',
          },
        ],
      },
      {
        publication: 'Dans les Cahiers Techniques du Batiment',
        articles: [
          {
            label: 'La réhabilitation du 152 Wagram PARIS XVIIe (75)',
            path: '/projet/152-wagram-paris-xviie-75/',
          },
          {
            label: 'Emergence – Triangle Alma à RENNES (35)',
            path: '/projet/emergence-triangle-alma-rennes-35/',
          },
        ],
      },
    ],
    allPressLink: {
      label: 'Voir tous nos projets parus dans la presse',
      path: '/projets/?fwp_projet_type=748b6432189f15c97112f15ceadbd5f2',
    },
  },
  projects: {
    title: 'Projets',
    searchLink: { label: 'Projets par critère', path: '/projets/' },
    items: [
      {
        title: 'Féval RENNES (35)',
        path: '/projet/feval-rennes-35/',
        image: projectImage('feval-rennes'),
        inProgress: true,
      },
      {
        title: 'Laboratoire Mathstic VILLETANEUSE (93)',
        path: '/projet/laboratoire-mathstic-villetaneuse-93/',
        image: projectImage('laboratoire-mathstic-villetaneuse'),
        inProgress: false,
      },
      {
        title: 'La Ruche – C4 ZAC Via Silva TR1 RENNES',
        path: '/projet/la-ruche-c4-zac-via-silva-tr1-rennes/',
        image: projectImage('la-ruche-via-silva-rennes'),
        inProgress: false,
      },
      {
        title: 'Ecole Primaire et CLSH – KERNIOL KNL VANNES (56)',
        path: '/projet/ecole-primaire-et-clsh-kerniol-knl-vannes-56-2/',
        image: projectImage('kerniol-vannes'),
        inProgress: false,
      },
      {
        title: 'Complexe sportif CHATEAU-GONTIER',
        path: '/projet/complexe-sportif-chateau-gontier/',
        image: projectImage('complexe-sportif-chateau-gontier'),
        inProgress: false,
      },
      {
        title: 'Pole enfance jeunesse et associations CINTRE (35)',
        path: '/projet/pole-enfance-jeunesse-et-associations-cintre-35/',
        image: projectImage('pole-enfance-cintre'),
        inProgress: false,
      },
      {
        title: 'Lycée Saint Joseph Equipement sportif SAVENAY',
        path: '/projet/lycee-saint-joseph-equipement-sportif-savenay/',
        image: projectImage('lycee-saint-joseph-savenay'),
        inProgress: false,
      },
      {
        title: 'Dépôt de bus RENNES (35)',
        path: '/projet/depot-de-bus-rennes-35/',
        image: projectImage('depot-bus-rennes'),
        inProgress: false,
      },
      {
        title: 'Climax ANGERS (49)',
        path: '/projet/climax-angers-49/',
        image: projectImage('climax-angers'),
        inProgress: false,
      },
      {
        title: 'Vélodrome LOUDEAC (35)',
        path: '/projet/velodrome-loudeac-35/',
        image: projectImage('velodrome-loudeac'),
        inProgress: false,
      },
      {
        title: 'VANNES (56) Tribune du stade',
        path: '/projet/vannes-56-tribune-du-stade/',
        image: projectImage('tribune-stade-vannes'),
        inProgress: false,
      },
      {
        title: 'Trésor – Ex Banque de France LORIENT (56)',
        path: '/projet/tresor-ex-banque-de-france-lorient-56/',
        image: projectImage('tresor-banque-de-france-lorient'),
        inProgress: false,
      },
    ],
  },
  keywords: {
    title: 'En quelques mots',
    text: 'Bureau d’études techniques spécialiste des structures du bâtiment, Ouest Structures intervient de l’esquisse à l’exécution en accompagnant architectes, maître d’ouvrage et entreprises de gros œuvre.',
    sections: [
      {
        title: 'Conception',
        text: 'Dans l’équipe de Maîtrise d’œuvre, nous apportons notre savoir faire dans le choix des Matériaux structurels, du Système Porteur et du mode de fondations. L’Optimisation des quantités en adéquation avec les volontés architecturales et la maitrise du budget sont nos fils directeurs lors de ces phases amonts. Projeteurs et Ingénieurs suivent majoritairement les projets jusqu’aux Détails d’Exécution garantissant une conception adaptée aux contraintes du Chantier.',
      },
      {
        title: 'Exécution',
        text: 'En phase EXE, nous réalisons, en fonction des méthodes de l’Entreprise, les plans de Coffrage et les détails d’Armatures. Les échanges avec le Chef de Chantier et le Conducteur de Travaux permettent les ajustements structurels selon les Variantes retenues et selon les contraintes du Planning.',
      },
    ],
    associations: {
      title: 'Associatif',
      intro:
        'Ouest structures est fier d’être aux côtés de plusieurs associations, dont:',
      links: [
        {
          label: 'Le fonds de dotations MG',
          url: 'https://www.fonds-mg.fr/partenaires/',
        },
        {
          label: 'Maison de l’Architecture et des espaces en Bretagne',
          url: 'https://www.architecturebretagne.fr',
        },
        {
          label: 'AMO',
          url: 'https://fr.linkedin.com/in/amo-bretagne-pays-de-loire-961183164/',
        },
        { label: 'Le REC Rugby', url: 'https://www.rennes-rugby.bzh/' },
      ],
      badge: {
        label: 'Adhérent RCFP Pro-Paille et formation effectuée',
        url: 'https://www.rfcp.fr/propaille/',
        image: { src: `${IMAGES}/pro-paille.jpg`, width: 32, height: 33 },
      },
    },
  },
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
