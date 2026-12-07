import { Image, LayoutViewModel } from '../site/site.types';

export interface TeamMember {
  /** Identifiant stable (URL d'édition), sans signification. */
  readonly id: string;
  readonly name: string;
  readonly photo: Image;
  /** Parcours, affiché au survol de la photo. */
  readonly biography: string;
  /** Fonctions, une par ligne. */
  readonly roles: readonly string[];
}

export interface TeamGroup {
  readonly id: string;
  readonly title: string;
  /**
   * Vignettes par ligne, ligne par ligne (grand écran) : [1, 2, 3] = une
   * vignette, puis deux, puis trois pour toutes les lignes suivantes.
   */
  readonly rows: readonly number[];
  readonly members: readonly TeamMember[];
}

/** Partie de la page modifiable depuis l'administration. */
export interface TeamData {
  readonly groups: readonly TeamGroup[];
}

/** Bornes de la disposition : vignettes par ligne, lignes paramétrables. */
export const TEAM_ROWS = { minSize: 1, maxSize: 6, maxRows: 12 } as const;
export const DEFAULT_ROWS: readonly number[] = [3];

/** Vignette affichée, avec la taille de sa ligne. */
export interface PlacedTeamMember extends TeamMember {
  readonly rowSize: number;
  /** Sans parcours : nom et fonctions affichés sur la photo, voile bleu. */
  readonly overlay: boolean;
}

/** Contenu fixe de la page (en-tête), plus l'équipe initiale. */
export interface TeamContent {
  readonly title: string;
  readonly intro: string;
  readonly heroImageSrc: string;
  /** Équipe de départ, copiée dans le stockage au premier lancement. */
  readonly initialTeam: TeamData;
}

export interface TeamPageViewModel {
  /** Habillage commun (clé « layout » réservée par hbs). */
  readonly site: LayoutViewModel;
  readonly heading: {
    readonly title: string;
    readonly intro: string;
    readonly imageSrc: string;
  };
  readonly groups: readonly {
    readonly title: string;
    readonly members: readonly PlacedTeamMember[];
  }[];
}
