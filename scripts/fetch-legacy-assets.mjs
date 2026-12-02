#!/usr/bin/env node
/**
 * Récupère depuis www.ouest-structures.com les images utilisées par la page
 * d'accueil et les enregistre dans public/images/ (à committer ensuite).
 *
 * Usage : npm run assets:fetch            (ignore les fichiers déjà présents)
 *         npm run assets:fetch -- --force (retélécharge tout)
 */
import { mkdir, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const IMAGES_DIR = join(ROOT, 'public', 'images');
const UPLOADS = 'https://www.ouest-structures.com/voy_content/uploads';
const THEME = 'https://www.ouest-structures.com/voy_content/themes/ouest-structures/img';
const TIMEOUT_MS = 30_000;

/** Chemin local (relatif à public/images) → URL d'origine. */
const ASSETS = {
  'logo.png': `${UPLOADS}/2022/04/OST-Logotype-VECTORIEL-300x105.png`,
  'logo-white.png': `${THEME}/logo-blanc.png`,
  'pro-paille.jpg': `${UPLOADS}/2023/09/proPaille.jpg`,
  'markers/marker-single.png': `${THEME}/icons/marker_single.png`,
  'markers/marker-cluster.png': `${THEME}/icons/marker_circle.png`,
  'favicon/favicon.png': `${UPLOADS}/2021/01/favicon.png`,
  'favicon/favicon-48.png': `${UPLOADS}/2021/01/fav-48.png`,
  'favicon/favicon-144.png': `${UPLOADS}/2021/01/fav-144.png`,

  'slides/emergence-triangle-alma-rennes.jpg': `${UPLOADS}/2023/09/21-487_cUF1Gpg9GUi7vMXi0L29A-1183x750.jpg`,
  'slides/la-ruche-via-silva-rennes.jpg': `${UPLOADS}/2025/02/24-981_0IEM5Ms3sEWmzZgv1Oow3w.jpg`,
  'slides/kerniol-vannes.jpg': `${UPLOADS}/2025/09/24-938_4xemPPFaoEW7HmsTPEIIlQ-1183x750.jpg`,
  'slides/lycee-saint-joseph-savenay.jpg': `${UPLOADS}/2024/04/P1540_EXX2fOCRD0eL5h1zgZRfuA.jpg`,
  'slides/college-melesse.jpg': `${UPLOADS}/2022/02/21-407_ZfjMgyotLU6ccgteFiu1aA.jpg`,
  'slides/ecole-davout-paris.jpg': `${UPLOADS}/2023/02/21-493_58CVtoXHpE2uinTduGWX2g.jpg`,
  'slides/velodrome-loudeac.jpg': `${UPLOADS}/2022/04/22-537_8XxVXGVAEkiEoHDSJlAuxQ.jpg`,
  'slides/feval-rennes.jpg': `${UPLOADS}/2026/04/26-223_TxAffPSe702HWlbabfi9Ag-1183x622.jpg`,

  'projects/feval-rennes.jpg': `${UPLOADS}/2026/04/26-223_TxAffPSe702HWlbabfi9Ag-327x271.jpg`,
  'projects/laboratoire-mathstic-villetaneuse.jpg': `${UPLOADS}/2025/09/24-952_PBlhEuyoYUu4OHQchxPaw-327x271.jpg`,
  'projects/la-ruche-via-silva-rennes.jpg': `${UPLOADS}/2025/02/24-981_0IEM5Ms3sEWmzZgv1Oow3w-327x271.jpg`,
  'projects/kerniol-vannes.jpg': `${UPLOADS}/2025/09/24-938_4xemPPFaoEW7HmsTPEIIlQ-327x271.jpg`,
  'projects/complexe-sportif-chateau-gontier.jpg': `${UPLOADS}/2025/09/24-955_hvk5QlnQj0eCcD5FgPQF3Q-327x271.jpg`,
  'projects/pole-enfance-cintre.jpg': `${UPLOADS}/2024/04/23-835_JyS93jothUuuXvLod8aryA-327x271.jpg`,
  'projects/lycee-saint-joseph-savenay.jpg': `${UPLOADS}/2024/04/P1540_EXX2fOCRD0eL5h1zgZRfuA-327x271.jpg`,
  'projects/depot-bus-rennes.jpg': `${UPLOADS}/2025/09/23-785_C2fBpLxk6kmqzoWDk2xqAw-327x271.jpg`,
  'projects/climax-angers.jpg': `${UPLOADS}/2024/01/23-781_LfnAmK1VTUSD0bC1dvN6wQ-327x271.jpg`,
  'projects/velodrome-loudeac.jpg': `${UPLOADS}/2022/04/22-537_8XxVXGVAEkiEoHDSJlAuxQ-327x271.jpg`,
  'projects/tribune-stade-vannes.jpg': `${UPLOADS}/2023/02/22-589_6119fehX0ayVWP3n57GA-327x271.jpg`,
  'team/equipe.jpg': `${UPLOADS}/2026/10/Petit-groupe-2-HtDef-1183x750.jpg`,
  'team/jean-francois-leblanc.jpg': `${UPLOADS}/2023/10/photo_7-e1697529987165-327x271.jpg`,
  'team/hubert-duret.jpg': `${UPLOADS}/2023/10/photo_21-327x271.jpg`,
  'team/stephane-brebion.jpg': `${UPLOADS}/2023/10/photo_9-327x271.jpg`,
  'team/alexis-autret.jpg': `${UPLOADS}/2025/07/Alexis-HtDef-max-3-327x271.jpg`,
  'team/florian-coriou.jpg': `${UPLOADS}/2025/07/FLORIAN-HtDef-max-1-327x271.jpg`,
  'team/leo-birien.jpg': `${UPLOADS}/2025/07/Leo-HtDef-max-1-327x271.jpg`,

  'projects/tresor-banque-de-france-lorient.jpg': `${UPLOADS}/2024/01/22-586_82F0JjLOi0KkDcqHDpGwhQ-327x271.jpg`,
};

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function download(url, destination) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'OSTWebSite-assets-import' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} pour ${url}`);
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.startsWith('image/')) {
    throw new Error(`Type inattendu « ${contentType} » pour ${url}`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  await mkdir(dirname(destination), { recursive: true });
  // Écriture atomique : pas de fichier tronqué en cas d'interruption.
  const temporary = `${destination}.part`;
  await writeFile(temporary, bytes);
  await rename(temporary, destination);
  return bytes.length;
}

async function main() {
  const force = process.argv.includes('--force');
  let failures = 0;

  for (const [localPath, url] of Object.entries(ASSETS)) {
    const destination = join(IMAGES_DIR, localPath);
    const label = relative(ROOT, destination);
    if (!force && (await exists(destination))) {
      console.log(`= ${label} (déjà présent)`);
      continue;
    }
    try {
      const size = await download(url, destination);
      console.log(`+ ${label} (${Math.round(size / 1024)} Ko)`);
    } catch (error) {
      failures += 1;
      console.error(`! ${label} : ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  if (failures > 0) {
    console.error(`${failures} image(s) en échec.`);
    process.exit(1);
  }
  console.log('Toutes les images sont en place.');
}

await main();
