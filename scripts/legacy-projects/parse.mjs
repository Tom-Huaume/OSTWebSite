/**
 * Lecture des pages HTML du WordPress historique (www.ouest-structures.com).
 * Fonctions pures, sans dépendance : utilisables par Node comme par un
 * navigateur (pour les tester sur les vraies pages).
 */

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…',
  ndash: '–', mdash: '—', laquo: '«', raquo: '»', euro: '€', deg: '°',
};

/** Caractères invisibles (séparateurs, espaces de largeur nulle) à retirer. */
const INVISIBLE_CHARACTERS = /[\u200b-\u200d\u2060-\u2064\ufeff]/g;

/** Décode les entités HTML (numériques et nommées courantes). */
export function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const value = code[1].toLowerCase() === 'x'
        ? parseInt(code.slice(2), 16)
        : parseInt(code.slice(1), 10);
      return Number.isNaN(value) ? match : String.fromCodePoint(value);
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
}

/** Texte brut d'un fragment HTML : <br> → saut de ligne, balises retirées. */
export function htmlToText(html) {
  // Les retours à la ligne du code source ne sont que des espaces en HTML.
  const text = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\s+/g, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(text)
    .replace(INVISIBLE_CHARACTERS, '')
    .split('\n')
    .map((line) => line.replace(/[ \t\r ]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Objet `window.FWP_JSON` (FacetWP) embarqué dans une page de listing. */
export function readFacetWpJson(html) {
  const marker = 'window.FWP_JSON = ';
  const start = html.indexOf(marker);
  if (start === -1) throw new Error('FWP_JSON introuvable dans la page');
  const end = html.indexOf('\n', start);
  const json = html.slice(start + marker.length, end).trim().replace(/;$/, '');
  return JSON.parse(json);
}

/** Cartes projet d'une page de listing, dans l'ordre d'affichage. */
export function parseProjectCards(html) {
  const cards = [];
  const pattern =
    /<a href="https:\/\/www\.ouest-structures\.com\/projet\/([^/"]+)\/" class="projet__card[^"]*">([\s\S]*?)<\/a>/g;
  for (const [, slug, body] of html.matchAll(pattern)) {
    const image = body.match(/<img[^>]*\ssrc="([^"]+)"/);
    const title = body.match(/<h[23] class="projet__title">([\s\S]*?)<\/h[23]>/);
    cards.push({
      slug,
      title: title ? htmlToText(title[1]) : null,
      thumbnailUrl: image ? image[1] : null,
      inProgress: /<span class="wip">/.test(body),
    });
  }
  return cards;
}

/** Choix d'une facette à cases (types, matériaux) : [{ slug, label }]. */
export function parseCheckboxChoices(facetHtml) {
  const pattern =
    /<div class="facetwp-checkbox[^"]*" data-value="([^"]+)">([\s\S]*?)<span class="facetwp-counter">/g;
  return [...facetHtml.matchAll(pattern)].map(([, slug, label]) => ({
    slug,
    label: htmlToText(label),
  }));
}

/** Rubriques « listInfo » d'une fiche projet : titre → HTML du contenu. */
function readInfoBlocks(html) {
  const blocks = new Map();
  const pattern =
    /<div class="listInfo--title">\s*([\s\S]*?)\s*<\/div>\s*<div class="listInfo--infos">([\s\S]*?)<\/div>/g;
  for (const [, title, content] of html.matchAll(pattern)) {
    blocks.set(htmlToText(title), content);
  }
  return blocks;
}

/** Noms listés dans une rubrique (liens ou texte séparé par des virgules). */
function readNames(content) {
  if (!content) return [];
  const links = [...content.matchAll(/<a [^>]*>([\s\S]*?)<\/a>/g)].map(([, name]) =>
    htmlToText(name),
  );
  const names = links.length > 0 ? links : htmlToText(content).split(/\s*,\s*/);
  return [...new Set(names.filter(Boolean))];
}


/** Dossier des médias WordPress : les chemins importés lui sont relatifs. */
export const UPLOADS_URL = 'https://www.ouest-structures.com/voy_content/uploads/';

/** Chemin relatif au dossier des médias (« 2026/04/photo.jpg »). */
function toUploadPath(url) {
  const decoded = decodeEntities(url.trim());
  if (!decoded.startsWith(UPLOADS_URL)) {
    throw new Error(`média hors du dossier uploads : ${decoded}`);
  }
  const path = decoded.slice(UPLOADS_URL.length);
  if (!/^[\w\-./]+$/.test(path) || path.split('/').includes('..')) {
    throw new Error(`chemin de média inattendu : ${path}`);
  }
  return path;
}

/** Image d'en-tête (1183×622) de la fiche, ou null. */
function readHeroImage(html) {
  const match = html.match(
    /class="heading--projet--image" style="background-image:\s*url\(([^)]+)\)/,
  );
  return match ? toUploadPath(match[1].replace(/^['"]|['"]$/g, '')) : null;
}

/** Photos de la galerie (lien de la visionneuse), dans l'ordre, sans doublon. */
function readGallery(html) {
  const pattern = /<a href="([^"]+)" class="fancybox image"/g;
  return [...new Set([...html.matchAll(pattern)].map(([, url]) => toUploadPath(url)))];
}

/** Fiche projet : identifiant, année, mission, intervenants, catégories, texte. */
export function parseProjectPage(html) {
  const postId = html.match(/\bpostid-(\d+)\b/);
  if (!postId) throw new Error('identifiant WordPress (postid-…) introuvable');

  const heading = html.match(
    /<div class="heading--projet--content">[\s\S]*?<h1>([\s\S]*?)<\/h1>([\s\S]*?)<\/div>/,
  );
  // Le paragraphe d'introduction n'est pas refermé dans le HTML d'origine.
  const intro = heading ? heading[2].match(/<p>([\s\S]*?)(?:<\/p>|$)/) : null;
  const blocks = readInfoBlocks(html);
  const yearText = blocks.has('Année') ? htmlToText(blocks.get('Année')) : '';
  const year = /^\d{4}$/.test(yearText) ? Number(yearText) : null;
  const mission = blocks.has('Mission Ouest Structures')
    ? htmlToText(blocks.get('Mission Ouest Structures'))
    : null;
  const cost = blocks.has('Cout de construction')
    ? htmlToText(blocks.get('Cout de construction'))
    : null;

  return {
    id: Number(postId[1]),
    title: heading ? htmlToText(heading[1]) : null,
    description: intro ? htmlToText(intro[1]) : '',
    year,
    mission: mission || null,
    cost: cost || null,
    heroImage: readHeroImage(html),
    gallery: readGallery(html),
    architects: readNames(blocks.get('Architectes')),
    owners: readNames(blocks.get("Maitres d'ouvrage")),
    contractors: readNames(blocks.get('Entreprise')),
    // Libellés : les identifiants des liens ne correspondent pas toujours aux
    // valeurs des filtres (ex. « Publiée dans la presse »).
    typeLabels: readNames(blocks.get('Type de projet')),
    materialLabels: readNames(blocks.get('Matériaux & Techniques')),
  };
}
