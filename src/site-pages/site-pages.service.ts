import { Injectable } from '@nestjs/common';
import { toProjectCard } from '../projects/project-card';
import { FILTER_PARAMS } from '../projects/project-filters';
import { ProjectStore } from '../projects/project.store';
import { ProjectCardViewModel } from '../projects/projects.view';
import { LayoutService } from '../site/layout.service';
import { LinkResolver } from '../site/link-resolver.service';
import { SITE_ROUTES } from '../site/site-routes';
import { LayoutViewModel } from '../site/site.types';
import { escapeHtml, isExternalUrl, renderRichText } from './rich-text';
import { BLOCK_LABELS, PageContent } from './site-page-data';
import { BlockLayout, PageBlock } from './site-page.types';
import { parseVideoUrl } from './video';

/** Bloc prêt pour la vue : un drapeau par type (`kind.text`…) et du HTML sûr. */
export interface BlockViewModel {
  readonly id: string;
  readonly type: PageBlock['type'];
  readonly label: string;
  /** Classes de disposition (largeur, alignement, fond, espacement). */
  readonly layoutClass: string;
  readonly kind: Partial<Record<PageBlock['type'], true>>;
  readonly [field: string]: unknown;
}

export interface SitePageContentViewModel {
  readonly title: string;
  readonly heading: {
    readonly image: string | null;
    readonly intro: string;
  };
  readonly blocks: readonly BlockViewModel[];
  /** Rendu dans l'éditeur : repères des blocs et textes d'exemple. */
  readonly canvas: boolean;
  readonly empty: boolean;
  readonly hasGallery: boolean;
}

export interface SitePageViewModel {
  readonly site: LayoutViewModel;
  readonly page: SitePageContentViewModel;
}

/** Texte d'exemple affiché dans l'éditeur à la place d'un champ vide. */
const PLACEHOLDER = (text: string) =>
  `<span class="site-block__placeholder">${escapeHtml(text)}</span>`;

