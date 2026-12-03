'use strict';
/*
 * Lanceur pour l'hébergement Node.js Infomaniak.
 *
 * Infomaniak ne propose pas d'API pour redémarrer un site Node.js. Ce petit
 * script est donc la commande de démarrage du site (`node launcher.cjs`) :
 *  - il lance l'application (dist/main.js par défaut, ou APP_ENTRY) ;
 *  - il la relance si elle plante ;
 *  - il la redémarre quand le fichier .deploy-version change (écrit en
 *    dernier par le workflow GitHub Actions) ;
 *  - avant de (re)démarrer, il lance `npm ci --omit=dev` si
 *    package-lock.json a changé depuis la dernière installation ;
 *  - il charge le fichier .env du dossier s'il existe (variables propres au
 *    serveur, jamais versionnées ni envoyées par le déploiement) ;
 *  - à chaque démarrage, il télécharge en arrière-plan les médias des fiches
 *    projet manquants (fetch-project-media.mjs, dossier medias/ hors Git).
 */
const { spawn, spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const ENTRY = process.env.APP_ENTRY || 'dist/main.js';
const MARKER = path.join(ROOT, '.deploy-version');
const LOCKFILE = path.join(ROOT, 'package-lock.json');
const LOCK_HASH = path.join(ROOT, 'node_modules', '.launcher-lock-hash');
const ENV_FILE = path.join(ROOT, '.env');
const MEDIA_SCRIPT = path.join(ROOT, 'fetch-project-media.mjs');
const POLL_MS = 5000;
const KILL_TIMEOUT_MS = 10000;

let child = null;
let shuttingDown = false;
let restartRequested = false;
let crashCount = 0;
let relaunchTimer = null;
let currentVersion = readMarker();
let mediaSync = null;

function log(...args) {
  console.log('[launcher]', new Date().toISOString(), ...args);
}

function readMarker() {
  try {
    return fs.readFileSync(MARKER, 'utf8').trim();
  } catch {
    return '';
  }
}

function sha256(file) {
  try {
    return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  } catch {
    return '';
  }
}

function loadEnvFile() {
  if (!fs.existsSync(ENV_FILE)) return;
  // Les variables déjà définies (Manager Infomaniak) restent prioritaires.
  process.loadEnvFile(ENV_FILE);
  log('variables chargées depuis .env');
}

function ensureDependencies() {
  const hash = sha256(LOCKFILE);
  if (!hash) return;
  let previous = '';
  try {
    previous = fs.readFileSync(LOCK_HASH, 'utf8').trim();
  } catch {
    /* première exécution */
  }
  if (previous === hash) return;

  log('package-lock.json a changé : npm ci --omit=dev');
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const result = spawnSync(npm, ['ci', '--omit=dev', '--no-audit', '--no-fund'], {
    cwd: ROOT,
    stdio: 'inherit',
    env: process.env,
  });
  if (result.status === 0) {
    fs.writeFileSync(LOCK_HASH, hash);
    log('dépendances à jour');
  } else {
    log(`npm ci a échoué (code ${result.status}) ; on démarre avec les dépendances existantes`);
  }
}

/** Télécharge les médias manquants, sans bloquer ni retarder l'application. */
function syncMedia() {
  if (mediaSync || shuttingDown || !fs.existsSync(MEDIA_SCRIPT)) return;
  log('synchronisation des médias en arrière-plan');
  mediaSync = spawn(process.execPath, [MEDIA_SCRIPT], { cwd: ROOT, stdio: 'inherit', env: process.env });
  mediaSync.on('error', (err) => {
    log('synchronisation des médias impossible :', err.message);
    mediaSync = null;
  });
  mediaSync.on('exit', (code) => {
    log(`synchronisation des médias terminée (code ${code})`);
    mediaSync = null;
  });
}

function start() {
  relaunchTimer = null;
  if (shuttingDown) return;
  ensureDependencies();
  log(`démarrage de ${ENTRY} (version ${currentVersion || 'inconnue'})`);
  const startedAt = Date.now();
  child = spawn(process.execPath, [ENTRY], { cwd: ROOT, stdio: 'inherit', env: process.env });

  child.on('error', (err) => log('impossible de lancer le processus :', err.message));
  child.on('exit', (code, signal) => {
    child = null;
    if (shuttingDown) return;
    if (restartRequested) {
      restartRequested = false;
      crashCount = 0;
      start();
      return;
    }
    crashCount = Date.now() - startedAt > 60000 ? 1 : crashCount + 1;
    const delay = Math.min(30000, 1000 * 2 ** (crashCount - 1));
    log(`l'application s'est arrêtée (code ${code}, signal ${signal}) ; relance dans ${delay} ms`);
    relaunchTimer = setTimeout(start, delay);
  });
}

function restart() {
  if (relaunchTimer) {
    clearTimeout(relaunchTimer);
    start();
    return;
  }
  if (!child) {
    start();
    return;
  }
  restartRequested = true;
  const proc = child;
  proc.kill('SIGTERM');
  setTimeout(() => {
    if (child === proc) proc.kill('SIGKILL');
  }, KILL_TIMEOUT_MS).unref();
}

setInterval(() => {
  const version = readMarker();
  if (version && version !== currentVersion) {
    log(`nouvelle version détectée : ${version}`);
    currentVersion = version;
    restart();
    syncMedia();
  }
}, POLL_MS);

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    shuttingDown = true;
    if (mediaSync) mediaSync.kill(sig);
    if (!child) process.exit(0);
    child.once('exit', () => process.exit(0));
    child.kill(sig);
    setTimeout(() => process.exit(0), KILL_TIMEOUT_MS).unref();
  });
}

loadEnvFile();
start();
syncMedia();
