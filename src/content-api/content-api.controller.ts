import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  MessageEvent,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  Sse,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Observable, interval, map, merge } from 'rxjs';
import {
  addProject,
  findProject,
  linkAffaire,
  ProjectFields,
  reorderProjects,
  slugify,
  updateProject,
} from '../projects/project-editing';
import { projectPath, projectPreviewPath } from '../projects/project-card';
import { imageUrl, isUploadedImage } from '../projects/project-images';
import {
  MAX_PROJECT_IMAGE_BYTES,
  ProjectUploads,
} from '../projects/project-uploads';
import { Project, ProjectCatalog } from '../projects/project.types';
import { ProjectStore, catalogVersion } from '../projects/project.store';
import { SiteSettingsStore } from '../site-settings/site-settings.store';
import { ContentApiErrorFilter } from './content-api.errors';
import { ContentApiGuard } from './content-api.guard';
import {
  parseAffaireLink,
  parseProjectOrder,
  parseProjectPayload,
  PayloadError,
  ProjectPayload,
} from './project-payload';

interface UploadedImage {
  readonly buffer: Buffer;
  readonly size: number;
}

/** Projet tel que renvoyé à l'application : données + adresses des images. */
export interface ProjectResource extends Project {
  /** Rang dans la liste du site (0 = premier affiché). */
  readonly position: number;
  readonly url: string;
  /** Page visible même si le projet est masqué (connexion administrateur). */
  readonly previewUrl: string;
  readonly imageUrls: {
    readonly thumbnail: string;
    readonly hero: string | null;
    readonly gallery: readonly string[];
  };
}

function toResource(project: Project, position: number): ProjectResource {
  return {
    ...project,
    position,
    url: projectPath(project.slug),
    previewUrl: projectPreviewPath(project.slug),
    imageUrls: {
      thumbnail: imageUrl(project.thumbnail),
      hero: project.heroImage === null ? null : imageUrl(project.heroImage),
      gallery: project.gallery.map(imageUrl),
    },
  };
}

function imagesOf(project: Project): string[] {
  return [project.thumbnail, project.heroImage, ...project.gallery].filter(
    (ref): ref is string => ref !== null,
  );
}

