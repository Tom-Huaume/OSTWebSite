import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { SitePagesController } from './site-pages.controller';
import { SitePagesService } from './site-pages.service';

@Module({
  imports: [ProjectsModule],
  controllers: [SitePagesController],
  providers: [SitePagesService],
  exports: [SitePagesService],
})
export class SitePagesModule {}
