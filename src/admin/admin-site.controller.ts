import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  Post,
  Res,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { ContactService } from '../contact/contact.service';
import { HomeService } from '../home/home.service';
import { SitePageStore } from '../site-pages/site-page.store';
import { themeView } from '../site/layout.service';
import { SITE_ROUTES } from '../site/site-routes';
import {
  SettingsError,
  homeImages,
  parseContactSettings,
  parseHomeSettings,
  parseThemeSettings,
  themeImages,
} from '../site-settings/site-settings-data';
import {
  MAX_SITE_IMAGE_BYTES,
  SiteImages,
} from '../site-settings/site-settings.module';
import { settingsSchema } from '../site-settings/site-settings.schema';
import {
  SettingsConflictError,
  SiteSettingsStore,
} from '../site-settings/site-settings.store';
import { SettingsPage } from '../site-settings/site-settings.types';
import { InvalidPhotoError } from '../storage/image-folder';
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

interface Target {
  readonly page: SettingsPage;
  readonly title: string;
  /** Gabarit rendu dans l'aperçu ; null : l'aperçu affiche les vraies pages. */
  readonly view: string | null;
  readonly publicUrl: string;
}

/** Adresse d'administration → réglages. */
const PAGES: Record<string, Target> = {
  accueil: {
    page: 'home',
    title: "Page d'accueil",
    view: 'home',
    publicUrl: SITE_ROUTES.home,
  },
  contact: {
    page: 'contact',
    title: 'Page Contact',
    view: 'contact',
    publicUrl: SITE_ROUTES.contact,
  },
  apparence: {
    page: 'theme',
    title: 'Apparence du site',
    view: null,
    publicUrl: SITE_ROUTES.home,
  },
};

/** Pages du site proposées dans l'aperçu de l'apparence. */
const THEME_PREVIEW_PAGES = [
  { label: 'Accueil', url: SITE_ROUTES.home },
  { label: 'Projets', url: SITE_ROUTES.projects },
  { label: 'Équipe', url: SITE_ROUTES.team },
  { label: 'Contact', url: SITE_ROUTES.contact },
];

const UPLOAD = FileInterceptor('image', {
  limits: { fileSize: MAX_SITE_IMAGE_BYTES, files: 1, fields: 5 },
});

/**
 * Réglages des pages Accueil et Contact, et apparence de tout le site
 * (formulaire + aperçu en direct).
 */
