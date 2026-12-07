import { existsSync } from 'fs';
import { join } from 'path';
import { temporaryStorageDir } from '../../test/helpers/storage';
import { TINY_PNG } from '../../test/helpers/images';
import { loadAppConfig } from '../config/app.config';
import { InvalidPhotoError, TeamPhotos, detectImageType } from './team-photos';

describe('TeamPhotos', () => {
  const storageDir = temporaryStorageDir();
  const photos = new TeamPhotos(loadAppConfig({ STORAGE_DIR: storageDir }));

  it('reconnaît le format à partir du contenu', () => {
    expect(detectImageType(TINY_PNG)).toBe('png');
    expect(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpg');
    expect(detectImageType(Buffer.from('RIFF0000WEBPVP8 '))).toBe('webp');
    expect(detectImageType(Buffer.from('<?php echo 1; ?>'))).toBeNull();
  });

  it('enregistre sous un nom aléatoire puis supprime', async () => {
    const src = await photos.save(TINY_PNG);
    expect(src).toMatch(/^\/uploads\/team\/[a-f0-9-]{36}\.png$/);
    const file = join(storageDir, src.replace('/uploads/', 'uploads/'));
    expect(existsSync(file)).toBe(true);

    await photos.remove(src);
    expect(existsSync(file)).toBe(false);
  });

  it('refuse un fichier qui n’est pas une image', async () => {
    await expect(photos.save(Buffer.from('<script>'))).rejects.toThrow(
      InvalidPhotoError,
    );
  });

  it('ne supprime jamais les portraits livrés avec le site', async () => {
    await expect(
      photos.remove('/public/images/team/hubert-duret.jpg'),
    ).resolves.toBeUndefined();
    await expect(
      photos.remove('/uploads/team/../../admin.json'),
    ).resolves.toBeUndefined();
  });
});
