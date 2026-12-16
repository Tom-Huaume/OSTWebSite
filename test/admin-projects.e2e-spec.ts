import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';

import { createTestApp } from './helpers/app';
import { TINY_PNG } from './helpers/images';
import { RecordingMailer } from './helpers/recording-mailer';

const PASSWORD = 'mot de passe de test solide';
const ORIGIN = 'http://127.0.0.1';
const SUPER = 'dev@ouest-structures.com';

describe('Administration des projets (e2e)', () => {
  let app: NestExpressApplication;
  let mailer: RecordingMailer;
  let agent: ReturnType<typeof request.agent>;

  const post = (path: string) =>
    agent.post(path).set('Origin', ORIGIN).set('Host', '127.0.0.1');

  beforeEach(async () => {
    mailer = new RecordingMailer();
    app = await createTestApp({ mailer });
    agent = request.agent(app.getHttpServer());
    await post('/admin/mot-de-passe/code')
      .type('form')
      .send({ email: SUPER })
      .expect(303);
    await post('/admin/mot-de-passe/nouveau')
      .type('form')
      .send({
        email: SUPER,
        code: mailer.lastCode(),
        password: PASSWORD,
        confirmation: PASSWORD,
      })
      .expect(303);
    await post('/admin/connexion')
      .type('form')
      .send({ email: SUPER, password: PASSWORD })
      .expect(303);
  });

  afterEach(async () => {
    await app.close();
  });

  it('est réservée aux administrateurs connectés', async () => {
    await request(app.getHttpServer())
      .get('/admin/projets')
      .expect(303)
      .expect('Location', '/admin/connexion?suite=%2Fadmin%2Fprojets');
  });

  it('liste les projets dans l’ordre du site, avec le menu Projets', async () => {
    const { text } = await agent.get('/admin/projets').expect(200);
    expect(text).toContain('href="/admin/projets" aria-current="page"');
    expect(text.indexOf('Féval RENNES (35)')).toBeLessThan(
      text.indexOf('Vélodrome'),
    );
    expect(text).toContain('Nouveau projet');
  });

  it('crée un projet avec vignette, galerie et catégories', async () => {
    await post('/admin/projets/nouveau')
      .field('title', 'École VITRÉ (35)')
      .field('year', '2025')
      .field('published', '1')
      .field('inProgress', '1')
      .field('position', '1')
      .field('types', 'tertiaire')
      .field('architects', 'TVK\nAtelier A')
      .field('lat', '48.12')
      .field('lng', '-1.2')
      .attach('thumbnail', TINY_PNG, 'vignette.png')
      .attach('galleryFiles', TINY_PNG, 'photo.png')
      .expect(303)
      .expect('Location', '/admin/projets?ok=ajoute#projet-ecole-vitre-35');

    const page = await agent.get('/projet/ecole-vitre-35/').expect(200);
    expect(page.text).toContain('École VITRÉ (35)');
    expect(page.text).toMatch(/\/uploads\/projects\/[a-f0-9-]{36}\.png/);
    expect(page.text).toContain('Atelier A');

    const list = await agent.get('/projets/').expect(200);
    // Premier de la liste publique.
    expect(list.text.indexOf('École VITRÉ (35)')).toBeLessThan(
      list.text.indexOf('Féval RENNES (35)'),
    );
  });

  it('exige une vignette et réaffiche les erreurs', async () => {
    const { text } = await post('/admin/projets/nouveau')
      .field('title', '')
      .field('year', '2025')
      .expect(400);
    expect(text).toContain('Le titre est obligatoire.');
    expect(text).toContain('Ajoutez une vignette.');
  });

  it('modifie un projet et peut changer son adresse', async () => {
    const form = await agent.get('/admin/projets/feval-rennes-35').expect(200);
    expect(form.text).toContain('value="Féval RENNES (35)"');

    await post('/admin/projets/feval-rennes-35')
      .field('title', 'Féval RENNES (35)')
      .field('slug', 'feval-rennes')
      .field('year', '2026')
      .field('published', '1')
      .field('cost', '42 000 000€')
      .field('types', 'tertiaire')
      .expect(303)
      .expect('Location', '/admin/projets/feval-rennes?ok=modifie');

    await agent.get('/projet/feval-rennes-35/').expect(404);
    const { text } = await agent.get('/projet/feval-rennes/').expect(200);
    expect(text).toContain('42 000 000€');
  });

  it('masque un projet du site public puis le republie', async () => {
    await post('/admin/projets/feval-rennes-35/publication')
      .type('form')
      .send({ publie: 'non' })
      .expect(303);
    await agent.get('/projet/feval-rennes-35/').expect(404);
    const list = await agent.get('/projets/').expect(200);
    expect(list.text).not.toContain('Féval RENNES (35)');

    // Aperçu réservé aux administrateurs ; un projet en ligne a sa vraie page.
    const preview = '/admin/projets/feval-rennes-35/apercu';
    const page = await agent.get(preview).expect(200);
    expect(page.text).toContain('Ce projet est masqué');
    expect(page.text).toContain('Féval RENNES (35)</h1>');
    const admin = await agent.get('/admin/projets').expect(200);
    expect(admin.text).toContain(`href="${preview}"`);
    await request(app.getHttpServer()).get(preview).expect(303);
    await agent
      .get('/admin/projets/maison-paille-cesson-35/apercu')
      .expect(303)
      .expect('Location', '/projet/maison-paille-cesson-35/');

    await post('/admin/projets/feval-rennes-35/publication')
      .type('form')
      .send({ publie: 'oui' })
      .expect(303);
    await agent.get('/projet/feval-rennes-35/').expect(200);
  });

  it('réordonne et supprime', async () => {
    await post('/admin/projets/maison-paille-cesson-35/deplacer')
      .type('form')
      .send({ sens: 'debut' })
      .expect(303);
    const home = await agent.get('/projets/').expect(200);
    expect(home.text.indexOf('maison-paille-cesson-35')).toBeLessThan(
      home.text.indexOf('feval-rennes-35'),
    );

    await post('/admin/projets/maison-paille-cesson-35/supprimer').expect(303);
    await agent.get('/projet/maison-paille-cesson-35/').expect(404);
    await agent.get('/admin/projets/maison-paille-cesson-35').expect(404);
  });

  it('répond sans redirection aux actions lancées par la liste (JSON)', async () => {
    await post('/admin/projets/velodrome-loudeac-35/deplacer')
      .send({ sens: 'haut' })
      .expect(204);
    await post('/admin/projets/velodrome-loudeac-35/publication')
      .send({ publie: 'non' })
      .expect(204);

    const { text } = await agent.get('/admin/projets').expect(200);
    expect(text.indexOf('projet-velodrome-loudeac-35')).toBeLessThan(
      text.indexOf('projet-feval-rennes-35'),
    );
    expect(text).toContain('Masqués <span data-count="masque">1</span>');
    await agent.get('/projet/velodrome-loudeac-35/').expect(404);
  });

  it('place un projet à côté d’un autre après un glisser-déposer', async () => {
    const order = async () => {
      const { text } = await agent.get('/admin/projets').expect(200);
      return [...text.matchAll(/data-slug="([^"]+)"/g)].map((m) => m[1]);
    };
    const initial = await order();
    const [first, second, third] = initial;

    await post(`/admin/projets/${first}/deplacer`)
      .send({ apres: third })
      .expect(204);
    expect((await order()).slice(0, 3)).toEqual([second, third, first]);

    await post(`/admin/projets/${first}/deplacer`)
      .send({ avant: second })
      .expect(204);
    expect(await order()).toEqual(initial);

    await post(`/admin/projets/${first}/deplacer`)
      .send({ avant: 'projet-inconnu' })
      .expect(404);
    await post(`/admin/projets/${first}/deplacer`).send({}).expect(404);
    expect(await order()).toEqual(initial);
  });

  it('gère l’introduction et les catégories', async () => {
    await post('/admin/projets/reglages/introduction')
      .type('form')
      .send({ intro: 'Nos références récentes.' })
      .expect(303);
    await post('/admin/projets/reglages/materiaux')
      .type('form')
      .send({ label: 'Pierre massive' })
      .expect(303);
    await post('/admin/projets/reglages/types/tertiaire')
      .type('form')
      .send({ label: 'Bureaux' })
      .expect(303);
    await post('/admin/projets/reglages/materiaux/paille/supprimer').expect(
      303,
    );

    const { text } = await agent.get('/projets/').expect(200);
    expect(text).toContain('Nos références récentes.');
    expect(text).toContain('Bureaux');
    expect(text).not.toContain('value="paille"');

    const settings = await agent.get('/admin/projets/reglages').expect(200);
    expect(settings.text).toContain('value="Pierre massive"');

    const duplicate = await post('/admin/projets/reglages/types')
      .type('form')
      .send({ label: 'bureaux' })
      .expect(400);
    expect(duplicate.text).toContain('existe déjà');
  });

  it('refuse une requête venue d’un autre site', async () => {
    await agent
      .post('/admin/projets/feval-rennes-35/supprimer')
      .set('Origin', 'https://pirate.example')
      .expect(403);
  });
});
