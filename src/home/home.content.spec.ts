import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { HOME_CONTENT } from './home.content';

const ROOT_DIR = join(__dirname, '..', '..');

/** /public/images/x.jpg → <racine>/public/images/x.jpg */
function toFilePath(publicUrl: string): string {
  return join(ROOT_DIR, ...publicUrl.split('/').filter(Boolean));
}

describe('HOME_CONTENT', () => {
  const imageUrls = [
    ...HOME_CONTENT.slides.map((slide) => slide.imageSrc),
    ...HOME_CONTENT.projects.items.map((project) => project.image.src),
    HOME_CONTENT.keywords.associations.badge.image.src,
    '/public/images/logo.png',
    '/public/images/logo-white.png',
    '/public/images/markers/marker-single.png',
    '/public/images/markers/marker-cluster.png',
    '/public/images/favicon/favicon.png',
    '/public/images/favicon/favicon-48.png',
    '/public/images/favicon/favicon-144.png',
  ];

  it.each(imageUrls)(
    '%s est présent dans public/ (npm run assets:fetch)',
    (url) => {
      expect(existsSync(toFilePath(url))).toBe(true);
    },
  );

  it('utilise des chemins internes au site pour les liens', () => {
    const paths = [
      ...HOME_CONTENT.navigation,
      ...HOME_CONTENT.slides,
      ...HOME_CONTENT.projects.items,
      ...HOME_CONTENT.footer.links,
    ].map((item) => item.path);

    paths.forEach((path) => expect(path.startsWith('/')).toBe(true));
  });

  it('fournit des positions de projets valides pour la carte', () => {
    const file = toFilePath('/public/data/project-locations.json');
    const data = JSON.parse(readFileSync(file, 'utf8')) as {
      locations: unknown;
    };

    expect(Array.isArray(data.locations)).toBe(true);
    const locations = data.locations as unknown[];
    expect(locations.length).toBeGreaterThan(0);
    locations.forEach((location) => {
      expect(location).toEqual([expect.any(Number), expect.any(Number)]);
    });
  });
});
