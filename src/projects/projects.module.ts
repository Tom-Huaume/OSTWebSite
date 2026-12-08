import { Module } from '@nestjs/common';
import { PROJECT_CATALOG, loadProjectCatalog } from './project-catalog';
import { ProjectController } from './project.controller';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { ProjectStore } from './project.store';
import { ProjectUploads } from './project-uploads';

@Module({
  controllers: [ProjectsController, ProjectController],
  providers: [
    ProjectsService,
    ProjectStore,
    ProjectUploads,
    // Contenu de départ, chargé et validé au démarrage (fail fast).
    { provide: PROJECT_CATALOG, useFactory: () => loadProjectCatalog() },
  ],
  exports: [ProjectsService, ProjectStore, ProjectUploads],
})
export class ProjectsModule {}
