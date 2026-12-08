import { Controller, Get, Header, Query, Render } from '@nestjs/common';
import { QueryParams } from './project-filters';
import { ProjectsService } from './projects.service';
import { ProjectMarker, ProjectsPageViewModel } from './projects.view';

@Controller('projets')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get()
  @Render('projects')
  index(@Query() query: QueryParams): Promise<ProjectsPageViewModel> {
    return this.projectsService.getPage(query);
  }

  /** Positions des projets filtrés, pour la carte (mêmes paramètres que la page). */
  @Get('carte.json')
  @Header('Cache-Control', 'public, max-age=300')
  markers(@Query() query: QueryParams): Promise<ProjectMarker[]> {
    return this.projectsService.getMarkers(query);
  }
}
