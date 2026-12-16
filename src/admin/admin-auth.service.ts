import { Inject, Injectable } from '@nestjs/common';
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { join } from 'path';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { MAILER, Mailer } from '../mail/mailer';
import { isEmailAddress } from '../shared/email';
import { SerialQueue, readJsonFile, writeJsonFile } from '../storage/json-file';
import { hashPassword, verifyPassword } from './password-hash';

/** Durée d'une session d'administration. */
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
/** Validité et nombre d'essais d'un code envoyé par e-mail. */
export const CODE_TTL_MS = 15 * 60 * 1000;
export const CODE_MAX_ATTEMPTS = 5;
export const PASSWORD_MIN_LENGTH = 12;
const PASSWORD_MAX_LENGTH = 200;

/**
 * Rôles : le super admin (ADMIN_EMAIL) gère aussi les comptes ; un
 * administrateur gère les contenus (page Équipe) seulement.
 */
export type AdminRole = 'super' | 'admin';

interface PendingCode {
  readonly digest: string;
  readonly expiresAt: number;
  readonly attempts: number;
}

interface AdminAccount {
  /** Adresse e-mail en minuscules : identifiant de connexion. */
  readonly email: string;
  readonly role: AdminRole;
  /** Empreinte scrypt ; null tant que le compte n'a pas défini son mot de passe. */
  readonly passwordHash: string | null;
  /**
   * Mot de passe choisi par le super admin : à remplacer à la première
   * connexion. Absent : mot de passe choisi par la personne elle-même.
   */
  readonly provisionalPassword?: boolean;
  /** Incrémentée à chaque changement : ferme les sessions ouvertes. */
  readonly passwordVersion: number;
  readonly pendingCode: PendingCode | null;
  /** Personne de la page Équipe (nom et portrait du menu) ; absent : compte partagé. */
  readonly memberId?: string;
}

/** Contenu de <STORAGE_DIR>/admin.json (jamais versionné). */
interface AdminStore {
  /** Clé de signature des sessions et des codes (aléatoire, propre au serveur). */
  readonly secret: string;
  readonly accounts: readonly AdminAccount[];
}

/** Compte connecté, tel qu'exposé aux contrôleurs et aux vues. */
export interface AdminIdentity {
  readonly email: string;
  readonly role: AdminRole;
  readonly isSuper: boolean;
  readonly memberId: string | null;
  /** Mot de passe provisoire : rien d'autre n'est accessible avant son remplacement. */
  readonly mustChangePassword: boolean;
}

/** Compte affiché dans la page Administrateurs. */
export interface AdminAccountSummary extends AdminIdentity {
  readonly hasPassword: boolean;
}

export type PasswordReplacementResult =
  | 'ok'
  | 'weak-password'
  | 'same-password'
  | 'not-provisional';

export type PasswordResetResult =
  | 'ok'
  | 'weak-password'
  | 'no-code'
  | 'invalid-code'
  | 'expired-code'
  | 'too-many-attempts';

export class AdminAccountError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AdminAccountError';
  }
}

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

const hasValidLength = (password: string): boolean =>
  password.length >= PASSWORD_MIN_LENGTH &&
  password.length <= PASSWORD_MAX_LENGTH;

const normalize = (email: string): string => email.trim().toLowerCase();

/** Empreinte de référence : vérifiée quand l'adresse est inconnue (temps constant). */
let decoyHash: Promise<string> | null = null;

/**
 * Accès à l'administration : un compte par personne (adresse e-mail), mots
 * de passe stockés sous forme d'empreinte, définis ou changés avec un code
 * envoyé à l'adresse du compte. Seule exception : le mot de passe provisoire
 * choisi par le super admin, que la personne remplace à sa première connexion.
 */
@Injectable()
export class AdminAuthService {
  /** Horloge (remplaçable dans les tests). */
  now: () => number = Date.now;

  private readonly file: string;
  private readonly queue = new SerialQueue();
  private cache: AdminStore | null = null;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {
    this.file = join(config.storageDir, 'admin.json');
  }

  get superAdminEmail(): string {
    return normalize(this.config.adminEmail);
  }

  /** Le super admin a-t-il défini son mot de passe ? */
  async hasPassword(email = this.superAdminEmail): Promise<boolean> {
    const account = this.find(await this.load(), email);
    return account?.passwordHash != null;
  }

  /* ---------- Connexion et sessions ---------- */

  /**
   * Jeton de session si l'adresse et le mot de passe sont corrects, sinon
   * null. Un mot de passe est vérifié dans tous les cas : la durée de
   * réponse ne révèle pas si l'adresse a un compte.
   */
  async login(email: string, password: string): Promise<string | null> {
    const store = await this.load();
    const account = this.find(store, email);
    decoyHash ??= hashPassword(randomBytes(16).toString('hex'));
    const ok = await verifyPassword(
      password,
      account?.passwordHash ?? (await decoyHash),
    );
    if (!ok || !account?.passwordHash) return null;
    const expiresAt = this.now() + SESSION_TTL_MS;
    const payload = `${expiresAt}.${account.passwordVersion}.${Buffer.from(account.email).toString('base64url')}`;
    return `${payload}.${this.sign(store, `session:${payload}`)}`;
  }

