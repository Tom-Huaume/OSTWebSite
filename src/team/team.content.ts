import { Image } from '../site/site.types';
import { DEFAULT_ROWS, TeamContent } from './team.types';

const TEAM_IMAGES = '/public/images/team';

/** Portrait livré avec le site, au format des vignettes d'origine. */
function portrait(name: string): Image {
  return { src: `${TEAM_IMAGES}/${name}.jpg`, width: 327, height: 271 };
}

/** Contenu de la page Equipe, repris de www.ouest-structures.com/equipe/. */
export const TEAM_CONTENT: TeamContent = {
  title: 'Equipe',
  intro:
    'La société Ouest Structures est composée de 11 ingénieurs structures, 4 projeteurs/calculateurs et de 14 projeteurs dont 1 indépendants. Une partie de l’effectif se trouve au siège de Rennes, l’autre partie des équipe est installée à Nantes ainsi que sur Paris.',
  heroImageSrc: `${TEAM_IMAGES}/equipe.jpg`,
  initialTeam: {
    groups: [
      {
        id: 'associes',
        title: 'Associés & responsables',
        rows: DEFAULT_ROWS,
        members: [
          {
            id: 'jean-francois-leblanc',
            name: 'Jean-François Leblanc',
            photo: portrait('jean-francois-leblanc'),
            biography:
              'Après une formation génie civil de 5 ans achevée à l’IUT de Rennes, Jean-François débute son parcours en tant que dirigeant d’un BET à Saint-Brieuc. Après quelques années, il en devient co-gérant tout en ayant créé une entité rennaise. À la maturité de ce BET, Jean-François choisit en 2022 de créer Ouest Structures en association avec deux projeteurs. Pendant 25 années à la tête de l’entreprise, il accompagne sa croissance et son développement, contribuant à en faire le bureau d’études qu’il est aujourd’hui. Après avoir transmis la présidence, il reste pleinement impliqué auprès des équipes et continue de partager son expérience avec plus de 30 collaborateurs répartis sur quatre sites.',
            roles: ['Fondateur', 'Ingénieur Structures'],
          },
          {
            id: 'hubert-duret',
            name: 'Hubert Duret',
            photo: portrait('hubert-duret'),
            biography:
              'Diplômé de l’INSA Rennes en Génie Civil, Hubert rejoint Ouest Structures dès 2007 et y évolue successivement comme ingénieur puis Responsable Technique. Actionnaire depuis 2012, il accompagne depuis près de 20 ans la construction et le développement de l’entreprise. Aujourd’hui Directeur Technique et Président de la société, il porte la vision technique et contribue à la pérennité du savoir-faire de Ouest Structures.',
            roles: ['Président', 'Directeur Technique', 'Ingénieur Structures'],
          },
          {
            id: 'stephane-brebion',
            name: 'Stéphane Brébion',
            photo: portrait('stephane-brebion'),
            biography:
              'Avec plus de 30 années d’expérience dans le secteur du bâtiment, Stéphane rejoint l’entreprise en 2002 après un premier parcours en tant que projeteur puis ingénieur structures au sein de différents bureaux d’études. Actionnaire depuis 2011, il accompagne depuis plus de 20 ans le développement et l’évolution du bureau d’études. Il exerce aujourd’hui les fonctions de Directeur Général Délégué et de Responsable des Exécutions de l’agence de Nantes.',
            roles: [
              'Responsable du pôle exécution Nantes',
              'Ingénieur Structures',
            ],
          },
          {
            id: 'alexis-autret',
            name: 'Alexis Autret',
            photo: portrait('alexis-autret'),
            biography:
              "Directeur de l'agence de Nantes – Ingénieur structures, spécialiste charpente bois. Après des études en génie civil puis à l’École Supérieure du Bois, Alexis AUTRET développe pendant 12 ans son expertise en conception et calcul des charpentes, au sein de l’agence AIA. Il rejoint Ouest Structures en 2024 pour prendre la direction de l’agence de Nantes. Au sein de Ouest Structures, il accompagne architectes et maîtres d’ouvrage dans la conception de solutions structurelles simples, optimisées et adaptées au projet architectural. En parallèle, il intervient dans l’enseignement à l’École des Ponts ParisTech (ENPC), activité qui nourrit son approche de l’ingénierie et son engagement dans la transmission des savoirs.",
            roles: [
              'Directeur Nantes',
              'Responsable du pôle conception Nantes',
              'Ingénieur Structures',
            ],
          },
          {
            id: 'florian-coriou',
            name: 'Florian Coriou',
            photo: portrait('florian-coriou'),
            biography:
              'Après une formation en Génie Civil à l’IUT puis à l’INSA Rennes, Florian rejoint l’entreprise en 2016 en tant qu’ingénieur structures. Fort de 10 années d’expérience au sein du bureau d’études, il contribue aujourd’hui à son développement en tant que Directeur Général Délégué et Responsable des Exécutions de l’agence de Rennes. Son parcours dans l’enseignement, à l’IUT et à l’INSA Rennes, vient également enrichir son approche et la transmission des savoir-faire au sein de l’équipe.',
            roles: [
              'Responsable du pôle exécution Rennes',
              'Ingénieur Structures',
            ],
          },
          {
            id: 'leo-birien',
            name: 'Léo Birien',
            photo: portrait('leo-birien'),
            biography:
              'Après une formation en Génie Civil à Rennes puis à Centrale Nantes, Léo rejoint Ouest Structures dès 2016, d’abord en stage puis en alternance pendant ses études. Ingénieur au sein du bureau d’études, il évolue progressivement vers des fonctions de responsabilité et devient Responsable du pôle Conception en 2024. Il dirige aujourd’hui l’agence de Rennes, où il poursuit son engagement dans le développement de l’entreprise.',
            roles: [
              'Directeur Rennes',
              'Responsable du pôle conception Rennes',
              'Ingénieur Structures',
            ],
          },
        ],
      },
    ],
  },
};
