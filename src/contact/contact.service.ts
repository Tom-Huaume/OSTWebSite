import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { LayoutService } from '../site/layout.service';
import { SITE_ROUTES } from '../site/site-routes';
import {
  CONTACT_LIMITS,
  ContactFormValues,
  EMPTY_CONTACT_FORM,
  HONEYPOT_FIELD,
  isSpam,
  parseContactForm,
} from './contact-form';
import {
  ContactPageViewModel,
  FailedOutcome,
  SubmissionOutcome,
} from './contact.types';
import { MAILER, Mailer, MailerUnavailableError } from '../mail/mailer';
import { SubmissionRateLimiter } from './submission-rate-limiter';
import { renderRichText } from '../site-pages/rich-text';
import { DEFAULT_CONTACT } from '../site-settings/site-settings-data';
import { SiteSettingsStore } from '../site-settings/site-settings.store';
import { ContactSettings } from '../site-settings/site-settings.types';

export const CONTACT_RATE_LIMITER = Symbol('CONTACT_RATE_LIMITER');

@Injectable()
export class ContactService {
  private readonly logger = new Logger(ContactService.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(CONTACT_RATE_LIMITER)
    private readonly rateLimiter: SubmissionRateLimiter,
    private readonly layout: LayoutService,
    @Optional() private readonly settings?: SiteSettingsStore,
  ) {}

  /** Réglages enregistrés dans l'administration (titre, textes, agences…). */
  private contact(): ContactSettings {
    return this.settings?.snapshot().contact ?? DEFAULT_CONTACT;
  }

  /** Destinataire : celui des réglages, sinon CONTACT_RECIPIENT. */
  private recipient(): string {
    return this.contact().recipient || this.config.contactRecipient;
  }

  /** Traite une soumission du formulaire (corps de requête non fiable). */
  async submit(body: unknown, clientId: string): Promise<SubmissionOutcome> {
    if (isSpam(body)) {
      // On répond comme pour un envoi réussi pour ne pas renseigner le robot.
      this.logger.warn('Soumission ignorée : champ piège rempli.');
      return { status: 'sent' };
    }

    const form = parseContactForm(body);
    if (!form.valid) {
      return { status: 'invalid', values: form.values, errors: form.errors };
    }
    if (!this.rateLimiter.tryConsume(clientId)) {
      this.logger.warn('Soumission refusée : limite d’envois atteinte.');
      return { status: 'rate-limited', values: form.values };
    }

    try {
      await this.mailer.send({
        to: this.recipient(),
        replyTo: form.values.email,
        subject: `Contact site web – ${displayName(form.values)}`,
        text: composeMessage(form.values),
      });
      return { status: 'sent' };
    } catch (error) {
      if (error instanceof MailerUnavailableError) {
        this.logger.error(error.message);
        return { status: 'unavailable', values: form.values };
      }
      // Pas de contenu du message dans les journaux (données personnelles).
      this.logger.error(
        `Échec de l'envoi du message de contact : ${errorMessage(error)}`,
      );
      return { status: 'failed', values: form.values };
    }
  }

  /**
   * Page affichée : formulaire vierge, confirmation ou formulaire en erreur.
   * `settings` : réglages non enregistrés (aperçu de l'administration).
   */
  getPage(
    state: {
      readonly sent: boolean;
      readonly outcome?: FailedOutcome;
    },
    settings: ContactSettings = this.contact(),
  ): ContactPageViewModel {
    const outcome = state.sent ? undefined : state.outcome;
    return {
      site: this.layout.forPage(SITE_ROUTES.contact, settings.title),
      title: settings.title,
      introHtml: settings.intro ? renderRichText(settings.intro) : '',
      offices: settings.showOffices ? settings.offices : [],
      sent: state.sent,
      confirmation: settings.confirmation,
      alert: outcome ? this.alertFor(outcome) : null,
      values: outcome?.values ?? EMPTY_CONTACT_FORM,
      errors: outcome?.status === 'invalid' ? outcome.errors : {},
      honeypotField: HONEYPOT_FIELD,
      limits: CONTACT_LIMITS,
    };
  }

  private alertFor(outcome: FailedOutcome): string {
    switch (outcome.status) {
      case 'invalid':
        return 'Votre message n’a pas été envoyé : veuillez corriger les champs indiqués.';
      case 'rate-limited':
        return 'Vous avez envoyé plusieurs messages récemment. Merci de réessayer dans quelques minutes.';
      case 'unavailable':
      case 'failed':
        return `Votre message n’a pas pu être envoyé. Écrivez-nous directement à ${this.recipient()}.`;
    }
  }
}

function displayName(values: ContactFormValues): string {
  const name = `${values.firstName} ${values.lastName}`.trim();
  return name === '' ? values.email : name;
}

function composeMessage(values: ContactFormValues): string {
  return [
    'Nouveau message reçu depuis le formulaire de contact du site.',
    '',
    `Nom : ${displayName(values)}`,
    `Adresse mail : ${values.email}`,
    `Politique de confidentialité acceptée : ${values.consent ? 'oui' : 'non'}`,
    '',
    'Message :',
    values.message,
  ].join('\n');
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
