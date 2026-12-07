import { randomBytes, scrypt, timingSafeEqual } from 'crypto';

/** Paramètres scrypt (≈16 Mo de mémoire, ~50 ms) : coûteux à attaquer. */
const PARAMS = { N: 16384, r: 8, p: 1 } as const;
const KEY_LENGTH = 64;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, PARAMS, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

/** « scrypt$<sel>$<empreinte> » en base64url ; le mot de passe n'est jamais stocké. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [scheme, salt, expected] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !expected) return false;
  const key = await derive(password, Buffer.from(salt, 'base64url'));
  const reference = Buffer.from(expected, 'base64url');
  return reference.length === key.length && timingSafeEqual(reference, key);
}
