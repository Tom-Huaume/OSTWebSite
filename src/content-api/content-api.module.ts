import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { ContentApiKey } from './content-api-key';
import { ContentApiController } from './content-api.controller';
import { ContentApiGuard } from './content-api.guard';
import { HomeSliderApiController } from './home-slider-api.controller';

/**
 * API JSON de l'application de bureau (projets et diaporama de l'accueil).
 * Exporte la clé d'accès : l'administration en génère une nouvelle.
 */
@Module({
  imports: [ProjectsModule],
  controllers: [ContentApiController, HomeSliderApiController],
  providers: [ContentApiGuard, ContentApiKey],
  exports: [ContentApiKey],
})
export class ContentApiModule {}
