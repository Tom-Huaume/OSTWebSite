#!/usr/bin/env node
/**
 * Importe les projets du site historique (www.ouest-structures.com) :
 *   - data/projects.json : projets, types et matériaux (à committer) ;
 *   - public/images/projects/<slug>.jpg : vignettes 327×271 (à committer).
 * Les images des fiches (en-tête, galerie) ne sont que référencées : elles
 * sont téléchargées sur le serveur par deploy/fetch-project-media.mjs.
 *
 * Usage : npm run projects:import             (garde les vignettes existantes)
 *         npm run projects:import -- --force  (retélécharge les vignettes)
 *
 * Environ 370 pages sont lues, 4 à la fois : compter quelques minutes.
 */
import { mkdir, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDataset } from './legacy-projects/dataset.mjs';
import {
  parseCheckboxChoices,
  parseProjectCards,
  parseProjectPage,
  readFacetWpJson,
} from './legacy-projects/parse.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA_FILE = join(ROOT, 'data', 'projects.json');
const THUMBNAILS_DIR = join(ROOT, 'public', 'images', 'projects');
const SITE = 'https://www.ouest-structures.com';
const CONCURRENCY = 4;
const MAX_ATTEMPTS = 3;
const TIMEOUT_MS = 30_000;
const HEADERS = { 'User-Agent': 'OSTWebSite-projects-import' };

async function fetchWithRetry(url) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response;
    } catch (error) {
      if (attempt >= MAX_ATTEMPTS) {
        throw new Error(`${url} : ${error instanceof Error ? error.message : String(error)}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }
}

const fetchText = async (url) => (await fetchWithRetry(url)).text();

/** Exécute `task` sur chaque élément, au plus `CONCURRENCY` à la fois. */
async function mapConcurrent(items, task) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));
  return results;
}

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function writeAtomically(path, content) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.part`;
  await writeFile(temporary, content);
  await rename(temporary, path);
}

async function readListing() {
  const firstPage = await fetchText(`${SITE}/projets/`);
  const facetWp = readFacetWpJson(firstPage);
  const { pager, map } = facetWp.preload_data.settings;
  const pageNumbers = Array.from({ length: pager.total_pages - 1 }, (_, i) => i + 2);
  const otherPages = await mapConcurrent(pageNumbers, (page) =>
    fetchText(`${SITE}/projets/?fwp_paged=${page}`),
  );
  const cards = [firstPage, ...otherPages].flatMap(parseProjectCards);
  if (cards.length !== pager.total_rows) {
    throw new Error(`${cards.length} projets lus pour ${pager.total_rows} annoncés`);
  }
  return {
    cards,
    locations: new Map(
      map.locations.map((location) => [
        Number(location.post_id),
        { lat: location.position.lat, lng: location.position.lng },
      ]),
    ),
    typeChoices: parseCheckboxChoices(facetWp.preload_data.facets.projet_type),
    materialChoices: parseCheckboxChoices(facetWp.preload_data.facets.projet_materiaux),
  };
}

async function downloadThumbnails(cards, force) {
  let downloaded = 0;
  await mapConcurrent(cards, async (card) => {
    const destination = join(THUMBNAILS_DIR, `${card.slug}.jpg`);
    if (!force && (await exists(destination))) return;
    const response = await fetchWithRetry(card.thumbnailUrl);
    const type = response.headers.get('content-type') ?? '';
    if (!type.startsWith('image/')) {
      throw new Error(`type inattendu « ${type} » pour ${card.thumbnailUrl}`);
    }
    await writeAtomically(destination, Buffer.from(await response.arrayBuffer()));
    downloaded += 1;
  });
  return downloaded;
}

async function main() {
  const force = process.argv.includes('--force');

  console.log('Lecture du listing…');
  const listing = await readListing();
  console.log(`${listing.cards.length} projets, ${listing.locations.size} positions.`);

  console.log('Lecture des fiches projet…');
  let done = 0;
  const details = await mapConcurrent(listing.cards, async (card) => {
    const detail = parseProjectPage(await fetchText(`${SITE}/projet/${card.slug}/`));
    done += 1;
    if (done % 50 === 0) console.log(`  ${done}/${listing.cards.length}`);
    return [card.slug, detail];
  });

  const dataset = buildDataset({ ...listing, details: new Map(details) });
  await writeAtomically(
    DATA_FILE,
    `${JSON.stringify(
      { source: `${SITE}/projets/`, importedAt: new Date().toISOString(), ...dataset },
      null,
      2,
    )}\n`,
  );
  console.log(`Écrit : data/projects.json (${dataset.projects.length} projets).`);

  console.log('Vignettes…');
  const downloaded = await downloadThumbnails(listing.cards, force);
  console.log(`${downloaded} vignette(s) téléchargée(s) dans public/images/projects.`);
}

main().catch((error) => {
  console.error(`Import interrompu : ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
