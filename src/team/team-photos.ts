import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { join } from 'path';
import { APP_CONFIG, AppConfig } from '../config/app.config';

/** Préfixe public des fichiers importés (servis depuis <STORAGE_DIR>/uploads). */
export const UPLOADS_URL_PREFIX = '/uploads/';
const TEAM_FOLDER = 'team';

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export class InvalidPhotoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidPhotoError';
  }
}

/** Format réel du fichier, d'après ses premiers octets (pas son nom). */
export function detectImageType(buffer: Buffer): 'jpg' | 'png' | 'webp' | null {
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

/** Portraits importés depuis l'administration. */
@Injectable()
export class TeamPhotos {
  private readonly dir: string;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.dir = join(config.storageDir, 'uploads', TEAM_FOLDER);
  }

  /** Enregistre la photo sous un nom aléatoire ; renvoie son adresse publique. */
  async save(buffer: Buffer): Promise<string> {
    if (buffer.length > MAX_PHOTO_BYTES) {
      throw new InvalidPhotoError('photo trop lourde (5 Mo maximum)');
    }
    const type = detectImageType(buffer);
    if (!type) {
      throw new InvalidPhotoError('format non reconnu : JPEG, PNG ou WebP');
    }
    const name = `${randomUUID()}.${type}`;
    await mkdir(this.dir, { recursive: true });
    await writeFile(join(this.dir, name), buffer);
    return `${UPLOADS_URL_PREFIX}${TEAM_FOLDER}/${name}`;
  }

  /** Supprime une photo importée (les portraits livrés avec le site restent). */
  async remove(src: string): Promise<void> {
    const prefix = `${UPLOADS_URL_PREFIX}${TEAM_FOLDER}/`;
    const name = src.startsWith(prefix) ? src.slice(prefix.length) : '';
    if (!/^[a-f0-9-]{36}\.(?:jpg|png|webp)$/.test(name)) return;
    await unlink(join(this.dir, name)).catch(() => undefined);
  }
}
