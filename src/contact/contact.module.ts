import { Module } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { ContactController } from './contact.controller';
import { CONTACT_RATE_LIMITER, ContactService } from './contact.service';
import { MAILER, Mailer, UnavailableMailer } from './mailer';
import { SmtpMailer } from './smtp-mailer';
import { SubmissionRateLimiter } from './submission-rate-limiter';

const SENDER_NAME = 'Site Ouest Structures';
const RATE_LIMIT = { maxAttempts: 5, windowMs: 15 * 60 * 1000 } as const;

@Module({
  controllers: [ContactController],
  providers: [
    ContactService,
    {
      provide: MAILER,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): Mailer =>
        config.smtp === null
          ? new UnavailableMailer()
          : new SmtpMailer(config.smtp, SENDER_NAME),
    },
    {
      provide: CONTACT_RATE_LIMITER,
      useFactory: () => new SubmissionRateLimiter(RATE_LIMIT),
    },
  ],
})
export class ContactModule {}
