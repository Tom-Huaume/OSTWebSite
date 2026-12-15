import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';

import { createTestApp } from './helpers/app';
import { TINY_PNG } from './helpers/images';

const TOKEN = 'jeton-de-test-0123456789-abcdefghijklmnop';
const AUTH = `Bearer ${TOKEN}`;

interface ProjectResource {
  slug: string;
  title: string;
  published: boolean;
  affaireCode: string | null;
  position: number;
  thumbnail: string;
  gallery: string[];
  imageUrls: { thumbnail: string; gallery: string[] };
}

const PAYLOAD = {
  title: 'Collège Public MELESSE (35)',
  year: 2021,
  inProgress: false,
  published: true,
  mission: 'APD/PRO + EXE',
  cost: '12 000 000 €',
  description: 'Collège de 600 élèves.',
  thumbnail: '/public/images/projects/feval-rennes-35.jpg',
  heroImage: null,
  gallery: [],
  types: ['equipements-publics'],
  materials: ['beton-coule-en-place'],
  architects: ['Atelier A'],
  owners: ['Département 35'],
  contractors: [],
  location: { lat: 48.21, lng: -1.69 },
};

describe('API de contenu (e2e)', () => {
  let app: NestExpressApplication;
  const api = () => request(app.getHttpServer());

  beforeEach(async () => {
    app = await createTestApp({ env: { CONTENT_API_TOKEN: TOKEN } });
  });

  afterEach(async () => {
    await app.close();
  });

  it('refuse les appels sans jeton valide', async () => {
    await api().get('/api/v1/projets').expect(401);
    await api()
      .get('/api/v1/projets')
      .set('Authorization', 'Bearer mauvais-jeton')
      .expect(401);
  });

  describe('flux d’événements', () => {
    /** Lit le flux jusqu'à ce que `count` versions soient reçues. */
    const listen = async (count: number, afterFirst: () => Promise<void>) => {
      await app.listen(0, '127.0.0.1');
      const controller = new AbortController();
      const response = await fetch(`${await app.getUrl()}/api/v1/evenements`, {
        headers: { Authorization: AUTH },
        signal: controller.signal,
      });
      expect(response.headers.get('content-type')).toContain(
        'text/event-stream',
      );
      const reader = (response.body as ReadableStream<Uint8Array>).getReader();
      const decoder = new TextDecoder();
      let text = '';
      let started = false;
      const versions = () =>
        [...text.matchAll(/event: catalogue\n(?:.*\n)*?data: (.+)\n/g)].map(
          (match) => (JSON.parse(match[1]) as { version: string }).version,
        );
      while (versions().length < count) {
        const { value, done } = (await reader.read()) as {
          value?: Uint8Array;
          done: boolean;
        };
        if (done) break;
        text += decoder.decode(value, { stream: true });
        if (!started && versions().length === 1) {
          started = true;
          await afterFirst();
        }
      }
      controller.abort();
      return versions();
    };

    const version = async () => {
      const response = await api()
        .get('/api/v1/projets')
        .set('Authorization', AUTH);
      return (response.body as { version: string }).version;
    };

    it('exige le jeton', async () => {
      await api().get('/api/v1/evenements').expect(401);
    });

    it('annonce la version du catalogue, puis chaque changement', async () => {
      const before = await version();
      const received = await listen(2, async () => {
        await api()
          .put('/api/v1/projets/feval-rennes-35/affaire')
          .set('Authorization', AUTH)
          .send({ affaireCode: '21-487' })
          .expect(200);
      });
      const after = await version();

      expect(after).not.toBe(before);
      expect(received).toEqual([before, after]);
    });
  });

  it('est désactivée sans CONTENT_API_TOKEN', async () => {
    await app.close();
    app = await createTestApp();
    const response = await api()
      .get('/api/v1/projets')
      .set('Authorization', AUTH)
      .expect(503);
    expect((response.body as { message: string }).message).toContain(
      'CONTENT_API_TOKEN',
    );
  });

  it('liste tout le catalogue, projets masqués compris', async () => {
    const response = await api()
      .get('/api/v1/projets')
      .set('Authorization', AUTH)
      .expect(200);
    const body = response.body as {
      types: unknown[];
      projects: ProjectResource[];
    };
    expect(body.types.length).toBeGreaterThan(0);
    expect(body.projects[0].position).toBe(0);
    expect(body.projects[0].affaireCode).toBeNull();
    expect(body.projects[0].imageUrls.gallery[0]).toMatch(/feval-1\.jpg$/);
  });

  it('crée un projet relié à une affaire, puis le modifie', async () => {
    const created = await api()
      .post('/api/v1/projets')
      .set('Authorization', AUTH)
      .send({ project: PAYLOAD, affaireCode: '21-407', position: 0 })
      .expect(201);
    const project = created.body as ProjectResource;
    expect(project.slug).toBe('college-public-melesse-35');
    expect(project.affaireCode).toBe('21-407');
    expect(project.position).toBe(0);
    expect((created.body as { url: string }).url).toBe(
      '/projet/college-public-melesse-35/',
    );

    // Page publique en ligne.
    await api().get('/projet/college-public-melesse-35/').expect(200);

    // Même titre : slug libre suivant ; même affaire : refus.
    const duplicate = await api()
      .post('/api/v1/projets')
      .set('Authorization', AUTH)
      .send({ project: PAYLOAD, affaireCode: '21-407' })
      .expect(400);
    expect((duplicate.body as { message: string }).message).toContain('21-407');

    const updated = await api()
      .put('/api/v1/projets/college-public-melesse-35')
      .set('Authorization', AUTH)
      .send({
        project: { ...PAYLOAD, title: 'Collège MELESSE', published: false },
      })
      .expect(200);
    expect((updated.body as ProjectResource).title).toBe('Collège MELESSE');
    // Le lien avec l'affaire est conservé par la modification.
    expect((updated.body as ProjectResource).affaireCode).toBe('21-407');
    await api().get('/projet/college-public-melesse-35/').expect(404);
  });

  it("enregistre l'ordre des projets, sauf s'il a changé entre-temps", async () => {
    const order = async () => {
      const response = await api()
        .get('/api/v1/projets')
        .set('Authorization', AUTH)
        .expect(200);
      return (response.body as { projects: ProjectResource[] }).projects.map(
        (project) => project.slug,
      );
    };
    const send = (slugs: unknown, previousSlugs: unknown) =>
      api()
        .put('/api/v1/projets/ordre')
        .set('Authorization', AUTH)
        .send({ slugs, previousSlugs });

    const before = await order();
    const after = [...before].reverse();
    await api().put('/api/v1/projets/ordre').send({}).expect(401);
    await send(after, before).expect(204);
    expect(await order()).toEqual(after);

    // Ordre de départ périmé : rien n'est écrasé.
    const conflict = await send(before, before).expect(409);
    expect((conflict.body as { message: string }).message).toContain(
      'actualisez',
    );
    await send(after.slice(1), after).expect(400);
    await send('feval', after).expect(400);
    expect(await order()).toEqual(after);
  });

  it('relie et délie un projet existant', async () => {
    const linked = await api()
      .put('/api/v1/projets/feval-rennes-35/affaire')
      .set('Authorization', AUTH)
      .send({ affaireCode: '26-223' })
      .expect(200);
    expect((linked.body as ProjectResource).affaireCode).toBe('26-223');

    await api()
      .put('/api/v1/projets/velodrome-loudeac-35/affaire')
      .set('Authorization', AUTH)
      .send({ affaireCode: '26-223' })
      .expect(400);
    await api()
      .put('/api/v1/projets/feval-rennes-35/affaire')
      .set('Authorization', AUTH)
      .send({ affaireCode: 'pas un code' })
      .expect(400);

    const unlinked = await api()
      .put('/api/v1/projets/feval-rennes-35/affaire')
      .set('Authorization', AUTH)
      .send({ affaireCode: null })
      .expect(200);
    expect((unlinked.body as ProjectResource).affaireCode).toBeNull();
    await api()
      .put('/api/v1/projets/inconnu/affaire')
      .set('Authorization', AUTH)
      .send({ affaireCode: null })
      .expect(404);
  });

  it('importe des images, les utilise et supprime celles qui ne servent plus', async () => {
    const upload = async () =>
      (
        await api()
          .post('/api/v1/images')
          .set('Authorization', AUTH)
          .attach('image', TINY_PNG, 'photo.png')
          .expect(201)
      ).body as { ref: string; url: string };
    const first = await upload();
    const second = await upload();
    expect(first.ref).toMatch(/^\/uploads\/projects\/[a-f0-9-]{36}\.png$/);

    await api()
      .post('/api/v1/projets')
      .set('Authorization', AUTH)
      .send({
        project: { ...PAYLOAD, thumbnail: first.ref, gallery: [second.ref] },
      })
      .expect(201);
    await api().get(first.url).expect(200);

    // Image utilisée : suppression refusée.
    await api()
      .delete('/api/v1/images')
      .query({ ref: first.ref })
      .set('Authorization', AUTH)
      .expect(400);

    // La galerie est vidée : l'image importée est supprimée du serveur.
    await api()
      .put('/api/v1/projets/college-public-melesse-35')
      .set('Authorization', AUTH)
      .send({ project: { ...PAYLOAD, thumbnail: first.ref, gallery: [] } })
      .expect(200);
    await api().get(second.url).expect(404);

    // Image importée puis abandonnée : supprimable.
    const orphan = await upload();
    await api()
      .delete('/api/v1/images')
      .query({ ref: orphan.ref })
      .set('Authorization', AUTH)
      .expect(204);
    await api().get(orphan.url).expect(404);
  });

  it('refuse des données invalides avec un message lisible', async () => {
    const response = await api()
      .post('/api/v1/projets')
      .set('Authorization', AUTH)
      .send({ project: { ...PAYLOAD, year: 1200 } })
      .expect(400);
    expect((response.body as { message: string }).message).toContain('year');

    await api()
      .post('/api/v1/projets')
      .set('Authorization', AUTH)
      .send({ project: { ...PAYLOAD, types: ['inconnu'] } })
      .expect(400);
    await api()
      .post('/api/v1/projets')
      .set('Authorization', AUTH)
      .send({ project: { ...PAYLOAD, thumbnail: 'https://ailleurs.fr/x.jpg' } })
      .expect(400);
  });
});
