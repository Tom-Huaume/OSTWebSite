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
import { isEmailAddress } from '../shared/email';
import { AccountProfiles } from './account-profiles';
import {
  AdminAuthService,
  AdminIdentity,
  CODE_TTL_MS,
  PASSWORD_MIN_LENGTH,
  PasswordResetResult,
} from './admin-auth.service';
import {
  ADMIN_ROUTES,
  SameOriginGuard,
  adminReturnPath,
  clearSessionCookie,
  sessionToken,
  setSessionCookie,
} from './admin-http';
import { adminView } from './admin.types';

export const LOGIN_RATE_LIMITER = Symbol('LOGIN_RATE_LIMITER');
export const CODE_RATE_LIMITER = Symbol('CODE_RATE_LIMITER');
/**
 * Limites globales (toutes adresses IP confondues) : une attaque répartie
 * sur de nombreuses IP reste bornée. Clé unique.
 */
export const LOGIN_FAILURES_LIMITER = Symbol('LOGIN_FAILURES_LIMITER');
export const CODE_GLOBAL_LIMITER = Symbol('CODE_GLOBAL_LIMITER');
const EVERYONE = 'tous';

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
    private readonly profiles: AccountProfiles,
    @Inject(LOGIN_RATE_LIMITER)
    private readonly loginLimiter: SubmissionRateLimiter,
    @Inject(CODE_RATE_LIMITER)
    private readonly codeLimiter: SubmissionRateLimiter,
    @Inject(LOGIN_FAILURES_LIMITER)
    private readonly loginFailures: SubmissionRateLimiter,
    @Inject(CODE_GLOBAL_LIMITER)
    private readonly codeGlobalLimiter: SubmissionRateLimiter,
  ) {}

  @Get('connexion')
  async loginPage(
    @Req() request: Request,
    @Res() response: Response,
    @Query('info') info?: string,
    @Query('email') email?: string,
    @Query('suite') wanted?: string,
  ): Promise<void> {
    const returnPath = adminReturnPath(String(wanted ?? ''));
    if (await this.auth.isValidSession(sessionToken(request))) {
      response.redirect(HttpStatus.SEE_OTHER, returnPath ?? ADMIN_ROUTES.team);
      return;
    }
    response.render(
      'admin/login',
      this.loginView(null, { info, email, returnPath }),
    );
  }

  @Post('connexion')
  async login(
    @Body() body: unknown,
    @Ip() clientIp: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const returnPath = adminReturnPath(text(body, 'suite'));
    if (
      this.loginFailures.isLimited(EVERYONE) ||
      !this.loginLimiter.tryConsume(clientIp)
    ) {
      response.status(HttpStatus.TOO_MANY_REQUESTS).render(
        'admin/login',
        this.loginView('Trop de tentatives : réessayez dans 15 minutes.', {
          returnPath,
        }),
      );
      return;
    }
    const token = await this.auth.login(
      text(body, 'email'),
      text(body, 'password'),
    );
    if (!token) {
      this.loginFailures.tryConsume(EVERYONE);
      response.status(HttpStatus.UNAUTHORIZED).render(
        'admin/login',
        this.loginView('Adresse e-mail ou mot de passe incorrect.', {
          email: text(body, 'email'),
          returnPath,
        }),
      );
      return;
    }
    setSessionCookie(request, response, token);
    response.redirect(HttpStatus.SEE_OTHER, returnPath ?? ADMIN_ROUTES.team);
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
    @Query('email') email?: string,
  ): Promise<void> {
    const current = await this.current(request, response);
    response.render(
      'admin/password-request',
      this.requestView(current, current?.email ?? email ?? '', null),
    );
  }

  @Post('mot-de-passe/code')
  async sendCode(
    @Body() body: unknown,
    @Ip() clientIp: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const current = await this.current(request, response);
    // Connecté : le code part toujours à l'adresse du compte connecté.
    const email = (current?.email ?? text(body, 'email')).trim().slice(0, 254);
    const fail = (status: HttpStatus, message: string) =>
      response
        .status(status)
        .render(
          'admin/password-request',
          this.requestView(current, email, message),
        );
    if (!isEmailAddress(email.toLowerCase())) {
      fail(HttpStatus.BAD_REQUEST, 'Saisissez une adresse e-mail valide.');
      return;
    }
    if (
      !this.codeLimiter.tryConsume(clientIp) ||
      !this.codeGlobalLimiter.tryConsume(EVERYONE)
    ) {
      fail(
        HttpStatus.TOO_MANY_REQUESTS,
        'Trop de demandes : réessayez dans 15 minutes.',
      );
      return;
    }
    try {
      await this.auth.sendCode(email);
    } catch (error) {
      const unavailable = error instanceof MailerUnavailableError;
      if (!unavailable) {
        this.logger.error(`Envoi du code impossible : ${String(error)}`);
      }
      fail(
        unavailable ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.BAD_GATEWAY,
        unavailable
          ? "L'envoi d'e-mails n'est pas configuré sur ce serveur (SMTP_USER / SMTP_PASSWORD)."
          : "Le code n'a pas pu être envoyé : réessayez dans quelques minutes.",
      );
      return;
    }
    // Même réponse que l'adresse ait un compte ou non (pas d'énumération).
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.passwordNew}?email=${encodeURIComponent(email)}`,
    );
  }

  @Get('mot-de-passe/nouveau')
  async newPasswordPage(
    @Req() request: Request,
    @Res() response: Response,
    @Query('email') email?: string,
  ): Promise<void> {
    const current = await this.current(request, response);
    response.render(
      'admin/password-new',
      this.newPasswordView(current, current?.email ?? email ?? '', null),
    );
  }

  @Post('mot-de-passe/nouveau')
  async setPassword(
    @Body() body: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const current = await this.current(request, response);
    const email = (current?.email ?? text(body, 'email')).trim().slice(0, 254);
    const fail = (message: string) =>
      response
        .status(HttpStatus.BAD_REQUEST)
        .render(
          'admin/password-new',
          this.newPasswordView(current, email, message),
        );
    const password = text(body, 'password');
    if (password !== text(body, 'confirmation')) {
      fail('Les deux mots de passe sont différents.');
      return;
    }
    const result = await this.auth.resetPassword(
      email,
      text(body, 'code'),
      password,
    );
    if (result !== 'ok') {
      fail(RESET_ERRORS[result]);
      return;
    }
    this.logger.log(
      `Mot de passe de l’administration modifié (${email.toLowerCase()}).`,
    );
    clearSessionCookie(response);
    response.redirect(
      HttpStatus.SEE_OTHER,
      `${ADMIN_ROUTES.login}?info=mot-de-passe&email=${encodeURIComponent(email)}`,
    );
  }

  /* ---------- Vues ---------- */

  private loginView(
    error: string | null,
    {
      info,
      email = '',
      returnPath,
    }: { info?: string; email?: string; returnPath: string | null },
  ) {
    return adminView('Connexion', false, {
      error,
      // Adresse réaffichée après une erreur (jamais le mot de passe).
      email: email.trim().slice(0, 254),
      returnPath,
      notice: info ? (NOTICES[info] ?? null) : null,
      routes: ADMIN_ROUTES,
    });
  }

  private requestView(
    current: AdminIdentity | null,
    email: string,
    error: string | null,
  ) {
    return adminView(
      'Mot de passe',
      current !== null,
      { error, email: email.slice(0, 254), routes: ADMIN_ROUTES },
      'password',
    );
  }

  private newPasswordView(
    current: AdminIdentity | null,
    email: string,
    error: string | null,
  ) {
    return adminView(
      'Nouveau mot de passe',
      current !== null,
      {
        error,
        email: email.slice(0, 254),
        codeMinutes: CODE_TTL_MS / 60000,
        minLength: PASSWORD_MIN_LENGTH,
        routes: ADMIN_ROUTES,
      },
      'password',
    );
  }

  /** Compte connecté (exposé au gabarit pour le menu), ou null. */
  private async current(
    request: Request,
    response: Response,
  ): Promise<AdminIdentity | null> {
    const account = await this.auth.sessionAccount(sessionToken(request));
    if (account) {
      response.locals.currentAdmin = await this.profiles.describe(account);
    }
    return account;
  }
}
