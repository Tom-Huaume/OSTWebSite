import { Test } from '@nestjs/testing';
import { APP_CONFIG, loadAppConfig } from '../config/app.config';
import { LayoutService } from '../site/layout.service';
import { LinkResolver } from '../site/link-resolver.service';
import { CONTACT_RATE_LIMITER, ContactService } from './contact.service';
import {
  MAILER,
  Mailer,
  MailerUnavailableError,
  OutgoingMail,
} from '../mail/mailer';
import { SubmissionRateLimiter } from './submission-rate-limiter';

const VALID = {
  firstName: 'Marie',
  lastName: 'Durand',
  email: 'marie@example.com',
  message: 'Bonjour',
  consent: '1',
};

class FakeMailer implements Mailer {
  readonly sent: OutgoingMail[] = [];
  failure: Error | null = null;

  send(mail: OutgoingMail): Promise<void> {
    if (this.failure) return Promise.reject(this.failure);
    this.sent.push(mail);
    return Promise.resolve();
  }
}

async function setup(maxAttempts = 5) {
  const mailer = new FakeMailer();
  const moduleRef = await Test.createTestingModule({
    providers: [
      ContactService,
      LayoutService,
      LinkResolver,
      { provide: APP_CONFIG, useValue: loadAppConfig({}) },
      { provide: MAILER, useValue: mailer },
      {
        provide: CONTACT_RATE_LIMITER,
        useValue: new SubmissionRateLimiter({ maxAttempts, windowMs: 60_000 }),
      },
    ],
  }).compile();
  moduleRef.useLogger(false);
  return { service: moduleRef.get(ContactService), mailer };
}

describe('ContactService', () => {
  it('envoie un message valide au destinataire configuré', async () => {
    const { service, mailer } = await setup();

    await expect(service.submit(VALID, '1.2.3.4')).resolves.toEqual({
      status: 'sent',
    });
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]).toEqual({
      to: 'contact@ouest-structures.com',
      replyTo: 'marie@example.com',
      subject: 'Contact site web – Marie Durand',
      text: expect.stringContaining('Bonjour') as string,
    });
    expect(mailer.sent[0].text).toContain(
      'Politique de confidentialité acceptée : oui',
    );
  });

  it('n’envoie rien pour un formulaire invalide', async () => {
    const { service, mailer } = await setup();

    const outcome = await service.submit({ ...VALID, email: '' }, 'ip');

    expect(outcome.status).toBe('invalid');
    expect(mailer.sent).toHaveLength(0);
  });

  it('ignore silencieusement les robots (champ piège)', async () => {
    const { service, mailer } = await setup();

    const outcome = await service.submit({ ...VALID, website: 'x' }, 'ip');

    expect(outcome).toEqual({ status: 'sent' });
    expect(mailer.sent).toHaveLength(0);
  });

  it('applique la limite d’envois par client', async () => {
    const { service, mailer } = await setup(1);

    await service.submit(VALID, 'ip');
    const outcome = await service.submit(VALID, 'ip');

    expect(outcome.status).toBe('rate-limited');
    expect(mailer.sent).toHaveLength(1);
  });

  it('signale un envoi impossible sans SMTP configuré', async () => {
    const { service, mailer } = await setup();
    mailer.failure = new MailerUnavailableError();

    const outcome = await service.submit(VALID, 'ip');

    expect(outcome.status).toBe('unavailable');
  });

  it('signale un échec du serveur de messagerie', async () => {
    const { service, mailer } = await setup();
    mailer.failure = new Error('connexion refusée');

    const outcome = await service.submit(VALID, 'ip');

    expect(outcome.status).toBe('failed');
  });

  it('prépare la page avec les valeurs et un message d’alerte', async () => {
    const { service } = await setup();
    const outcome = await service.submit({ ...VALID, email: 'faux' }, 'ip');
    if (outcome.status !== 'invalid') throw new Error('invalide attendu');

    const page = service.getPage({ sent: false, outcome });

    expect(page.site.title).toBe('Contact - Ouest structures');
    expect(page.values.firstName).toBe('Marie');
    expect(page.errors.email).toBe(
      'Veuillez saisir une adresse e-mail valide.',
    );
    expect(page.alert).toContain('corriger');
  });
});
