/** Rubrique active du menu latéral. */
export type AdminNav = 'team' | 'password' | null;

/** Habillage commun des pages d'administration (gabarit views/admin/layout.hbs). */
export interface AdminViewModel {
  /** Gabarit hbs (clé réservée) : jamais le gabarit du site public. */
  readonly layout: 'admin/layout';
  readonly pageTitle: string;
  /** Menu latéral affiché seulement une fois connecté. */
  readonly loggedIn: boolean;
  readonly nav: { readonly team: boolean; readonly password: boolean };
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
    nav: { team: nav === 'team', password: nav === 'password' },
    ...data,
  };
}
