import { PayloadError } from './project-payload';

/** Diaporama envoyé par l'application ; les diapositives sont validées avec l'accueil. */
export interface HomeSliderPayload {
  readonly visible: boolean;
  readonly slides: readonly unknown[];
  /** Version que l'application avait chargée. */
  readonly previousVersion: string;
}

export function parseHomeSlider(value: unknown): HomeSliderPayload {
  const json = (value ?? {}) as Record<string, unknown>;
  const { visible, slides, previousVersion } = json;
  if (typeof visible !== 'boolean') {
    throw new PayloadError('visible : booléen attendu');
  }
  if (!Array.isArray(slides)) {
    throw new PayloadError('slides : liste attendue');
  }
  if (typeof previousVersion !== 'string') {
    throw new PayloadError('previousVersion : texte attendu');
  }
  return { visible, slides, previousVersion };
}
