import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Inject,
  Logger,
  Post,
  Query,
  Req,
  Res,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { MAILER, Mailer, MailerUnavailableError } from '../mail/mailer';
import { AdminAccountError, AdminAuthService } from './admin-auth.service';
import {
  ADMIN_ROUTES,
  AdminLoginRequiredFilter,
  AdminSessionGuard,
  SameOriginGuard,
  SuperAdminGuard,
} from './admin-http';
import { adminView } from './admin.types';

const NOTICES: Record<string, string> = {
  ajoute: 'Administrateur ajouté : une invitation lui a été envoyée.',
  'ajoute-sans-mail':
    "Administrateur ajouté, mais l'invitation n'a pas pu être envoyée : transmettez-lui l'adresse de la page « Mot de passe ».",
  supprime: 'Administrateur supprimé : ses sessions sont fermées.',
};

function text(body: unknown, field: string): string {
  const value = (body as Record<string, unknown> | null)?.[field];
  return typeof value === 'string' ? value : '';
}

/** Comptes de l'administration : réservé au super admin. */
@Controller('admin/administrateurs')
@UseGuards(SameOriginGuard, AdminSessionGuard, SuperAdminGuard)
@UseFilters(AdminLoginRequiredFilter)
export class AdminAccountsController {
  private readonly logger = new Logger('Admin');

  constructor(
    private readonly auth: AdminAuthService,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {}

  @Get()
  async list(
    @Res() response: Response,
    @Query('ok') ok?: string,
  ): Promise<void> {
    response.render(
      'admin/accounts',
      await this.view(ok ? (NOTICES[ok] ?? null) : null, null, ''),
    );
  }

  @Post()
  async add(
    @Body() body: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const typed = text(body, 'email').trim();
    let email: string;
    try {
      email = await this.auth.addAdmin(typed);
    } catch (error) {
      if (!(error instanceof AdminAccountError)) throw error;
      response
        .status(HttpStatus.BAD_REQUEST)
        .render(
          'admin/accounts',
          await this.view(null, this.sentence(error.message), typed),
        );
      return;
    }
    this.logger.log(`Administrateur ajouté : ${email}`);
    const sent = await this.invite(email, request);
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.accounts}?ok=${sent ? 'ajoute' : 'ajoute-sans-mail'}`,
    );
  }

  @Post('supprimer')
  async remove(
    @Body() body: unknown,
    @Res() response: Response,
  ): Promise<void> {
    const email = text(body, 'email');
    try {
      await this.auth.removeAdmin(email);
    } catch (error) {
      if (!(error instanceof AdminAccountError)) throw error;
      response
        .status(HttpStatus.BAD_REQUEST)
        .render(
          'admin/accounts',
          await this.view(null, this.sentence(error.message), ''),
        );
      return;
    }
    this.logger.log(`Administrateur supprimé : ${email.trim().toLowerCase()}`);
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.accounts}?ok=supprime`,
    );
  }

  /** E-mail d'invitation : le nouvel administrateur définit son mot de passe. */
  private async invite(email: string, request: Request): Promise<boolean> {
    // Adresse du site telle que le super admin l'utilise (requête authentifiée).
    const origin = `${request.protocol}://${request.get('host')}`;
    const link = `${origin}${ADMIN_ROUTES.password}?email=${encodeURIComponent(email)}`;
    try {
      await this.mailer.send({
        to: email,
        subject: "Votre accès à l'administration du site Ouest Structures",
        text: [
          'Bonjour,',
          '',
          `Un compte administrateur vient d'être créé pour vous (${email}) : vous pourrez modifier la page Équipe du site.`,
          '',
          'Pour définir votre mot de passe, ouvrez la page suivante puis cliquez sur « Envoyer le code » :',
          link,
          '',
          'Un code de vérification vous sera envoyé à cette adresse.',
        ].join('\n'),
      });
      return true;
    } catch (error) {
      if (!(error instanceof MailerUnavailableError)) {
        this.logger.error(`Invitation non envoyée : ${String(error)}`);
      }
      return false;
    }
  }

  private sentence(message: string): string {
    return `${message.charAt(0).toUpperCase()}${message.slice(1)}.`;
  }

  private async view(
    notice: string | null,
    error: string | null,
    email: string,
  ) {
    const accounts = await this.auth.listAccounts();
    return adminView(
      'Administrateurs',
      true,
      { notice, error, email, accounts, routes: ADMIN_ROUTES },
      'accounts',
    );
  }
}
