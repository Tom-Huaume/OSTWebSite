import { InvalidConfigError, loadAppConfig } from './app.config';

describe('loadAppConfig', () => {
  it('applique les valeurs par défaut', () => {
    const config = loadAppConfig({});

    expect(config.port).toBe(3000);
    expect(config.legacySiteUrl.href).toBe('https://www.ouest-structures.com/');
    expect(config.typekitKitId).toBe('rpo1yyp');
    expect(config.smtp).toBeNull();
    expect(config.contactRecipient).toBe('contact@ouest-structures.com');
  });

  it('lit les variables fournies', () => {
    const config = loadAppConfig({
      PORT: '8080',
      LEGACY_SITE_URL: 'https://ancien.example.com/',
      TYPEKIT_KIT_ID: 'abc123',
    });

    expect(config.port).toBe(8080);
    expect(config.legacySiteUrl.href).toBe('https://ancien.example.com/');
    expect(config.typekitKitId).toBe('abc123');
  });

  it.each(['0', '70000', 'abc', '30.5'])('refuse le port « %s »', (port) => {
    expect(() => loadAppConfig({ PORT: port })).toThrow(InvalidConfigError);
  });

  it.each(['pas-une-url', 'ftp://exemple.com'])(
    'refuse LEGACY_SITE_URL « %s »',
    (url) => {
      expect(() => loadAppConfig({ LEGACY_SITE_URL: url })).toThrow(
        InvalidConfigError,
      );
    },
  );

  it('refuse un identifiant Typekit contenant des caractères inattendus', () => {
    expect(() => loadAppConfig({ TYPEKIT_KIT_ID: 'kit"><script>' })).toThrow(
      InvalidConfigError,
    );
  });

  it('renvoie une configuration non modifiable', () => {
    expect(Object.isFrozen(loadAppConfig({}))).toBe(true);
  });

  describe('SMTP', () => {
    it('utilise le serveur Infomaniak en SSL par défaut', () => {
      const config = loadAppConfig({
        SMTP_USER: 'site@ouest-structures.com',
        SMTP_PASSWORD: 'secret',
      });

      expect(config.smtp).toEqual({
        host: 'mail.infomaniak.com',
        port: 465,
        secure: true,
        user: 'site@ouest-structures.com',
        password: 'secret',
      });
    });

    it('passe en STARTTLS sur un autre port', () => {
      const config = loadAppConfig({
        SMTP_USER: 'site@ouest-structures.com',
        SMTP_PASSWORD: 'secret',
        SMTP_PORT: '587',
      });

      expect(config.smtp?.secure).toBe(false);
    });

    it.each([
      [{ SMTP_USER: 'site@ouest-structures.com' }],
      [{ SMTP_PASSWORD: 'secret' }],
      [{ SMTP_USER: 'pas-une-adresse', SMTP_PASSWORD: 'secret' }],
    ])('refuse une configuration incomplète ou invalide %p', (env) => {
      expect(() => loadAppConfig(env)).toThrow(InvalidConfigError);
    });

    it('refuse un destinataire invalide', () => {
      expect(() => loadAppConfig({ CONTACT_RECIPIENT: 'contact' })).toThrow(
        InvalidConfigError,
      );
    });
  });
});
