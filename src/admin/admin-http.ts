import {
  ArgumentsHost,
  CanActivate,
  Catch,
  ExceptionFilter,
  ExecutionContext,
  ForbiddenException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { TeamDataError } from '../team/team-data';
import { AccountProfile, AccountProfiles } from './account-profiles';
import {
  AdminAuthService,
  AdminIdentity,
  SESSION_TTL_MS,
} from './admin-auth.service';

/** Compte connecté, avec le nom et le portrait affichés dans le menu. */
export type ConnectedAdmin = AdminIdentity & AccountProfile;

export const ADMIN_ROUTES = {
  home: '/admin/',
  login: '/admin/connexion',
  logout: '/admin/deconnexion',
  password: '/admin/mot-de-passe',
  passwordCode: '/admin/mot-de-passe/code',
  passwordNew: '/admin/mot-de-passe/nouveau',
  passwordProvisional: '/admin/mot-de-passe/provisoire',
  team: '/admin/equipe',
  accounts: '/admin/administrateurs',
  projects: '/admin/projets',
  pages: '/admin/pages',
  site: '/admin/site',
  projectSettings: '/admin/projets/reglages',
} as const;

/** Page d'administration demandée avant la connexion (paramètre d'adresse et champ). */
const RETURN_PARAM = 'suite';

/**
 * Page à ouvrir après la connexion. Seule une page de l'administration est
 * acceptée : le paramètre ne doit pas pouvoir mener vers un autre site.
 */
export function adminReturnPath(value: string): string | null {
  const base = 'http://interne';
  if (!URL.canParse(value, base)) return null;
  const { origin, pathname, search } = new URL(value, base);
  const isAdminPage =
    origin === base &&
    pathname.startsWith(ADMIN_ROUTES.home) &&
    pathname !== ADMIN_ROUTES.home &&
    pathname !== ADMIN_ROUTES.login;
  return isAdminPage ? pathname + search : null;
}

const SESSION_COOKIE = 'ost_admin';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Valeur d'un cookie de la requête (pas besoin de cookie-parser pour un seul). */
export function readCookie(request: Request, name: string): string | undefined {
  for (const part of (request.headers.cookie ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return decodeURIComponent(value.join('='));
  }
  return undefined;
}

export function sessionToken(request: Request): string | undefined {
  return readCookie(request, SESSION_COOKIE);
}

/** Cookie de session : inaccessible au JavaScript, jamais envoyé par un autre site. */
export function setSessionCookie(
  request: Request,
  response: Response,
  token: string,
): void {
  response.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: request.secure,
    path: '/admin',
    maxAge: SESSION_TTL_MS,
  });
}

export function clearSessionCookie(response: Response): void {
  response.clearCookie(SESSION_COOKIE, { path: '/admin' });
}

/**
 * Protection CSRF : une requête qui modifie quelque chose doit venir d'une
 * page de ce site (en-tête Origin, ou Referer à défaut).
 */
@Injectable()
export class SameOriginGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) return true;
    const source = request.get('origin') ?? request.get('referer');
    const host = request.get('x-forwarded-host') ?? request.get('host');
    let sourceHost: string | null = null;
    try {
      sourceHost = source ? new URL(source).host : null;
    } catch {
      sourceHost = null;
    }
    if (!host || sourceHost !== host) {
      throw new ForbiddenException('Requête refusée (origine inconnue).');
    }
    return true;
  }
}

/**
 * Étape d'identification à passer avant la page demandée (connexion, ou
 * remplacement du mot de passe provisoire) : levée par AdminSessionGuard.
 */
export class AdminLoginRequired extends Error {
  constructor(
    readonly page: string = ADMIN_ROUTES.login,
    message = 'Session expirée.',
  ) {
    super(message);
  }
}

@Injectable()
export class AdminSessionGuard implements CanActivate {
  constructor(
    private readonly auth: AdminAuthService,
    private readonly profiles: AccountProfiles,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const account = await this.auth.sessionAccount(
      sessionToken(http.getRequest<Request>()),
    );
    if (!account) throw new AdminLoginRequired();
    if (account.mustChangePassword) {
      throw new AdminLoginRequired(
        ADMIN_ROUTES.passwordProvisional,
        'Mot de passe provisoire à remplacer.',
      );
    }
    // Compte connecté : lu par les contrôleurs et par le gabarit (menu).
    http.getResponse<Response>().locals.currentAdmin =
      await this.profiles.describe(account);
    return true;
  }
}

/** Compte connecté, posé par AdminSessionGuard. */
export function currentAdmin(response: Response): ConnectedAdmin {
  return response.locals.currentAdmin as ConnectedAdmin;
}

/** Pages réservées au super admin (à placer après AdminSessionGuard). */
@Injectable()
export class SuperAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const account = currentAdmin(
      context.switchToHttp().getResponse<Response>(),
    );
    if (!account?.isSuper) {
      throw new ForbiddenException('Réservé au super admin.');
    }
    return true;
  }
}

/** Modification refusée (ex. ordre périmé envoyé par le glisser-déposer). */
@Catch(TeamDataError)
export class TeamDataErrorFilter implements ExceptionFilter {
  catch(error: TeamDataError, host: ArgumentsHost): void {
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(HttpStatus.BAD_REQUEST)
      .json({ message: error.message });
  }
}

/** Sans accès : page de l'étape à passer (ou 401 pour les appels en JavaScript). */
@Catch(AdminLoginRequired)
export class AdminLoginRequiredFilter implements ExceptionFilter {
  catch(error: AdminLoginRequired, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    if (request.is('application/json')) {
      response.status(HttpStatus.UNAUTHORIZED).json({ message: error.message });
      return;
    }
    const wanted =
      request.method === 'GET' ? adminReturnPath(request.originalUrl) : null;
    response.redirect(
      HttpStatus.SEE_OTHER,
      wanted
        ? `${error.page}?${RETURN_PARAM}=${encodeURIComponent(wanted)}`
        : error.page,
    );
  }
}
