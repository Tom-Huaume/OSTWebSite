import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';

import { createTestApp } from './helpers/app';
import { TINY_PNG } from './helpers/images';
import { RecordingMailer } from './helpers/recording-mailer';

const PASSWORD = 'mot de passe de test solide';
const ORIGIN = 'http://127.0.0.1';
const SUPER = 'dev@ouest-structures.com';

interface EditorPage {
  title: string;
  slug: string;
  published: boolean;
  showInMenu: boolean;
  menuLabel: string;
  heading: { style: string; intro: string; image: string | null };
  blocks: Record<string, unknown>[];
}

describe('Pages créées avec l’éditeur (e2e)', () => {
  let app: NestExpressApplication;
  let agent: ReturnType<typeof request.agent>;

  const post = (path: string) =>
    agent.post(path).set('Origin', ORIGIN).set('Host', '127.0.0.1');

  beforeEach(async () => {
    const mailer = new RecordingMailer();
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

  /** Crée une page et renvoie son identifiant. */
  async function createPage(title = 'Nos engagements'): Promise<string> {
    const { headers } = await post('/admin/pages')
      .type('form')
      .send({ title })
      .expect(303);
    const id = /\/admin\/pages\/([\w-]+)$/.exec(headers.location)?.[1];
    if (!id) throw new Error(`redirection inattendue : ${headers.location}`);
    return id;
  }

  async function editorState(
    id: string,
  ): Promise<{ page: EditorPage; version: string }> {
    const { text } = await agent.get(`/admin/pages/${id}`).expect(200);
    const decode = (raw: string) =>
      raw
        .replace(/&quot;/g, '"')
        .replace(/&#x27;/g, "'")
        .replace(/&#x3D;/g, '=')
        .replace(/&#x60;/g, '`')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');
    const page = JSON.parse(
      decode(/data-page="([^"]*)"/.exec(text)![1]),
    ) as EditorPage;
    const config = JSON.parse(
      decode(/data-config="([^"]*)"/.exec(text)![1]),
    ) as {
      version: string;
    };
    return { page, version: config.version };
  }

  it('est réservé aux administrateurs connectés', async () => {
    await request(app.getHttpServer())
      .get('/admin/pages')
      .expect(303)
      .expect('Location', '/admin/connexion?suite=%2Fadmin%2Fpages');
  });

  it('crée une page en brouillon, invisible sur le site', async () => {
    const id = await createPage();
    const list = await agent.get('/admin/pages').expect(200);
    expect(list.text).toContain('Nos engagements');
    expect(list.text).toContain('Brouillon');

    const editor = await agent.get(`/admin/pages/${id}`).expect(200);
    expect(editor.text).toContain('data-page-editor');
    expect(editor.text).toContain('page-editor.js');
    // Plein écran : pas de menu latéral.
    expect(editor.text).not.toContain('admin-sidebar');

    await agent.get('/nos-engagements/').expect(404);
    const preview = await agent.get(`/admin/pages/${id}/apercu`).expect(200);
    expect(preview.text).toContain('Nos engagements');
    const canvas = await agent.get(`/admin/pages/${id}/canevas`).expect(200);
    expect(canvas.text).toContain('data-canvas-root');
  });

  it('rend le contenu pour le canvas et signale les erreurs', async () => {
    const id = await createPage();
    const { page } = await editorState(id);
    const rendered = await post(`/admin/pages/${id}/rendu`)
      .send({
        page: {
          ...page,
          blocks: [{ type: 'text', id: 'b1', text: 'Un **texte**' }],
        },
      })
      .expect(200);
    const { html } = rendered.body as { html: string };
    expect(html).toContain('<strong>texte</strong>');
    expect(html).toContain('data-block-id="b1"');

    const invalid = await post(`/admin/pages/${id}/rendu`)
      .send({ page: { ...page, slug: 'contact' } })
      .expect(400);
    expect((invalid.body as { message: string }).message).toContain('réservée');
  });

  it('enregistre, publie dans le menu et sert la page à son adresse', async () => {
    const id = await createPage();
    const { page, version } = await editorState(id);
    const upload = await post('/admin/pages/images')
      .attach('image', TINY_PNG, 'photo.png')
      .expect(200);
    const src = (upload.body as { src: string }).src;
    expect(src).toMatch(/^\/uploads\/pages\/[a-f0-9-]{36}\.png$/);

    const saved = await post(`/admin/pages/${id}/enregistrer`)
      .send({
        version,
        page: {
          ...page,
          published: true,
          showInMenu: true,
          menuLabel: 'Engagements',
          heading: { style: 'image', intro: 'Notre démarche', image: src },
          blocks: [
            { type: 'heading', text: 'Matériaux', level: 2 },
            { type: 'text', text: '- Bois\n- Béton bas carbone' },
            { type: 'gallery', title: 'Chantiers', images: [src] },
            { type: 'button', label: 'Nous écrire', url: '/contact/' },
            { type: 'projects', title: 'Réalisations', count: 3 },
          ],
        },
      })
      .expect(200);
    expect((saved.body as { publicUrl: string }).publicUrl).toBe(
      '/nos-engagements/',
    );

    const { text } = await agent.get('/nos-engagements/').expect(200);
    expect(text).toContain('<title>Nos engagements - Ouest structures</title>');
    expect(text).toContain('Notre démarche');
    expect(text).toContain(`src="${src}"`);
    expect(text).toContain('<li>Béton bas carbone</li>');
    expect(text).toContain('href="/contact/"');
    expect(text).toContain('project-card');
    expect(text).toContain('project-page.js');
    // Repères de l'éditeur absents du site public.
    expect(text).not.toContain('data-block-id');

    // Lien du menu, avant Contact, sur toutes les pages.
    const home = await agent.get('/equipe/').expect(200);
    const nav = home.text.slice(home.text.indexOf('main-nav__list'));
    expect(nav.indexOf('Engagements')).toBeGreaterThan(-1);
    expect(nav.indexOf('Engagements')).toBeLessThan(nav.indexOf('>Contact<'));
  });

  it('reprend Compétences et Recrutement comme pages modifiables', async () => {
    const list = await agent.get('/admin/pages').expect(200);
    expect(list.text).toContain('/competences/');
    expect(list.text).toContain('/recrutement/');

    const { page, version } = await editorState('competences');
    await post('/admin/pages/competences/enregistrer')
      .send({ version, page: { ...page, menuLabel: 'Savoir-faire' } })
      .expect(200);
    const home = await agent.get('/').expect(200);
    expect(home.text).toContain('>Savoir-faire<');
  });

  it('affiche vidéo, citation, chiffres, questions, bandeau et disposition', async () => {
    const id = await createPage();
    const { page, version } = await editorState(id);
    await post(`/admin/pages/${id}/enregistrer`)
      .send({
        version,
        page: {
          ...page,
          published: true,
          blocks: [
            {
              type: 'video',
              url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
              caption: 'Chantier',
              layout: { width: 'wide', background: 'dark', spacing: 'large' },
            },
            { type: 'quote', text: 'Une équipe réactive.', author: 'Client' },
            {
              type: 'stats',
              items: [
                { value: '30', label: 'Collaborateurs' },
                { value: '4', label: 'Agences' },
              ],
              layout: { align: 'center' },
            },
            { type: 'faq', items: [{ question: 'Où ?', answer: 'Rennes' }] },
            {
              type: 'callout',
              title: 'Un projet ?',
              buttonLabel: 'Écrire',
              buttonUrl: '/contact/',
            },
          ],
        },
      })
      .expect(200);

    const { text } = await agent.get('/nos-engagements/').expect(200);
    expect(text).toContain(
      'src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel&#x3D;0"',
    );
    expect(text).toContain(
      'site-block--w-wide site-block--bg site-block--bg-dark site-block--space-large',
    );
    expect(text).toContain('site-block--center');
    expect(text).toContain('Une équipe réactive.');
    expect(text).toContain('<details class="site-faq__item" >');
    expect(text).toContain('class="btn btn--white" href="/contact/"');
  });

  it('refuse d’écraser une modification faite entre-temps', async () => {
    const id = await createPage();
    const { page, version } = await editorState(id);
    await post(`/admin/pages/${id}/enregistrer`)
      .send({ version, page: { ...page, title: 'Première' } })
      .expect(200);
    const conflict = await post(`/admin/pages/${id}/enregistrer`)
      .send({ version, page: { ...page, title: 'Seconde' } })
      .expect(409);
    expect((conflict.body as { message: string }).message).toContain(
      'modifiée par ailleurs',
    );
  });

  it('échappe tout contenu saisi', async () => {
    const id = await createPage();
    const { page, version } = await editorState(id);
    await post(`/admin/pages/${id}/enregistrer`)
      .send({
        version,
        page: {
          ...page,
          title: 'Titre <script>alert(1)</script>',
          published: true,
          blocks: [
            { type: 'text', text: '<img src=x onerror=alert(1)>' },
            { type: 'heading', text: '<b>gras</b>' },
          ],
        },
      })
      .expect(200);
    const { text } = await agent.get('/nos-engagements/').expect(200);
    expect(text).not.toContain('<script>alert(1)');
    expect(text).not.toContain('<img src=x');
    expect(text).toContain('&lt;b&gt;gras&lt;/b&gt;');
  });

  it('publie, duplique, réordonne et supprime depuis la liste', async () => {
    const first = await createPage('Première');
    await createPage('Seconde');
    await post(`/admin/pages/${first}/publication`)
      .type('form')
      .send({ publiee: 'oui' })
      .expect(303);
    await agent.get('/premiere/').expect(200);

    await post(`/admin/pages/${first}/dupliquer`).expect(303);
    await post(`/admin/pages/${first}/deplacer`)
      .type('form')
      .send({ sens: 'bas' })
      .expect(303);
    const list = await agent.get('/admin/pages').expect(200);
    expect(list.text).toContain('/premiere-copie/');
    expect(list.text.indexOf('/premiere-copie/')).toBeLessThan(
      list.text.indexOf('/premiere/ '),
    );

    await post(`/admin/pages/${first}/supprimer`).expect(303);
    await agent.get('/premiere/').expect(404);
  });

  it('laisse les pages du site et les adresses inconnues inchangées', async () => {
    await agent.get('/projets/').expect(200);
    await agent.get('/contact/').expect(200);
    await agent.get('/page-inexistante/').expect(404);
    const refused = await post('/admin/pages')
      .type('form')
      .send({ title: 'Projets' })
      .expect(400);
    expect(refused.text).toContain('réservée');
  });
});
