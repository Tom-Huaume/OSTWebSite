import { readFileSync } from 'fs';
import { join } from 'path';
import { RecordingMailer } from '../../test/helpers/recording-mailer';
import { temporaryStorageDir } from '../../test/helpers/storage';
import { loadAppConfig } from '../config/app.config';
import {
  AdminAccountError,
  AdminAuthService,
  CODE_MAX_ATTEMPTS,
  CODE_TTL_MS,
  SESSION_TTL_MS,
} from './admin-auth.service';

const PASSWORD = 'une phrase de passe solide';
const EMAIL = 'dev@ouest-structures.com';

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
  await context.auth.sendCode(EMAIL);
  expect(
    await context.auth.resetPassword(
      EMAIL,
      context.mailer.lastCode(),
      PASSWORD,
    ),
  ).toBe('ok');
  return context;
}

describe('AdminAuthService', () => {
  it('démarre sans mot de passe : aucune connexion possible', async () => {
    const { auth } = setup();
    expect(await auth.hasPassword()).toBe(false);
    expect(await auth.login(EMAIL, '')).toBeNull();
  });

  it('envoie un code à 8 chiffres à l’adresse du compte', async () => {
    const { auth, mailer } = setup();
    await auth.sendCode(EMAIL);
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0].to).toBe('dev@ouest-structures.com');
    expect(mailer.lastCode()).toMatch(/^\d{8}$/);
  });

  it('définit le mot de passe avec le bon code, puis permet la connexion', async () => {
    const { auth } = await withPassword();
    expect(await auth.hasPassword()).toBe(true);
    expect(await auth.login(EMAIL, 'mauvais mot de passe')).toBeNull();
    const token = await auth.login(EMAIL, PASSWORD);
    expect(await auth.isValidSession(token ?? undefined)).toBe(true);
  });

  it('refuse une autre adresse, et accepte l’adresse en majuscules', async () => {
    const { auth } = await withPassword();
    expect(await auth.login('pirate@example.com', PASSWORD)).toBeNull();
    expect(await auth.login('', PASSWORD)).toBeNull();
    expect(
      await auth.login('  DEV@Ouest-Structures.com ', PASSWORD),
    ).not.toBeNull();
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
    await auth.sendCode(EMAIL);
    expect(await auth.resetPassword(EMAIL, mailer.lastCode(), 'court')).toBe(
      'weak-password',
    );
    expect(await auth.resetPassword(EMAIL, mailer.lastCode(), PASSWORD)).toBe(
      'ok',
    );
  });

  it('grille le code après trop d’essais', async () => {
    const { auth, mailer } = setup();
    await auth.sendCode(EMAIL);
    const code = mailer.lastCode();
    const wrong = code === '00000000' ? '11111111' : '00000000';
    for (let attempt = 1; attempt < CODE_MAX_ATTEMPTS; attempt += 1) {
      expect(await auth.resetPassword(EMAIL, wrong, PASSWORD)).toBe(
        'invalid-code',
      );
    }
    expect(await auth.resetPassword(EMAIL, wrong, PASSWORD)).toBe(
      'too-many-attempts',
    );
    expect(await auth.resetPassword(EMAIL, code, PASSWORD)).toBe('no-code');
  });

  it('refuse un code expiré, et un code déjà utilisé', async () => {
    const { auth, mailer, advance } = setup();
    await auth.sendCode(EMAIL);
    advance(CODE_TTL_MS + 1);
    expect(await auth.resetPassword(EMAIL, mailer.lastCode(), PASSWORD)).toBe(
      'expired-code',
    );

    await auth.sendCode(EMAIL);
    const code = mailer.lastCode();
    expect(await auth.resetPassword(EMAIL, code, PASSWORD)).toBe('ok');
    expect(await auth.resetPassword(EMAIL, code, PASSWORD)).toBe('no-code');
  });

  it('expire les sessions, et les ferme toutes au changement de mot de passe', async () => {
    const { auth, mailer, advance } = await withPassword();
    const token = (await auth.login(EMAIL, PASSWORD)) ?? undefined;

    await auth.sendCode(EMAIL);
    await auth.resetPassword(
      EMAIL,
      mailer.lastCode(),
      'un autre mot de passe sûr',
    );
    expect(await auth.isValidSession(token)).toBe(false);

    const fresh =
      (await auth.login(EMAIL, 'un autre mot de passe sûr')) ?? undefined;
    expect(await auth.isValidSession(fresh)).toBe(true);
    advance(SESSION_TTL_MS + 1);
    expect(await auth.isValidSession(fresh)).toBe(false);
  });

  it('refuse une session falsifiée', async () => {
    const { auth } = await withPassword();
    const token = (await auth.login(EMAIL, PASSWORD)) as string;
    const [expiresAt, version, email, signature] = token.split('.');
    const forged = `${Number(expiresAt) + 1000}.${version}.${email}.${signature}`;
    expect(await auth.isValidSession(forged)).toBe(false);
    expect(await auth.isValidSession('n.importe.quoi.vraiment')).toBe(false);
    expect(await auth.isValidSession(undefined)).toBe(false);
  });

  describe('comptes administrateurs', () => {
    const FLORIAN = 'fcoriou@ouest-structures.com';

    it('le super admin est ADMIN_EMAIL ; un administrateur a des droits limités', async () => {
      const { auth, mailer } = await withPassword();
      await auth.addAdmin(' FCoriou@ouest-structures.com ');
      const accounts = await auth.listAccounts();
      expect(accounts.map((a) => [a.email, a.role, a.hasPassword])).toEqual([
        [EMAIL, 'super', true],
        [FLORIAN, 'admin', false],
      ]);

      // Il définit son mot de passe avec un code envoyé à SON adresse.
      await auth.sendCode(FLORIAN);
      expect(mailer.sent.at(-1)?.to).toBe(FLORIAN);
      expect(
        await auth.resetPassword(
          FLORIAN,
          mailer.lastCode(),
          'mot de passe de florian',
        ),
      ).toBe('ok');
      const token = await auth.login(FLORIAN, 'mot de passe de florian');
      expect(await auth.sessionAccount(token ?? undefined)).toEqual(
        expect.objectContaining({ email: FLORIAN, isSuper: false }),
      );
      // Son mot de passe n'ouvre pas le compte du super admin.
      expect(await auth.login(EMAIL, 'mot de passe de florian')).toBeNull();
    });

    it('un code ne vaut que pour son compte', async () => {
      const { auth, mailer } = await withPassword();
      await auth.addAdmin(FLORIAN);
      await auth.sendCode(FLORIAN);
      expect(
        await auth.resetPassword(
          EMAIL,
          mailer.lastCode(),
          'piratage du super admin',
        ),
      ).toBe('no-code');
    });

    it('adresse inconnue : aucun e-mail envoyé, sans erreur', async () => {
      const { auth, mailer } = setup();
      await auth.sendCode('inconnu@example.com');
      expect(mailer.sent).toHaveLength(0);
    });

    it('refuse doublon, adresse invalide et suppression du super admin', async () => {
      const { auth } = setup();
      await auth.addAdmin(FLORIAN);
      await expect(auth.addAdmin(FLORIAN.toUpperCase())).rejects.toThrow(
        AdminAccountError,
      );
      await expect(auth.addAdmin('pas-une-adresse')).rejects.toThrow(
        AdminAccountError,
      );
      await expect(auth.removeAdmin(EMAIL)).rejects.toThrow(AdminAccountError);
    });

    it('supprimer un administrateur ferme ses sessions', async () => {
      const { auth, mailer } = setup();
      await auth.addAdmin(FLORIAN);
      await auth.sendCode(FLORIAN);
      await auth.resetPassword(
        FLORIAN,
        mailer.lastCode(),
        'mot de passe de florian',
      );
      const token =
        (await auth.login(FLORIAN, 'mot de passe de florian')) ?? undefined;
      await auth.removeAdmin(FLORIAN);
      expect(await auth.sessionAccount(token)).toBeNull();
    });

    describe('mot de passe provisoire', () => {
      const PROVISIONAL = 'provisoire-2026';
      const CHOSEN = 'mot de passe de florian';

      async function withProvisional() {
        const context = setup();
        await context.auth.addAdmin(FLORIAN, PROVISIONAL);
        return context;
      }

      it('ouvre le compte sans aucun e-mail, en signalant qu’il est à remplacer', async () => {
        const { auth, mailer, storageDir } = await withProvisional();
        const token = await auth.login(FLORIAN, PROVISIONAL);
        expect(await auth.sessionAccount(token ?? undefined)).toEqual(
          expect.objectContaining({
            email: FLORIAN,
            isSuper: false,
            mustChangePassword: true,
          }),
        );
        expect(mailer.sent).toHaveLength(0);
        expect(
          readFileSync(join(storageDir, 'admin.json'), 'utf8'),
        ).not.toContain(PROVISIONAL);
      });

      it('est refusé s’il est trop court, sans créer le compte', async () => {
        const { auth } = setup();
        await expect(auth.addAdmin(FLORIAN, 'court')).rejects.toThrow(
          AdminAccountError,
        );
        await expect(auth.addAdmin(FLORIAN, '')).rejects.toThrow(
          AdminAccountError,
        );
        expect(await auth.listAccounts()).toHaveLength(1);
      });

      it('est remplacé une seule fois, par un autre mot de passe, et ferme les sessions', async () => {
        const { auth } = await withProvisional();
        const token = (await auth.login(FLORIAN, PROVISIONAL)) ?? undefined;
        const replace = (password: string) =>
          auth.replaceProvisionalPassword(FLORIAN, password);
        expect(await replace('court')).toBe('weak-password');
        expect(await replace(PROVISIONAL)).toBe('same-password');
        expect(await replace(CHOSEN)).toBe('ok');

        expect(await auth.isValidSession(token)).toBe(false);
        expect(await auth.login(FLORIAN, PROVISIONAL)).toBeNull();
        const fresh = (await auth.login(FLORIAN, CHOSEN)) ?? undefined;
        expect((await auth.sessionAccount(fresh))?.mustChangePassword).toBe(
          false,
        );
        // Ensuite, seul un code envoyé par e-mail permet d'en changer.
        expect(await replace('encore un autre mot de passe')).toBe(
          'not-provisional',
        );
      });

      it('peut aussi être remplacé avec un code envoyé par e-mail', async () => {
        const { auth, mailer } = await withProvisional();
        await auth.sendCode(FLORIAN);
        await auth.resetPassword(FLORIAN, mailer.lastCode(), CHOSEN);
        const token = (await auth.login(FLORIAN, CHOSEN)) ?? undefined;
        expect((await auth.sessionAccount(token))?.mustChangePassword).toBe(
          false,
        );
      });
    });

    it('reprend l’ancien format (un seul mot de passe) pour le super admin', async () => {
      const storageDir = temporaryStorageDir();
      const { writeFileSync } = await import('fs');
      const { hashPassword } = await import('./password-hash');
      writeFileSync(
        join(storageDir, 'admin.json'),
        JSON.stringify({
          passwordHash: await hashPassword(PASSWORD),
          passwordVersion: 3,
          secret: 'x'.repeat(43),
          pendingCode: null,
        }),
      );
      const auth = new AdminAuthService(
        loadAppConfig({ STORAGE_DIR: storageDir, ADMIN_EMAIL: EMAIL }),
        new RecordingMailer(),
      );
      expect(await auth.login(EMAIL, PASSWORD)).not.toBeNull();
    });
  });
});
