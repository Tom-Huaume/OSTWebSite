import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { ProjectStore } from '../projects/project.store';
import { InvalidPhotoError } from '../storage/image-folder';
import { MAX_PAGE_IMAGE_BYTES, PageImages } from '../site-pages/page-images';
import { slugify } from '../projects/project-editing';
import {
  BLOCK_LABELS,
  PAGE_LIMITS,
  PageConflictError,
  PageContent,
  PageDataError,
  addPage,
  duplicatePage,
  findPage,
  movePage,
  pageImages,
  parsePageContent,
  removePage,
  setPagePublished,
  starterBlocks,
  updatePage,
} from '../site-pages/site-page-data';
import { SitePageStore } from '../site-pages/site-page.store';
import { SitePage, SitePages } from '../site-pages/site-page.types';
import { SitePagesService } from '../site-pages/site-pages.service';
import {
  ADMIN_ROUTES,
  AdminLoginRequiredFilter,
  AdminSessionGuard,
  SameOriginGuard,
} from './admin-http';
import { adminView } from './admin.types';

interface UploadedImage {
  readonly buffer: Buffer;
  readonly size: number;
}

const UPLOAD = FileInterceptor('image', {
  limits: { fileSize: MAX_PAGE_IMAGE_BYTES, files: 1, fields: 5 },
});

const NOTICES: Record<string, string> = {
  supprimee: 'Page supprimée.',
  publiee: 'Page publiée sur le site.',
  masquee: 'Page masquée du site.',
  deplacee: 'Ordre enregistré.',
  dupliquee: 'Page dupliquée (non publiée).',
};

function field(body: unknown, name: string): string {
  const value = (body as Record<string, unknown> | null)?.[name];
  return typeof value === 'string' ? value.trim() : '';
}

const DATE_FORMAT = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Europe/Paris',
});

/** Pages du site créées avec l'éditeur par blocs. */
@Controller('admin/pages')
@UseGuards(SameOriginGuard, AdminSessionGuard)
@UseFilters(AdminLoginRequiredFilter)
export class AdminPagesController {
  constructor(
    private readonly store: SitePageStore,
    private readonly images: PageImages,
    private readonly renderer: SitePagesService,
    private readonly projects: ProjectStore,
  ) {}

  /* ---------- Liste ---------- */

  @Get()
  async list(
    @Res() response: Response,
    @Query('ok') ok?: string,
  ): Promise<void> {
    response.render(
      'admin/pages',
      this.listView(await this.store.get(), NOTICES[ok ?? ''] ?? null, null),
    );
  }

