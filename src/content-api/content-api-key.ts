import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { join } from 'path';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { SerialQueue, readJsonFile, writeJsonFile } from '../storage/json-file';

/** Octets aléatoires d'une clé générée (43 caractères une fois encodée). */
const KEY_BYTES = 32;

/** Clé générée depuis l'administration : seule son empreinte est gardée. */
interface StoredKey {
  readonly sha256: string;
  readonly createdAt: string;
}

/**
 * Origine de la clé acceptée par l'API de contenu :
 * - generated : générée depuis l'administration ;
 * - environment : variable CONTENT_API_TOKEN du serveur ;
 * - damaged : fichier de clé illisible, aucune clé acceptée ;
 * - none : ni l'un ni l'autre, API désactivée.
 */
export type ContentApiKeySource =
  | 'generated'
  | 'environment'
  | 'damaged'
  | 'none';

export interface ContentApiKeyStatus {
  readonly source: ContentApiKeySource;
  /** Date de génération (clé générée depuis l'administration seulement). */
  readonly createdAt: Date | null;
}

/** Contenu du fichier de clé : absent, abîmé ou valide. */
type StoredState = StoredKey | 'absent' | 'damaged';

function sha256(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

function isStoredKey(json: unknown): json is StoredKey {
  const value = json as Partial<StoredKey> | null;
  return (
    typeof value?.sha256 === 'string' &&
    /^[a-f0-9]{64}$/.test(value.sha256) &&
    typeof value.createdAt === 'string' &&
    !Number.isNaN(Date.parse(value.createdAt))
  );
}

/**
 * Clé de l'API de contenu (application de bureau).
 *
 * Une clé générée par le super admin remplace CONTENT_API_TOKEN : l'ancienne
 * clé cesse aussitôt de fonctionner. Seule l'empreinte SHA-256 est enregistrée
 * (<STORAGE_DIR>/content-api-key.json) : la clé n'est montrée qu'une fois.
 */
@Injectable()
export class ContentApiKey {
  private readonly file: string;
  private readonly queue = new SerialQueue();
  private cache: StoredState | undefined;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    this.file = join(config.storageDir, 'content-api-key.json');
  }

  async status(): Promise<ContentApiKeyStatus> {
    const stored = await this.stored();
    if (stored === 'damaged') return { source: 'damaged', createdAt: null };
    if (stored !== 'absent') {
      return { source: 'generated', createdAt: new Date(stored.createdAt) };
    }
    return {
      source: this.config.contentApiToken === null ? 'none' : 'environment',
      createdAt: null,
    };
  }

  /** Vrai si la clé présentée est la clé en vigueur (comparaison en temps constant). */
  async accepts(key: string): Promise<boolean> {
    const expected = this.expectedDigest(await this.stored());
    return expected !== null && timingSafeEqual(sha256(key), expected);
  }

  /** Nouvelle clé, en vigueur immédiatement ; renvoyée une seule fois. */
  async generate(): Promise<string> {
    const key = randomBytes(KEY_BYTES).toString('base64url');
    const stored: StoredKey = {
      sha256: sha256(key).toString('hex'),
      createdAt: new Date().toISOString(),
    };
    await this.queue.run(async () => {
      await writeJsonFile(this.file, stored);
      this.cache = stored;
    });
    return key;
  }

  /**
   * Empreinte attendue ; null : aucune clé acceptée. Un fichier abîmé ne
   * réactive jamais CONTENT_API_TOKEN, qu'une clé générée a peut-être révoqué.
   */
  private expectedDigest(stored: StoredState): Buffer | null {
    if (stored === 'damaged') return null;
    if (stored !== 'absent') return Buffer.from(stored.sha256, 'hex');
    const token = this.config.contentApiToken;
    return token === null ? null : sha256(token);
  }

  private async stored(): Promise<StoredState> {
    if (this.cache !== undefined) return this.cache;
    return this.queue.run(async () => {
      if (this.cache === undefined) {
        const json = await readJsonFile(this.file).catch(() => 'damaged');
        this.cache =
          json === null ? 'absent' : isStoredKey(json) ? json : 'damaged';
      }
      return this.cache;
    });
  }
}
