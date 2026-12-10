import { HomeContent } from '../home/home.types';
import { ThemeSettings } from './theme';

/** Sections de l'accueil qui peuvent être masquées. */
export interface HomeSections {
  readonly slider: boolean;
  readonly intro: boolean;
  readonly news: boolean;
  readonly projects: boolean;
  readonly map: boolean;
  readonly keywords: boolean;
}

/** Contenu de l'accueil modifiable dans l'administration. */
export interface HomeSettings extends HomeContent {
  readonly show: HomeSections;
}

/** Agence : pied de page de tout le site et, au choix, page Contact. */
export interface ContactOffice {
  readonly name: string;
  readonly addressLines: readonly string[];
  readonly phone: string;
  readonly email: string;
}

export interface ContactSettings {
  readonly title: string;
  /** Texte au-dessus du formulaire (syntaxe de rich-text.ts). */
  readonly intro: string;
  /** Message affiché après l'envoi. */
  readonly confirmation: string;
  /** Destinataire des messages ; vide : CONTACT_RECIPIENT du serveur. */
  readonly recipient: string;
  readonly showOffices: boolean;
  readonly offices: readonly ContactOffice[];
}

export type SettingsPage = 'home' | 'contact' | 'theme';

/** <STORAGE_DIR>/site-settings.json */
export interface SiteSettings {
  readonly home: HomeSettings;
  readonly contact: ContactSettings;
  /** Apparence de tout le site (variables de tokens.css, logo, icône). */
  readonly theme: ThemeSettings;
  /** Date ISO du dernier enregistrement de chaque page (modifications concurrentes). */
  readonly versions: Readonly<Record<SettingsPage, string>>;
}
