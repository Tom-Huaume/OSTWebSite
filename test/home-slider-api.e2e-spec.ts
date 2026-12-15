import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';

import { SiteSettingsStore } from '../src/site-settings/site-settings.store';
import { createTestApp } from './helpers/app';
import { listenVersions } from './helpers/events';
import { TINY_PNG } from './helpers/images';

const TOKEN = 'jeton-de-test-0123456789-abcdefghijklmnop';
const AUTH = `Bearer ${TOKEN}`;

interface Slide {
  title: string;
  path: string;
  imageSrc: string;
}

interface Slider {
  version: string;
  visible: boolean;
  maxSlides: number;
  slides: Slide[];
}

describe('API du diaporama de l’accueil (e2e)', () => {
  let app: NestExpressApplication;
  const api = () => request(app.getHttpServer());

  beforeEach(async () => {
    app = await createTestApp({ env: { CONTENT_API_TOKEN: TOKEN } });
  });

  afterEach(async () => {
    await app.close();
  });

  const read = async () =>
    (
      await api()
        .get('/api/v1/accueil/diaporama')
        .set('Authorization', AUTH)
        .expect(200)
    ).body as Slider;

  const send = (body: object) =>
    api()
      .put('/api/v1/accueil/diaporama')
      .set('Authorization', AUTH)
      .send(body);

  const upload = async () =>
    (
      (
        await api()
          .post('/api/v1/accueil/images')
          .set('Authorization', AUTH)
          .attach('image', TINY_PNG, 'photo.png')
          .expect(201)
      ).body as { ref: string }
    ).ref;

  const discard = (ref: string) =>
    api()
      .delete('/api/v1/accueil/images')
      .query({ ref })
      .set('Authorization', AUTH);

  it('exige le jeton', async () => {
    await api().get('/api/v1/accueil/diaporama').expect(401);
    await api().put('/api/v1/accueil/diaporama').send({}).expect(401);
    await api().post('/api/v1/accueil/images').expect(401);
    await api().delete('/api/v1/accueil/images').expect(401);
  });

  it('remplace le diaporama sans toucher au reste de l’accueil', async () => {
    const before = await read();
    expect(before).toMatchObject({ visible: true, maxSlides: 12 });
    expect(before.slides).toHaveLength(8);

    const imageSrc = await upload();
    const slides = [
      { title: 'Nouveau projet à la une', path: '/projet/x/', imageSrc },
      ...before.slides.slice(1).reverse(),
    ];
    const response = await send({
      visible: true,
      slides,
      previousVersion: before.version,
    }).expect(200);
    const after = response.body as Slider;
    expect(after.slides).toEqual(slides);
    expect(after.version).not.toBe(before.version);
    expect(await read()).toEqual(after);

    const home = (await api().get('/').expect(200)).text;
    expect(home).toContain('Nouveau projet à la une');
    expect(home).toContain(`src="${imageSrc}"`);
    expect(home).toContain('Actualités');

    // Masqué : plus de diaporama sur l'accueil, diapositives conservées.
    await send({
      visible: false,
      slides,
      previousVersion: after.version,
    }).expect(200);
    expect((await api().get('/').expect(200)).text).not.toContain(
      'data-carousel-slide',
    );
    expect((await read()).slides).toHaveLength(slides.length);
  });

  it('n’écrase pas une modification faite entre-temps', async () => {
    const before = await read();
    const body = { visible: true, slides: before.slides.slice(2) };
    await send({ ...body, previousVersion: before.version }).expect(200);
    const conflict = await send({
      visible: true,
      slides: before.slides,
      previousVersion: before.version,
    }).expect(409);
    expect((conflict.body as { message: string }).message).toContain(
      'actualisez',
    );
    expect((await read()).slides).toHaveLength(6);
  });

  it('un autre réglage de l’accueil ne change pas la version du diaporama', async () => {
    const before = await read();
    await app.get(SiteSettingsStore).update('home', (home) => ({
      ...home,
      intro: { ...home.intro, title: 'Autre titre' },
    }));
    expect((await read()).version).toBe(before.version);
  });

  it('supprime les photos qui ne servent plus', async () => {
    const before = await read();
    const ref = await upload();
    await api().get(ref).expect(200);
    const saved = (
      await send({
        visible: true,
        slides: [{ title: 'A', path: '/projets/', imageSrc: ref }],
        previousVersion: before.version,
      }).expect(200)
    ).body as Slider;

    await discard(ref).expect(400); // utilisée
    await discard('/public/images/slides/feval-rennes.jpg').expect(400);
    await send({
      visible: true,
      slides: before.slides,
      previousVersion: saved.version,
    }).expect(200);
    await api().get(ref).expect(404);

    const unused = await upload();
    await discard(unused).expect(204);
    await api().get(unused).expect(404);
  });

  it('refuse des données invalides avec un message lisible', async () => {
    const { version: previousVersion, slides } = await read();
    const message = async (body: object) => {
      const response = await send({
        visible: true,
        slides,
        previousVersion,
        ...body,
      }).expect(400);
      return (response.body as { message: string }).message;
    };
    expect(await message({ visible: 'oui' })).toContain('visible');
    expect(await message({ slides: 'x' })).toContain('slides');
    expect(await message({ previousVersion: 3 })).toContain('previousVersion');
    expect(await message({ slides: [{ ...slides[0], title: '' }] })).toContain(
      'Diapositive 1, titre',
    );
    expect(
      await message({ slides: [{ ...slides[0], path: 'javascript:x' }] }),
    ).toContain('adresse invalide');
    expect(
      await message({
        slides: [{ ...slides[0], imageSrc: 'https://ailleurs.fr/x.jpg' }],
      }),
    ).toContain('image invalide');
    expect(
      await message({ slides: Array.from({ length: 13 }, () => slides[0]) }),
    ).toContain('12');
  });

  it('annonce les changements, y compris ceux de l’administration', async () => {
    const before = await read();
    const received = await listenVersions(
      app,
      AUTH,
      'diaporama',
      2,
      async () => {
        // Même chemin que l'éditeur « Page d'accueil » de l'administration.
        const store = app.get(SiteSettingsStore);
        const { home } = await store.get();
        await store.save(
          'home',
          { ...home, slides: home.slides.slice(1) },
          null,
        );
      },
    );
    expect(received).toEqual([before.version, (await read()).version]);
    expect(received[1]).not.toBe(received[0]);
  });
});