  /** Compte de la session, ou null (jeton absent, falsifié, expiré, révoqué). */
  async sessionAccount(
    token: string | undefined,
  ): Promise<AdminIdentity | null> {
    const parts = token?.split('.') ?? [];
    if (parts.length !== 4) return null;
    const [expiresAt, version, encodedEmail, signature] = parts;
    const store = await this.load();
    const payload = `${expiresAt}.${version}.${encodedEmail}`;
    if (!sameText(signature, this.sign(store, `session:${payload}`)))
      return null;
    if (Number(expiresAt) <= this.now()) return null;
    const account = this.find(
      store,
      Buffer.from(encodedEmail, 'base64url').toString(),
    );
    if (!account || account.passwordVersion !== Number(version)) return null;
    return this.identity(account);
  }

  async isValidSession(token: string | undefined): Promise<boolean> {
    return (await this.sessionAccount(token)) !== null;
  }

  /* ---------- Codes et mots de passe ---------- */

  /**
   * Envoie un code à usage unique à l'adresse d'un compte (remplace le
   * précédent). Adresse inconnue : rien n'est envoyé, sans le signaler, pour
   * ne pas révéler quels comptes existent. Lève l'erreur du Mailer si
   * l'envoi échoue.
   */
  async sendCode(email: string): Promise<void> {
    const account = this.find(await this.load(), email);
    if (!account) return;
    const code = String(randomInt(0, 100_000_000)).padStart(8, '0');
    await this.updateAccount(account.email, (current, store) => ({
      ...current,
      pendingCode: {
        digest: this.sign(store, `code:${current.email}:${code}`),
        expiresAt: this.now() + CODE_TTL_MS,
        attempts: 0,
      },
    }));
    await this.mailer.send({
      to: account.email,
      subject: `Code de vérification : ${code}`,
      text: [
        'Bonjour,',
        '',
        `Une demande de (re)définition du mot de passe de l'administration du site Ouest Structures a été faite pour le compte ${account.email}.`,
        '',
        `Code de vérification : ${code}`,
        '',
        `Ce code est valable ${CODE_TTL_MS / 60000} minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : le mot de passe actuel reste inchangé.`,
      ].join('\n'),
    });
  }

  /** Définit un nouveau mot de passe si le code est bon ; ferme les sessions du compte. */
  async resetPassword(
    email: string,
    code: string,
    password: string,
  ): Promise<PasswordResetResult> {
    if (!hasValidLength(password)) return 'weak-password';
    const store = await this.load();
    const account = this.find(store, email);
    const pending = account?.pendingCode;
    if (!account || !pending) return 'no-code';
    if (pending.expiresAt <= this.now()) {
      await this.updateAccount(account.email, (current) => ({
        ...current,
        pendingCode: null,
      }));
      return 'expired-code';
    }
    if (pending.attempts >= CODE_MAX_ATTEMPTS) return 'too-many-attempts';
    const digest = this.sign(
      store,
      `code:${account.email}:${code.replace(/\s/g, '')}`,
    );
    if (!sameText(digest, pending.digest)) {
      const attempts = pending.attempts + 1;
      await this.updateAccount(account.email, (current) => ({
        ...current,
        // Code grillé après trop d'essais : il faut en demander un nouveau.
        pendingCode:
          attempts >= CODE_MAX_ATTEMPTS ? null : { ...pending, attempts },
      }));
      return attempts >= CODE_MAX_ATTEMPTS
        ? 'too-many-attempts'
        : 'invalid-code';
    }
    await this.setPassword(account.email, password);
    return 'ok';
  }

  /**
   * Remplace un mot de passe provisoire par celui de la personne (déjà
   * connectée avec le provisoire : pas de code). Ferme les sessions du compte.
   */
  async replaceProvisionalPassword(
    email: string,
    password: string,
  ): Promise<PasswordReplacementResult> {
    const account = this.find(await this.load(), email);
    if (!account?.provisionalPassword || !account.passwordHash) {
      return 'not-provisional';
    }
    if (!hasValidLength(password)) return 'weak-password';
    if (await verifyPassword(password, account.passwordHash)) {
      return 'same-password';
    }
    await this.setPassword(account.email, password);
    return 'ok';
  }

  /* ---------- Comptes (réservé au super admin) ---------- */

  async listAccounts(): Promise<AdminAccountSummary[]> {
    const store = await this.load();
    return [...store.accounts]
      .sort((a, b) =>
        a.role === b.role
          ? a.email.localeCompare(b.email)
          : a.role === 'super'
            ? -1
            : 1,
      )
      .map((account) => ({
        ...this.identity(account),
        hasPassword: account.passwordHash !== null,
      }));
  }

