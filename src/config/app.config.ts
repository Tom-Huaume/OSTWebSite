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
  /** Clé navigateur Google Maps ; sans clé, la carte affiche un message. */
  readonly googleMapsApiKey: string | null;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

type Environment = Readonly<Record<string, string | undefined>>;

const DEFAULTS = {
  port: 3000,
  legacySiteUrl: 'https://www.ouest-structures.com/',
  typekitKitId: 'rpo1yyp',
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

function parsePort(raw: string | null): number {
  if (raw === null) return DEFAULTS.port;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new InvalidConfigError(
      'PORT',
      `doit être un entier entre 1 et 65535 (reçu « ${raw} »)`,
    );
  }
  return port;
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

export function loadAppConfig(env: Environment = process.env): AppConfig {
  const googleMapsApiKey = readOptional(env, 'GOOGLE_MAPS_API_KEY');
  return Object.freeze({
    port: parsePort(readOptional(env, 'PORT')),
    legacySiteUrl: parseHttpUrl(
      'LEGACY_SITE_URL',
      readOptional(env, 'LEGACY_SITE_URL') ?? DEFAULTS.legacySiteUrl,
    ),
    typekitKitId: parseIdentifier(
      'TYPEKIT_KIT_ID',
      readOptional(env, 'TYPEKIT_KIT_ID') ?? DEFAULTS.typekitKitId,
    ),
    googleMapsApiKey:
      googleMapsApiKey === null
        ? null
        : parseIdentifier('GOOGLE_MAPS_API_KEY', googleMapsApiKey),
  });
}
