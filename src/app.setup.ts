import { NestExpressApplication } from '@nestjs/platform-express';
import * as hbs from 'hbs';
import { join } from 'path';

const ROOT_DIR = join(__dirname, '..');
const VIEWS_DIR = join(ROOT_DIR, 'views');
const PARTIALS_DIR = join(VIEWS_DIR, 'partials');
const PUBLIC_DIR = join(ROOT_DIR, 'public');

/** Durée de cache navigateur des fichiers statiques. */
const STATIC_MAX_AGE = '7d';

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
 * fichiers statiques, moteur de vues et partials.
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
  app.setBaseViewsDir(VIEWS_DIR);
  app.setViewEngine('hbs');
  await loadPartials();
}
