import { loadAppConfig } from '../config/app.config';
import { LinkResolver } from './link-resolver.service';

describe('LinkResolver', () => {
  const resolver = new LinkResolver(loadAppConfig({}));

  it.each([
    '/',
    '/projets/',
    '/projets/?type=tertiaire',
    '/equipe/',
    '/competences/',
    '/recrutement/',
    '/contact/',
  ])('garde en local la page migrée %s', (path) => {
    expect(resolver.resolve(path)).toBe(path);
  });

  it('envoie les autres pages vers le site historique', () => {
    expect(resolver.resolve('/projet/climax-angers-49/')).toBe(
      'https://www.ouest-structures.com/projet/climax-angers-49/',
    );
    expect(resolver.resolve('/plan-du-site/')).toBe(
      'https://www.ouest-structures.com/plan-du-site/',
    );
  });

  it('suit LEGACY_SITE_URL', () => {
    const custom = new LinkResolver(
      loadAppConfig({ LEGACY_SITE_URL: 'https://ancien.example.com/' }),
    );
    expect(custom.resolve('/mentions-legales/')).toBe(
      'https://ancien.example.com/mentions-legales/',
    );
  });

  it('remplace path par href sans toucher au reste', () => {
    expect(resolver.withHref({ label: 'Equipe', path: '/equipe/' })).toEqual({
      label: 'Equipe',
      href: '/equipe/',
    });
  });
});
