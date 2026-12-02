import { Test } from '@nestjs/testing';
import { Type } from '@nestjs/common';
import { APP_CONFIG, loadAppConfig } from '../../src/config/app.config';
import { LayoutService } from '../../src/site/layout.service';
import { LinkResolver } from '../../src/site/link-resolver.service';
import { PROJECT_CATALOG } from '../../src/projects/project-catalog';
import { ProjectsService } from '../../src/projects/projects.service';
import { fixtureCatalog } from './project-catalog';

/** Instancie un service de page avec la configuration et l'habillage réels. */
export async function createPageService<T>(
  service: Type<T>,
  env: Record<string, string> = {},
): Promise<T> {
  const moduleRef = await Test.createTestingModule({
    providers: [
      service,
      LayoutService,
      LinkResolver,
      ProjectsService,
      { provide: PROJECT_CATALOG, useValue: fixtureCatalog() },
      { provide: APP_CONFIG, useValue: loadAppConfig(env) },
    ],
  }).compile();
  return moduleRef.get(service);
}
