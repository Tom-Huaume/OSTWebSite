import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';

import { Mailer, OutgoingMail } from '../src/contact/mailer';
import { createTestApp } from './helpers/app';

class RecordingMailer implements Mailer {
  readonly sent: OutgoingMail[] = [];
  failure: Error | null = null;

  send(mail: OutgoingMail): Promise<void> {
    if (this.failure) return Promise.reject(this.failure);
    this.sent.push(mail);
    return Promise.resolve();
  }
}

const VALID_FORM = {
  firstName: 'Marie',
  lastName: 'Durand',
  email: 'marie@example.com',
  message: 'Bonjour, je souhaite un devis.',
  consent: '1',
  website: '',
};

describe('Contact (e2e)', () => {
  describe('avec un serveur de messagerie', () => {
    let app: NestExpressApplication;
    let mailer: RecordingMailer;

    beforeEach(async () => {
      mailer = new RecordingMailer();
      app = await createTestApp({ mailer });
    });

    afterEach(async () => {
      await app.close();
    });

    it('GET /contact/ affiche le formulaire', async () => {
      const response = await request(app.getHttpServer())
        .get('/contact/')
        .expect(200);

      expect(response.text).toContain('<form class="contact-form"');
      expect(response.text).toContain('name="email"');
      expect(response.text).toContain(
        'J’accepte la politique de confidentialité.',
      );
    });

    it('envoie le message puis redirige vers la confirmation', async () => {
      await request(app.getHttpServer())
        .post('/contact/')
        .type('form')
        .send(VALID_FORM)
        .expect(303)
        .expect('Location', '/contact/?envoye=1');

      expect(mailer.sent).toHaveLength(1);
      expect(mailer.sent[0].replyTo).toBe('marie@example.com');

      const confirmation = await request(app.getHttpServer())
        .get('/contact/?envoye=1')
        .expect(200);
      expect(confirmation.text).toContain('Merci de nous avoir contactés');
      expect(confirmation.text).not.toContain('<form');
    });

    it('réaffiche le formulaire avec les erreurs (400)', async () => {
      const response = await request(app.getHttpServer())
        .post('/contact/')
        .type('form')
        .send({ ...VALID_FORM, email: 'faux', message: '' })
        .expect(400);

      expect(response.text).toContain('role="alert"');
      expect(response.text).toContain(
        'Veuillez saisir une adresse e-mail valide.',
      );
      expect(response.text).toContain('value="Marie"');
      expect(response.text).toContain('aria-invalid="true"');
      expect(mailer.sent).toHaveLength(0);
    });

    it('échappe les valeurs réaffichées', async () => {
      const response = await request(app.getHttpServer())
        .post('/contact/')
        .type('form')
        .send({ ...VALID_FORM, email: '', firstName: '"><script>x</script>' })
        .expect(400);

      expect(response.text).not.toContain('<script>x</script>');
    });

    it('ignore les robots sans envoyer', async () => {
      await request(app.getHttpServer())
        .post('/contact/')
        .type('form')
        .send({ ...VALID_FORM, website: 'http://spam.example' })
        .expect(303);

      expect(mailer.sent).toHaveLength(0);
    });

    it('limite les envois répétés (429)', async () => {
      const server = app.getHttpServer();
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await request(server)
          .post('/contact/')
          .type('form')
          .send(VALID_FORM)
          .expect(303);
      }
      await request(server)
        .post('/contact/')
        .type('form')
        .send(VALID_FORM)
        .expect(429);
      expect(mailer.sent).toHaveLength(5);
    });

    it('signale un échec d’envoi (502)', async () => {
      mailer.failure = new Error('connexion refusée');

      const response = await request(app.getHttpServer())
        .post('/contact/')
        .type('form')
        .send(VALID_FORM)
        .expect(502);

      expect(response.text).toContain('contact@ouest-structures.com');
    });
  });

  describe('sans SMTP configuré', () => {
    let app: NestExpressApplication;

    beforeAll(async () => {
      app = await createTestApp();
    });

    afterAll(async () => {
      await app.close();
    });

    it('répond 503 avec un message explicite', async () => {
      const response = await request(app.getHttpServer())
        .post('/contact/')
        .type('form')
        .send(VALID_FORM)
        .expect(503);

      expect(response.text).toContain('n’a pas pu être envoyé');
    });
  });
});
