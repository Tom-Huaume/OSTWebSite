import { loadAppConfig } from '../config/app.config';
import { publicFileExists } from '../../test/helpers/public-files';
import { LayoutService } from './layout.service';
import { DEFAULT_PAGES, withDefaultPages } from '../site-pages/default-pages';
import { SitePageStore } from '../site-pages/site-page.store';
import { LinkResolver } from './link-resolver.service';
import { SITE_ROUTES } from './site-routes';

describe('LayoutService', () => {
  const config = loadAppConfig({});
  const layout = new LayoutService(config, new LinkResolver(config));

  it('marque la page courante dans la navigation', () => {
    const { navigation } = layout.forPage(SITE_ROUTES.team, 'Equipe');

    expect(navigation.filter((item) => item.isCurrent)).toEqual([
      { label: 'Equipe', href: '/equipe/', isCurrent: true },
    ]);
    expect(navigation[0]).toEqual({
      label: 'Projets',
      href: '/projets/',
      isCurrent: false,
    });
  });

  it('insère les pages de l’éditeur affichées au menu avant Contact', () => {
    const data = withDefaultPages({ pages: [], imported: [] }, '2026-01-01');
    expect(data.imported).toEqual(DEFAULT_PAGES.map((page) => page.key));
    const store = {
      snapshot: () => data,
      publishedPage: (slug: string) =>
        data.pages.find((page) => page.slug === slug) ?? null,
    } as unknown as SitePageStore;
    const links = new LinkResolver(config, store);
    const { navigation } = new LayoutService(config, links, store).forSitePage(
      '/competences/',
      'Compétences',
    );

    expect(navigation.map((item) => item.label)).toEqual([
      'Projets',
      'Equipe',
      'Compétences',
      'Recrutement',
      'Contact',
    ]);
    expect(navigation.find((item) => item.isCurrent)?.href).toBe(
      '/competences/',
    );
  });

  it('construit le titre et le fil d’Ariane des pages intérieures', () => {
    const view = layout.forPage(SITE_ROUTES.contact, 'Contact');

    expect(view.title).toBe('Contact - Ouest structures');
    expect(view.breadcrumb).toEqual([
      { label: 'Accueil', href: '/' },
      { label: 'Contact', href: null },
    ]);
    expect(view.seoHeading).toBeNull();
    expect(view.footer.links[0]).toEqual({
      label: 'Contact',
      href: '/contact/',
    });
  });

  it("n'affiche aucune page comme courante sur l'accueil", () => {
    const view = layout.forHome('Titre', 'Bandeau');

    expect(view.navigation.some((item) => item.isCurrent)).toBe(false);
    expect(view.seoHeading).toBe('Bandeau');
  });

  it.each([
    '/public/images/logo.png',
    '/public/images/logo-white.png',
    '/public/images/favicon/favicon.png',
    '/public/images/favicon/favicon-48.png',
    '/public/images/favicon/favicon-144.png',
  ])('%s est présent dans public/', (url) => {
    expect(publicFileExists(url)).toBe(true);
  });
});
