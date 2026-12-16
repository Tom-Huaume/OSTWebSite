import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';

import { createTestApp } from './helpers/app';
import { TINY_PNG } from './helpers/images';
import { RecordingMailer } from './helpers/recording-mailer';

const PASSWORD = 'mot de passe de test solide';
const ORIGIN = 'http://127.0.0.1';
const SUPER = 'dev@ouest-structures.com';

type Settings = Record<string, unknown>;

describe('Réglages des pages Accueil et Contact, apparence du site (e2e)', () => {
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

  const decode = (raw: string) =>
    raw
      .replace(/&quot;/g, '"')
      .replace(/&#x27;/g, "'")
      .replace(/&#x3D;/g, '=')
      .replace(/&#x60;/g, '`')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');

  async function editor(
    page: 'accueil' | 'contact' | 'apparence',
  ): Promise<{ value: Settings; version: string }> {
    const { text } = await agent.get(`/admin/site/${page}`).expect(200);
    const value = JSON.parse(
      decode(/data-value="([^"]*)"/.exec(text)![1]),
    ) as Settings;
    const config = JSON.parse(
      decode(/data-config="([^"]*)"/.exec(text)![1]),
    ) as { version: string };
    return { value, version: config.version };
  }

  it('est réservé aux administrateurs connectés', async () => {
    await request(app.getHttpServer())
      .get('/admin/site/accueil')
      .expect(303)
      .expect('Location', '/admin/connexion?suite=%2Fadmin%2Fsite%2Faccueil');
    await agent.get('/admin/site/inconnue').expect(404);
  });

  it('prévisualise puis enregistre l’accueil (sections masquées comprises)', async () => {
    const { value, version } = await editor('accueil');
    const intro = { title: 'Ingénierie structure', text: 'Nouveau texte.' };
    const show = { ...(value.show as object), news: false, map: false };

    const preview = await post('/admin/site/accueil/apercu')
      .send({ settings: { ...value, intro, show } })
      .expect(200);
    const { html } = preview.body as { html: string };
    expect(html).toContain('Ingénierie structure');
    expect(html).not.toContain('Actualités');

    // L'aperçu ne modifie pas le site.
    expect((await agent.get('/').expect(200)).text).toContain('Actualités');

    await post('/admin/site/accueil/enregistrer')
      .send({ settings: { ...value, intro, show }, version })
      .expect(200);
    const home = await agent.get('/').expect(200);
    expect(home.text).toContain('Ingénierie structure');
    expect(home.text).not.toContain('Actualités');
    expect(home.text).not.toContain('data-projects-map');
    expect(home.text).not.toContain('home-map.js');
  });

  it('refuse une modification concurrente et un lien douteux', async () => {
    const { value, version } = await editor('accueil');
    await post('/admin/site/accueil/enregistrer')
      .send({ settings: value, version })
      .expect(200);
    await post('/admin/site/accueil/enregistrer')
      .send({ settings: value, version })
      .expect(409);

    const slides = (value.slides as { path: string }[]).map((slide) => ({
      ...slide,
      path: 'javascript:alert(1)',
    }));
    const invalid = await post('/admin/site/accueil/apercu')
      .send({ settings: { ...value, slides } })
      .expect(400);
    expect((invalid.body as { message: string }).message).toContain(
      'adresse invalide',
    );
  });

  it('importe une photo de diaporama', async () => {
    const upload = await post('/admin/site/images')
      .attach('image', TINY_PNG, 'photo.png')
      .expect(200);
    const src = (upload.body as { src: string }).src;
    expect(src).toMatch(/^\/uploads\/site\/[a-f0-9-]{36}\.png$/);

    const { value, version } = await editor('accueil');
    const slides = [
      { title: 'Nouveau', path: '/projets/', imageSrc: src },
      ...(value.slides as object[]),
    ];
    await post('/admin/site/accueil/enregistrer')
      .send({ settings: { ...value, slides }, version })
      .expect(200);
    expect((await agent.get('/').expect(200)).text).toContain(`src="${src}"`);
  });

  it('règle la page Contact, le destinataire et les agences du pied de page', async () => {
    const { value, version } = await editor('contact');
    const offices = [
      {
        name: 'Agence de Brest',
        addressLines: ['1 rue du Port', '29200 Brest'],
        phone: '02 98 00 00 00',
        email: 'brest@ouest-structures.com',
      },
    ];
    await post('/admin/site/contact/enregistrer')
      .send({
        version,
        settings: {
          ...value,
          title: 'Écrivez-nous',
          intro: 'Un **projet** ?',
          confirmation: 'Bien reçu !',
          recipient: 'projets@ouest-structures.com',
          showOffices: true,
          offices,
        },
      })
      .expect(200);

    const page = await agent.get('/contact/').expect(200);
    expect(page.text).toContain(
      '<title>Écrivez-nous - Ouest structures</title>',
    );
    expect(page.text).toContain('Un <strong>projet</strong> ?');
    expect(page.text).toContain('Nos agences');
    expect(page.text).toContain('href="tel:02 98 00 00 00"');

    // Pied de page de tout le site.
    const team = await agent.get('/equipe/').expect(200);
    expect(team.text).toContain('Agence de Brest');
    expect(team.text).not.toContain('Siège de Rennes');

    // Le formulaire écrit au nouveau destinataire.
    await post('/contact/')
      .type('form')
      .send({
        firstName: 'Marie',
        lastName: 'Durand',
        email: 'marie@example.com',
        message: 'Bonjour',
        consent: '1',
      })
      .expect(303);
    expect(mailer.sent.at(-1)?.to).toBe('projets@ouest-structures.com');
    const sent = await agent.get('/contact/?envoye=1').expect(200);
    expect(sent.text).toContain('Bien reçu !');
  });

  it('propose les pages Accueil et Contact dans le menu et la liste des pages', async () => {
    const { text } = await agent.get('/admin/pages').expect(200);
    expect(text).toContain('href="/admin/site/accueil"');
    expect(text).toContain('href="/admin/site/contact"');
    expect(text).toContain('href="/admin/site/apparence"');
  });

  it('applique l’apparence à tout le site (variables CSS, logo, icône)', async () => {
    // Avant tout réglage : variables de tokens.css seules, images d'origine.
    const before = await agent.get('/equipe/').expect(200);
    expect(before.text).toContain('/public/site/css/tokens.css');
    expect(before.text).toContain('<style id="theme"></style>');
    expect(before.text).toContain('src="/public/images/logo.png"');

    const { value, version } = await editor('apparence');
    const colors = { ...(value.colors as object), secondary: '#ff6600' };
    const typography = { ...(value.typography as object), font: 'georgia' };
    const shapes = { ...(value.shapes as object), buttonRadius: 12 };

    const preview = await post('/admin/site/apparence/apercu')
      .send({ settings: { ...value, colors, typography, shapes } })
      .expect(200);
    const body = preview.body as {
      css: string;
      logoSrc: string;
      typekitHref: string | null;
    };
    expect(body.css).toContain('--color-secondary:#ff6600');
    expect(body.typekitHref).toBeNull();
    // L'aperçu ne modifie pas le site.
    expect((await agent.get('/').expect(200)).text).not.toContain('#ff6600');

    const upload = await post('/admin/site/images')
      .attach('image', TINY_PNG, 'logo.png')
      .expect(200);
    const logo = (upload.body as { src: string }).src;
    await post('/admin/site/apparence/enregistrer')
      .send({
        settings: { ...value, colors, typography, shapes, logo, favicon: logo },
        version,
      })
      .expect(200);

    for (const path of ['/', '/projets/', '/contact/', '/competences/']) {
      const { text } = await agent.get(path).expect(200);
      expect(text).toContain('--color-secondary:#ff6600');
      expect(text).toContain('--radius-button:12px');
      expect(text).toContain(`src="${logo}"`);
      expect(text).toContain(`<link rel="icon" href="${logo}" />`);
      // Police de l'appareil : Adobe Fonts n'est plus chargé.
      expect(text).not.toContain('use.typekit.net');
    }
    await agent.get(logo).expect(200);

    // Retour au logo d'origine : l'image importée est supprimée.
    const next = await editor('apparence');
    await post('/admin/site/apparence/enregistrer')
      .send({
        settings: { ...next.value, logo: null, favicon: null },
        version: next.version,
      })
      .expect(200);
    expect((await agent.get('/').expect(200)).text).toContain(
      'src="/public/images/logo.png"',
    );
    await agent.get(logo).expect(404);
  });

  it('refuse une apparence invalide', async () => {
    const { value } = await editor('apparence');
    const colors = { ...(value.colors as object), primary: 'red;}' };
    const invalid = await post('/admin/site/apparence/apercu')
      .send({ settings: { ...value, colors } })
      .expect(400);
    expect((invalid.body as { message: string }).message).toContain(
      'Couleur du texte',
    );
    await post('/admin/site/apparence/apercu')
      .send({ settings: { ...value, logo: 'https://exemple.com/x.png' } })
      .expect(400);
  });

  it('place le menu Apparence dans la rubrique Réglages', async () => {
    const menu = await agent.get('/admin/equipe').expect(200);
    expect(menu.text).toMatch(
      /admin-sidebar__heading">Réglages<\/p>\s*<a class="admin-nav-link" href="\/admin\/site\/apparence"/,
    );
    // Éditeur plein écran : choix de la page affichée dans l'aperçu.
    const { text } = await agent.get('/admin/site/apparence').expect(200);
    expect(text).toContain('Apparence du site');
    expect(text).toContain('<option value="/projets/">Projets</option>');
    expect(text).toContain('<option value="/competences/">');
  });
});