/** Slug libre dérivé du titre : « feval-rennes-35 », puis « …-2 », « …-3 »… */
function freeSlug(catalog: ProjectCatalog, title: string): string {
  const base = slugify(title) || 'projet';
  const taken = new Set(catalog.projects.map((project) => project.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

function fields(payload: ProjectPayload, slug: string): ProjectFields {
  return { ...payload, slug };
}

function sameOrder(catalog: ProjectCatalog, slugs: readonly string[]): boolean {
  return (
    catalog.projects.length === slugs.length &&
    catalog.projects.every((project, index) => project.slug === slugs[index])
  );
}

/**
 * Signal régulier sur le flux d'événements : il évite que le proxy coupe une
 * connexion silencieuse et permet à l'application de détecter une coupure.
 */
const HEARTBEAT_MS = 20_000;

const UPLOAD = FileInterceptor('image', {
  limits: { fileSize: MAX_PROJECT_IMAGE_BYTES, files: 1, fields: 2 },
});

/**
 * API de contenu de l'application de bureau OST Website Content Manager.
 * Les règles de gestion sont celles de l'administration (project-editing) ;
 * seule la forme des échanges change (JSON, jeton au lieu de la session).
 */
@Controller('api/v1')
@UseGuards(ContentApiGuard)
@UseFilters(ContentApiErrorFilter)
export class ContentApiController {
  constructor(
    private readonly store: ProjectStore,
    private readonly uploads: ProjectUploads,
    private readonly settings: SiteSettingsStore,
  ) {}

  /** Catalogue complet, projets masqués compris, dans l'ordre du site. */
  @Get('projets')
  async list(): Promise<{
    version: string;
    types: ProjectCatalog['types'];
    materials: ProjectCatalog['materials'];
    projects: ProjectResource[];
  }> {
    const catalog = await this.store.get();
    return {
      version: catalogVersion(catalog),
      types: catalog.types,
      materials: catalog.materials,
      projects: catalog.projects.map(toResource),
    };
  }

  /**
   * Flux d'événements (SSE) : « catalogue » (projets) et « diaporama » (accueil)
   * à la connexion puis à chaque changement, avec la version à comparer à celle
   * de `GET projets` et de `GET accueil/diaporama` ; « ping » régulier, sans
   * contenu utile.
   */
  @Sse('evenements')
  events(): Observable<MessageEvent> {
    const announce = (type: string, versions: Observable<string>) =>
      versions.pipe(map((version) => ({ type, data: { version } })));
    return merge(
      announce('catalogue', this.store.versions()),
      announce('diaporama', this.settings.homeSliderVersions()),
      interval(HEARTBEAT_MS).pipe(map(() => ({ type: 'ping', data: {} }))),
    );
  }

  /** Nouveau projet ; `affaireCode` le relie à son affaire, `position` le place. */
  @Post('projets')
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() body: unknown): Promise<ProjectResource> {
    const json = (body ?? {}) as Record<string, unknown>;
    const payload = parseProjectPayload(json.project);
    const affaireCode =
      json.affaireCode === undefined ? null : parseAffaireLink(json);
    const position = typeof json.position === 'number' ? json.position : 0;
    let created: Project | null = null;
    const catalog = await this.store.update((current) => {
      const slug = payload.slug ?? freeSlug(current, payload.title);
      const result = addProject(
        current,
        fields(payload, slug),
        position,
        affaireCode,
      );
      created = result.project;
      return result.catalog;
    });
    return this.resource(catalog, (created as Project | null)?.slug ?? '');
  }

  /**
   * Ordre de la page Projets. Refus (409) si l'ordre a changé depuis le
   * chargement par l'application : celui d'un collègue n'est jamais écrasé.
   * Déclarée avant « projets/:slug » (« ordre » est un slug réservé).
   */
  @Put('projets/ordre')
  @HttpCode(HttpStatus.NO_CONTENT)
  async reorder(@Body() body: unknown): Promise<void> {
    const { slugs, previousSlugs } = parseProjectOrder(body);
    await this.store.update((current) => {
      if (!sameOrder(current, previousSlugs)) {
        throw new ConflictException(
          "L'ordre des projets a changé sur le site entre-temps : actualisez la liste puis recommencez.",
        );
      }
      return reorderProjects(current, slugs);
    });
  }

  /** Remplace le contenu d'un projet ; les images importées devenues inutiles sont supprimées. */
  @Put('projets/:slug')
  async update(
    @Param('slug') slug: string,
    @Body() body: unknown,
  ): Promise<ProjectResource> {
    const before = this.require(await this.store.get(), slug);
    const payload = parseProjectPayload(
      ((body ?? {}) as Record<string, unknown>).project,
    );
    const nextSlug = payload.slug ?? slug;
    const catalog = await this.store.update((current) =>
      updateProject(current, slug, fields(payload, nextSlug)),
    );
    await this.discardUnused(catalog, imagesOf(before));
    return this.resource(catalog, nextSlug);
  }

  /** Relie (ou délie, avec null) un projet à une affaire de la base de gestion. */
  @Put('projets/:slug/affaire')
  async link(
    @Param('slug') slug: string,
    @Body() body: unknown,
  ): Promise<ProjectResource> {
    this.require(await this.store.get(), slug);
    const affaireCode = parseAffaireLink(body);
    const catalog = await this.store.update((current) =>
      linkAffaire(current, slug, affaireCode),
    );
    return this.resource(catalog, slug);
  }

  /** Image prête à être référencée par un projet (PUT/POST qui suit). */
  @Post('images')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(UPLOAD)
  async upload(
    @UploadedFile() file: UploadedImage | undefined,
  ): Promise<{ ref: string; url: string }> {
    if (!file || file.size === 0) throw new PayloadError('aucune image reçue');
    const ref = await this.uploads.save(file.buffer);
    return { ref, url: imageUrl(ref) };
  }

  /** Supprime une image importée qu'aucun projet n'utilise (envoi abandonné). */
  @Delete('images')
  @HttpCode(HttpStatus.NO_CONTENT)
  async discard(@Query('ref') ref: string | undefined): Promise<void> {
    if (!ref || !isUploadedImage(ref)) {
      throw new PayloadError('ref : image importée attendue');
    }
    const catalog = await this.store.get();
    if (catalog.projects.some((project) => imagesOf(project).includes(ref))) {
      throw new PayloadError('image utilisée par un projet : non supprimée');
    }
    await this.uploads.remove(ref);
  }

  private require(catalog: ProjectCatalog, slug: string): Project {
    const project = findProject(catalog, slug);
    if (!project)
      throw new NotFoundException(`Projet « ${slug} » introuvable.`);
    return project;
  }

  private resource(catalog: ProjectCatalog, slug: string): ProjectResource {
    const project = this.require(catalog, slug);
    return toResource(project, catalog.projects.indexOf(project));
  }

  private async discardUnused(
    catalog: ProjectCatalog,
    refs: readonly string[],
  ): Promise<void> {
    const used = new Set(catalog.projects.flatMap(imagesOf));
    await Promise.all(
      refs
        .filter((ref) => isUploadedImage(ref) && !used.has(ref))
        .map((ref) => this.uploads.remove(ref)),
    );
  }
}