  /** Nouvelle page (titre et adresse), puis ouverture de l'éditeur. */
  @Post()
  async create(
    @Body() body: unknown,
    @Res() response: Response,
  ): Promise<void> {
    const title = field(body, 'title');
    const slug = slugify(field(body, 'slug') || title).slice(
      0,
      PAGE_LIMITS.slug,
    );
    let created: SitePage | null = null;
    try {
      if (!title)
        throw new PageDataError('Le titre de la page est obligatoire');
      const content = parsePageContent({
        title,
        slug,
        blocks: starterBlocks(),
      });
      await this.store.update((data) => {
        const result = addPage(data, content);
        created = result.page;
        return result.data;
      });
    } catch (error) {
      response.status(HttpStatus.BAD_REQUEST).render(
        'admin/pages',
        this.listView(await this.store.get(), null, this.message(error), {
          title,
          slug: field(body, 'slug'),
        }),
      );
      return;
    }
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.pages}/${(created as SitePage | null)?.id ?? ''}`,
    );
  }

  /** Image importée depuis l'éditeur (déjà réduite par le navigateur). */
  @Post('images')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(UPLOAD)
  async upload(
    @UploadedFile() file: UploadedImage | undefined,
    @Res() response: Response,
  ): Promise<void> {
    if (!file || file.size === 0) {
      response
        .status(HttpStatus.BAD_REQUEST)
        .json({ message: 'Aucune image reçue.' });
      return;
    }
    try {
      response.json({ src: await this.images.save(file.buffer) });
    } catch (error) {
      response
        .status(HttpStatus.BAD_REQUEST)
        .json({ message: this.message(error) });
    }
  }

  /* ---------- Éditeur ---------- */

  @Get(':id')
  async editor(
    @Param('id') id: string,
    @Res() response: Response,
  ): Promise<void> {
    const page = this.require(await this.store.get(), id);
    const catalog = await this.projects.get();
    response.render(
      'admin/page-editor',
      adminView(
        `Éditer « ${page.title} »`,
        true,
        {
          // Plein écran : pas de menu latéral, script de l'éditeur.
          fullscreen: true,
          editorScript: 'page-editor',
          routes: ADMIN_ROUTES,
          page: { id: page.id, title: page.title },
          pageJson: JSON.stringify(this.editable(page)),
          configJson: JSON.stringify({
            id: page.id,
            version: page.updatedAt,
            urls: {
              canvas: `${ADMIN_ROUTES.pages}/${page.id}/canevas`,
              render: `${ADMIN_ROUTES.pages}/${page.id}/rendu`,
              save: `${ADMIN_ROUTES.pages}/${page.id}/enregistrer`,
              upload: `${ADMIN_ROUTES.pages}/images`,
              preview: `${ADMIN_ROUTES.pages}/${page.id}/apercu`,
            },
            labels: BLOCK_LABELS,
            limits: PAGE_LIMITS,
            projectTypes: catalog.types,
            maxImageMb: MAX_PAGE_IMAGE_BYTES / (1024 * 1024),
          }),
        },
        'pages',
      ),
    );
  }

  /** Document affiché dans le canvas : la page rendue avec ses repères. */
  @Get(':id/canevas')
  async canvas(
    @Param('id') id: string,
    @Res() response: Response,
  ): Promise<void> {
    const page = this.require(await this.store.get(), id);
    response.render('site-page', {
      ...(await this.renderer.view(page, { canvas: true })),
    });
  }

  /** Contenu re-rendu après une modification dans l'éditeur (JSON → HTML). */
  @Post(':id/rendu')
  @HttpCode(HttpStatus.OK)
  async render(
    @Param('id') id: string,
    @Body() body: unknown,
    @Res() response: Response,
  ): Promise<void> {
    this.require(await this.store.get(), id);
    let content: PageContent;
    try {
      content = parsePageContent((body as { page?: unknown } | null)?.page);
    } catch (error) {
      response
        .status(HttpStatus.BAD_REQUEST)
        .json({ message: this.message(error) });
      return;
    }
    const view = await this.renderer.view(content, { canvas: true });
    response.render(
      'admin/page-fragment',
      { ...view, layout: false },
      (error: Error | null, html: string) => {
        if (error) {
          response
            .status(HttpStatus.INTERNAL_SERVER_ERROR)
            .json({ message: 'Rendu impossible.' });
          return;
        }
        response.json({ html });
      },
    );
  }

  @Post(':id/enregistrer')
  @HttpCode(HttpStatus.OK)
  async save(
    @Param('id') id: string,
    @Body() body: unknown,
    @Res() response: Response,
  ): Promise<void> {
    const before = this.require(await this.store.get(), id);
    const payload = (body ?? {}) as { page?: unknown; version?: unknown };
    let saved: SitePage | null = null;
    try {
      const content = parsePageContent(payload.page);
      const data = await this.store.update((current) =>
        updatePage(
          current,
          id,
          content,
          typeof payload.version === 'string' ? payload.version : null,
        ),
      );
      saved = findPage(data, id);
    } catch (error) {
      response
        .status(
          error instanceof PageConflictError
            ? HttpStatus.CONFLICT
            : HttpStatus.BAD_REQUEST,
        )
        .json({ message: this.message(error) });
      return;
    }
    await this.discardUnused(pageImages(before));
    response.json({
      version: saved?.updatedAt,
      slug: saved?.slug,
      publicUrl: saved?.published ? `/${saved.slug}/` : null,
    });
  }

  /** Aperçu complet, même pour une page non publiée. */
  @Get(':id/apercu')
  async preview(
    @Param('id') id: string,
    @Res() response: Response,
  ): Promise<void> {
    const page = this.require(await this.store.get(), id);
    response.render('site-page', await this.renderer.view(page));
  }

  /* ---------- Actions de la liste ---------- */

  @Post(':id/publication')
  async publish(
    @Param('id') id: string,
    @Body() body: unknown,
    @Res() response: Response,
  ): Promise<void> {
    const published = field(body, 'publiee') === 'oui';
    this.require(await this.store.get(), id);
    await this.store.update((data) => setPagePublished(data, id, published));
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.pages}?ok=${published ? 'publiee' : 'masquee'}`,
    );
  }

  @Post(':id/deplacer')
  async move(
    @Param('id') id: string,
    @Body() body: unknown,
    @Res() response: Response,
  ): Promise<void> {
    this.require(await this.store.get(), id);
    const step = field(body, 'sens') === 'haut' ? -1 : 1;
    await this.store.update((data) => movePage(data, id, step));
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.pages}?ok=deplacee`,
    );
  }

  @Post(':id/dupliquer')
  async duplicate(
    @Param('id') id: string,
    @Res() response: Response,
  ): Promise<void> {
    this.require(await this.store.get(), id);
    await this.store.update((data) => duplicatePage(data, id).data);
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.pages}?ok=dupliquee`,
    );
  }

  @Post(':id/supprimer')
  async remove(
    @Param('id') id: string,
    @Res() response: Response,
  ): Promise<void> {
    const page = this.require(await this.store.get(), id);
    await this.store.update((data) => removePage(data, id));
    await this.discardUnused(pageImages(page));
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.pages}?ok=supprimee`,
    );
  }

  /* ---------- Outils ---------- */

  private require(data: SitePages, id: string): SitePage {
    const page = findPage(data, id);
    if (!page) throw new NotFoundException();
    return page;
  }

  /** Contenu modifiable envoyé à l'éditeur (sans identifiant ni date). */
  private editable(page: SitePage): PageContent {
    return {
      slug: page.slug,
      title: page.title,
      description: page.description,
      published: page.published,
      showInMenu: page.showInMenu,
      menuLabel: page.menuLabel,
      heading: page.heading,
      blocks: page.blocks,
    };
  }

  /** Supprime les images importées qui ne servent plus à aucune page. */
  private async discardUnused(candidates: readonly string[]): Promise<void> {
    if (candidates.length === 0) return;
    const used = new Set(
      (await this.store.get()).pages.flatMap((page) => pageImages(page)),
    );
    await Promise.all(
      candidates
        .filter((src) => !used.has(src))
        .map((src) => this.images.remove(src)),
    );
  }

  private message(error: unknown): string {
    if (error instanceof PageDataError || error instanceof InvalidPhotoError) {
      const text = error.message;
      return text.charAt(0).toUpperCase() + text.slice(1).replace(/\.?$/, '.');
    }
    throw error;
  }

  private listView(
    data: SitePages,
    notice: string | null,
    error: string | null,
    form: { title: string; slug: string } = { title: '', slug: '' },
  ) {
    return adminView(
      'Pages',
      true,
      {
        notice,
        error,
        form,
        openForm: error !== null,
        routes: ADMIN_ROUTES,
        limits: PAGE_LIMITS,
        count: data.pages.length,
        pages: data.pages.map((page, index) => ({
          id: page.id,
          title: page.title,
          slug: page.slug,
          path: `/${page.slug}/`,
          published: page.published,
          showInMenu: page.showInMenu,
          menuLabel: page.menuLabel || page.title,
          blockLabel: `${page.blocks.length} bloc${page.blocks.length > 1 ? 's' : ''}`,
          updatedAt: DATE_FORMAT.format(new Date(page.updatedAt)),
          first: index === 0,
          last: index === data.pages.length - 1,
        })),
      },
      'pages',
    );
  }
}
