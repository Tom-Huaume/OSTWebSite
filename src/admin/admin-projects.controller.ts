import {
  Body,
  Controller,
  Get,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFiles,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { projectPath, projectPreviewPath } from '../projects/project-card';
import {
  ChoiceKind,
  MoveTarget,
  PROJECT_LIMITS,
  ProjectDataError,
  ProjectFields,
  addChoice,
  addProject,
  choiceUsage,
  findProject,
  removeChoice,
  removeProject,
  renameChoice,
  setIntro,
  setPublished,
  updateProject,
  moveProject,
  moveProjectNextTo,
} from '../projects/project-editing';
import { imageUrl } from '../projects/project-images';
import { ProjectStore } from '../projects/project.store';
import { ProjectsService } from '../projects/projects.service';
import {
  MAX_PROJECT_IMAGE_BYTES,
  ProjectUploads,
} from '../projects/project-uploads';
import { Project, ProjectCatalog } from '../projects/project.types';
import { InvalidPhotoError } from '../storage/image-folder';
import {
  ADMIN_ROUTES,
  AdminLoginRequiredFilter,
  AdminSessionGuard,
  SameOriginGuard,
} from './admin-http';
import { adminView } from './admin.types';
import {
  ProjectFormValues,
  readProjectForm,
  validateProjectForm,
} from './project-form';

/** Fichier reçu par multer (stockage en mémoire). */
interface UploadedImage {
  readonly buffer: Buffer;
  readonly size: number;
}

type ProjectFiles = Partial<
  Record<'thumbnail' | 'hero' | 'galleryFiles', UploadedImage[]>
>;

/** Photos ajoutées en une fois (le navigateur les réduit avant l'envoi). */
const MAX_NEW_PHOTOS = 30;

const UPLOAD = FileFieldsInterceptor(
  [
    { name: 'thumbnail', maxCount: 1 },
    { name: 'hero', maxCount: 1 },
    { name: 'galleryFiles', maxCount: MAX_NEW_PHOTOS },
  ],
  {
    limits: {
      fileSize: MAX_PROJECT_IMAGE_BYTES,
      files: MAX_NEW_PHOTOS + 2,
      fields: 400,
    },
  },
);

/** Messages affichés après une action (motif POST → redirection → GET). */
const NOTICES: Record<string, string> = {
  ajoute: 'Projet ajouté.',
  modifie: 'Projet enregistré.',
  supprime: 'Projet supprimé.',
  deplace: 'Ordre enregistré.',
  publie: 'Projet publié sur le site.',
  masque: 'Projet masqué du site.',
  intro: 'Introduction enregistrée.',
  categories: 'Catégories enregistrées.',
};

/** Segment d'adresse → liste de catégories. */
const KINDS: Record<string, ChoiceKind> = {
  types: 'types',
  materiaux: 'materials',
};

const MOVES: Record<string, MoveTarget> = {
  haut: 'up',
  bas: 'down',
  debut: 'top',
  fin: 'bottom',
};

function text(body: unknown, name: string): string {
  const value = (body as Record<string, unknown> | null)?.[name];
  return typeof value === 'string' ? value.trim() : '';
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count > 1 ? 's' : ''}`;
}

function capitalize(message: string): string {
  return message.charAt(0).toUpperCase() + message.slice(1) + '.';
}

/** Valeurs du formulaire pour un projet existant. */
function formValues(
  project: Project,
  position: number,
  total: number,
): ProjectFormValues {
  return {
    title: project.title,
    slug: project.slug,
    year: String(project.year),
    mission: project.mission ?? '',
    cost: project.cost ?? '',
    description: project.description,
    inProgress: project.inProgress,
    published: project.published,
    position: total > 0 ? String(position + 1) : '',
    types: project.types,
    materials: project.materials,
    architects: project.architects.join('\n'),
    owners: project.owners.join('\n'),
    contractors: project.contractors.join('\n'),
    lat: project.location ? String(project.location.lat) : '',
    lng: project.location ? String(project.location.lng) : '',
    gallery: project.gallery,
    galleryRemove: [],
    removeHero: false,
  };
}

const EMPTY_FORM: ProjectFormValues = {
  title: '',
  slug: '',
  year: String(new Date().getFullYear()),
  mission: '',
  cost: '',
  description: '',
  inProgress: true,
  published: true,
  position: '1',
  types: [],
  materials: [],
  architects: '',
  owners: '',
  contractors: '',
  lat: '',
  lng: '',
  gallery: [],
  galleryRemove: [],
  removeHero: false,
};

/** Gestion du contenu de la page Projets et des fiches projet. */
@Controller('admin/projets')
@UseGuards(SameOriginGuard, AdminSessionGuard)
@UseFilters(AdminLoginRequiredFilter)
export class AdminProjectsController {
  constructor(
    private readonly store: ProjectStore,
    private readonly uploads: ProjectUploads,
    private readonly projects: ProjectsService,
  ) {}

  /* ---------- Liste ---------- */

  @Get()
  async list(
    @Res() response: Response,
    @Query('ok') ok?: string,
  ): Promise<void> {
    response.render(
      'admin/projects',
      this.listView(await this.store.get(), NOTICES[ok ?? ''] ?? null, null),
    );
  }

  /* ---------- Réglages : introduction et catégories ---------- */

  @Get('reglages')
  async settings(
    @Res() response: Response,
    @Query('ok') ok?: string,
  ): Promise<void> {
    response.render(
      'admin/project-settings',
      this.settingsView(
        await this.store.get(),
        NOTICES[ok ?? ''] ?? null,
        null,
      ),
    );
  }

  @Post('reglages/introduction')
  async saveIntro(
    @Body() body: unknown,
    @Res() response: Response,
  ): Promise<void> {
    const intro = (body as Record<string, unknown> | null)?.intro;
    await this.applySettings(
      response,
      (catalog) => setIntro(catalog, typeof intro === 'string' ? intro : ''),
      'intro',
    );
  }

  @Post('reglages/:kind')
  async createChoice(
    @Param('kind') kind: string,
    @Body() body: unknown,
    @Res() response: Response,
  ): Promise<void> {
    const list = this.kind(kind);
    await this.applySettings(
      response,
      (catalog) => addChoice(catalog, list, text(body, 'label')),
      'categories',
      `#${kind}`,
    );
  }

  @Post('reglages/:kind/:slug')
  async updateChoice(
    @Param('kind') kind: string,
    @Param('slug') slug: string,
    @Body() body: unknown,
    @Res() response: Response,
  ): Promise<void> {
    const list = this.kind(kind);
    await this.applySettings(
      response,
      (catalog) => renameChoice(catalog, list, slug, text(body, 'label')),
      'categories',
      `#${kind}`,
    );
  }

  @Post('reglages/:kind/:slug/supprimer')
  async deleteChoice(
    @Param('kind') kind: string,
    @Param('slug') slug: string,
    @Res() response: Response,
  ): Promise<void> {
    const list = this.kind(kind);
    await this.applySettings(
      response,
      (catalog) => removeChoice(catalog, list, slug),
      'categories',
      `#${kind}`,
    );
  }

  /* ---------- Création ---------- */

  @Get('nouveau')
  async newProject(@Res() response: Response): Promise<void> {
    response.render(
      'admin/project',
      this.formView(await this.store.get(), null, EMPTY_FORM, []),
    );
  }

  @Post('nouveau')
  @UseInterceptors(UPLOAD)
  async create(
    @Body() body: unknown,
    @UploadedFiles() files: ProjectFiles | undefined,
    @Res() response: Response,
  ): Promise<void> {
    const catalog = await this.store.get();
    const values = readProjectForm(body);
    const form = validateProjectForm(values);
    const thumbnailFile = this.file(files?.thumbnail);
    const errors = form.ok ? [] : [...form.errors];
    if (!thumbnailFile) errors.push('Ajoutez une vignette.');
    if (!form.ok || errors.length > 0 || !thumbnailFile) {
      this.renderForm(response, catalog, null, values, errors, files);
      return;
    }

    const saved: string[] = [];
    let created: Project | null = null;
    try {
      const thumbnail = await this.save(thumbnailFile, saved);
      const heroFile = this.file(files?.hero);
      const heroImage = heroFile ? await this.save(heroFile, saved) : null;
      const gallery = await this.saveAll(files?.galleryFiles, saved);
      this.checkGallerySize(gallery.length);
      const fields: ProjectFields = {
        ...form.fields,
        thumbnail,
        heroImage,
        gallery,
      };
      await this.store.update((current) => {
        const result = addProject(current, fields, form.position ?? 0);
        created = result.project;
        return result.catalog;
      });
    } catch (error) {
      await this.discard(saved);
      this.renderForm(response, catalog, null, values, [this.message(error)]);
      return;
    }
    const slug = (created as Project | null)?.slug ?? form.fields.slug;
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.projects}?ok=ajoute#projet-${slug}`,
    );
  }

  /* ---------- Modification ---------- */

  @Get(':slug')
  async edit(
    @Param('slug') slug: string,
    @Res() response: Response,
    @Query('ok') ok?: string,
  ): Promise<void> {
    const catalog = await this.store.get();
    const project = this.require(catalog, slug);
    const position = catalog.projects.indexOf(project);
    const view = this.formView(
      catalog,
      project,
      formValues(project, position, catalog.projects.length),
      [],
    );
    response.render('admin/project', {
      ...view,
      notice: NOTICES[ok ?? ''] ?? null,
    });
  }

  @Post(':slug')
  @UseInterceptors(UPLOAD)
  async update(
    @Param('slug') slug: string,
    @Body() body: unknown,
    @UploadedFiles() files: ProjectFiles | undefined,
    @Res() response: Response,
  ): Promise<void> {
    const catalog = await this.store.get();
    const project = this.require(catalog, slug);
    const values = readProjectForm(body);
    const form = validateProjectForm(values);
    if (!form.ok) {
      this.renderForm(response, catalog, project, values, form.errors, files);
      return;
    }

    const saved: string[] = [];
    let fields: ProjectFields;
    try {
      const thumbnailFile = this.file(files?.thumbnail);
      const heroFile = this.file(files?.hero);
      const thumbnail = thumbnailFile
        ? await this.save(thumbnailFile, saved)
        : project.thumbnail;
      const heroImage = heroFile
        ? await this.save(heroFile, saved)
        : values.removeHero
          ? null
          : project.heroImage;
      const gallery = [
        ...this.keptGallery(project, values),
        ...(await this.saveAll(files?.galleryFiles, saved)),
      ];
      this.checkGallerySize(gallery.length);
      fields = { ...form.fields, thumbnail, heroImage, gallery };
      await this.store.update((current) =>
        updateProject(current, slug, fields, form.position ?? undefined),
      );
    } catch (error) {
      await this.discard(saved);
      this.renderForm(response, catalog, project, values, [
        this.message(error),
      ]);
      return;
    }
    // Images importées qui ne servent plus : supprimées après l'enregistrement.
    const used = new Set([
      fields.thumbnail,
      fields.heroImage,
      ...fields.gallery,
    ]);
    await this.discard(
      [project.thumbnail, project.heroImage, ...project.gallery].filter(
        (ref): ref is string => ref !== null && !used.has(ref),
      ),
    );
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.projects}/${fields.slug}?ok=modifie`,
    );
  }

  @Post(':slug/supprimer')
  async remove(
    @Param('slug') slug: string,
    @Res() response: Response,
  ): Promise<void> {
    const project = this.require(await this.store.get(), slug);
    await this.store.update((catalog) => removeProject(catalog, slug));
    await this.discard([
      project.thumbnail,
      project.heroImage,
      ...project.gallery,
    ]);
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.projects}?ok=supprime`,
    );
  }

  /**
   * Déplacement d'un cran ou en tête (`sens`), ou à côté d'un autre projet
   * après un glisser-déposer (`avant` ou `apres` : slug de ce projet).
   */
  @Post(':slug/deplacer')
  async move(
    @Param('slug') slug: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const catalog = await this.store.get();
    this.require(catalog, slug);
    const before = text(body, 'avant');
    const anchor = before || text(body, 'apres');
    if (anchor) {
      this.require(catalog, anchor);
      await this.store.update((current) =>
        moveProjectNextTo(current, slug, anchor, before ? 'before' : 'after'),
      );
    } else {
      const target = MOVES[text(body, 'sens')];
      if (!target) throw new NotFoundException();
      await this.store.update((current) => moveProject(current, slug, target));
    }
    if (this.answerScript(request, response)) return;
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.projects}?ok=deplace#projet-${slug}`,
    );
  }

  /** Aperçu d'un projet masqué ; un projet en ligne a sa vraie page. */
  @Get(':slug/apercu')
  async preview(
    @Param('slug') slug: string,
    @Res() response: Response,
  ): Promise<void> {
    const catalog = await this.store.get();
    const project = this.require(catalog, slug);
    if (project.published) {
      response.redirect(HttpStatus.SEE_OTHER, projectPath(slug));
      return;
    }
    response.render(
      'project',
      this.projects.previewPage(
        project,
        catalog,
        `${ADMIN_ROUTES.projects}/${slug}`,
      ),
    );
  }

  @Post(':slug/publication')
  async publish(
    @Param('slug') slug: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const published = text(body, 'publie') === 'oui';
    this.require(await this.store.get(), slug);
    await this.store.update((catalog) =>
      setPublished(catalog, slug, published),
    );
    if (this.answerScript(request, response)) return;
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.projects}?ok=${published ? 'publie' : 'masque'}#projet-${slug}`,
    );
  }

  /* ---------- Outils ---------- */

  /**
   * Action lancée par admin.js (JSON) : 204 sans rechargement de la liste,
   * qui reste à sa position. Sans JavaScript : redirection classique.
   */
  private answerScript(request: Request, response: Response): boolean {
    if (!request.is('application/json')) return false;
    response.status(HttpStatus.NO_CONTENT).end();
    return true;
  }

  private require(catalog: ProjectCatalog, slug: string): Project {
    const project = findProject(catalog, slug);
    if (!project) throw new NotFoundException();
    return project;
  }

  private kind(segment: string): ChoiceKind {
    const kind = KINDS[segment];
    if (!kind) throw new NotFoundException();
    return kind;
  }

  private file(files: UploadedImage[] | undefined): UploadedImage | null {
    const file = files?.[0];
    return file && file.size > 0 ? file : null;
  }

  private async save(file: UploadedImage, saved: string[]): Promise<string> {
    const src = await this.uploads.save(file.buffer);
    saved.push(src);
    return src;
  }

  private async saveAll(
    files: UploadedImage[] | undefined,
    saved: string[],
  ): Promise<string[]> {
    const result: string[] = [];
    for (const file of files ?? []) {
      if (file.size > 0) result.push(await this.save(file, saved));
    }
    return result;
  }

  /** Supprime des images importées (les médias d'origine sont ignorés). */
  private async discard(refs: readonly (string | null)[]): Promise<void> {
    await Promise.all(
      refs.map((ref) => (ref ? this.uploads.remove(ref) : undefined)),
    );
  }

  /**
   * Galerie conservée, dans l'ordre envoyé : seules les photos du projet
   * sont acceptées ; une photo oubliée par le formulaire reste à la fin.
   */
  private keptGallery(project: Project, values: ProjectFormValues): string[] {
    const current = new Set(project.gallery);
    const removed = new Set(values.galleryRemove);
    const ordered = [...new Set(values.gallery)].filter((ref) =>
      current.has(ref),
    );
    const seen = new Set(ordered);
    return [
      ...ordered,
      ...project.gallery.filter((ref) => !seen.has(ref)),
    ].filter((ref) => !removed.has(ref));
  }

  private checkGallerySize(count: number): void {
    if (count > PROJECT_LIMITS.gallery) {
      throw new ProjectDataError(
        `galerie : ${PROJECT_LIMITS.gallery} photos au maximum`,
      );
    }
  }

  private message(error: unknown): string {
    if (
      error instanceof ProjectDataError ||
      error instanceof InvalidPhotoError
    ) {
      return capitalize(error.message);
    }
    throw error;
  }

  private async applySettings(
    response: Response,
    edit: (catalog: ProjectCatalog) => ProjectCatalog,
    notice: string,
    anchor = '',
  ): Promise<void> {
    try {
      await this.store.update(edit);
    } catch (error) {
      const message = this.message(error);
      response
        .status(HttpStatus.BAD_REQUEST)
        .render(
          'admin/project-settings',
          this.settingsView(await this.store.get(), null, message),
        );
      return;
    }
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.projectSettings}?ok=${notice}${anchor}`,
    );
  }

  private renderForm(
    response: Response,
    catalog: ProjectCatalog,
    project: Project | null,
    values: ProjectFormValues,
    errors: readonly string[],
    files?: ProjectFiles,
  ): void {
    const sentImages = Object.values(files ?? {}).some((list) =>
      list?.some((file) => file.size > 0),
    );
    const all = sentImages
      ? [...errors, 'Les nouvelles images sont à choisir de nouveau.']
      : errors;
    response
      .status(HttpStatus.BAD_REQUEST)
      .render('admin/project', this.formView(catalog, project, values, all));
  }

  private listView(
    catalog: ProjectCatalog,
    notice: string | null,
    error: string | null,
  ) {
    const typeLabels = new Map(catalog.types.map((c) => [c.slug, c.label]));
    const projects = catalog.projects;
    const published = projects.filter((p) => p.published).length;
    const inProgress = projects.filter((p) => p.inProgress).length;
    return adminView(
      'Projets',
      true,
      {
        notice,
        error,
        routes: ADMIN_ROUTES,
        publicUrl: '/projets/',
        counts: {
          all: projects.length,
          published,
          hidden: projects.length - published,
          inProgress,
        },
        totalLabel: plural(projects.length, 'projet'),
        projects: projects.map((project, index) => ({
          slug: project.slug,
          title: project.title,
          year: project.year,
          number: index + 1,
          thumbnail: imageUrl(project.thumbnail),
          types: project.types
            .map((slug) => typeLabels.get(slug) ?? slug)
            .join(' · '),
          published: project.published,
          inProgress: project.inProgress,
          noLocation: project.location === null,
          href: projectPath(project.slug),
          previewHref: projectPreviewPath(project.slug),
          first: index === 0,
          last: index === projects.length - 1,
          // Texte de la recherche instantanée (titre, partenaires, année).
          search: [
            project.title,
            project.year,
            ...project.architects,
            ...project.owners,
            ...project.contractors,
          ]
            .join(' ')
            .toLowerCase(),
        })),
      },
      'projects',
    );
  }

  private settingsView(
    catalog: ProjectCatalog,
    notice: string | null,
    error: string | null,
  ) {
    const group = (kind: ChoiceKind, segment: string, title: string) => {
      const usage = choiceUsage(catalog, kind);
      return {
        id: segment,
        title,
        action: `${ADMIN_ROUTES.projectSettings}/${segment}`,
        count: catalog[kind].length,
        choices: catalog[kind].map((choice) => {
          const used = usage.get(choice.slug) ?? 0;
          return {
            ...choice,
            used,
            usedLabel: plural(used, 'projet'),
            confirm:
              used > 0
                ? `Supprimer « ${choice.label} » ? Elle sera retirée de ${plural(used, 'projet')}.`
                : `Supprimer « ${choice.label} » ?`,
          };
        }),
      };
    };
    return adminView(
      'Réglages des projets',
      true,
      {
        notice,
        error,
        routes: ADMIN_ROUTES,
        intro: catalog.intro,
        introMax: PROJECT_LIMITS.intro,
        labelMax: PROJECT_LIMITS.choiceLabel,
        groups: [
          group('types', 'types', 'Types de projet'),
          group('materials', 'materiaux', 'Matériaux et techniques'),
        ],
      },
      'projects',
    );
  }

  private formView(
    catalog: ProjectCatalog,
    project: Project | null,
    values: ProjectFormValues,
    errors: readonly string[],
  ) {
    const choices = (kind: ChoiceKind) => {
      const selected = new Set(values[kind]);
      return catalog[kind].map((choice) => ({
        ...choice,
        checked: selected.has(choice.slug),
        inputId: `${kind}-${choice.slug}`,
      }));
    };
    const suggestions = (pick: (p: Project) => readonly string[]) =>
      [...new Set(catalog.projects.flatMap(pick))].sort((a, b) =>
        a.localeCompare(b, 'fr', { sensitivity: 'base' }),
      );
    const removed = new Set(values.galleryRemove);
    const galleryRefs = project
      ? [
          ...values.gallery.filter((ref) => project.gallery.includes(ref)),
          ...project.gallery.filter((ref) => !values.gallery.includes(ref)),
        ]
      : [];
    const total = catalog.projects.length + (project ? 0 : 1);
    return adminView(
      project ? project.title : 'Nouveau projet',
      true,
      {
        routes: ADMIN_ROUTES,
        // Chargement de MapLibre (gabarit) pour la carte de localisation.
        map: true,
        isNew: project === null,
        project: project
          ? {
              slug: project.slug,
              title: project.title,
              href: projectPath(project.slug),
              previewHref: projectPreviewPath(project.slug),
              published: project.published,
              thumbnail: imageUrl(project.thumbnail),
              heroImage: project.heroImage ? imageUrl(project.heroImage) : null,
            }
          : null,
        action: project
          ? `${ADMIN_ROUTES.projects}/${project.slug}`
          : `${ADMIN_ROUTES.projects}/nouveau`,
        values,
        errors,
        error: errors.length > 0 ? 'Le formulaire contient des erreurs.' : null,
        limits: PROJECT_LIMITS,
        total,
        maxImageMb: MAX_PROJECT_IMAGE_BYTES / (1024 * 1024),
        maxNewPhotos: MAX_NEW_PHOTOS,
        types: choices('types'),
        materials: choices('materials'),
        suggestions: {
          architects: suggestions((p) => p.architects),
          owners: suggestions((p) => p.owners),
          contractors: suggestions((p) => p.contractors),
        },
        gallery: galleryRefs.map((ref, index) => ({
          ref,
          url: imageUrl(ref),
          removed: removed.has(ref),
          number: index + 1,
        })),
        galleryCount: galleryRefs.length,
      },
      'projects',
    );
  }
}
