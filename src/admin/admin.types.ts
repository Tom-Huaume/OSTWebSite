/** Rubrique active du menu latéral. */
export type AdminNav =
  | 'team'
  | 'projects'
  | 'pages'
  | 'home'
  | 'contact'
  | 'theme'
  | 'password'
  | 'accounts'
  | null;

/** Habillage commun des pages d'administration (gabarit views/admin/layout.hbs). */
export interface AdminViewModel {
  /** Gabarit hbs (clé réservée) : jamais le gabarit du site public. */
  readonly layout: 'admin/layout';
  readonly pageTitle: string;
  /** Menu latéral affiché seulement une fois connecté. */
  readonly loggedIn: boolean;
  readonly nav: {
    readonly team: boolean;
    readonly projects: boolean;
    readonly pages: boolean;
    readonly home: boolean;
    readonly contact: boolean;
    readonly theme: boolean;
    readonly password: boolean;
    readonly accounts: boolean;
  };
  readonly notice?: string | null;
  readonly error?: string | null;
}

export function adminView<T extends object>(
  pageTitle: string,
  loggedIn: boolean,
  data: T,
  nav: AdminNav = null,
): AdminViewModel & T {
  return {
    layout: 'admin/layout',
    pageTitle,
    loggedIn,
    nav: {
      team: nav === 'team',
      projects: nav === 'projects',
      pages: nav === 'pages',
      home: nav === 'home',
      contact: nav === 'contact',
      theme: nav === 'theme',
      password: nav === 'password',
      accounts: nav === 'accounts',
    },
    ...data,
  };
}

const DATE_FORMAT = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Europe/Paris',
});

/** Date et heure affichées dans l'administration (heure de Paris). */
export function formatAdminDate(date: Date): string {
  return DATE_FORMAT.format(date);
}
