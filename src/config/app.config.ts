import { isAbsolute, join, resolve } from 'path';
import { isEmailAddress } from '../shared/email';

/**
 * Configuration de l'application, lue une seule fois depuis les variables
 * d'environnement et validée au démarrage (fail fast).
 */
export interface AppConfig {
  /** Port HTTP d'écoute (fourni par Infomaniak via PORT). */
  readonly port: number;
  /** Site historique vers lequel pointent les pages pas encore migrées. */
  readonly legacySiteUrl: URL;
  /** Identifiant du kit Adobe Fonts (police Quasimoda). */
  readonly typekitKitId: string;
  /** Serveur d'envoi du formulaire de contact ; absent = envoi indisponible. */
  readonly smtp: SmtpConfig | null;
  /** Destinataire des messages du formulaire de contact. */
  readonly contactRecipient: string;
  /** Adresse qui reçoit les codes de connexion / changement de mot de passe. */
  readonly adminEmail: string;
  /**
   * Dossier des données modifiées depuis l'administration (équipe, photos,
   * mot de passe) : hors Git et jamais touché par le déploiement.
   */
  readonly storageDir: string;
  /**
   * Jeton de l'API de contenu (/api/v1/…) utilisée par l'application de
   * bureau OST Website Content Manager ; null : API désactivée.
   */
  readonly contentApiToken: string | null;
}

/** Racine du site (dossier contenant dist/ ou src/). */
const ROOT_DIR = join(__dirname, '..', '..');

export interface SmtpConfig {
  readonly host: string;
  readonly port: number;
  /** TLS dès la connexion (port 465) ; sinon STARTTLS. */
  readonly secure: boolean;
  readonly user: string;
  readonly password: string;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

type Environment = Readonly<Record<string, string | undefined>>;

const DEFAULTS = {
  port: 3000,
  legacySiteUrl: 'https://www.ouest-structures.com/',
  typekitKitId: 'rpo1yyp',
  smtpHost: 'mail.infomaniak.com',
  smtpPort: 465,
  contactRecipient: 'contact@ouest-structures.com',
  adminEmail: 'dev@ouest-structures.com',
  storageDir: 'storage',
} as const;

export class InvalidConfigError extends Error {
  constructor(variable: string, reason: string) {
    super(`Configuration invalide : ${variable} ${reason}`);
    this.name = 'InvalidConfigError';
  }
}

function readOptional(env: Environment, name: string): string | null {
  const value = env[name]?.trim();
  return value ? value : null;
}

function parsePort(name: string, raw: string | null, fallback: number): number {
  if (raw === null) return fallback;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new InvalidConfigError(
      name,
      `doit être un entier entre 1 et 65535 (reçu « ${raw} »)`,
    );
  }
  return port;
}

function parseEmail(name: string, raw: string): string {
  if (!isEmailAddress(raw)) {
    throw new InvalidConfigError(
      name,
      `doit être une adresse e-mail (reçu « ${raw} »)`,
    );
  }
  return raw;
}

/** SMTP_USER et SMTP_PASSWORD vont ensemble : l'un sans l'autre est une erreur. */
function parseSmtp(env: Environment): SmtpConfig | null {
  const user = readOptional(env, 'SMTP_USER');
  const password = readOptional(env, 'SMTP_PASSWORD');
  if (user === null && password === null) return null;
  if (user === null || password === null) {
    throw new InvalidConfigError(
      user === null ? 'SMTP_USER' : 'SMTP_PASSWORD',
      'est requis quand SMTP_USER ou SMTP_PASSWORD est défini',
    );
  }
  const port = parsePort(
    'SMTP_PORT',
    readOptional(env, 'SMTP_PORT'),
    DEFAULTS.smtpPort,
  );
  return {
    host: readOptional(env, 'SMTP_HOST') ?? DEFAULTS.smtpHost,
    port,
    secure: port === 465,
    user: parseEmail('SMTP_USER', user),
    password,
  };
}

function parseHttpUrl(name: string, raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new InvalidConfigError(
      name,
      `doit être une URL absolue (reçu « ${raw} »)`,
    );
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new InvalidConfigError(name, 'doit utiliser http ou https');
  }
  return url;
}

function parseIdentifier(name: string, raw: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(raw)) {
    throw new InvalidConfigError(
      name,
      'ne doit contenir que des lettres, chiffres, « - » ou « _ »',
    );
  }
  return raw;
}

/** Jeton secret : assez long pour ne pas être deviné. */
function parseApiToken(name: string, raw: string | null): string | null {
  if (raw === null) return null;
  if (raw.length < 32 || /\s/.test(raw)) {
    throw new InvalidConfigError(
      name,
      'doit contenir au moins 32 caractères, sans espace',
    );
  }
  return raw;
}

/** Chemin absolu ; un chemin relatif part de la racine du site. */
function resolveDir(raw: string): string {
  return isAbsolute(raw) ? raw : resolve(ROOT_DIR, raw);
}

export function loadAppConfig(env: Environment = process.env): AppConfig {
  return Object.freeze({
    port: parsePort('PORT', readOptional(env, 'PORT'), DEFAULTS.port),
    legacySiteUrl: parseHttpUrl(
      'LEGACY_SITE_URL',
      readOptional(env, 'LEGACY_SITE_URL') ?? DEFAULTS.legacySiteUrl,
    ),
    typekitKitId: parseIdentifier(
      'TYPEKIT_KIT_ID',
      readOptional(env, 'TYPEKIT_KIT_ID') ?? DEFAULTS.typekitKitId,
    ),
    smtp: parseSmtp(env),
    contactRecipient: parseEmail(
      'CONTACT_RECIPIENT',
      readOptional(env, 'CONTACT_RECIPIENT') ?? DEFAULTS.contactRecipient,
    ),
    adminEmail: parseEmail(
      'ADMIN_EMAIL',
      readOptional(env, 'ADMIN_EMAIL') ?? DEFAULTS.adminEmail,
    ),
    storageDir: resolveDir(
      readOptional(env, 'STORAGE_DIR') ?? DEFAULTS.storageDir,
    ),
    contentApiToken: parseApiToken(
      'CONTENT_API_TOKEN',
      readOptional(env, 'CONTENT_API_TOKEN'),
    ),
  });
}
