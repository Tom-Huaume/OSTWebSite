import { readFileSync } from 'fs';
import { join } from 'path';
import { RecordingMailer } from '../../test/helpers/recording-mailer';
import { temporaryStorageDir } from '../../test/helpers/storage';
import { loadAppConfig } from '../config/app.config';
import {
  AdminAuthService,
  CODE_MAX_ATTEMPTS,
  CODE_TTL_MS,
  SESSION_TTL_MS,
} from './admin-auth.service';

const PASSWORD = 'une phrase de passe solide';

function setup() {
  const storageDir = temporaryStorageDir();
  const mailer = new RecordingMailer();
  const auth = new AdminAuthService(
    loadAppConfig({
      STORAGE_DIR: storageDir,
      ADMIN_EMAIL: 'dev@ouest-structures.com',
    }),
    mailer,
  );
  let now = 1_000_000;
  auth.now = () => now;
  const advance = (ms: number) => {
    now += ms;
  };
  return { auth, mailer, storageDir, advance };
}

async function withPassword() {
  const context = setup();
  await context.auth.sendCode();
  expect(
    await context.auth.resetPassword(context.mailer.lastCode(), PASSWORD),
  ).toBe('ok');
  return context;
}

describe('AdminAuthService', () => {
  it('démarre sans mot de passe : aucune connexion possible', async () => {
    const { auth } = setup();
    expect(await auth.hasPassword()).toBe(false);
    expect(await auth.login('')).toBeNull();
  });

  it('envoie un code à 8 chiffres à ADMIN_EMAIL', async () => {
    const { auth, mailer } = setup();
    await auth.sendCode();
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0].to).toBe('dev@ouest-structures.com');
    expect(mailer.lastCode()).toMatch(/^\d{8}$/);
  });

  it('définit le mot de passe avec le bon code, puis permet la connexion', async () => {
    const { auth } = await withPassword();
    expect(await auth.hasPassword()).toBe(true);
    expect(await auth.login('mauvais mot de passe')).toBeNull();
    const token = await auth.login(PASSWORD);
    expect(await auth.isValidSession(token ?? undefined)).toBe(true);
  });

  it('ne stocke ni le mot de passe ni le code en clair', async () => {
    const { mailer, storageDir } = await withPassword();
    const stored = readFileSync(join(storageDir, 'admin.json'), 'utf8');
    expect(stored).not.toContain(PASSWORD);
    expect(stored).not.toContain(mailer.lastCode());
    expect(stored).toContain('scrypt$');
  });

  it('refuse un mot de passe trop court sans consommer le code', async () => {
    const { auth, mailer } = setup();
    await auth.sendCode();
    expect(await auth.resetPassword(mailer.lastCode(), 'court')).toBe(
      'weak-password',
    );
    expect(await auth.resetPassword(mailer.lastCode(), PASSWORD)).toBe('ok');
  });

  it('grille le code après trop d’essais', async () => {
    const { auth, mailer } = setup();
    await auth.sendCode();
    const code = mailer.lastCode();
    const wrong = code === '00000000' ? '11111111' : '00000000';
    for (let attempt = 1; attempt < CODE_MAX_ATTEMPTS; attempt += 1) {
      expect(await auth.resetPassword(wrong, PASSWORD)).toBe('invalid-code');
    }
    expect(await auth.resetPassword(wrong, PASSWORD)).toBe('too-many-attempts');
    expect(await auth.resetPassword(code, PASSWORD)).toBe('no-code');
  });

  it('refuse un code expiré, et un code déjà utilisé', async () => {
    const { auth, mailer, advance } = setup();
    await auth.sendCode();
    advance(CODE_TTL_MS + 1);
    expect(await auth.resetPassword(mailer.lastCode(), PASSWORD)).toBe(
      'expired-code',
    );

    await auth.sendCode();
    const code = mailer.lastCode();
    expect(await auth.resetPassword(code, PASSWORD)).toBe('ok');
    expect(await auth.resetPassword(code, PASSWORD)).toBe('no-code');
  });

  it('expire les sessions, et les ferme toutes au changement de mot de passe', async () => {
    const { auth, mailer, advance } = await withPassword();
    const token = (await auth.login(PASSWORD)) ?? undefined;

    await auth.sendCode();
    await auth.resetPassword(mailer.lastCode(), 'un autre mot de passe sûr');
    expect(await auth.isValidSession(token)).toBe(false);

    const fresh = (await auth.login('un autre mot de passe sûr')) ?? undefined;
    expect(await auth.isValidSession(fresh)).toBe(true);
    advance(SESSION_TTL_MS + 1);
    expect(await auth.isValidSession(fresh)).toBe(false);
  });

  it('refuse une session falsifiée', async () => {
    const { auth } = await withPassword();
    const token = (await auth.login(PASSWORD)) as string;
    const [expiresAt, version, signature] = token.split('.');
    const forged = `${Number(expiresAt) + 1000}.${version}.${signature}`;
    expect(await auth.isValidSession(forged)).toBe(false);
    expect(await auth.isValidSession('n.importe.quoi')).toBe(false);
    expect(await auth.isValidSession(undefined)).toBe(false);
  });
});
