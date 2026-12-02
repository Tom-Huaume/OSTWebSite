import {
  createTransport,
  type Mail,
  type SMTPSentMessageInfo,
  type SMTPTransportOptions,
} from 'nodemailer';
import { SmtpConfig } from '../config/app.config';
import { Mailer, OutgoingMail } from './mailer';

const TIMEOUT_MS = 15_000;

/** Envoi par SMTP authentifié (boîte mail Infomaniak). */
export class SmtpMailer implements Mailer {
  private readonly transport: Mail<SMTPSentMessageInfo, SMTPTransportOptions>;
  private readonly from: string;

  constructor(config: SmtpConfig, senderName: string) {
    this.transport = createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.password },
      connectionTimeout: TIMEOUT_MS,
      greetingTimeout: TIMEOUT_MS,
      socketTimeout: TIMEOUT_MS,
    });
    // L'expéditeur doit être la boîte authentifiée, sinon le serveur refuse.
    this.from = `"${senderName}" <${config.user}>`;
  }

  async send(mail: OutgoingMail): Promise<void> {
    await this.transport.sendMail({
      from: this.from,
      to: mail.to,
      replyTo: mail.replyTo,
      subject: mail.subject,
      text: mail.text,
    });
  }
}
