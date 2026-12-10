import { LayoutViewModel } from '../site/site.types';
import { ContactOffice } from '../site-settings/site-settings.types';
import { ContactFormErrors, ContactFormValues } from './contact-form';

export type SubmissionOutcome =
  | { readonly status: 'sent' }
  | {
      readonly status: 'invalid';
      readonly values: ContactFormValues;
      readonly errors: ContactFormErrors;
    }
  | { readonly status: 'rate-limited'; readonly values: ContactFormValues }
  | { readonly status: 'unavailable'; readonly values: ContactFormValues }
  | { readonly status: 'failed'; readonly values: ContactFormValues };

export type FailedOutcome = Exclude<SubmissionOutcome, { status: 'sent' }>;

export interface ContactPageViewModel {
  /** Habillage commun (clé « layout » réservée par hbs). */
  readonly site: LayoutViewModel;
  readonly title: string;
  /** Texte d'introduction (HTML sûr, déjà échappé). */
  readonly introHtml: string;
  /** Agences affichées sous le formulaire (vide : masquées). */
  readonly offices: readonly ContactOffice[];
  /** Message envoyé : la confirmation remplace le formulaire. */
  readonly sent: boolean;
  readonly confirmation: string;
  /** Message d'erreur général affiché au-dessus du formulaire. */
  readonly alert: string | null;
  readonly values: ContactFormValues;
  readonly errors: ContactFormErrors;
  readonly honeypotField: string;
  readonly limits: {
    readonly name: number;
    readonly email: number;
    readonly message: number;
  };
}
