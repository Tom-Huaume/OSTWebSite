import { DEFAULT_LAYOUT, PageContent } from './site-page-data';
import { SitePage, SitePages } from './site-page.types';

/**
 * Pages de texte du site d'origine, reprises dans l'éditeur de pages : créées
 * une seule fois (clé dans `imported`), puis modifiables, masquables ou
 * supprimables comme les autres. Contenu identique aux anciennes vues
 * skills.hbs et careers.hbs.
 */
interface DefaultPage {
  readonly key: string;
  readonly id: string;
  readonly content: PageContent;
}

const textPage = (slug: string, title: string, text: string): PageContent => ({
  slug,
  title,
  description: '',
  published: true,
  showInMenu: true,
  menuLabel: '',
  heading: { style: 'simple', intro: '', image: null },
  blocks: [{ type: 'text', id: `${slug}-texte`, layout: DEFAULT_LAYOUT, text }],
});

export const DEFAULT_PAGES: readonly DefaultPage[] = [
  {
    key: 'competences',
    id: 'competences',
    content: textPage(
      'competences',
      'Compétences',
      [
        'Nous accompagnons nos partenaires en optimisant la conception des structures. **Le dialogue s’ouvre en esquisse avec l’architecte et s’enrichit en exécution avec les chefs de chantier.** Notre ingénierie permet également de répondre aux contraintes parasismiques et BIM tout en restant en phase avec les réalités du terrain.',
        '',
        '## Domaines d’interventions',
        '',
        '### Structures en béton armé, métal et bois :',
        '- Conception',
        '- Préétudes',
        '- Calculs aux Eurocodes',
        '- Modélisation éléments finis (études parasismiques)',
        '- Modélisation BIM (format IFC et Revit)',
        '- Plans d’exécution',
        '- Optimisation des ossatures',
        '- Chantier de réhabilitation',
        '- Type de ferraillage et mode opératoire adaptés à l’entreprise',
      ].join('\n'),
    ),
  },
  {
    key: 'recrutement',
    id: 'recrutement',
    content: textPage(
      'recrutement',
      'Recrutement',
      [
        'Dans le but de renforcer notre équipe, notre BET recherche des projeteurs bâtiment spécialisé en béton armé dans l’une des trois agences. **Les offres d’emplois peuvent être en CDD ou CDI**. Et c’est toujours avec plaisir que nous accueillons des stagiaires ou apprentis curieux de découvrir nos métiers !',
        '',
        '### Projeteur en béton armé H/F :',
        '- Type de contrat : CDD/CDI',
        '- Lieu de travail : RENNES / NANTES / PARIS',
        '',
        'Description du poste : Vous êtes le (la) responsable de vos projets (tenue du planning, synthèse des réservations des CES, liaisons avec le GO, …). Vous travaillez en binôme avec un calculateur. Vous réalisez des plans de coffrage de bâtiment en béton armé (logements, bureaux, industriels, réhabilitation, génie civil, …). Vous intervenez principalement en phase EXE. Vous maîtrisez les principaux DTU concernant le béton armé et les CES liés. La maîtrise du ferraillage et de la charpente est un plus.',
        '',
        '- Profil requis : Vous êtes issu(e) d’ une formation supérieure de type Bac+2 (BTS, IUT Génie Civil) ou BAC+1 (une année de spécialisation en GC) ;',
        '- Principales qualités attendues : très organisé, esprit d’ équipe, autonome ;',
        '- Informatique : connaissance d’un logiciel de DAO ou de maquette numérique ;',
        '- Poste disponible immédiatement – durée hebdomadaire de 37 h (base 35h + RTT);',
        '- Rémunération fonction de l’ expérience et de la motivation.',
        '',
        'Veuillez adresser vos CV et lettre de motivation par courrier à : OUEST STRUCTURES, 14 D rue du Pâtis Tatelin 35700 Rennes ou par mail à : [contact@ouest-structures.com](mailto:contact@ouest-structures.com).',
      ].join('\n'),
    ),
  },
];

/**
 * Ajoute (en tête, dans l'ordre du menu d'origine) les pages par défaut pas
 * encore reprises. Une adresse déjà prise par une page créée est respectée.
 */
export function withDefaultPages(data: SitePages, now: string): SitePages {
  const missing = DEFAULT_PAGES.filter(
    (page) => !data.imported.includes(page.key),
  );
  if (missing.length === 0) return data;
  const taken = new Set(data.pages.map((page) => page.slug));
  const ids = new Set(data.pages.map((page) => page.id));
  const added: SitePage[] = missing
    .filter((page) => !taken.has(page.content.slug) && !ids.has(page.id))
    .map((page) => ({ id: page.id, ...page.content, updatedAt: now }));
  return {
    pages: [...added, ...data.pages],
    imported: [...data.imported, ...missing.map((page) => page.key)],
  };
}
