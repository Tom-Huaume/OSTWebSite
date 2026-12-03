import { Module } from '@nestjs/common';
import { PROJECT_CATALOG, loadProjectCatalog } from './project-catalog';
import { ProjectController } from './project.controller';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';

@Module({
  controllers: [ProjectsController, ProjectController],
  providers: [
    ProjectsService,
    // Chargé et validé une seule fois au démarrage (fail fast).
    { provide: PROJECT_CATALOG, useFactory: () => loadProjectCatalog() },
  ],
  exports: [ProjectsService],
})
export class ProjectsModule {}
