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
  Req,
  Res,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { SITE_ROUTES } from '../site/site-routes';
import {
  LIMITS,
  TeamDataError,
  addGroup,
  addMember,
  findMember,
  moveMember,
  newId,
  photo,
  removeGroup,
  removeMember,
  renameGroup,
  reorderGroup,
  adjustRow,
  fitRows,
  setGroupRows,
  splitIntoRows,
  updateMember,
} from '../team/team-data';
import {
  InvalidPhotoError,
  MAX_PHOTO_BYTES,
  TeamPhotos,
} from '../team/team-photos';
import { TeamStore } from '../team/team.store';
import { TEAM_ROWS, TeamData, TeamGroup, TeamMember } from '../team/team.types';
import {
  ADMIN_ROUTES,
  AdminLoginRequiredFilter,
  AdminSessionGuard,
  SameOriginGuard,
  TeamDataErrorFilter,
} from './admin-http';
import { adminView } from './admin.types';
import {
  MemberFormValues,
  readMemberForm,
  validateMemberForm,
} from './member-form';

/** Fichier reçu par multer (stockage en mémoire). */
interface UploadedPhoto {
  readonly buffer: Buffer;
  readonly size: number;
}

/** Messages affichés après une action (motif POST → redirection → GET). */
const NOTICES: Record<string, string> = {
  ajoute: 'Vignette ajoutée.',
  modifie: 'Vignette enregistrée.',
  supprime: 'Vignette supprimée.',
  deplace: 'Ordre enregistré.',
  lignes: 'Disposition enregistrée.',
  section: 'Sections mises à jour.',
};

/** Le formulaire HTML limite déjà la taille ; multer coupe au-delà (413). */
const UPLOAD = FileInterceptor('photo', {
  limits: { fileSize: MAX_PHOTO_BYTES * 2, files: 1, fields: 20 },
});

function text(body: unknown, name: string): string {
  const value = (body as Record<string, unknown> | null)?.[name];
  return typeof value === 'string' ? value.trim() : '';
}

/** Gestion des vignettes de la page Equipe. */
@Controller('admin')
@UseGuards(SameOriginGuard, AdminSessionGuard)
@UseFilters(AdminLoginRequiredFilter, TeamDataErrorFilter)
export class AdminTeamController {
  constructor(
    private readonly store: TeamStore,
    private readonly photos: TeamPhotos,
  ) {}

  @Get()
  home(@Res() response: Response): void {
    response.redirect(HttpStatus.SEE_OTHER, ADMIN_ROUTES.team);
  }

  @Get('equipe')
  async list(
    @Res() response: Response,
    @Query('ok') ok?: string,
  ): Promise<void> {
    response.render(
      'admin/team',
      await this.listView(ok ? (NOTICES[ok] ?? null) : null, null),
    );
  }

  /* ---------- Vignettes ---------- */

  @Get('equipe/nouvelle')
  async newMember(
    @Res() response: Response,
    @Query('section') section?: string,
  ): Promise<void> {
    const data = await this.store.get();
    const groupId = data.groups.some((group) => group.id === section)
      ? (section as string)
      : data.groups[0].id;
    response.render(
      'admin/member',
      this.memberView(
        data,
        null,
        { name: '', roles: '', biography: '', groupId },
        [],
      ),
    );
  }

