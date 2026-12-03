/**
 * Assemblage du jeu de données des projets à partir des éléments lus sur le
 * site historique. Fonction pure : aucune entrée/sortie.
 */

/** Normalise un libellé pour comparer « ★ Publiée… » et « Publiée… ». */
function labelKey(label) {
  return label.normalize('NFC').replace(/[★\s]+/g, ' ').trim().toLowerCase();
}

function mapLabelsToSlugs(labels, choices, facetName, projectSlug) {
  const bySlug = new Map(choices.map((choice) => [labelKey(choice.label), choice.slug]));
  return labels.map((label) => {
    const slug = bySlug.get(labelKey(label));
    if (!slug) {
      throw new Error(`« ${label} » (${facetName}) inconnu pour le projet ${projectSlug}`);
    }
    return slug;
  });
}

/**
 * @param {object} input
 * @param {Array<{slug, title, thumbnailUrl, inProgress}>} input.cards ordre du listing
 * @param {Map<string, object>} input.details fiche lue par slug
 * @param {Map<number, {lat:number, lng:number}>} input.locations par identifiant
 * @param {Array<{slug, label}>} input.typeChoices
 * @param {Array<{slug, label}>} input.materialChoices
 */
export function buildDataset({ cards, details, locations, typeChoices, materialChoices }) {
  const seen = new Set();
  const projects = cards.map((card) => {
    if (seen.has(card.slug)) throw new Error(`projet en double : ${card.slug}`);
    seen.add(card.slug);
    const detail = details.get(card.slug);
    if (!detail) throw new Error(`fiche manquante : ${card.slug}`);
    if (detail.year === null) throw new Error(`année manquante : ${card.slug}`);

    return {
      id: detail.id,
      slug: card.slug,
      title: card.title ?? detail.title,
      inProgress: card.inProgress,
      year: detail.year,
      mission: detail.mission,
      cost: detail.cost,
      description: detail.description,
      heroImage: detail.heroImage,
      gallery: detail.gallery,
      types: mapLabelsToSlugs(detail.typeLabels, typeChoices, 'type', card.slug),
      materials: mapLabelsToSlugs(detail.materialLabels, materialChoices, 'matériau', card.slug),
      architects: detail.architects,
      owners: detail.owners,
      contractors: detail.contractors,
      location: locations.get(detail.id) ?? null,
    };
  });

  return {
    types: typeChoices,
    materials: materialChoices,
    projects,
  };
}
