/** Types partagés par toutes les pages du site. */

/** Lien de contenu : `path` est relatif au site (ex. /equipe/). */
export interface Link {
  readonly label: string;
  readonly path: string;
}

export interface Image {
  /** Chemin public, ex. /public/images/projects/climax-angers.jpg */
  readonly src: string;
  readonly width: number;
  readonly height: number;
}

/** Élément dont le chemin est résolu en URL utilisable par la vue. */
export type WithHref<T extends { readonly path: string }> = Omit<T, 'path'> & {
  readonly href: string;
};

export interface Office {
  readonly name: string;
  readonly addressLines: readonly string[];
}

export interface SiteContent {
  readonly name: string;
  readonly linkedinUrl: string;
  readonly navigation: readonly Link[];
  readonly footer: {
    readonly companyName: string;
    readonly offices: readonly Office[];
    readonly links: readonly Link[];
    readonly credit: { readonly label: string; readonly url: string };
  };
  readonly cookieNotice: string;
}

export interface NavigationItem {
  readonly label: string;
  readonly href: string;
  readonly isCurrent: boolean;
}

export interface BreadcrumbItem {
  readonly label: string;
  /** Absent pour la page courante (dernier élément). */
  readonly href: string | null;
}

/** Habillage commun (en-tête, pied de page, bandeau cookies) de chaque page. */
export interface LayoutViewModel {
  readonly title: string;
  readonly typekitKitId: string;
  readonly homeUrl: string;
  readonly linkedinUrl: string;
  readonly navigation: readonly NavigationItem[];
  readonly breadcrumb: readonly BreadcrumbItem[];
  readonly footer: Omit<SiteContent['footer'], 'links'> & {
    readonly links: readonly WithHref<Link>[];
  };
  readonly cookieNotice: string;
  /** Bandeau de référencement en bas de page (accueil uniquement). */
  readonly seoHeading: string | null;
  readonly theme: ThemeViewModel;
}

/** Apparence réglée dans l'administration (menu Apparence). */
export interface ThemeViewModel {
  /** Bloc :root qui redéfinit les variables de tokens.css (vide : rien de réglé). */
  readonly css: string;
  readonly logoSrc: string;
  readonly faviconSrc: string;
  /** L'icône d'origine existe en plusieurs tailles ; une icône importée, non. */
  readonly customFavicon: boolean;
  readonly browserColor: string;
  /** Police Typekit (Quasimoda) chargée seulement si elle est choisie. */
  readonly loadTypekit: boolean;
}