  /**
   * Crée un compte administrateur. Sans mot de passe provisoire, la personne
   * définit le sien avec un code envoyé à son adresse.
   */
  async addAdmin(
    email: string,
    provisionalPassword: string | null = null,
  ): Promise<string> {
    const address = normalize(email);
    if (!isEmailAddress(address) || address.length > 254) {
      throw new AdminAccountError('adresse e-mail invalide');
    }
    if (provisionalPassword !== null && !hasValidLength(provisionalPassword)) {
      throw new AdminAccountError(
        `le mot de passe provisoire doit contenir entre ${PASSWORD_MIN_LENGTH} et ${PASSWORD_MAX_LENGTH} caractères`,
      );
    }
    const credentials =
      provisionalPassword === null
        ? { passwordHash: null }
        : {
            passwordHash: await hashPassword(provisionalPassword),
            provisionalPassword: true,
          };
    await this.save((store) => {
      if (this.find(store, address)) {
        throw new AdminAccountError('cette adresse a déjà un compte');
      }
      return {
        ...store,
        accounts: [
          ...store.accounts,
          {
            email: address,
            role: 'admin',
            ...credentials,
            passwordVersion: 1,
            pendingCode: null,
          },
        ],
      };
    });
    return address;
  }

  /** Associe le compte à une personne de l'équipe, ou à aucune (null). */
  async setMember(email: string, memberId: string | null): Promise<void> {
    const account = this.find(await this.load(), email);
    if (!account) throw new AdminAccountError('compte introuvable');
    await this.updateAccount(account.email, (current) => ({
      ...current,
      memberId: memberId ?? undefined,
    }));
  }

  /** Supprime un administrateur (jamais le super admin) : ses sessions tombent. */
  async removeAdmin(email: string): Promise<void> {
    const address = normalize(email);
    await this.save((store) => {
      const account = this.find(store, address);
      if (!account) throw new AdminAccountError('compte introuvable');
      if (account.role === 'super') {
        throw new AdminAccountError('le super admin ne peut pas être supprimé');
      }
      return {
        ...store,
        accounts: store.accounts.filter((item) => item.email !== address),
      };
    });
  }

  /* ---------- Stockage ---------- */

  /** Mot de passe choisi par la personne : ferme les sessions du compte. */
  private async setPassword(email: string, password: string): Promise<void> {
    const passwordHash = await hashPassword(password);
    await this.updateAccount(email, (current) => ({
      ...current,
      passwordHash,
      provisionalPassword: undefined,
      passwordVersion: current.passwordVersion + 1,
      pendingCode: null,
    }));
  }

  private identity(account: AdminAccount): AdminIdentity {
    return {
      email: account.email,
      role: account.role,
      isSuper: account.role === 'super',
      memberId: account.memberId ?? null,
      mustChangePassword: account.provisionalPassword === true,
    };
  }

  private find(store: AdminStore, email: string): AdminAccount | undefined {
    const address = normalize(email);
    return store.accounts.find((account) => account.email === address);
  }

  private sign(store: AdminStore, value: string): string {
    return createHmac('sha256', store.secret).update(value).digest('base64url');
  }

  /**
   * Garantit que ADMIN_EMAIL est le seul super admin (création au premier
   * lancement, reprise de l'ancien format à mot de passe unique).
   */
  private withSuperAdmin(
    store: AdminStore,
    legacy?: Partial<AdminAccount>,
  ): AdminStore {
    const email = this.superAdminEmail;
    const accounts = store.accounts.map((account) => ({
      ...account,
      role: (account.email === email ? 'super' : 'admin') as AdminRole,
    }));
    if (!accounts.some((account) => account.email === email)) {
      accounts.unshift({
        email,
        role: 'super',
        passwordHash: legacy?.passwordHash ?? null,
        passwordVersion: legacy?.passwordVersion ?? 1,
        pendingCode: null,
      });
    }
    return { ...store, accounts };
  }

  private async load(): Promise<AdminStore> {
    if (this.cache) return this.cache;
    return this.queue.run(async () => {
      if (this.cache) return this.cache;
      const json = (await readJsonFile(this.file)) as
        | (Partial<AdminStore> & Partial<AdminAccount>)
        | null;
      const secret =
        typeof json?.secret === 'string' && json.secret.length >= 32
          ? json.secret
          : randomBytes(32).toString('base64url');
      const accounts = Array.isArray(json?.accounts) ? json.accounts : [];
      // Ancien format (un seul mot de passe) : repris pour le super admin.
      const legacy = Array.isArray(json?.accounts)
        ? undefined
        : (json ?? undefined);
      const store = this.withSuperAdmin({ secret, accounts }, legacy);
      if (JSON.stringify(store) !== JSON.stringify(json)) {
        await writeJsonFile(this.file, store);
      }
      this.cache = store;
      return store;
    });
  }

  private async save(edit: (store: AdminStore) => AdminStore): Promise<void> {
    await this.load();
    await this.queue.run(async () => {
      const next = edit(this.cache as AdminStore);
      await writeJsonFile(this.file, next);
      this.cache = next;
    });
  }

  private updateAccount(
    email: string,
    edit: (account: AdminAccount, store: AdminStore) => AdminAccount,
  ): Promise<void> {
    return this.save((store) => ({
      ...store,
      accounts: store.accounts.map((account) =>
        account.email === email ? edit(account, store) : account,
      ),
    }));
  }
}
