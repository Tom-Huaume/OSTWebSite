import { readFileSync } from 'fs';
import {
  publicFileExists,
  publicFilePath,
} from '../../test/helpers/public-files';
import { HOME_CONTENT } from './home.content';

describe('HOME_CONTENT', () => {
  const imageUrls = [
    ...HOME_CONTENT.slides.map((slide) => slide.imageSrc),
    ...HOME_CONTENT.projects.items.map((project) => project.image.src),
    HOME_CONTENT.keywords.associations.badge.image.src,
    '/public/images/markers/marker-single.png',
    '/public/images/markers/marker-cluster.png',
  ];

  it.each(imageUrls)(
    '%s est présent dans public/ (npm run assets:fetch)',
    (url) => {
      expect(publicFileExists(url)).toBe(true);
    },
  );

  it('utilise des chemins internes au site pour les liens', () => {
    const paths = [...HOME_CONTENT.slides, ...HOME_CONTENT.projects.items].map(
      (item) => item.path,
    );

    paths.forEach((path) => expect(path.startsWith('/')).toBe(true));
  });

  it('fournit des positions de projets valides pour la carte', () => {
    const file = publicFilePath('/public/data/project-locations.json');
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
