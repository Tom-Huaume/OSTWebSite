/** Réglage refusé (message affiché tel quel à l'administrateur). */
export class SettingsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SettingsError';
  }
}
