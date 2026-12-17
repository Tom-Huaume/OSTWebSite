import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';

import { createTestApp } from './helpers/app';
import { TINY_PNG } from './helpers/images';
import { RecordingMailer } from './helpers/recording-mailer';

const PASSWORD = 'mot de passe de test solide';
/** Les requêtes qui modifient doivent venir du site (protection CSRF). */
const ORIGIN = 'http://127.0.0.1';
const SUPER = 'dev@ouest-structures.com';
const ADMIN = 'fcoriou@ouest-structures.com';

describe('Administration (e2e)', () => {
  let app: NestExpressApplication;
  let mailer: RecordingMailer;
  let agent: ReturnType<typeof request.agent>;

  /** POST d'un formulaire depuis une page du site. */
  const post = (path: string) =>
    agent.post(path).set('Origin', ORIGIN).set('Host', '127.0.0.1');

  async function definePassword(
    password = PASSWORD,
    email = SUPER,
  ): Promise<void> {
    await post('/admin/mot-de-passe/code')
      .type('form')
      .send({ email })
      .expect(303);
    await post('/admin/mot-de-passe/nouveau')
      .type('form')
      .send({
        email,
        code: mailer.lastCode(),
        password,
        confirmation: password,
      })
      .expect(303)
      .expect(
        'Location',
        `/admin/connexion?info=mot-de-passe&email=${encodeURIComponent(email)}`,
      );
  }

  async function login(email = SUPER, password = PASSWORD): Promise<void> {
    await post('/admin/connexion')
      .type('form')
      .send({ email, password })
      .expect(303)
      .expect('Location', '/admin/equipe');
  }

  beforeEach(async () => {
    mailer = new RecordingMailer();
    app = await createTestApp({ mailer });
    agent = request.agent(app.getHttpServer());
  });

  afterEach(async () => {
    await app.close();
  });

  it('redirige vers la connexion sans session', async () => {
    await agent
      .get('/admin/equipe')
      .expect(303)
      .expect('Location', '/admin/connexion?suite=%2Fadmin%2Fequipe');
    await agent
      .get('/admin/')
      .expect(303)
      .expect('Location', '/admin/connexion');
  });

  it('revient après la connexion à la page demandée, jamais sur un autre site', async () => {
    const wanted = '/admin/projets?ok=masque';
    const form = await agent
      .get('/admin/connexion')
      .query({ suite: wanted })
      .expect(200);
    expect(form.text).toContain('name="suite" value="/admin/projets?ok');
    for (const suite of [
      'https://pirate.example/admin/projets',
      '//pirate.example/admin/projets',
      '/admin/..//pirate.example',
      '/projets/',
    ]) {
      const page = await agent.get('/admin/connexion').query({ suite });
      expect(page.text).not.toContain('name="suite"');
    }

    await definePassword();
    await post('/admin/connexion')
      .type('form')
      .send({ email: SUPER, password: PASSWORD, suite: wanted })
      .expect(303)
      .expect('Location', wanted);
  });

  it('propose la première connexion (définition du mot de passe)', async () => {
    const { text } = await agent.get('/admin/connexion').expect(200);
    expect(text).toContain('Mot de passe oublié ou première connexion ?');
    expect(text).toContain('noindex');
    expect(text).not.toContain('class="site-header');
  });

  it('refuse un POST venant d’un autre site', async () => {
    await agent
      .post('/admin/connexion')
      .set('Origin', 'https://pirate.example')
      .type('form')
      .send({ email: 'dev@ouest-structures.com', password: PASSWORD })
      .expect(403);
    await agent.post('/admin/connexion').type('form').send({}).expect(403);
  });

  it('définit le mot de passe par code e-mail puis se connecte', async () => {
    await definePassword();
    expect(mailer.sent[0].to).toBe('dev@ouest-structures.com');

    await post('/admin/connexion')
      .type('form')
      .send({ email: 'dev@ouest-structures.com', password: 'mauvais' })
      .expect(401);
    const response = await post('/admin/connexion')
      .type('form')
      .send({ email: 'dev@ouest-structures.com', password: PASSWORD })
      .expect(303);
    const cookie = String(response.headers['set-cookie']);
    expect(cookie).toMatch(/ost_admin=/);
    // Bon mot de passe, mauvaise adresse : refusé.
    await post('/admin/connexion')
      .type('form')
      .send({ email: 'autre@ouest-structures.com', password: PASSWORD })
      .expect(401);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/admin/);

    const { text } = await agent.get('/admin/equipe').expect(200);
    expect(text).toContain('Hubert Duret');
    expect(text).toContain('Disposition');
    expect(text).toContain('Connecté avec');
    expect(text).toContain('dev@ouest-structures.com');
  });

  it('refuse un mauvais code et deux mots de passe différents', async () => {
    await post('/admin/mot-de-passe/code')
      .type('form')
      .send({ email: SUPER })
      .expect(303);
    const code = mailer.lastCode();
    await post('/admin/mot-de-passe/nouveau')
      .type('form')
      .send({
        email: SUPER,
        code,
        password: PASSWORD,
        confirmation: `${PASSWORD}!`,
      })
      .expect(400);
    const wrong = code === '00000000' ? '11111111' : '00000000';
    const { text } = await post('/admin/mot-de-passe/nouveau')
      .type('form')
      .send({
        email: SUPER,
        code: wrong,
        password: PASSWORD,
        confirmation: PASSWORD,
      })
      .expect(400);
    expect(text).toContain('Code incorrect.');
  });

  it('signale un envoi d’e-mail impossible', async () => {
    mailer.failure = new Error('SMTP indisponible');
    await post('/admin/mot-de-passe/code')
      .type('form')
      .send({ email: SUPER })
      .expect(502);
  });

  it('limite les tentatives de connexion', async () => {
    await definePassword();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await post('/admin/connexion')
        .type('form')
        .send({ email: 'dev@ouest-structures.com', password: 'x' })
        .expect(401);
    }
    await post('/admin/connexion')
      .type('form')
      .send({ email: 'dev@ouest-structures.com', password: PASSWORD })
      .expect(429);
  });

  describe('comptes administrateurs', () => {
    beforeEach(async () => {
      await definePassword();
      await login();
    });

    it('le super admin ajoute un administrateur, invité par e-mail', async () => {
      const page = await agent.get('/admin/administrateurs').expect(200);
      expect(page.text).toContain('Super admin');

      await post('/admin/administrateurs')
        .type('form')
        .send({ email: ADMIN })
        .expect(303)
        .expect('Location', '/admin/administrateurs?ok=ajoute');
      const invitation = mailer.sent.at(-1);
      expect(invitation?.to).toBe(ADMIN);
      expect(invitation?.text).toContain('/admin/mot-de-passe?email=');

      const { text } = await agent.get('/admin/administrateurs').expect(200);
      expect(text).toContain(ADMIN);
      expect(text).toContain('En attente');
      await post('/admin/administrateurs')
        .type('form')
        .send({ email: ADMIN })
        .expect(400);
    });

    it('le super admin choisit un mot de passe provisoire, remplacé à la première connexion', async () => {
      const PROVISIONAL = 'provisoire-2026';
      const CHOSEN = 'mot de passe de florian';
      const mails = mailer.sent.length;
      const add = (password: string) =>
        post('/admin/administrateurs')
          .type('form')
          .send({ email: ADMIN, acces: 'provisoire', password });

      const refused = await add('court').expect(400);
      expect(refused.text).toContain('entre 12 et 200 caractères');
      expect(refused.text).toContain(`value="${ADMIN}"`);
      expect(refused.text).not.toContain('court"');
      await add(PROVISIONAL)
        .expect(303)
        .expect('Location', '/admin/administrateurs?ok=ajoute-provisoire');
      expect(mailer.sent).toHaveLength(mails);
      const list = await agent.get('/admin/administrateurs').expect(200);
      expect(list.text).toContain('>Provisoire<');
      expect(list.text).not.toContain(PROVISIONAL);
      await post('/admin/deconnexion').expect(303);

      // Rien n'est accessible, ni en lecture ni en écriture, avant le remplacement.
      await login(ADMIN, PROVISIONAL);
      const step = '/admin/mot-de-passe/provisoire';
      for (const page of ['equipe', 'projets', 'pages', 'site/contact']) {
        await agent
          .get(`/admin/${page}`)
          .expect(303)
          .expect(
            'Location',
            `${step}?suite=${encodeURIComponent(`/admin/${page}`)}`,
          );
      }
      await post('/admin/equipe/leo-birien/supprimer')
        .expect(303)
        .expect('Location', step);
      await post('/admin/equipe-ordre')
        .send({ section: 'associes', ids: [] })
        .expect(401);
      const team = await agent.get('/equipe/').expect(200);
      expect(team.text).toContain('Léo Birien');

      const form = await agent.get(`${step}?suite=/admin/projets`).expect(200);
      expect(form.text).toContain('name="suite" value="/admin/projets"');
      expect(form.text).not.toContain('admin-sidebar');
      const replace = (password: string, confirmation = password) =>
        post(step)
          .type('form')
          .send({ password, confirmation, suite: '/admin/projets' });
      await replace(CHOSEN, 'autre chose').expect(400);
      await replace(PROVISIONAL).expect(400);
      await replace(CHOSEN).expect(303).expect('Location', '/admin/projets');

      // Toujours connecté, avec son propre mot de passe.
      await agent.get('/admin/projets').expect(200);
      await agent.get(step).expect(303).expect('Location', '/admin/equipe');
      await post('/admin/connexion')
        .type('form')
        .send({ email: ADMIN, password: PROVISIONAL })
        .expect(401);
    });

    it('le remplacement d’un mot de passe provisoire exige une session', async () => {
      await post('/admin/deconnexion').expect(303);
      await post('/admin/mot-de-passe/provisoire')
        .type('form')
        .send({ password: 'x'.repeat(20), confirmation: 'x'.repeat(20) })
        .expect(303)
        .expect('Location', '/admin/equipe');
      await agent.get('/admin/equipe').expect(303);
    });

    it('un administrateur gère l’équipe mais pas les comptes', async () => {
      await post('/admin/administrateurs').type('form').send({ email: ADMIN });
      await post('/admin/deconnexion').expect(303);
      await definePassword('mot de passe de florian', ADMIN);
      await login(ADMIN, 'mot de passe de florian');

      const team = await agent.get('/admin/equipe').expect(200);
      expect(team.text).toContain(ADMIN);
      expect(team.text).not.toContain('href="/admin/administrateurs"');
      await agent.get('/admin/administrateurs').expect(403);
      await post('/admin/administrateurs')
        .type('form')
        .send({ email: 'pirate@example.com' })
        .expect(403);
      await post('/admin/administrateurs/personne')
        .type('form')
        .send({ email: ADMIN, membre: '' })
        .expect(403);
      await post('/admin/administrateurs/cle-api').expect(403);
    });

    it('associe un compte à une personne de l’équipe : nom et photo du menu', async () => {
      const before = await agent.get('/admin/administrateurs').expect(200);
      expect(before.text).toContain('admin-account__name">dev<');
      expect(before.text).toContain('favicon-144.png');
      const member = /<option value="([^"]+)"[^>]*>Hubert Duret</.exec(
        before.text,
      )?.[1];

      const associate = (membre?: string) =>
        post('/admin/administrateurs/personne')
          .type('form')
          .send({ email: SUPER, membre });
      await associate(member)
        .expect(303)
        .expect('Location', '/admin/administrateurs?ok=personne');
      const linked = await agent.get('/admin/projets').expect(200);
      expect(linked.text).toContain('admin-account__name">Hubert Duret<');
      expect(linked.text).toContain('/public/images/team/hubert-duret.jpg');
      // L'association ne ferme pas la session et reste après un refus.
      await associate('inconnu').expect(400);

      await associate('').expect(303);
      const shared = await agent.get('/admin/projets').expect(200);
      expect(shared.text).toContain('admin-account__name">dev<');
    });

    it('génère une nouvelle clé de l’application de bureau, montrée une seule fois', async () => {
      const api = (key: string) =>
        agent.get('/api/v1/projets').set('Authorization', `Bearer ${key}`);
      const generate = async () => {
        const page = await post('/admin/administrateurs/cle-api')
          .expect(200)
          .expect('Cache-Control', 'no-store');
        return /id="nouvelle-cle"[\s\S]*?value="([^"]+)"/.exec(page.text)?.[1];
      };

      const before = await agent.get('/admin/administrateurs').expect(200);
      expect(before.text).toContain('Aucune clé');
      expect(before.text).not.toContain('id="nouvelle-cle"');
      await api('x'.repeat(43)).expect(503);

      const first = await generate();
      expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
      await api(first as string).expect(200);
      const after = await agent.get('/admin/administrateurs').expect(200);
      expect(after.text).toContain('Générée le');
      expect(after.text).not.toContain(first);

      const second = await generate();
      expect(second).not.toBe(first);
      await api(first as string).expect(401);
      await api(second as string).expect(200);
    });

    it('supprime un administrateur, jamais le super admin', async () => {
      await post('/admin/administrateurs').type('form').send({ email: ADMIN });
      await post('/admin/administrateurs/supprimer')
        .type('form')
        .send({ email: ADMIN })
        .expect(303);
      await post('/admin/administrateurs/supprimer')
        .type('form')
        .send({ email: SUPER })
        .expect(400);
    });
  });

  describe('une fois connecté', () => {
    beforeEach(async () => {
      await definePassword();
      await login();
    });

    async function memberIds(): Promise<string[]> {
      const { text } = await agent.get('/admin/equipe').expect(200);
      return [...text.matchAll(/data-id="([^"]+)"/g)].map((match) => match[1]);
    }

    it('ajoute une vignette avec photo, visible sur la page Equipe', async () => {
      const response = await post('/admin/equipe/nouvelle')
        .field('name', 'Marie Durand')
        .field('roles', 'Ingénieure\nProjeteuse')
        .field('biography', 'Arrivée en 2026.')
        .field('groupId', 'associes')
        .attach('photo', TINY_PNG, {
          filename: 'marie.png',
          contentType: 'image/png',
        })
        .expect(303);
      expect(response.headers.location).toMatch(
        /^\/admin\/equipe\?ok=ajoute#vignette-/,
      );

      const page = await agent.get('/equipe/').expect(200);
      expect(page.text).toContain('Marie Durand');
      const photo = /src="(\/uploads\/team\/[a-f0-9-]+\.png)"/.exec(
        page.text,
      )?.[1];
      expect(photo).toBeDefined();
      await agent
        .get(photo as string)
        .expect(200)
        .expect('Content-Type', /png/);
    });

    it('refuse une vignette sans photo ou avec un faux fichier image', async () => {
      await post('/admin/equipe/nouvelle')
        .field('name', 'Sans photo')
        .field('groupId', 'associes')
        .expect(400);
      const { text } = await post('/admin/equipe/nouvelle')
        .field('name', 'Faux fichier')
        .field('groupId', 'associes')
        .attach('photo', Buffer.from('<?php system($_GET["c"]); ?>'), {
          filename: 'photo.jpg',
          contentType: 'image/jpeg',
        })
        .expect(400);
      expect(text).toContain('Format non reconnu');
    });

    it('modifie une vignette en gardant sa photo', async () => {
      await post('/admin/equipe/hubert-duret')
        .field('name', 'Hubert Duret')
        .field('roles', 'Président')
        .field('biography', 'Nouveau parcours.')
        .field('groupId', 'associes')
        .expect(303);
      const page = await agent.get('/equipe/').expect(200);
      expect(page.text).toContain('Nouveau parcours.');
      expect(page.text).toContain('/public/images/team/hubert-duret.jpg');
    });

    it('sans parcours : nom et fonctions sur la photo (voile bleu)', async () => {
      const before = await agent.get('/equipe/').expect(200);
      expect(before.text).not.toContain('team-card--overlay');

      await post('/admin/equipe/hubert-duret')
        .field('name', 'Hubert Duret')
        .field('roles', 'Président')
        .field('biography', '   ')
        .field('groupId', 'associes')
        .expect(303);
      const page = await agent.get('/equipe/').expect(200);
      expect(page.text).toContain('team-card team-card--overlay');
      expect(page.text).toMatch(
        /team-card__overlay-name">Hubert Duret<\/h3>\s*<p class="team-card__overlay-roles">\s*Président/,
      );
      const admin = await agent.get('/admin/equipe').expect(200);
      expect(admin.text).toContain('admin-mini-card admin-mini-card--overlay');
    });

    it('change l’ordre (boutons et glisser-déposer)', async () => {
      const before = await memberIds();
      await post(`/admin/equipe/${before[1]}/deplacer`)
        .type('form')
        .send({ sens: 'avant' })
        .expect(303);
      expect((await memberIds()).slice(0, 2)).toEqual([before[1], before[0]]);

      const reversed = [...before].reverse();
      await post('/admin/equipe-ordre')
        .send({ section: 'associes', ids: reversed })
        .expect(204);
      expect(await memberIds()).toEqual(reversed);

      await post('/admin/equipe-ordre')
        .send({ section: 'associes', ids: reversed.slice(1) })
        .expect(400);
    });

    it('règle le nombre de vignettes de chaque ligne', async () => {
      const sizes = async () => {
        const page = await agent.get('/equipe/').expect(200);
        return [...page.text.matchAll(/--row-size: (\d)/g)].map((m) =>
          Number(m[1]),
        );
      };

      // Formulaire sans JavaScript : valeurs des lignes + bouton − / +.
      await post('/admin/sections/associes/lignes')
        .type('form')
        .send('rows=3&action=moins-0')
        .expect(303)
        .expect('Location', '/admin/equipe?ok=lignes#section-associes');
      expect(await sizes()).toEqual([2, 2, 2, 2, 2, 2]);

      await post('/admin/sections/associes/lignes')
        .type('form')
        .send('rows=2&action=moins-0')
        .expect(303);
      // 1 sur la première ligne, puis 1 sur les suivantes.
      expect(await sizes()).toEqual([1, 1, 1, 1, 1, 1]);

      // + sur la deuxième ligne, qui reprenait jusque-là la première :
      // 1 vignette, puis 2 par ligne.
      await post('/admin/sections/associes/lignes')
        .type('form')
        .send('rows=1&action=plus-1')
        .expect(303);
      expect(await sizes()).toEqual([1, 2, 2, 2, 2, 2]);

      // Éditeur JavaScript : liste complète en JSON, réponse 204.
      await post('/admin/sections/associes/lignes')
        .send({ rows: [1, 2, 3] })
        .expect(204);
      expect(await sizes()).toEqual([1, 2, 2, 3, 3, 3]);

      const { text } = await agent.get('/admin/equipe').expect(200);
      expect(text).toContain('value="plus-2"');
      expect(text).toContain('admin-mini-card');

      await post('/admin/sections/associes/lignes')
        .send({ rows: [9] })
        .expect(400);
    });

    it('supprime une vignette', async () => {
      await post('/admin/equipe/leo-birien/supprimer').expect(303);
      const page = await agent.get('/equipe/').expect(200);
      expect(page.text).not.toContain('Léo Birien');
    });

    it('supprime une section avec ses vignettes et leurs photos', async () => {
      await post('/admin/sections')
        .type('form')
        .send({ title: 'Ingénieurs' })
        .expect(303);
      const list = await agent.get('/admin/equipe').expect(200);
      const id = /id="section-([a-f0-9-]{36})"/.exec(list.text)?.[1] as string;
      await post('/admin/equipe/nouvelle')
        .field('name', 'Marie Durand')
        .field('groupId', id)
        .attach('photo', TINY_PNG, {
          filename: 'm.png',
          contentType: 'image/png',
        })
        .expect(303);
      const photo = /src="(\/uploads\/team\/[^"]+)"/.exec(
        (await agent.get('/equipe/')).text,
      )?.[1] as string;

      await post(`/admin/sections/${id}/supprimer`).expect(303);
      const page = await agent.get('/equipe/').expect(200);
      expect(page.text).not.toContain('Marie Durand');
      expect(page.text).toContain('Hubert Duret');
      await agent.get(photo).expect(404);
      // La dernière section ne peut pas être supprimée.
      await post('/admin/sections/associes/supprimer').expect(400);
    });

    it('gère les sections', async () => {
      await post('/admin/sections')
        .type('form')
        .send({ title: 'Ingénieurs' })
        .expect(303);
      const { text } = await agent.get('/admin/equipe').expect(200);
      expect(text).toContain('Ingénieurs');
      // Une section vide n'apparaît pas sur le site.
      const page = await agent.get('/equipe/').expect(200);
      expect(page.text).not.toContain('Ingénieurs');
    });

    it('ferme la session à la déconnexion et au changement de mot de passe', async () => {
      await post('/admin/deconnexion').expect(303);
      await agent.get('/admin/equipe').expect(303);

      await login();
      await definePassword('un tout nouveau mot de passe');
      await agent.get('/admin/equipe').expect(303);
    });
  });
});
