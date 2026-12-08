/** Horloge injectable (millisecondes), pour les tests. */
export type Clock = () => number;

export interface RateLimitOptions {
  readonly maxAttempts: number;
  readonly windowMs: number;
}

/** Au-delà de ce nombre de clients suivis, les entrées expirées sont purgées. */
const PRUNE_THRESHOLD = 1000;

/**
 * Limite le nombre de soumissions par client (adresse IP) sur une fenêtre
 * glissante. En mémoire : suffisant pour une seule instance Node.js.
 */
export class SubmissionRateLimiter {
  private readonly attempts = new Map<string, number[]>();

  constructor(
    private readonly options: RateLimitOptions,
    private readonly now: Clock = Date.now,
  ) {}

  /** Enregistre une tentative ; renvoie false si la limite est atteinte. */
  tryConsume(clientId: string): boolean {
    const now = this.now();
    if (this.attempts.size > PRUNE_THRESHOLD) this.prune(now);

    const recent = this.recentAttempts(clientId, now);
    if (recent.length >= this.options.maxAttempts) {
      this.attempts.set(clientId, recent);
      return false;
    }
    this.attempts.set(clientId, [...recent, now]);
    return true;
  }

  /** Limite atteinte, sans enregistrer de nouvelle tentative. */
  isLimited(clientId: string): boolean {
    return (
      this.recentAttempts(clientId, this.now()).length >=
      this.options.maxAttempts
    );
  }

  private recentAttempts(clientId: string, now: number): number[] {
    const since = now - this.options.windowMs;
    return (this.attempts.get(clientId) ?? []).filter((time) => time > since);
  }

  private prune(now: number): void {
    for (const clientId of [...this.attempts.keys()]) {
      if (this.recentAttempts(clientId, now).length === 0) {
        this.attempts.delete(clientId);
      }
    }
  }
}
