import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from './config/config.module';
import { ContactModule } from './contact/contact.module';
import { HomeModule } from './home/home.module';
import { PagesModule } from './pages/pages.module';
import { ProjectsModule } from './projects/projects.module';
import { SiteModule } from './site/site.module';
import { TeamModule } from './team/team.module';

@Module({
  imports: [
    ConfigModule,
    SiteModule,
    HomeModule,
    ProjectsModule,
    TeamModule,
    PagesModule,
    ContactModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
