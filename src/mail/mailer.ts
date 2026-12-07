/** Message envoyé par le site (texte brut). */
export interface OutgoingMail {
  readonly to: string;
  readonly replyTo?: string;
  readonly subject: string;
  readonly text: string;
}

/** Port d'envoi d'e-mails : l'implémentation SMTP est remplaçable (tests). */
export interface Mailer {
  send(mail: OutgoingMail): Promise<void>;
}

export const MAILER = Symbol('MAILER');

/** Aucun serveur SMTP n'est configuré. */
export class MailerUnavailableError extends Error {
  constructor() {
    super("L'envoi d'e-mails n'est pas configuré (SMTP_USER / SMTP_PASSWORD).");
    this.name = 'MailerUnavailableError';
  }
}

/** Utilisé quand SMTP n'est pas configuré : refuse explicitement l'envoi. */
export class UnavailableMailer implements Mailer {
  send(): Promise<void> {
    return Promise.reject(new MailerUnavailableError());
  }
}
