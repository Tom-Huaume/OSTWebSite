import { Slide } from '../home/home.types';
import { contentVersion } from '../storage/content-version';
import { parseHomeSettings } from './site-settings-data';
import { HomeSettings } from './site-settings.types';

/** Diaporama de l'accueil, seul : ce que gère l'application de bureau. */
export interface HomeSlider {
  readonly visible: boolean;
  readonly slides: readonly Slide[];
}

export function homeSlider(home: HomeSettings): HomeSlider {
  return { visible: home.show.slider, slides: home.slides };
}

/** Empreinte du diaporama : le reste de l'accueil peut changer sans l'affecter. */
export function homeSliderVersion(home: HomeSettings): string {
  return contentVersion(homeSlider(home));
}

/** Accueil avec ce diaporama ; mêmes contrôles que l'administration. */
export function withHomeSlider(
  home: HomeSettings,
  slider: { readonly visible: boolean; readonly slides: readonly unknown[] },
): HomeSettings {
  return parseHomeSettings({
    ...home,
    slides: slider.slides,
    show: { ...home.show, slider: slider.visible },
  });
}
