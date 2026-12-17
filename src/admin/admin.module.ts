import { Module } from '@nestjs/common';
import { SubmissionRateLimiter } from '../contact/submission-rate-limiter';
import { ContentApiModule } from '../content-api/content-api.module';
import { ProjectsModule } from '../projects/projects.module';
import { ContactModule } from '../contact/contact.module';
import { HomeModule } from '../home/home.module';
import { SitePagesModule } from '../site-pages/site-pages.module';
import { TeamModule } from '../team/team.module';
import {
  AdminAuthController,
  CODE_GLOBAL_LIMITER,
  CODE_RATE_LIMITER,
  LOGIN_FAILURES_LIMITER,
  LOGIN_RATE_LIMITER,
} from './admin-auth.controller';
import { AccountProfiles } from './account-profiles';
import { AdminAccountsController } from './admin-accounts.controller';
import { AdminAuthService } from './admin-auth.service';
import { AdminSessionGuard, SuperAdminGuard } from './admin-http';
import { AdminPagesController } from './admin-pages.controller';
import { AdminProjectsController } from './admin-projects.controller';
import { AdminSiteController } from './admin-site.controller';
import { AdminTeamController } from './admin-team.controller';

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const ONE_HOUR = 60 * 60 * 1000;

/** Espace d'administration (/admin/) : connexion, équipe, projets et comptes. */
@Module({
  imports: [
    TeamModule,
    ProjectsModule,
    SitePagesModule,
    HomeModule,
    ContactModule,
    ContentApiModule,
  ],
  controllers: [
    AdminAuthController,
    AdminTeamController,
    AdminAccountsController,
    AdminProjectsController,
    AdminPagesController,
    AdminSiteController,
  ],
  providers: [
    AdminAuthService,
    AccountProfiles,
    AdminSessionGuard,
    SuperAdminGuard,
    {
      provide: LOGIN_RATE_LIMITER,
      useFactory: () =>
        new SubmissionRateLimiter({
          maxAttempts: 5,
          windowMs: FIFTEEN_MINUTES,
        }),
    },
    {
      // 20 échecs (toutes IP) par quart d'heure : la connexion se bloque.
      provide: LOGIN_FAILURES_LIMITER,
      useFactory: () =>
        new SubmissionRateLimiter({
          maxAttempts: 20,
          windowMs: FIFTEEN_MINUTES,
        }),
    },
    {
      // 10 codes envoyés par heure au plus : pas d'inondation de la boîte.
      provide: CODE_GLOBAL_LIMITER,
      useFactory: () =>
        new SubmissionRateLimiter({ maxAttempts: 10, windowMs: ONE_HOUR }),
    },
    {
      provide: CODE_RATE_LIMITER,
      useFactory: () =>
        new SubmissionRateLimiter({
          maxAttempts: 3,
          windowMs: FIFTEEN_MINUTES,
        }),
    },
  ],
})
export class AdminModule {}
