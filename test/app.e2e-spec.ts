import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';

import { countOccurrences as count, createTestApp } from './helpers/app';

describe('Site (e2e)', () => {
  describe('configuration par défaut', () => {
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

    it('GET / intègre la carte des projets (MapLibre, sans clé)', async () => {
      const response = await request(app.getHttpServer()).get('/').expect(200);

      expect(response.text).toContain('data-projects-map');
      expect(response.text).toContain(
        'data-locations-url="/public/data/project-locations.json"',
      );
      expect(response.text).toContain('maplibre-gl@5.24.1/dist/maplibre-gl.js');
      expect(response.text).toContain('/public/scripts/project-maps.js');
      expect(response.text).toContain('/public/scripts/home-map.js');
      expect(response.text).not.toContain('maps.googleapis.com');
      // Adresses versionnées : jamais d'ancienne version en cache.
      expect(response.text).toMatch(
        /\/public\/stylesheets\/main\.css\?v=[\w-]+"/,
      );
      expect(response.text).toMatch(/\/public\/scripts\/site\.js\?v=[\w-]+"/);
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
});
