import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Inject,
  Ip,
  Logger,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { SubmissionRateLimiter } from '../contact/submission-rate-limiter';
import { MailerUnavailableError } from '../mail/mailer';
import {
  AdminAuthService,
  CODE_TTL_MS,
  PASSWORD_MIN_LENGTH,
  PasswordResetResult,
} from './admin-auth.service';
import {
  ADMIN_ROUTES,
  SameOriginGuard,
  clearSessionCookie,
  sessionToken,
  setSessionCookie,
} from './admin-http';
import { adminView } from './admin.types';

export const LOGIN_RATE_LIMITER = Symbol('LOGIN_RATE_LIMITER');
export const CODE_RATE_LIMITER = Symbol('CODE_RATE_LIMITER');

const NOTICES: Record<string, string> = {
  deconnecte: 'Vous êtes déconnecté.',
  'mot-de-passe': 'Mot de passe enregistré : connectez-vous.',
};

const RESET_ERRORS: Record<Exclude<PasswordResetResult, 'ok'>, string> = {
  'weak-password': `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères.`,
  'no-code': 'Aucun code en cours : demandez-en un nouveau.',
  'invalid-code': 'Code incorrect.',
  'expired-code': 'Ce code a expiré : demandez-en un nouveau.',
  'too-many-attempts': 'Trop d’essais : demandez un nouveau code.',
};

function text(body: unknown, field: string): string {
  const value = (body as Record<string, unknown> | null)?.[field];
  return typeof value === 'string' ? value : '';
}

/** Connexion, déconnexion et (re)définition du mot de passe par code e-mail. */
@Controller('admin')
@UseGuards(SameOriginGuard)
export class AdminAuthController {
  private readonly logger = new Logger('Admin');

  constructor(
    private readonly auth: AdminAuthService,
    @Inject(LOGIN_RATE_LIMITER)
    private readonly loginLimiter: SubmissionRateLimiter,
    @Inject(CODE_RATE_LIMITER)
    private readonly codeLimiter: SubmissionRateLimiter,
  ) {}

  @Get('connexion')
  async loginPage(
    @Req() request: Request,
    @Res() response: Response,
    @Query('info') info?: string,
  ): Promise<void> {
    if (await this.auth.isValidSession(sessionToken(request))) {
      response.redirect(HttpStatus.SEE_OTHER, ADMIN_ROUTES.team);
      return;
    }
    response.render('admin/login', await this.loginView(null, info));
  }

  @Post('connexion')
  async login(
    @Body() body: unknown,
    @Ip() clientIp: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    if (!this.loginLimiter.tryConsume(clientIp)) {
      response
        .status(HttpStatus.TOO_MANY_REQUESTS)
        .render(
          'admin/login',
          await this.loginView(
            'Trop de tentatives : réessayez dans 15 minutes.',
          ),
        );
      return;
    }
    const token = await this.auth.login(text(body, 'password'));
    if (!token) {
      response
        .status(HttpStatus.UNAUTHORIZED)
        .render('admin/login', await this.loginView('Mot de passe incorrect.'));
      return;
    }
    setSessionCookie(request, response, token);
    response.redirect(HttpStatus.SEE_OTHER, ADMIN_ROUTES.team);
  }

  @Post('deconnexion')
  logout(@Res() response: Response): void {
    clearSessionCookie(response);
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.login}?info=deconnecte`,
    );
  }

  @Get('mot-de-passe')
  async passwordPage(
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    response.render(
      'admin/password-request',
      await this.requestView(request, null),
    );
  }

  @Post('mot-de-passe/code')
  async sendCode(
    @Ip() clientIp: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    if (!this.codeLimiter.tryConsume(clientIp)) {
      response
        .status(HttpStatus.TOO_MANY_REQUESTS)
        .render(
          'admin/password-request',
          await this.requestView(
            request,
            'Trop de demandes : réessayez dans 15 minutes.',
          ),
        );
      return;
    }
    try {
      await this.auth.sendCode();
    } catch (error) {
      const unavailable = error instanceof MailerUnavailableError;
      if (!unavailable)
        this.logger.error(`Envoi du code impossible : ${String(error)}`);
      response
        .status(
          unavailable ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.BAD_GATEWAY,
        )
        .render(
          'admin/password-request',
          await this.requestView(
            request,
            unavailable
              ? "L'envoi d'e-mails n'est pas configuré sur ce serveur (SMTP_USER / SMTP_PASSWORD)."
              : "Le code n'a pas pu être envoyé : réessayez dans quelques minutes.",
          ),
        );
      return;
    }
    response.redirect(HttpStatus.SEE_OTHER, ADMIN_ROUTES.passwordNew);
  }

  @Get('mot-de-passe/nouveau')
  async newPasswordPage(
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    response.render(
      'admin/password-new',
      await this.newPasswordView(request, null),
    );
  }

  @Post('mot-de-passe/nouveau')
  async setPassword(
    @Body() body: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const password = text(body, 'password');
    if (password !== text(body, 'confirmation')) {
      response
        .status(HttpStatus.BAD_REQUEST)
        .render(
          'admin/password-new',
          await this.newPasswordView(
            request,
            'Les deux mots de passe sont différents.',
          ),
        );
      return;
    }
    const result = await this.auth.resetPassword(text(body, 'code'), password);
    if (result !== 'ok') {
      response
        .status(HttpStatus.BAD_REQUEST)
        .render(
          'admin/password-new',
          await this.newPasswordView(request, RESET_ERRORS[result]),
        );
      return;
    }
    this.logger.log('Mot de passe de l’administration modifié.');
    clearSessionCookie(response);
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.login}?info=mot-de-passe`,
    );
  }

  /* ---------- Vues ---------- */

  private async loginView(error: string | null, info?: string) {
    return adminView('Connexion', false, {
      error,
      notice: info ? (NOTICES[info] ?? null) : null,
      hasPassword: await this.auth.hasPassword(),
      routes: ADMIN_ROUTES,
    });
  }

  private async requestView(request: Request, error: string | null) {
    return adminView(
      'Mot de passe',
      await this.isLoggedIn(request),
      {
        error,
        email: this.auth.adminEmail,
        hasPassword: await this.auth.hasPassword(),
        routes: ADMIN_ROUTES,
      },
      'password',
    );
  }

  private async newPasswordView(request: Request, error: string | null) {
    return adminView(
      'Nouveau mot de passe',
      await this.isLoggedIn(request),
      {
        error,
        email: this.auth.adminEmail,
        codeMinutes: CODE_TTL_MS / 60000,
        minLength: PASSWORD_MIN_LENGTH,
        routes: ADMIN_ROUTES,
      },
      'password',
    );
  }

  private isLoggedIn(request: Request): Promise<boolean> {
    return this.auth.isValidSession(sessionToken(request));
  }
}
