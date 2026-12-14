import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from './config/config.module';
import { ContactModule } from './contact/contact.module';
import { AdminModule } from './admin/admin.module';
import { ContentApiModule } from './content-api/content-api.module';
import { HomeModule } from './home/home.module';
import { MailModule } from './mail/mail.module';
import { ProjectsModule } from './projects/projects.module';
import { SiteModule } from './site/site.module';
import { SitePageStoreModule } from './site-pages/site-page-store.module';
import { SiteSettingsModule } from './site-settings/site-settings.module';
import { SitePagesModule } from './site-pages/site-pages.module';
import { TeamModule } from './team/team.module';

@Module({
  imports: [
    ConfigModule,
    MailModule,
    SitePageStoreModule,
    SiteSettingsModule,
    SiteModule,
    HomeModule,
    ProjectsModule,
    TeamModule,
    ContactModule,
    AdminModule,
    ContentApiModule,
    // En dernier : /<slug>/ ne doit masquer aucune autre route.
    SitePagesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
