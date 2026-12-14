import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { ContentApiController } from './content-api.controller';
import { ContentApiGuard } from './content-api.guard';

/** API JSON de l'application de bureau (gestion des projets depuis les affaires). */
@Module({
  imports: [ProjectsModule],
  controllers: [ContentApiController],
  providers: [ContentApiGuard],
})
export class ContentApiModule {}
