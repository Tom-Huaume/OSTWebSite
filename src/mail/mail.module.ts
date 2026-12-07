import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { MAILER, Mailer, UnavailableMailer } from './mailer';
import { SmtpMailer } from './smtp-mailer';

const SENDER_NAME = 'Site Ouest Structures';

/** Envoi d'e-mails (formulaire de contact, codes de l'administration). */
@Global()
@Module({
  providers: [
    {
      provide: MAILER,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): Mailer =>
        config.smtp === null
          ? new UnavailableMailer()
          : new SmtpMailer(config.smtp, SENDER_NAME),
    },
  ],
  exports: [MAILER],
})
export class MailModule {}