  @Post('equipe/nouvelle')
  @UseInterceptors(UPLOAD)
  async create(
    @Body() body: unknown,
    @UploadedFile() file: UploadedPhoto | undefined,
    @Res() response: Response,
  ): Promise<void> {
    const values = readMemberForm(body);
    const form = validateMemberForm(values);
    const errors = form.ok ? [] : [...form.errors];
    if (!file || file.size === 0) errors.push('Ajoutez une photo.');
    const data = await this.store.get();
    if (!form.ok || errors.length > 0 || !file) {
      this.renderForm(response, data, null, values, errors);
      return;
    }
    let src: string;
    try {
      src = await this.photos.save(file.buffer);
    } catch (error) {
      this.renderForm(response, data, null, values, [this.message(error)]);
      return;
    }
    const member: TeamMember = {
      id: newId(),
      ...form.fields,
      photo: photo(src),
    };
    try {
      await this.store.update((current) =>
        addMember(current, form.groupId, member),
      );
    } catch (error) {
      await this.photos.remove(src);
      this.renderForm(response, data, null, values, [this.message(error)]);
      return;
    }
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.team}?ok=ajoute#vignette-${member.id}`,
    );
  }

  @Get('equipe/:id')
  async edit(
    @Param('id') id: string,
    @Res() response: Response,
  ): Promise<void> {
    const data = await this.store.get();
    const found = findMember(data, id);
    if (!found) throw new NotFoundException();
    const { member, group } = found;
    response.render(
      'admin/member',
      this.memberView(
        data,
        member,
        {
          name: member.name,
          roles: member.roles.join('\n'),
          biography: member.biography,
          groupId: group.id,
        },
        [],
      ),
    );
  }

  @Post('equipe/:id')
  @UseInterceptors(UPLOAD)
  async update(
    @Param('id') id: string,
    @Body() body: unknown,
    @UploadedFile() file: UploadedPhoto | undefined,
    @Res() response: Response,
  ): Promise<void> {
    const data = await this.store.get();
    const found = findMember(data, id);
    if (!found) throw new NotFoundException();
    const values = readMemberForm(body);
    const form = validateMemberForm(values);
    if (!form.ok) {
      this.renderForm(response, data, found.member, values, form.errors);
      return;
    }
    let newSrc: string | null = null;
    if (file && file.size > 0) {
      try {
        newSrc = await this.photos.save(file.buffer);
      } catch (error) {
        this.renderForm(response, data, found.member, values, [
          this.message(error),
        ]);
        return;
      }
    }
    try {
      await this.store.update((current) =>
        updateMember(current, id, form.fields, form.groupId, newSrc),
      );
    } catch (error) {
      if (newSrc) await this.photos.remove(newSrc);
      this.renderForm(response, data, found.member, values, [
        this.message(error),
      ]);
      return;
    }
    if (newSrc) await this.photos.remove(found.member.photo.src);
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.team}?ok=modifie#vignette-${id}`,
    );
  }

  @Post('equipe/:id/supprimer')
  async remove(
    @Param('id') id: string,
    @Res() response: Response,
  ): Promise<void> {
    const found = findMember(await this.store.get(), id);
    if (!found) throw new NotFoundException();
    // Retour sur l'onglet de la section de la vignette supprimée.
    await this.apply(
      response,
      (data) => removeMember(data, id),
      'supprime',
      `#section-${found.group.id}`,
    );
    await this.photos.remove(found.member.photo.src);
  }

  @Post('equipe/:id/deplacer')
  async move(
    @Param('id') id: string,
    @Body() body: unknown,
    @Res() response: Response,
  ): Promise<void> {
    const step = text(body, 'sens') === 'avant' ? -1 : 1;
    await this.apply(
      response,
      (data) => moveMember(data, id, step),
      'deplace',
      `#vignette-${id}`,
    );
  }

  /** Ordre complet d'une section, envoyé en JSON après un glisser-déposer. */
  @Post('equipe-ordre')
  @HttpCode(HttpStatus.NO_CONTENT)
  async reorder(@Body() body: unknown): Promise<void> {
    const { section, ids } = (body ?? {}) as {
      section?: unknown;
      ids?: unknown;
    };
    if (
      typeof section !== 'string' ||
      !Array.isArray(ids) ||
      !ids.every((id) => typeof id === 'string')
    ) {
      throw new TeamDataError('ordre invalide');
    }
    await this.store.update((data) => reorderGroup(data, section, ids));
  }

  /* ---------- Sections ---------- */

  @Post('sections')
  async createGroup(
    @Body() body: unknown,
    @Res() response: Response,
  ): Promise<void> {
    const title = text(body, 'title');
    await this.apply(
      response,
      (data) => addGroup(data, this.groupTitle(title)),
      'section',
    );
  }

  @Post('sections/:id')
  async updateGroup(
    @Param('id') id: string,
    @Body() body: unknown,
    @Res() response: Response,
  ): Promise<void> {
    const title = text(body, 'title');
    await this.apply(
      response,
      (data) => renameGroup(data, id, this.groupTitle(title)),
      'section',
    );
  }

  /**
   * Disposition d'une section : une valeur par ligne (champs « rows »), plus
   * l'action éventuelle « ajouter » ou « retirer-<n> » (boutons du formulaire).
   */
  @Post('sections/:id/lignes')
  async saveRows(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const raw = (body as Record<string, unknown> | null)?.rows;
    const posted = (Array.isArray(raw) ? raw : [raw]).map(Number);
    // Boutons − / + d'une ligne (sans JavaScript) : « moins-2 », « plus-0 »…
    const step = /^(plus|moins)-(\d+)$/.exec(text(body, 'action'));
    const edit = (data: TeamData) => {
      const group = data.groups.find((item) => item.id === id);
      const count = group ? group.members.length : 0;
      const rows = step
        ? adjustRow(posted, count, Number(step[2]), step[1] === 'plus' ? 1 : -1)
        : fitRows(posted, count);
      return setGroupRows(data, id, rows);
    };
    // Éditeur en JavaScript : enregistrement en arrière-plan, sans recharger.
    if (request.is('application/json')) {
      await this.store.update(edit);
      response.status(HttpStatus.NO_CONTENT).end();
      return;
    }
    await this.apply(response, edit, 'lignes', `#section-${id}`);
  }

  @Post('sections/:id/supprimer')
  async deleteGroup(
    @Param('id') id: string,
    @Res() response: Response,
  ): Promise<void> {
    const group = (await this.store.get()).groups.find(
      (item) => item.id === id,
    );
    // Vignettes supprimées avec la section, puis leurs photos importées.
    await this.apply(response, (data) => removeGroup(data, id), 'section');
    if (response.statusCode < 400 && group) {
      await Promise.all(
        group.members.map((member) => this.photos.remove(member.photo.src)),
      );
    }
  }

  /* ---------- Outils ---------- */

  private groupTitle(title: string): string {
    if (!title)
      throw new TeamDataError('le titre de la section est obligatoire');
    if (title.length > LIMITS.groupTitle) {
      throw new TeamDataError(
        `titre de section : ${LIMITS.groupTitle} caractères maximum`,
      );
    }
    return title;
  }

  /** Applique une modification puis revient à la liste (ou l'affiche avec l'erreur). */
  private async apply(
    response: Response,
    edit: (data: TeamData) => TeamData,
    notice: string,
    anchor = '',
  ): Promise<void> {
    try {
      await this.store.update(edit);
    } catch (error) {
      if (!(error instanceof TeamDataError)) throw error;
      response
        .status(HttpStatus.BAD_REQUEST)
        .render('admin/team', await this.listView(null, this.message(error)));
      return;
    }
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.team}?ok=${notice}${anchor}`,
    );
  }

  private message(error: unknown): string {
    if (error instanceof TeamDataError || error instanceof InvalidPhotoError) {
      const text = error.message;
      return text.charAt(0).toUpperCase() + text.slice(1) + '.';
    }
    throw error;
  }

  private async listView(notice: string | null, error: string | null) {
    const data = await this.store.get();
    return adminView(
      'Équipe',
      true,
      {
        notice,
        error,
        publicUrl: SITE_ROUTES.team,
        routes: ADMIN_ROUTES,
        canDeleteGroups: data.groups.length > 1,
        totalLabel: this.countLabel(
          data.groups.reduce((sum, group) => sum + group.members.length, 0),
        ),
        groups: data.groups.map((group) => {
          // Ligne du site sur laquelle tombe chaque vignette (repère visuel).
          const rowOf = splitIntoRows(group.members, group.rows).flatMap(
            (row, index) => row.items.map(() => index + 1),
          );
          return {
            ...group,
            count: group.members.length,
            layout: this.layoutView(group),
            empty: group.members.length === 0,
            members: group.members.map((member, index) => ({
              ...member,
              row: rowOf[index],
              overlay: member.biography.trim() === '',
              first: index === 0,
              last: index === group.members.length - 1,
            })),
          };
        }),
      },
      'team',
    );
  }

  private countLabel(count: number): string {
    return `${count} vignette${count > 1 ? 's' : ''}`;
  }

  /** Éditeur de disposition : une ligne affichée = un réglage − / +. */
  private layoutView(group: TeamGroup) {
    const lines = splitIntoRows(group.members, group.rows);
    const shown =
      lines.length > 0 ? lines : [{ size: group.rows[0], items: [] }];
    return {
      // Une valeur par ligne affichée : renvoyée telle quelle à l'enregistrement.
      rows: fitRows(group.rows, group.members.length),
      max: TEAM_ROWS.maxSize,
      lines: shown.map((line, index) => ({
        index,
        number: index + 1,
        size: line.size,
        label: `${line.size} vignette${line.size > 1 ? 's' : ''}`,
        canRemove: line.size > TEAM_ROWS.minSize,
        canAdd: line.size < TEAM_ROWS.maxSize,
        members: line.items.map((member) => ({
          name: member.name,
          photo: member.photo.src,
          overlay: member.biography.trim() === '',
        })),
      })),
    };
  }

  private memberView(
    data: TeamData,
    member: TeamMember | null,
    values: MemberFormValues,
    errors: readonly string[],
  ) {
    return adminView(
      member ? `Modifier ${member.name}` : 'Nouvelle vignette',
      true,
      {
        routes: ADMIN_ROUTES,
        member,
        action: member
          ? `${ADMIN_ROUTES.team}/${member.id}`
          : `${ADMIN_ROUTES.team}/nouvelle`,
        values,
        errors,
        error: errors.length > 0 ? 'Le formulaire contient des erreurs.' : null,
        limits: LIMITS,
        maxPhotoMb: MAX_PHOTO_BYTES / (1024 * 1024),
        groups: data.groups.map((group) => ({
          id: group.id,
          title: group.title,
          selected: group.id === values.groupId,
        })),
      },
      'team',
    );
  }

  private renderForm(
    response: Response,
    data: TeamData,
    member: TeamMember | null,
    values: MemberFormValues,
    errors: readonly string[],
  ): void {
    response
      .status(HttpStatus.BAD_REQUEST)
      .render('admin/member', this.memberView(data, member, values, errors));
  }
}
