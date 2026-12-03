#!/usr/bin/env node
/**
 * Télécharge les médias des fiches projet (images d'en-tête et galeries)
 * référencés par data/projects.json dans le dossier `medias/`, depuis le
 * dossier uploads du site historique. Les fichiers déjà présents sont gardés :
 * le script peut être relancé sans risque (seuls les manquants sont lus).
 *
 * Sur le serveur, il est lancé en arrière-plan par launcher.cjs à chaque
 * démarrage ; en local : npm run media:fetch (facultatif, l'application
 * redirige vers le site historique les médias absents).
 *
 * Autonome (aucune dépendance) : il est déployé seul, à la racine du site.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
// Racine du site : à côté du script sur le serveur, dossier parent dans le dépôt.
const ROOT = existsSync(join(HERE, 'data', 'projects.json')) ? HERE : join(HERE, '..');
const CATALOG = join(ROOT, 'data', 'projects.json');
const MEDIA_DIR = join(ROOT, 'medias');
const LEGACY_SITE_URL = process.env.LEGACY_SITE_URL || 'https://www.ouest-structures.com/';
const UPLOADS_URL = new URL('voy_content/uploads/', LEGACY_SITE_URL);
const MEDIA_PATH = /^[\w-]+(?:\/[\w.-]+)*\.(?:jpe?g|png|gif|webp|bmp)$/i;
const CONCURRENCY = 4;
const MAX_ATTEMPTS = 3;
const TIMEOUT_MS = 60_000;
const HEADERS = { 'User-Agent': 'OSTWebSite-media-sync' };

const log = (...args) => console.log('[medias]', ...args);

async function exists(path) {
  try {
    return (await stat(path)).size > 0;
  } catch {
    return false;
  }
}

/** Chemins uniques des médias du catalogue, validés (ni absolus ni « .. »). */
async function readMediaPaths() {
  const catalog = JSON.parse(await readFile(CATALOG, 'utf8'));
  const paths = new Set();
  for (const project of catalog.projects) {
    for (const path of [project.heroImage, ...(project.gallery ?? [])]) {
      if (!path) continue;
      if (!MEDIA_PATH.test(path) || path.split('/').includes('..')) {
        throw new Error(`chemin de média refusé : ${path}`);
      }
      paths.add(path);
    }
  }
  return [...paths];
}

async function download(path) {
  const url = new URL(path, UPLOADS_URL);
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const type = response.headers.get('content-type') ?? '';
      if (!type.startsWith('image/')) throw new Error(`type inattendu « ${type} »`);
      const destination = join(MEDIA_DIR, ...path.split('/'));
      await mkdir(dirname(destination), { recursive: true });
      const temporary = `${destination}.part`;
      await writeFile(temporary, Buffer.from(await response.arrayBuffer()));
      await rename(temporary, destination);
      return;
    } catch (error) {
      if (attempt >= MAX_ATTEMPTS) throw new Error(`${url.href} : ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
    }
  }
}

async function main() {
  const paths = await readMediaPaths();
  const missing = [];
  for (const path of paths) {
    if (!(await exists(join(MEDIA_DIR, ...path.split('/'))))) missing.push(path);
  }
  if (missing.length === 0) {
    log(`${paths.length} médias, tous présents`);
    return;
  }
  log(`${missing.length} média(s) à télécharger sur ${paths.length}`);

  let done = 0;
  const failures = [];
  let next = 0;
  const worker = async () => {
    while (next < missing.length) {
      const path = missing[next++];
      try {
        await download(path);
      } catch (error) {
        failures.push(error.message);
      }
      done += 1;
      if (done % 200 === 0) log(`${done}/${missing.length}`);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  log(`terminé : ${missing.length - failures.length} téléchargé(s), ${failures.length} échec(s)`);
  failures.slice(0, 20).forEach((failure) => log(`  échec : ${failure}`));
  if (failures.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  log(`interrompu : ${error.message}`);
  process.exitCode = 1;
});
