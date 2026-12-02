import { existsSync } from 'fs';
import { join } from 'path';

const ROOT_DIR = join(__dirname, '..', '..');

/** /public/images/x.jpg → <racine du projet>/public/images/x.jpg */
export function publicFilePath(publicUrl: string): string {
  return join(ROOT_DIR, ...publicUrl.split('/').filter(Boolean));
}

export function publicFileExists(publicUrl: string): boolean {
  return existsSync(publicFilePath(publicUrl));
}
