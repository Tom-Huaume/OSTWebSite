import { createHash } from 'crypto';

/**
 * Empreinte d'un contenu enregistré : identique après un redémarrage du site,
 * différente dès que quelque chose change.
 */
export function contentVersion(content: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(content))
    .digest('hex')
    .slice(0, 16);
}