/** Classes CSS de la disposition ; rien pour les valeurs par défaut. */
export function layoutClass(layout: BlockLayout): string {
  return [
    layout.width !== 'auto' ? `site-block--w-${layout.width}` : '',
    layout.align === 'center' ? 'site-block--center' : '',
    layout.background !== 'none'
      ? `site-block--bg site-block--bg-${layout.background}`
      : '',
    layout.spacing !== 'normal' ? `site-block--space-${layout.spacing}` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

@Injectable()
export class SitePagesService {
  constructor(
    private readonly layout: LayoutService,
    private readonly links: LinkResolver,
    private readonly projects: ProjectStore,
  ) {}

  /** Page complète (habillage du site compris). */
  async view(
    page: PageContent,
    options: { canvas?: boolean } = {},
  ): Promise<SitePageViewModel> {
    return {
      site: this.layout.forSitePage(`/${page.slug}/`, page.title),
      page: await this.content(page, options.canvas === true),
    };
  }

  /** Contenu seul (bandeau et blocs), pour l'éditeur. */
  async content(
    page: PageContent,
    canvas: boolean,
  ): Promise<SitePageContentViewModel> {
    const blocks = await Promise.all(
      page.blocks.map((block) => this.block(block, canvas)),
    );
    const visible = blocks.filter(
      (block): block is BlockViewModel => block !== null,
    );
    return {
      title: page.title,
      heading: {
        image: page.heading.style === 'image' ? page.heading.image : null,
        intro: page.heading.style === 'image' ? page.heading.intro : '',
      },
      blocks: visible,
      canvas,
      empty: visible.length === 0,
      hasGallery: page.blocks.some(
        (block) => block.type === 'gallery' && block.images.length > 0,
      ),
    };
  }

  /** Vue d'un bloc ; null : bloc vide, masqué sur le site public. */
  private async block(
    block: PageBlock,
    canvas: boolean,
  ): Promise<BlockViewModel | null> {
    const rich = (text: string, placeholder: string) =>
      text
        ? renderRichText(text)
        : canvas
          ? `<p>${PLACEHOLDER(placeholder)}</p>`
          : '';
    const plain = (text: string, placeholder: string) =>
      text ? escapeHtml(text) : canvas ? PLACEHOLDER(placeholder) : '';
    const base = {
      id: block.id,
      type: block.type,
      label: BLOCK_LABELS[block.type],
      layoutClass: layoutClass(block.layout),
      kind: { [block.type]: true },
    };

    switch (block.type) {
      case 'heading':
        if (!block.text && !canvas) return null;
        return {
          ...base,
          html: plain(block.text, 'Titre de section'),
          h3: block.level === 3,
        };
      case 'text':
        if (!block.text && !canvas) return null;
        return { ...base, html: rich(block.text, 'Votre texte…') };
      case 'titleText':
        if (!block.title && !block.text && !canvas) return null;
        return {
          ...base,
          titleHtml: plain(block.title, 'Titre'),
          html: rich(block.text, 'Votre texte…'),
        };
      case 'image':
        if (!block.image && !canvas) return null;
        return {
          ...base,
          image: block.image,
          caption: block.caption,
        };
      case 'imageText':
        if (!block.image && !block.title && !block.text && !canvas) return null;
        return {
          ...base,
          image: block.image,
          titleHtml: block.title ? escapeHtml(block.title) : '',
          html: rich(block.text, 'Votre texte…'),
          imageRight: block.imageSide === 'right',
          imageWidth: block.imageWidth,
          top: block.verticalAlign === 'top',
        };
      case 'columns':
        return {
          ...base,
          count: block.columns.length,
          columns: block.columns.map((column, index) => ({
            titleHtml: plain(column.title, `Colonne ${index + 1}`),
            html: rich(column.text, 'Votre texte…'),
          })),
        };
      case 'gallery':
        if (block.images.length === 0 && !canvas) return null;
        return {
          ...base,
          title: block.title,
          images: block.images.map((src, index) => ({
            src,
            alt: `${block.title || 'Photo'} ${index + 1}`,
          })),
          empty: block.images.length === 0,
        };
      case 'button':
        if ((!block.label || !block.url) && !canvas) return null;
        return {
          ...base,
          labelHtml: plain(block.label, 'Libellé du bouton'),
          href: block.url ? this.links.resolve(block.url) : '#',
          external: isExternalUrl(block.url),
          filled: block.style === 'filled',
        };
      case 'projects': {
        const cards = await this.projectCards(block.count, block.projectType);
        if (cards.length === 0 && !canvas) return null;
        return {
          ...base,
          title: block.title,
          cards,
          empty: cards.length === 0,
          moreHref: block.projectType
            ? `${SITE_ROUTES.projects}?${FILTER_PARAMS.type}=${encodeURIComponent(block.projectType)}`
            : SITE_ROUTES.projects,
        };
      }
      case 'spacer':
        return { ...base, size: block.size, line: block.line };
      case 'video': {
        const video = block.url ? parseVideoUrl(block.url) : null;
        if (!video && !canvas) return null;
        return {
          ...base,
          embedUrl: video?.embedUrl ?? null,
          caption: block.caption,
          title: block.caption || 'Vidéo',
          // Dans l'éditeur, le lecteur ne capte pas les clics (sélection du bloc).
          inert: canvas,
        };
      }
      case 'quote':
        if (!block.text && !canvas) return null;
        return {
          ...base,
          html: rich(block.text, 'La citation…'),
          author: block.author,
          role: block.role,
        };
      case 'stats':
        return {
          ...base,
          count: block.items.length,
          items: block.items.map((item) => ({
            valueHtml: plain(item.value, '00'),
            labelHtml: plain(item.label, 'Libellé'),
          })),
        };
      case 'faq':
        return {
          ...base,
          title: block.title,
          items: block.items.map((item, index) => ({
            questionHtml: plain(item.question, `Question ${index + 1}`),
            html: rich(item.answer, 'La réponse…'),
            // Dans l'éditeur, les réponses restent visibles.
            open: canvas,
          })),
        };
      case 'callout':
        return {
          ...base,
          titleHtml: plain(block.title, 'Titre du bandeau'),
          html: block.text ? renderRichText(block.text) : '',
          button:
            block.buttonLabel && block.buttonUrl
              ? {
                  label: block.buttonLabel,
                  href: this.links.resolve(block.buttonUrl),
                  external: isExternalUrl(block.buttonUrl),
                }
              : null,
        };
    }
  }

  private async projectCards(
    count: number,
    projectType: string | null,
  ): Promise<ProjectCardViewModel[]> {
    const catalog = await this.projects.published();
    return catalog.projects
      .filter((project) => !projectType || project.types.includes(projectType))
      .slice(0, count)
      .map((project) => toProjectCard(project, this.links));
  }
}
