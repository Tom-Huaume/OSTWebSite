/**
 * Pages créées depuis l'administration (éditeur par blocs), enregistrées dans
 * <STORAGE_DIR>/pages.json et servies à la racine du site (/<slug>/).
 */

/**
 * Disposition, commune à tous les blocs. `auto` : largeur naturelle du bloc
 * (colonne de texte pour un texte, large pour une galerie…).
 */
export interface BlockLayout {
  readonly width: 'auto' | 'narrow' | 'normal' | 'wide' | 'full';
  readonly align: 'left' | 'center';
  /** Fond du bloc, sur toute la largeur de l'écran. */
  readonly background: 'none' | 'light' | 'blue' | 'dark';
  /** Espace au-dessus du bloc. */
  readonly spacing: 'none' | 'small' | 'normal' | 'large';
}

interface BaseBlock {
  readonly id: string;
  readonly layout: BlockLayout;
}

export interface HeadingBlock extends BaseBlock {
  readonly type: 'heading';
  readonly text: string;
  readonly level: 2 | 3;
}

/** Texte mis en forme (syntaxe de rich-text.ts). */
export interface TextBlock extends BaseBlock {
  readonly type: 'text';
  readonly text: string;
}

/** Grand titre bleu à gauche, texte à droite (motif des pages du site). */
export interface TitleTextBlock extends BaseBlock {
  readonly type: 'titleText';
  readonly title: string;
  readonly text: string;
}

export interface ImageBlock extends BaseBlock {
  readonly type: 'image';
  readonly image: string | null;
  readonly caption: string;
}

export interface ImageTextBlock extends BaseBlock {
  readonly type: 'imageText';
  readonly image: string | null;
  readonly title: string;
  readonly text: string;
  readonly imageSide: 'left' | 'right';
  /** Part de la largeur occupée par l'image. */
  readonly imageWidth: 'third' | 'half' | 'twoThirds';
  readonly verticalAlign: 'top' | 'center';
}

export interface Column {
  readonly title: string;
  readonly text: string;
}

export interface ColumnsBlock extends BaseBlock {
  readonly type: 'columns';
  readonly columns: readonly Column[];
}

export interface GalleryBlock extends BaseBlock {
  readonly type: 'gallery';
  readonly title: string;
  readonly images: readonly string[];
}

export interface ButtonBlock extends BaseBlock {
  readonly type: 'button';
  readonly label: string;
  readonly url: string;
  readonly style: 'outline' | 'filled';
}

/** Sélection automatique de projets du catalogue. */
export interface ProjectsBlock extends BaseBlock {
  readonly type: 'projects';
  readonly title: string;
  readonly count: number;
  /** Slug d'un type de projet ; null : tous les projets. */
  readonly projectType: string | null;
}

export interface SpacerBlock extends BaseBlock {
  readonly type: 'spacer';
  readonly size: 'small' | 'medium' | 'large';
  readonly line: boolean;
}

/** Vidéo YouTube ou Vimeo (lecteur intégré, sans cookie pour YouTube). */
export interface VideoBlock extends BaseBlock {
  readonly type: 'video';
  readonly url: string;
  readonly caption: string;
}

export interface QuoteBlock extends BaseBlock {
  readonly type: 'quote';
  readonly text: string;
  readonly author: string;
  readonly role: string;
}

export interface Stat {
  readonly value: string;
  readonly label: string;
}

/** Chiffres clés (« 30 collaborateurs », « 4 agences »…). */
export interface StatsBlock extends BaseBlock {
  readonly type: 'stats';
  readonly items: readonly Stat[];
}

export interface FaqItem {
  readonly question: string;
  readonly answer: string;
}

/** Questions / réponses repliables. */
export interface FaqBlock extends BaseBlock {
  readonly type: 'faq';
  readonly title: string;
  readonly items: readonly FaqItem[];
}

/** Bandeau d'appel à l'action : titre, texte et bouton. */
export interface CalloutBlock extends BaseBlock {
  readonly type: 'callout';
  readonly title: string;
  readonly text: string;
  readonly buttonLabel: string;
  readonly buttonUrl: string;
}

export type PageBlock =
  | HeadingBlock
  | TextBlock
  | TitleTextBlock
  | ImageBlock
  | ImageTextBlock
  | ColumnsBlock
  | GalleryBlock
  | ButtonBlock
  | ProjectsBlock
  | SpacerBlock
  | VideoBlock
  | QuoteBlock
  | StatsBlock
  | FaqBlock
  | CalloutBlock;

export type BlockType = PageBlock['type'];

export interface PageHeading {
  /** simple : bandeau gris ; image : bandeau avec photo à droite et intro. */
  readonly style: 'simple' | 'image';
  readonly intro: string;
  readonly image: string | null;
}

export interface SitePage {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  /** Description pour les moteurs de recherche. */
  readonly description: string;
  readonly published: boolean;
  readonly showInMenu: boolean;
  /** Libellé du menu ; vide : le titre. */
  readonly menuLabel: string;
  readonly heading: PageHeading;
  readonly blocks: readonly PageBlock[];
  /** Date ISO de la dernière modification (contrôle des modifications concurrentes). */
  readonly updatedAt: string;
}

/** Pages dans l'ordre de la liste (et du menu). */
export interface SitePages {
  readonly pages: readonly SitePage[];
  /**
   * Pages du site d'origine déjà reprises dans l'éditeur (Compétences,
   * Recrutement) : jamais recréées, même supprimées ensuite.
   */
  readonly imported: readonly string[];
}
