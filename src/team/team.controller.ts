import { Controller, Get, Render } from '@nestjs/common';
import { TeamService } from './team.service';
import { TeamPageViewModel } from './team.types';

@Controller('equipe')
export class TeamController {
  constructor(private readonly teamService: TeamService) {}

  @Get()
  @Render('team')
  index(): Promise<TeamPageViewModel> {
    return this.teamService.getPage();
  }
}
