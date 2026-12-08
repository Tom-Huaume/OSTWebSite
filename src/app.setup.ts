import { NestExpressApplication } from '@nestjs/platform-express';
import * as hbs from 'hbs';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { APP_CONFIG, AppConfig } from './config/app.config';
import { MEDIA_URL_PREFIX, legacyMediaFallback } from './shared/media';
import { UPLOADS_URL_PREFIX } from './storage/image-folder';

const ROOT_DIR = join(__dirname, '..');
const VIEWS_DIR = join(ROOT_DIR, 'views');
const PARTIALS_DIR = join(VIEWS_DIR, 'partials');
const PUBLIC_DIR = join(ROOT_DIR, 'public');
/** Médias des fiches projet, hors Git (voir src/shared/media.ts). */
const MEDIA_DIR = join(ROOT_DIR, 'medias');

/** Durée de cache navigateur des fichiers statiques. */
const STATIC_MAX_AGE = '7d';
/** Les médias ne changent jamais à chemin constant. */
const MEDIA_MAX_AGE = '30d';

/**
 * Version des scripts et feuilles de style, ajoutée à leurs adresses
 * (?v=…) : un navigateur ne garde jamais l'ancienne version en cache après
 * un déploiement ou un redémarrage. En production : le commit déployé.
 */
function assetVersion(): string {
  const marker = join(ROOT_DIR, '.deploy-version');
  const deployed = existsSync(marker)
    ? readFileSync(marker, 'utf8').trim().slice(0, 12)
    : '';
  return /^[\w-]+$/.test(deployed) ? deployed : Date.now().toString(36);
}

function loadPartials(): Promise<void> {
  return new Promise((resolve, reject) => {
    // Appel en méthode : hbs s'appuie sur `this` en interne.
    hbs.registerPartials(PARTIALS_DIR, (error) =>
      error ? reject(error) : resolve(),
    );
  });
}

/**
 * Configuration HTTP partagée par le démarrage et les tests e2e :
 * fichiers statiques, médias, moteur de vues et partials.
 */
export async function configureApp(app: NestExpressApplication): Promise<void> {
  app.disable('x-powered-by');
  // Infomaniak place un proxy devant l'application : l'IP du visiteur est
  // celle ajoutée par ce proxy (utilisée par la limite d'envois du contact).
  app.set('trust proxy', 1);
  app.useStaticAssets(PUBLIC_DIR, {
    prefix: '/public/',
    maxAge: STATIC_MAX_AGE,
  });
  app.useStaticAssets(MEDIA_DIR, {
    prefix: MEDIA_URL_PREFIX,
    maxAge: MEDIA_MAX_AGE,
  });
  const config = app.get<AppConfig>(APP_CONFIG);
  app.use(MEDIA_URL_PREFIX, legacyMediaFallback(config.legacySiteUrl));
  // Photos importées depuis l'administration (noms aléatoires : jamais modifiées).
  app.useStaticAssets(join(config.storageDir, 'uploads'), {
    prefix: UPLOADS_URL_PREFIX,
    maxAge: MEDIA_MAX_AGE,
  });
  app.setBaseViewsDir(VIEWS_DIR);
  app.setLocal('assetVersion', assetVersion());
  app.setViewEngine('hbs');
  await loadPartials();
}
