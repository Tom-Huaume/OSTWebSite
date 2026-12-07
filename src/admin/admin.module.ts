import { Module } from '@nestjs/common';
import { SubmissionRateLimiter } from '../contact/submission-rate-limiter';
import { TeamModule } from '../team/team.module';
import {
  AdminAuthController,
  CODE_RATE_LIMITER,
  LOGIN_RATE_LIMITER,
} from './admin-auth.controller';
import { AdminAuthService } from './admin-auth.service';
import { AdminSessionGuard } from './admin-http';
import { AdminTeamController } from './admin-team.controller';

const FIFTEEN_MINUTES = 15 * 60 * 1000;

/** Espace d'administration (/admin/) : connexion et gestion de l'équipe. */
@Module({
  imports: [TeamModule],
  controllers: [AdminAuthController, AdminTeamController],
  providers: [
    AdminAuthService,
    AdminSessionGuard,
    {
      provide: LOGIN_RATE_LIMITER,
      useFactory: () =>
        new SubmissionRateLimiter({
          maxAttempts: 5,
          windowMs: FIFTEEN_MINUTES,
        }),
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
