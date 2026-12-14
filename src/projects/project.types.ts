/**
 * Projet de référence. Importé du site historique (data/projects.json), puis
 * modifiable depuis l'administration (<STORAGE_DIR>/projects.json).
 *
 * Les images sont des « références » (voir project-images.ts) : chemin d'un
 * média du site historique (« 2026/04/photo.jpg ») ou adresse d'une image
 * locale (« /uploads/projects/… », « /public/images/projects/… »).
 */
export interface Project {
  /** Identifiant WordPress d'origine. */
  readonly id: number;
  readonly slug: string;
  readonly title: string;
  readonly inProgress: boolean;
  /** Masqué du site public quand faux (brouillon, projet retiré). */
  readonly published: boolean;
  readonly year: number;
  readonly mission: string | null;
  /** Coût de construction, tel qu'affiché (« 41 000 000€ »). */
  readonly cost: string | null;
  readonly description: string;
  /** Vignette 327×271 des listes et de la carte. */
  readonly thumbnail: string;
  /** Image d'en-tête 1183×622. */
  readonly heroImage: string | null;
  /** Photos de la galerie, dans l'ordre d'affichage. */
  readonly gallery: readonly string[];
  /** Slugs des types de projet (voir ProjectCatalog.types). */
  readonly types: readonly string[];
  /** Slugs des matériaux et techniques (voir ProjectCatalog.materials). */
  readonly materials: readonly string[];
  readonly architects: readonly string[];
  /** Maîtres d'ouvrage. */
  readonly owners: readonly string[];
  /** Entreprises. */
  readonly contractors: readonly string[];
  readonly location: GeoPoint | null;
  /**
   * Affaire d'origine dans la base de gestion (« 21-487 », « P1540 »),
   * renseignée par l'application OST Website Content Manager ; null : projet
   * saisi à la main ou importé du site historique sans rapprochement.
   */
  readonly affaireCode: string | null;
}

export interface GeoPoint {
  readonly lat: number;
  readonly lng: number;
}

/** Valeur d'un filtre à cases : identifiant stable et libellé affiché. */
export interface Choice {
  readonly slug: string;
  readonly label: string;
}

/** Projets dans l'ordre d'affichage (du plus récent au plus ancien). */
export interface ProjectCatalog {
  /** Texte d'introduction de la page /projets/. */
  readonly intro: string;
  readonly types: readonly Choice[];
  readonly materials: readonly Choice[];
  readonly projects: readonly Project[];
}

/** Critères de recherche, normalisés et validés. */
export interface ProjectFilters {
  readonly types: readonly string[];
  readonly materials: readonly string[];
  readonly architect: string | null;
  readonly owner: string | null;
  readonly contractor: string | null;
  readonly proximity: Proximity | null;
  readonly yearMin: number | null;
  readonly yearMax: number | null;
  readonly query: string | null;
}

export interface Proximity extends GeoPoint {
  readonly radiusKm: number;
  /** Libellé saisi (« Rennes »), pour le réafficher. */
  readonly place: string;
}
