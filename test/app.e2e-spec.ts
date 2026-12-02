import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';

import { countOccurrences as count, createTestApp } from './helpers/app';

describe('Site (e2e)', () => {
  describe('sans clé Google Maps', () => {
    let app: NestExpressApplication;

    beforeAll(async () => {
      app = await createTestApp();
    });

    afterAll(async () => {
      await app.close();
    });

    it('GET / affiche la page d’accueil complète', async () => {
      const response = await request(app.getHttpServer())
        .get('/')
        .expect(200)
        .expect('Content-Type', /html/);
      const html = response.text;

      expect(html).toContain('<html lang="fr">');
      expect(html).toContain(
        '<title>Ouest Structures,Bureau d&#x27;études structure (béton armé, bois et métal)</title>',
      );
      expect(html).toContain('https://use.typekit.net/rpo1yyp.css');
      expect(count(html, 'data-carousel-slide')).toBe(8);
      // Projets les plus récents du catalogue (4 dans la fixture de test).
      expect(count(html, 'class="project-card"')).toBe(4);
      expect(html).toContain('href="/equipe/"');
      expect(html).toContain('href="/projets/"');
      expect(html).toContain(
        'href="https://www.ouest-structures.com/plan-du-site/"',
      );
      expect(html).toContain('Bureau d’études structure');
      expect(html).toContain('Actualités');
      expect(html).toContain('En quelques mots');
      expect(html).toContain('Agence de Quimper');
      expect(html).toContain(
        '<h1>Bureau d&#x27;études Structures Rennes Nantes Paris Quimper</h1>',
      );
    });

    it('GET / affiche un message à la place de la carte', async () => {
      const response = await request(app.getHttpServer()).get('/').expect(200);

      expect(response.text).toContain('projects-map__fallback');
      expect(response.text).not.toContain('data-projects-map');
      expect(response.text).not.toContain('markerclusterer');
    });

    it('sert les fichiers statiques', async () => {
      const response = await request(app.getHttpServer())
        .get('/public/data/project-locations.json')
        .expect(200);

      expect(
        (response.body as { locations: unknown[] }).locations.length,
      ).toBeGreaterThan(0);
      await request(app.getHttpServer())
        .get('/public/stylesheets/main.css')
        .expect(200);
      await request(app.getHttpServer())
        .get('/public/scripts/site.js')
        .expect(200);
    });

    it('/hello (GET)', () => {
      return request(app.getHttpServer())
        .get('/hello')
        .expect(200)
        .expect('Hello World!');
    });

    it("n'annonce pas Express", async () => {
      const response = await request(app.getHttpServer()).get('/hello');
      expect(response.headers['x-powered-by']).toBeUndefined();
    });
  });

  describe('avec une clé Google Maps', () => {
    let app: NestExpressApplication;

    beforeAll(async () => {
      app = await createTestApp({ env: { GOOGLE_MAPS_API_KEY: 'test-key' } });
    });

    afterAll(async () => {
      await app.close();
    });

    it('GET / intègre la carte des projets', async () => {
      const response = await request(app.getHttpServer()).get('/').expect(200);

      expect(response.text).toContain('data-api-key="test-key"');
      expect(response.text).toContain('@googlemaps/markerclusterer@2.6.2');
      expect(response.text).toContain('/public/scripts/home-map.js');
    });
  });
});
