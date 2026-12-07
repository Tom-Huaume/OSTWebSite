import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';

import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { APP_CONFIG, loadAppConfig } from '../../src/config/app.config';
import { MAILER, Mailer } from '../../src/mail/mailer';
import { PROJECT_CATALOG } from '../../src/projects/project-catalog';
import { ProjectCatalog } from '../../src/projects/project.types';
import { fixtureCatalog } from './project-catalog';
import { temporaryStorageDir } from './storage';

interface TestAppOptions {
  readonly env?: Record<string, string>;
  readonly mailer?: Mailer;
  /** Catalogue de projets ; par défaut, la fixture de test. */
  readonly catalog?: ProjectCatalog;
}

/** Application complète, configurée comme en production. */
export async function createTestApp(
  options: TestAppOptions = {},
): Promise<NestExpressApplication> {
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(APP_CONFIG)
    // Stockage vide et propre à chaque application de test.
    .useValue(
      loadAppConfig({ STORAGE_DIR: temporaryStorageDir(), ...options.env }),
    )
    .overrideProvider(PROJECT_CATALOG)
    .useValue(options.catalog ?? fixtureCatalog());
  if (options.mailer) {
    builder = builder.overrideProvider(MAILER).useValue(options.mailer);
  }
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    logger: false,
  });
  await configureApp(app);
  await app.init();
  return app;
}

export function countOccurrences(html: string, fragment: string): number {
  return html.split(fragment).length - 1;
}
