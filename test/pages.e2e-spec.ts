import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';

import { countOccurrences, createTestApp } from './helpers/app';

describe('Pages intérieures (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  async function getPage(path: string): Promise<string> {
    const response = await request(app.getHttpServer())
      .get(path)
      .expect(200)
      .expect('Content-Type', /html/);
    return response.text;
  }

  it.each([
    ['/equipe/', 'Equipe'],
    ['/competences/', 'Compétences'],
    ['/recrutement/', 'Recrutement'],
    ['/contact/', 'Contact'],
  ])('%s : titre, fil d’Ariane et navigation active', async (path, label) => {
    const html = await getPage(path);

    expect(html).toContain(`<title>${label} - Ouest structures</title>`);
    expect(html).toContain(`<span aria-current="page">${label}</span>`);
    expect(html).toMatch(
      new RegExp(`class="main-nav__link is-current" href="${path}"`),
    );
    // Le bandeau SEO n'apparaît que sur l'accueil.
    expect(html).not.toContain('site-footer__seo');
  });

  it('répond aussi sans la barre oblique finale', async () => {
    await request(app.getHttpServer()).get('/equipe').expect(200);
  });

  it('/equipe/ affiche les associés et responsables', async () => {
    const html = await getPage('/equipe/');

    expect(html).toContain('Associés &amp; responsables');
    expect(countOccurrences(html, 'class="team-card"')).toBe(6);
    expect(html).toContain('Jean-François Leblanc');
    expect(html).toContain('/public/images/team/equipe.jpg');
  });

  it('/competences/ liste les domaines d’intervention', async () => {
    const html = await getPage('/competences/');

    expect(html).toContain('Domaines d’interventions');
    expect(html).toContain('Modélisation BIM (format IFC et Revit)');
  });

  it('/recrutement/ affiche l’offre et l’adresse de candidature', async () => {
    const html = await getPage('/recrutement/');

    expect(html).toContain('Projeteur en béton armé H/F');
    expect(html).toContain('href="mailto:contact@ouest-structures.com"');
  });
});
