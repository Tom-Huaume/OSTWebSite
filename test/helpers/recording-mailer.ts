import { Mailer, OutgoingMail } from '../../src/mail/mailer';

/** Mailer de test : garde les messages au lieu de les envoyer. */
export class RecordingMailer implements Mailer {
  readonly sent: OutgoingMail[] = [];
  failure: Error | null = null;

  send(mail: OutgoingMail): Promise<void> {
    if (this.failure) return Promise.reject(this.failure);
    this.sent.push(mail);
    return Promise.resolve();
  }

  /** Code à 8 chiffres du dernier e-mail envoyé. */
  lastCode(): string {
    const match = this.sent.at(-1)?.text.match(/\b\d{8}\b/);
    if (!match) throw new Error('aucun code envoyé');
    return match[0];
  }
}
