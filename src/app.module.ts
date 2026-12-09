import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from './config/config.module';
import { ContactModule } from './contact/contact.module';
import { AdminModule } from './admin/admin.module';
import { HomeModule } from './home/home.module';
import { MailModule } from './mail/mail.module';
import { PagesModule } from './pages/pages.module';
import { ProjectsModule } from './projects/projects.module';
import { SiteModule } from './site/site.module';
import { SitePageStoreModule } from './site-pages/site-page-store.module';
import { SitePagesModule } from './site-pages/site-pages.module';
import { TeamModule } from './team/team.module';

@Module({
  imports: [
    ConfigModule,
    MailModule,
    SitePageStoreModule,
    SiteModule,
    HomeModule,
    ProjectsModule,
    TeamModule,
    PagesModule,
    ContactModule,
    AdminModule,
    // En dernier : /<slug>/ ne doit masquer aucune autre route.
    SitePagesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
