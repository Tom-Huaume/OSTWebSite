import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Query,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Slide } from '../home/home.types';
import {
  homeSlider,
  homeSliderVersion,
  withHomeSlider,
} from '../site-settings/home-slider';
import {
  homeImages,
  SETTINGS_LIMITS,
  themeImages,
} from '../site-settings/site-settings-data';
import {
  MAX_SITE_IMAGE_BYTES,
  SiteImages,
} from '../site-settings/site-settings.module';
import { SiteSettingsStore } from '../site-settings/site-settings.store';
import { HomeSettings } from '../site-settings/site-settings.types';
import { ContentApiErrorFilter } from './content-api.errors';
import { ContentApiGuard } from './content-api.guard';
import { parseHomeSlider } from './home-slider-payload';
import { PayloadError } from './project-payload';

/** Diaporama tel que renvoyé à l'application. */
export interface HomeSliderResource {
  /** À renvoyer à l'enregistrement, et annoncée par le flux d'événements. */
  readonly version: string;
  readonly visible: boolean;
  readonly maxSlides: number;
  readonly slides: readonly Slide[];
}

function toResource(home: HomeSettings): HomeSliderResource {
  return {
    version: homeSliderVersion(home),
    maxSlides: SETTINGS_LIMITS.slides,
    ...homeSlider(home),
  };
}

const UPLOAD = FileInterceptor('image', {
  limits: { fileSize: MAX_SITE_IMAGE_BYTES, files: 1, fields: 2 },
});

/** Diaporama de l'accueil, géré depuis l'application de bureau. */
@Controller('api/v1/accueil')
@UseGuards(ContentApiGuard)
@UseFilters(ContentApiErrorFilter)
export class HomeSliderApiController {
  constructor(
    private readonly store: SiteSettingsStore,
    private readonly images: SiteImages,
  ) {}

  @Get('diaporama')
  async get(): Promise<HomeSliderResource> {
    return toResource((await this.store.get()).home);
  }

  /**
   * Remplace le diaporama ; le reste de l'accueil n'est pas touché. Refus (409)
   * s'il a changé depuis son chargement : le travail d'un collègue n'est jamais
   * écrasé.
   */
  @Put('diaporama')
  async save(@Body() body: unknown): Promise<HomeSliderResource> {
    const { previousVersion, ...slider } = parseHomeSlider(body);
    let before: readonly string[] = [];
    const { home } = await this.store.update('home', (current) => {
      if (homeSliderVersion(current) !== previousVersion) {
        throw new ConflictException(
          "Le diaporama a changé sur le site entre-temps : actualisez l'application puis recommencez.",
        );
      }
      before = homeImages(current);
      return withHomeSlider(current, slider);
    });
    await this.images.removeUnused(before, homeImages(home));
    return toResource(home);
  }

  /** Photo prête à être utilisée par une diapositive (enregistrement qui suit). */
  @Post('images')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(UPLOAD)
  async upload(
    @UploadedFile() file: { buffer: Buffer; size: number } | undefined,
  ): Promise<{ ref: string; url: string }> {
    if (!file || file.size === 0) throw new PayloadError('aucune image reçue');
    const ref = await this.images.save(file.buffer);
    return { ref, url: ref };
  }

  /** Supprime une photo envoyée mais finalement inutilisée (envoi abandonné). */
  @Delete('images')
  @HttpCode(HttpStatus.NO_CONTENT)
  async discard(@Query('ref') ref: string | undefined): Promise<void> {
    if (!ref || !this.images.owns(ref)) {
      throw new PayloadError('ref : image importée attendue');
    }
    const { home, theme } = await this.store.get();
    if ([...homeImages(home), ...themeImages(theme)].includes(ref)) {
      throw new PayloadError('image utilisée par le site : non supprimée');
    }
    await this.images.remove(ref);
  }
}
