import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';

import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { APP_CONFIG, loadAppConfig } from '../../src/config/app.config';
import { MAILER, Mailer } from '../../src/contact/mailer';

interface TestAppOptions {
  readonly env?: Record<string, string>;
  readonly mailer?: Mailer;
}

/** Application complète, configurée comme en production. */
export async function createTestApp(
  options: TestAppOptions = {},
): Promise<NestExpressApplication> {
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(APP_CONFIG)
    .useValue(loadAppConfig(options.env ?? {}));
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
