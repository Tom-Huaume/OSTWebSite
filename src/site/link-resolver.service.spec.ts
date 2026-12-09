import { loadAppConfig } from '../config/app.config';
import { SitePageStore } from '../site-pages/site-page.store';
import { LinkResolver } from './link-resolver.service';

describe('LinkResolver', () => {
  const resolver = new LinkResolver(loadAppConfig({}));

  it.each([
    '/',
    '/projets/',
    '/projets/?type=tertiaire',
    '/equipe/',
    '/contact/',
    '/projet/climax-angers-49/',
  ])('garde en local la page migrée %s', (path) => {
    expect(resolver.resolve(path)).toBe(path);
  });

  it('garde en local les pages publiées de l’éditeur', () => {
    const pages = {
      publishedPage: (slug: string) =>
        slug === 'competences' ? ({ slug } as never) : null,
    } as unknown as SitePageStore;
    const withPages = new LinkResolver(loadAppConfig({}), pages);
    expect(withPages.resolve('/competences/')).toBe('/competences/');
    expect(withPages.resolve('/brouillon/')).toBe(
      'https://www.ouest-structures.com/brouillon/',
    );
  });

  it('envoie les autres pages vers le site historique', () => {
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
