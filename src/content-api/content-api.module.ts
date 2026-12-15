import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { ContentApiController } from './content-api.controller';
import { ContentApiGuard } from './content-api.guard';
import { HomeSliderApiController } from './home-slider-api.controller';

/** API JSON de l'application de bureau (projets et diaporama de l'accueil). */
@Module({
  imports: [ProjectsModule],
  controllers: [ContentApiController, HomeSliderApiController],
  providers: [ContentApiGuard],
})
export class ContentApiModule {}
