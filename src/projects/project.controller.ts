import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Render,
} from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { ProjectPageViewModel } from './projects.view';

/** Fiches projet : /projet/<slug>/ (mêmes adresses que le site d'origine). */
@Controller('projet')
export class ProjectController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get(':slug')
  @Render('project')
  async show(@Param('slug') slug: string): Promise<ProjectPageViewModel> {
    const page = await this.projectsService.getProjectPage(slug);
    if (!page) throw new NotFoundException(`Projet inconnu : ${slug}`);
    return page;
  }
}
