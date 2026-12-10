import { Module } from '@nestjs/common';
import { ContactController } from './contact.controller';
import { CONTACT_RATE_LIMITER, ContactService } from './contact.service';
import { SubmissionRateLimiter } from './submission-rate-limiter';

const RATE_LIMIT = { maxAttempts: 5, windowMs: 15 * 60 * 1000 } as const;

@Module({
  controllers: [ContactController],
  providers: [
    ContactService,
    {
      provide: CONTACT_RATE_LIMITER,
      useFactory: () => new SubmissionRateLimiter(RATE_LIMIT),
    },
  ],
  exports: [ContactService],
})
export class ContactModule {}
