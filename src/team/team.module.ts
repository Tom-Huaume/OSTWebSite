import { Module } from '@nestjs/common';
import { TeamController } from './team.controller';
import { TeamPhotos } from './team-photos';
import { TeamService } from './team.service';
import { TeamStore } from './team.store';

@Module({
  controllers: [TeamController],
  providers: [TeamService, TeamStore, TeamPhotos],
  exports: [TeamStore, TeamPhotos],
})
export class TeamModule {}
