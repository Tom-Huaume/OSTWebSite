import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { temporaryStorageDir } from '../../test/helpers/storage';
import { loadAppConfig } from '../config/app.config';
import { ContentApiKey } from './content-api-key';

const SERVER_TOKEN = 'jeton-du-serveur-de-test-assez-long-0123456789';

function setup(env: Record<string, string> = {}) {
  const storageDir = temporaryStorageDir();
  const create = () =>
    new ContentApiKey(loadAppConfig({ STORAGE_DIR: storageDir, ...env }));
  return { storageDir, key: create(), create };
}

describe('ContentApiKey', () => {
  it('accepte CONTENT_API_TOKEN tant qu’aucune clé n’a été générée', async () => {
    const { key } = setup({ CONTENT_API_TOKEN: SERVER_TOKEN });

    expect(await key.status()).toEqual({
      source: 'environment',
      createdAt: null,
    });
    expect(await key.accepts(SERVER_TOKEN)).toBe(true);
    expect(await key.accepts('autre-chose')).toBe(false);
  });

  it('sans clé ni variable : API désactivée, rien n’est accepté', async () => {
    const { key } = setup();

    expect((await key.status()).source).toBe('none');
    expect(await key.accepts('')).toBe(false);
  });

  it('une clé générée remplace aussitôt l’ancienne', async () => {
    const { key } = setup({ CONTENT_API_TOKEN: SERVER_TOKEN });

    const first = await key.generate();
    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await key.accepts(first)).toBe(true);
    expect(await key.accepts(SERVER_TOKEN)).toBe(false);

    const second = await key.generate();
    expect(second).not.toBe(first);
    expect(await key.accepts(second)).toBe(true);
    expect(await key.accepts(first)).toBe(false);
    expect((await key.status()).source).toBe('generated');
  });

  it('ne garde que l’empreinte, et la retrouve après un redémarrage', async () => {
    const { key, create, storageDir } = setup();

    const generated = await key.generate();
    const file = readFileSync(join(storageDir, 'content-api-key.json'), 'utf8');
    expect(file).not.toContain(generated);

    const restarted = create();
    expect(await restarted.accepts(generated)).toBe(true);
    const { createdAt } = await restarted.status();
    expect(createdAt).toBeInstanceOf(Date);
  });

  it('un fichier abîmé ne réactive pas CONTENT_API_TOKEN', async () => {
    const { storageDir, create } = setup({ CONTENT_API_TOKEN: SERVER_TOKEN });
    writeFileSync(join(storageDir, 'content-api-key.json'), '{ abîmé');

    const key = create();
    expect((await key.status()).source).toBe('damaged');
    expect(await key.accepts(SERVER_TOKEN)).toBe(false);

    const generated = await key.generate();
    expect(await key.accepts(generated)).toBe(true);
  });
});
