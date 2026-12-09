/**
 * Pages créées depuis l'administration (éditeur par blocs), enregistrées dans
 * <STORAGE_DIR>/pages.json et servies à la racine du site (/<slug>/).
 */

export interface HeadingBlock {
  readonly type: 'heading';
  readonly id: string;
  readonly text: string;
  readonly level: 2 | 3;
  readonly align: 'left' | 'center';
}

/** Texte mis en forme (syntaxe de rich-text.ts). */
export interface TextBlock {
  readonly type: 'text';
  readonly id: string;
  readonly text: string;
}

/** Grand titre bleu à gauche, texte à droite (motif des pages du site). */
export interface TitleTextBlock {
  readonly type: 'titleText';
  readonly id: string;
  readonly title: string;
  readonly text: string;
}

export interface ImageBlock {
  readonly type: 'image';
  readonly id: string;
  readonly image: string | null;
  readonly caption: string;
  readonly width: 'content' | 'wide';
}

export interface ImageTextBlock {
  readonly type: 'imageText';
  readonly id: string;
  readonly image: string | null;
  readonly title: string;
  readonly text: string;
  readonly imageSide: 'left' | 'right';
}

export interface Column {
  readonly title: string;
  readonly text: string;
}

export interface ColumnsBlock {
  readonly type: 'columns';
  readonly id: string;
  readonly columns: readonly Column[];
}

export interface GalleryBlock {
  readonly type: 'gallery';
  readonly id: string;
  readonly title: string;
  readonly images: readonly string[];
}

export interface ButtonBlock {
  readonly type: 'button';
  readonly id: string;
  readonly label: string;
  readonly url: string;
  readonly align: 'left' | 'center';
}

/** Sélection automatique de projets du catalogue. */
export interface ProjectsBlock {
  readonly type: 'projects';
  readonly id: string;
  readonly title: string;
  readonly count: number;
  /** Slug d'un type de projet ; null : tous les projets. */
  readonly projectType: string | null;
}

export interface SpacerBlock {
  readonly type: 'spacer';
  readonly id: string;
  readonly size: 'small' | 'medium' | 'large';
  readonly line: boolean;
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
  | SpacerBlock;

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
}
