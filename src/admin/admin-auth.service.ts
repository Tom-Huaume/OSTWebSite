import { Inject, Injectable } from '@nestjs/common';
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { join } from 'path';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { MAILER, Mailer } from '../mail/mailer';
import { SerialQueue, readJsonFile, writeJsonFile } from '../storage/json-file';
import { hashPassword, verifyPassword } from './password-hash';

/** Durée d'une session d'administration. */
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
/** Validité et nombre d'essais d'un code envoyé par e-mail. */
export const CODE_TTL_MS = 15 * 60 * 1000;
export const CODE_MAX_ATTEMPTS = 5;
export const PASSWORD_MIN_LENGTH = 12;
const PASSWORD_MAX_LENGTH = 200;

/** Contenu de <STORAGE_DIR>/admin.json (jamais versionné). */
interface AdminCredentials {
  /** Empreinte scrypt ; null tant qu'aucun mot de passe n'est défini. */
  readonly passwordHash: string | null;
  /** Incrémentée à chaque changement : invalide les sessions ouvertes. */
  readonly passwordVersion: number;
  /** Clé de signature des sessions et des codes (aléatoire, propre au serveur). */
  readonly secret: string;
  readonly pendingCode: {
    readonly digest: string;
    readonly expiresAt: number;
    readonly attempts: number;
  } | null;
}

export type PasswordResetResult =
  | 'ok'
  | 'weak-password'
  | 'no-code'
  | 'invalid-code'
  | 'expired-code'
  | 'too-many-attempts';

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Accès à l'administration : un mot de passe unique, stocké sous forme
 * d'empreinte, et modifiable seulement avec un code envoyé à ADMIN_EMAIL.
 */
@Injectable()
export class AdminAuthService {
  /** Horloge (remplaçable dans les tests). */
  now: () => number = Date.now;

  private readonly file: string;
  private readonly queue = new SerialQueue();
  private cache: AdminCredentials | null = null;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {
    this.file = join(config.storageDir, 'admin.json');
  }

  get adminEmail(): string {
    return this.config.adminEmail;
  }

  async hasPassword(): Promise<boolean> {
    return (await this.load()).passwordHash !== null;
  }

  /** Jeton de session si le mot de passe est correct, sinon null. */
  async login(password: string): Promise<string | null> {
    const credentials = await this.load();
    if (credentials.passwordHash === null) return null;
    if (!(await verifyPassword(password, credentials.passwordHash)))
      return null;
    const expiresAt = this.now() + SESSION_TTL_MS;
    const payload = `${expiresAt}.${credentials.passwordVersion}`;
    return `${payload}.${this.sign(credentials, `session:${payload}`)}`;
  }

  async isValidSession(token: string | undefined): Promise<boolean> {
    if (!token) return false;
    const [expiresAt, version, signature] = token.split('.');
    if (!expiresAt || !version || !signature) return false;
    const credentials = await this.load();
    const payload = `${expiresAt}.${version}`;
    return (
      sameText(signature, this.sign(credentials, `session:${payload}`)) &&
      Number(expiresAt) > this.now() &&
      Number(version) === credentials.passwordVersion
    );
  }

  /**
   * Envoie un code à usage unique à ADMIN_EMAIL (remplace le précédent).
   * Lève l'erreur du Mailer si l'envoi échoue.
   */
  async sendCode(): Promise<void> {
    const code = String(randomInt(0, 100_000_000)).padStart(8, '0');
    await this.save((credentials) => ({
      ...credentials,
      pendingCode: {
        digest: this.sign(credentials, `code:${code}`),
        expiresAt: this.now() + CODE_TTL_MS,
        attempts: 0,
      },
    }));
    await this.mailer.send({
      to: this.config.adminEmail,
      subject: `Code de vérification : ${code}`,
      text: [
        'Bonjour,',
        '',
        "Une demande de (re)définition du mot de passe de l'administration du site Ouest Structures a été faite.",
        '',
        `Code de vérification : ${code}`,
        '',
        `Ce code est valable ${CODE_TTL_MS / 60000} minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : le mot de passe actuel reste inchangé.`,
      ].join('\n'),
    });
  }

  /** Définit un nouveau mot de passe si le code est bon ; ferme les sessions. */
  async resetPassword(
    code: string,
    password: string,
  ): Promise<PasswordResetResult> {
    if (
      password.length < PASSWORD_MIN_LENGTH ||
      password.length > PASSWORD_MAX_LENGTH
    ) {
      return 'weak-password';
    }
    const credentials = await this.load();
    const pending = credentials.pendingCode;
    if (!pending) return 'no-code';
    if (pending.expiresAt <= this.now()) {
      await this.save((current) => ({ ...current, pendingCode: null }));
      return 'expired-code';
    }
    if (pending.attempts >= CODE_MAX_ATTEMPTS) return 'too-many-attempts';
    const digest = this.sign(credentials, `code:${code.trim()}`);
    if (!sameText(digest, pending.digest)) {
      const attempts = pending.attempts + 1;
      await this.save((current) => ({
        ...current,
        // Code grillé après trop d'essais : il faut en demander un nouveau.
        pendingCode:
          attempts >= CODE_MAX_ATTEMPTS ? null : { ...pending, attempts },
      }));
      return attempts >= CODE_MAX_ATTEMPTS
        ? 'too-many-attempts'
        : 'invalid-code';
    }
    const passwordHash = await hashPassword(password);
    await this.save((current) => ({
      ...current,
      passwordHash,
      passwordVersion: current.passwordVersion + 1,
      pendingCode: null,
    }));
    return 'ok';
  }

  /* ---------- Stockage ---------- */

  private sign(credentials: AdminCredentials, value: string): string {
    return createHmac('sha256', credentials.secret)
      .update(value)
      .digest('base64url');
  }

  private async load(): Promise<AdminCredentials> {
    if (this.cache) return this.cache;
    return this.queue.run(async () => {
      if (this.cache) return this.cache;
      const json = (await readJsonFile(this.file)) as AdminCredentials | null;
      if (json && typeof json.secret === 'string' && json.secret.length >= 32) {
        this.cache = json;
      } else {
        this.cache = {
          passwordHash: null,
          passwordVersion: 1,
          secret: randomBytes(32).toString('base64url'),
          pendingCode: null,
        };
        await writeJsonFile(this.file, this.cache);
      }
      return this.cache;
    });
  }

  private async save(
    edit: (credentials: AdminCredentials) => AdminCredentials,
  ): Promise<void> {
    await this.load();
    await this.queue.run(async () => {
      const next = edit(this.cache as AdminCredentials);
      await writeJsonFile(this.file, next);
      this.cache = next;
    });
  }
}