@Controller('admin/site')
@UseGuards(SameOriginGuard, AdminSessionGuard)
@UseFilters(AdminLoginRequiredFilter)
export class AdminSiteController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly store: SiteSettingsStore,
    private readonly images: SiteImages,
    private readonly home: HomeService,
    private readonly contact: ContactService,
    private readonly sitePages: SitePageStore,
  ) {}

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

  @Get(':page')
  async editor(
    @Param('page') slug: string,
    @Res() response: Response,
  ): Promise<void> {
    const target = this.target(slug);
    const settings = await this.store.get();
    const isTheme = target.page === 'theme';
    response.render(
      'admin/site-settings',
      adminView(
        target.title,
        true,
        {
          fullscreen: true,
          editorScript: 'site-settings',
          routes: ADMIN_ROUTES,
          title: target.title,
          publicUrl: target.publicUrl,
          publicLabel: isTheme ? 'Voir le site' : 'Voir la page',
          back: isTheme
            ? { url: ADMIN_ROUTES.home, label: "Retour à l'accueil" }
            : { url: ADMIN_ROUTES.pages, label: 'Retour aux pages' },
          previewPages: isTheme ? this.previewPages() : null,
          valueJson: JSON.stringify(settings[target.page]),
          configJson: JSON.stringify({
            version: settings.versions[target.page],
            preview: isTheme ? 'theme' : 'page',
            schema: settingsSchema(target.page, this.config.contactRecipient),
            urls: {
              preview: `${ADMIN_ROUTES.site}/${slug}/apercu`,
              save: `${ADMIN_ROUTES.site}/${slug}/enregistrer`,
              upload: `${ADMIN_ROUTES.site}/images`,
            },
          }),
        },
        isTheme ? 'theme' : target.page,
      ),
    );
  }

  /** Page rendue avec des réglages non enregistrés (aperçu en direct). */
  @Post(':page/apercu')
  @HttpCode(HttpStatus.OK)
  async preview(
    @Param('page') slug: string,
    @Body() body: unknown,
    @Res() response: Response,
  ): Promise<void> {
    const target = this.target(slug);
    let view: object;
    try {
      const value = (body as { settings?: unknown } | null)?.settings;
      if (target.view === null) {
        // Apparence : variables CSS et logo appliqués à la page affichée.
        const theme = themeView(parseThemeSettings(value));
        response.json({
          css: theme.css,
          logoSrc: theme.logoSrc,
          typekitHref: theme.loadTypekit
            ? `https://use.typekit.net/${this.config.typekitKitId}.css`
            : null,
        });
        return;
      }
      view =
        target.page === 'home'
          ? await this.home.getPage(parseHomeSettings(value))
          : this.contact.getPage({ sent: false }, parseContactSettings(value));
    } catch (error) {
      response
        .status(HttpStatus.BAD_REQUEST)
        .json({ message: this.message(error) });
      return;
    }
    response.render(target.view, view, (error: Error | null, html: string) => {
      if (error) {
        response
          .status(HttpStatus.INTERNAL_SERVER_ERROR)
          .json({ message: 'Aperçu impossible.' });
        return;
      }
      response.json({ html });
    });
  }

  @Post(':page/enregistrer')
  @HttpCode(HttpStatus.OK)
  async save(
    @Param('page') slug: string,
    @Body() body: unknown,
    @Res() response: Response,
  ): Promise<void> {
    const target = this.target(slug);
    const payload = (body ?? {}) as { settings?: unknown; version?: unknown };
    const version =
      typeof payload.version === 'string' ? payload.version : null;
    const before = await this.store.get();
    try {
      const saved =
        target.page === 'home'
          ? await this.store.save(
              'home',
              parseHomeSettings(payload.settings),
              version,
            )
          : target.page === 'theme'
            ? await this.store.save(
                'theme',
                parseThemeSettings(payload.settings),
                version,
              )
            : await this.store.save(
                'contact',
                parseContactSettings(payload.settings),
                version,
              );
      // Images importées qui ne servent plus (diaporama, logos, icône).
      const images =
        target.page === 'home'
          ? [homeImages(before.home), homeImages(saved.home)]
          : target.page === 'theme'
            ? [themeImages(before.theme), themeImages(saved.theme)]
            : [[], []];
      const used = new Set(images[1]);
      await Promise.all(
        images[0]
          .filter((src) => !used.has(src))
          .map((src) => this.images.remove(src)),
      );
      response.json({ version: saved.versions[target.page] });
    } catch (error) {
      response
        .status(
          error instanceof SettingsConflictError
            ? HttpStatus.CONFLICT
            : HttpStatus.BAD_REQUEST,
        )
        .json({ message: this.message(error) });
    }
  }

  private target(slug: string): Target {
    const target = Object.hasOwn(PAGES, slug) ? PAGES[slug] : undefined;
    if (!target) throw new NotFoundException();
    return target;
  }

  /** Pages du site, puis les pages créées publiées. */
  private previewPages(): { label: string; url: string }[] {
    return [
      ...THEME_PREVIEW_PAGES,
      ...this.sitePages
        .snapshot()
        .pages.filter((page) => page.published)
        .map((page) => ({ label: page.title, url: `/${page.slug}/` })),
    ];
  }

  private message(error: unknown): string {
    if (error instanceof SettingsError || error instanceof InvalidPhotoError) {
      const text = error.message;
      return text.charAt(0).toUpperCase() + text.slice(1).replace(/\.?$/, '.');
    }
    throw error;
  }
}
