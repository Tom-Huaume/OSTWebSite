import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';

import { Project, ProjectCatalog } from '../src/projects/project.types';
import { countOccurrences, createTestApp } from './helpers/app';
import { fixtureCatalog } from './helpers/project-catalog';

/** Catalogue de 40 projets pour tester la pagination (18 par page). */
function largeCatalog(): ProjectCatalog {
  const base = fixtureCatalog();
  const projects: Project[] = Array.from({ length: 40 }, (_, index) => ({
    ...base.projects[index % base.projects.length],
    id: index + 1,
    slug: `projet-${index + 1}`,
    title: `Projet ${index + 1}`,
  }));
  return { ...base, projects };
}

describe('Projets (e2e)', () => {
  describe('avec la fixture', () => {
    let app: NestExpressApplication;

    beforeAll(async () => {
      app = await createTestApp();
    });

    afterAll(async () => {
      await app.close();
    });

    it('GET /projets/ affiche filtres et projets', async () => {
      const { text } = await request(app.getHttpServer())
        .get('/projets/')
        .expect(200)
        .expect('Content-Type', /html/);

      expect(text).toContain('<title>Projets - Ouest structures</title>');
      expect(text).toMatch(
        /class="main-nav__link is-current" href="\/projets\/"/,
      );
      expect(countOccurrences(text, 'class="project-card"')).toBe(4);
      expect(text).toContain('name="type" value="salles-multisports"');
      expect(text).toContain('<option value="TVK" >TVK</option>');
      expect(text).toContain('4 projets trouvés.');
      expect(text).toContain('/public/site/js/projects.js');
      expect(text).toContain('data-map-toggle');
      expect(text).toContain('name="lieu"');
    });

    it('filtre côté serveur (lien partageable)', async () => {
      const { text } = await request(app.getHttpServer())
        .get('/projets/?type=equipements-publics&materiau=beton-coule-en-place')
        .expect(200);

      expect(countOccurrences(text, 'class="project-card"')).toBe(1);
      expect(text).toContain('Musée Dobrée NANTES (44)');
      expect(text).toMatch(/value="equipements-publics" checked/);
    });

    it('accepte les anciens liens du site historique', async () => {
      const { text } = await request(app.getHttpServer())
        .get('/projets/?fwp_projet_type=748b6432189f15c97112f15ceadbd5f2')
        .expect(200);

      expect(countOccurrences(text, 'class="project-card"')).toBe(1);
    });

    it('annonce l’absence de résultat', async () => {
      const { text } = await request(app.getHttpServer())
        .get('/projets/?q=introuvable')
        .expect(200);

      expect(text).toContain('Aucun projet ne correspond à ces critères.');
    });

    it('échappe la recherche réaffichée', async () => {
      const { text } = await request(app.getHttpServer())
        .get('/projets/?q=%22%3E%3Cscript%3Ealert(1)%3C%2Fscript%3E')
        .expect(200);

      expect(text).not.toContain('<script>alert(1)</script>');
    });

    it('GET /projets/carte.json renvoie les marqueurs filtrés', async () => {
      const response = await request(app.getHttpServer())
        .get('/projets/carte.json?type=salles-multisports')
        .expect(200)
        .expect('Content-Type', /json/);

      expect(response.body).toEqual([
        {
          lat: 48.1781,
          lng: -2.7536,
          title: 'Vélodrome LOUDEAC (35)',
          href: '/projet/velodrome-loudeac-35/',
          thumbnail: '/public/images/projects/velodrome-loudeac-35.jpg',
        },
      ]);
    });

    it('l’accueil affiche les projets les plus récents et un lien local', async () => {
      const { text } = await request(app.getHttpServer()).get('/').expect(200);

      expect(countOccurrences(text, 'class="project-card"')).toBe(4);
      expect(text).toContain('href="/projets/"');
    });
  });

  describe('carte et recherche de lieu', () => {
    let app: NestExpressApplication;

    beforeAll(async () => {
      app = await createTestApp();
    });

    afterAll(async () => {
      await app.close();
    });

    it('propose la carte et la recherche de lieu', async () => {
      const { text } = await request(app.getHttpServer())
        .get('/projets/?lat=48.1&lng=-1.6&lieu=Rennes&rayon=50')
        .expect(200);

      expect(text).toContain('data-map-toggle');
      expect(text).toContain('data-markers-url="/projets/carte.json"');
      expect(text).toContain('/public/site/js/project-maps.js');
      expect(text).toContain('role="combobox"');
      expect(text).toContain('value="Rennes"');
      expect(text).toContain('<option value="50" selected>50 km</option>');
      expect(countOccurrences(text, 'class="project-card"')).toBe(1);
    });
  });

  describe('fiche projet', () => {
    let app: NestExpressApplication;

    beforeAll(async () => {
      app = await createTestApp();
    });

    afterAll(async () => {
      await app.close();
    });

    it('GET /projet/<slug>/ affiche la fiche complète', async () => {
      const { text } = await request(app.getHttpServer())
        .get('/projet/feval-rennes-35/')
        .expect(200)
        .expect('Content-Type', /html/);

      expect(text).toContain(
        '<title>Féval RENNES (35) - Ouest structures</title>',
      );
      expect(text).toMatch(
        /class="main-nav__link is-current" href="\/projets\/"/,
      );
      expect(text).toContain('<a href="/projets/">Projets</a>');
      expect(text).toContain(
        '<h1 class="project-heading__title">Féval RENNES (35)</h1>',
      );
      expect(text).toContain('src="/medias/2026/04/feval-1183x622.jpg"');
      expect(text).toContain('<a href="/projets/?architecte&#x3D;TVK">TVK</a>');
      expect(text).toContain('41 000 000€');
      expect(text).toContain('data-project-map');
      expect(text).toContain('maplibre-gl@5.24.1/dist/maplibre-gl.js');
      expect(countOccurrences(text, 'data-gallery-item')).toBe(2);
      expect(text).toContain('/public/site/js/project-page.js');
      expect(text).toContain('Plus de projets');
    });

    it('sans position ni galerie : ni carte ni MapLibre', async () => {
      const { text } = await request(app.getHttpServer())
        .get('/projet/maison-paille-cesson-35/')
        .expect(200);

      expect(text).not.toContain('data-project-map');
      expect(text).not.toContain('maplibre-gl');
      expect(text).not.toContain('Galerie');
    });

    it('les cartes de la liste mènent à la fiche locale', async () => {
      const { text } = await request(app.getHttpServer())
        .get('/projets/')
        .expect(200);

      expect(text).toContain('href="/projet/feval-rennes-35/"');
    });

    it('répond 404 pour un projet inconnu', async () => {
      await request(app.getHttpServer())
        .get('/projet/inconnu/')
        .expect(404)
        .expect('Content-Type', /json/);
    });

    it('affiche une page du site pour une adresse introuvable', async () => {
      for (const path of ['/projet/inconnu/', '/n/importe/quoi']) {
        const { text } = await request(app.getHttpServer())
          .get(path)
          .set('Accept', 'text/html,application/xhtml+xml,*/*;q=0.8')
          .expect(404)
          .expect('Content-Type', /html/);
        expect(text).toContain('Page introuvable</h1>');
        expect(text).toContain('href="/projets/"');
      }
    });

    it('redirige un média absent vers le site historique', async () => {
      await request(app.getHttpServer())
        .get('/medias/2026/04/feval-1.jpg')
        .expect(302)
        .expect(
          'Location',
          'https://www.ouest-structures.com/voy_content/uploads/2026/04/feval-1.jpg',
        );
      await request(app.getHttpServer())
        .get('/medias/2026/04/script.php')
        .expect(404);
    });
  });

  describe('pagination', () => {
    let app: NestExpressApplication;

    beforeAll(async () => {
      app = await createTestApp({ catalog: largeCatalog() });
    });

    afterAll(async () => {
      await app.close();
    });

    it('affiche 18 projets par page et des liens qui gardent les filtres', async () => {
      const { text } = await request(app.getHttpServer())
        .get('/projets/?type=tertiaire&page=1')
        .expect(200);

      // 10 projets « tertiaire » sur 40 : une seule page.
      expect(countOccurrences(text, 'class="project-card"')).toBe(10);
      expect(text).not.toContain('aria-label="Pagination des projets"');

      const all = await request(app.getHttpServer()).get('/projets/?page=2');
      expect(countOccurrences(all.text, 'class="project-card"')).toBe(18);
      // Handlebars encode « = » en « &#x3D; » dans les attributs (décodé par le navigateur).
      expect(all.text).toContain(
        'href="/projets/?page&#x3D;3" aria-label="Page 3"',
      );
      expect(all.text).toContain('aria-current="page" aria-label="Page 2"');
      expect(all.text).toContain(
        'href="/projets/" aria-label="Page précédente"',
      );

      const filtered = await request(app.getHttpServer()).get(
        '/projets/?materiau=structure-bois',
      );
      // 20 projets « structure bois » : 2 pages, le filtre est conservé.
      expect(filtered.text).toContain(
        'href="/projets/?materiau&#x3D;structure-bois&amp;page&#x3D;2"',
      );
    });
  });
});
