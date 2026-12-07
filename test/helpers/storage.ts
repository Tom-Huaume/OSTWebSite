import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

/** Dossier de stockage vide, jamais le storage/ du poste de développement. */
export function temporaryStorageDir(): string {
  return mkdtempSync(join(tmpdir(), 'ost-storage-'));
}
