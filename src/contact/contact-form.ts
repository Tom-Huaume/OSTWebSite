import { EMAIL_MAX_LENGTH, isEmailAddress } from '../shared/email';

/** Champs du formulaire de contact, tels que saisis. */
export interface ContactFormValues {
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly message: string;
  readonly consent: boolean;
}

export type ContactField = 'firstName' | 'lastName' | 'email' | 'message';
export type ContactFormErrors = Partial<Record<ContactField, string>>;

export type ContactFormResult =
  | { readonly valid: true; readonly values: ContactFormValues }
  | {
      readonly valid: false;
      readonly values: ContactFormValues;
      readonly errors: ContactFormErrors;
    };

export const CONTACT_LIMITS = {
  name: 100,
  email: EMAIL_MAX_LENGTH,
  message: 5000,
} as const;

/** Champ piège invisible : un humain le laisse vide, un robot le remplit. */
export const HONEYPOT_FIELD = 'website';

export const EMPTY_CONTACT_FORM: ContactFormValues = {
  firstName: '',
  lastName: '',
  email: '',
  message: '',
  consent: false,
};

// Caractères de contrôle interdits dans les champs d'une ligne (en-têtes).
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

function readText(body: Record<string, unknown>, field: string): string {
  const value = body[field];
  return typeof value === 'string' ? value.trim() : '';
}

function validateName(value: string, label: string): string | undefined {
  if (value.length > CONTACT_LIMITS.name) {
    return `${label} ne doit pas dépasser ${CONTACT_LIMITS.name} caractères.`;
  }
  if (CONTROL_CHARACTERS.test(value)) {
    return `${label} contient des caractères non autorisés.`;
  }
  return undefined;
}

function validateEmail(value: string): string | undefined {
  if (value === '') return 'Ce champ est requis.';
  if (!isEmailAddress(value)) {
    return 'Veuillez saisir une adresse e-mail valide.';
  }
  return undefined;
}

function validateMessage(value: string): string | undefined {
  if (value === '') return 'Ce champ est requis.';
  if (value.length > CONTACT_LIMITS.message) {
    return `Le message ne doit pas dépasser ${CONTACT_LIMITS.message} caractères.`;
  }
  return undefined;
}

function asRecord(body: unknown): Record<string, unknown> {
  return typeof body === 'object' && body !== null
    ? (body as Record<string, unknown>)
    : {};
}

/** Le formulaire a-t-il été rempli par un robot (champ piège non vide) ? */
export function isSpam(body: unknown): boolean {
  return readText(asRecord(body), HONEYPOT_FIELD) !== '';
}

/** Lit et valide le corps d'une soumission (données non fiables). */
export function parseContactForm(body: unknown): ContactFormResult {
  const record = asRecord(body);
  const values: ContactFormValues = {
    firstName: readText(record, 'firstName'),
    lastName: readText(record, 'lastName'),
    email: readText(record, 'email'),
    message: readText(record, 'message'),
    consent: readText(record, 'consent') === '1',
  };

  const candidates: [ContactField, string | undefined][] = [
    ['firstName', validateName(values.firstName, 'Le prénom')],
    ['lastName', validateName(values.lastName, 'Le nom')],
    ['email', validateEmail(values.email)],
    ['message', validateMessage(values.message)],
  ];
  const errors: ContactFormErrors = Object.fromEntries(
    candidates.filter(([, error]) => error !== undefined),
  );

  return Object.keys(errors).length === 0
    ? { valid: true, values }
    : { valid: false, values, errors };
}
