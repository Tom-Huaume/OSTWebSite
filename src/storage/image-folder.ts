import { randomUUID } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { join } from 'path';

/** Préfixe public des fichiers importés (servis depuis <STORAGE_DIR>/uploads). */
export const UPLOADS_URL_PREFIX = '/uploads/';

export type ImageType = 'jpg' | 'png' | 'webp';

export class InvalidPhotoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidPhotoError';
  }
}

/** Format réel du fichier, d'après ses premiers octets (pas son nom). */
export function detectImageType(buffer: Buffer): ImageType | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return 'jpg';
  }
  if (
    buffer
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'png';
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

const UPLOADED_NAME = /^[a-f0-9-]{36}\.(?:jpg|png|webp)$/;

/**
 * Dossier d'images importées depuis l'administration
 * (<STORAGE_DIR>/uploads/<dossier>, servi sous /uploads/<dossier>/).
 * Noms aléatoires : un fichier n'est jamais modifié, seulement remplacé.
 */
export class ImageFolder {
  private readonly dir: string;
  private readonly urlPrefix: string;

  constructor(
    storageDir: string,
    folder: string,
    private readonly maxBytes: number,
  ) {
    this.dir = join(storageDir, 'uploads', folder);
    this.urlPrefix = `${UPLOADS_URL_PREFIX}${folder}/`;
  }

  /** Vrai pour une adresse de ce dossier (et seulement elle). */
  owns(src: string): boolean {
    return (
      src.startsWith(this.urlPrefix) &&
      UPLOADED_NAME.test(src.slice(this.urlPrefix.length))
    );
  }

  /** Enregistre l'image sous un nom aléatoire ; renvoie son adresse publique. */
  async save(buffer: Buffer): Promise<string> {
    if (buffer.length > this.maxBytes) {
      const mb = Math.round(this.maxBytes / (1024 * 1024));
      throw new InvalidPhotoError(`image trop lourde (${mb} Mo maximum)`);
    }
    const type = detectImageType(buffer);
    if (!type) {
      throw new InvalidPhotoError('format non reconnu : JPEG, PNG ou WebP');
    }
    const name = `${randomUUID()}.${type}`;
    await mkdir(this.dir, { recursive: true });
    await writeFile(join(this.dir, name), buffer);
    return `${this.urlPrefix}${name}`;
  }

  /** Supprime une image importée ; toute autre adresse est ignorée. */
  async remove(src: string): Promise<void> {
    if (!this.owns(src)) return;
    const name = src.slice(this.urlPrefix.length);
    await unlink(join(this.dir, name)).catch(() => undefined);
  }
}
