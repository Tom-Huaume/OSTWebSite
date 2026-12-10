import { SettingsError } from './settings-error';
import { DEFAULT_THEME, parseTheme, themeCss } from './theme';

const isImage = (src: string) =>
  src.startsWith('/public/images/') ||
  /^\/uploads\/site\/[a-f0-9-]{36}\.png$/.test(src);

describe('parseTheme', () => {
  it("rend les valeurs d'origine pour un objet vide", () => {
    expect(parseTheme({}, isImage)).toEqual(DEFAULT_THEME);
    expect(parseTheme(null, isImage)).toEqual(DEFAULT_THEME);
  });

  it('normalise les couleurs et refuse les autres formats', () => {
    const theme = parseTheme({ colors: { secondary: ' #AABBCC ' } }, isImage);
    expect(theme.colors.secondary).toBe('#aabbcc');
    for (const bad of ['red', '#abc', 'url(x)', '#12345g', 12]) {
      expect(() => parseTheme({ colors: { primary: bad } }, isImage)).toThrow(
        SettingsError,
      );
    }
  });

  it('accepte un fond de pied de page vide (couleur d’accent)', () => {
    expect(
      parseTheme({ colors: { footerBg: '' } }, isImage).colors.footerBg,
    ).toBe('');
    expect(() => parseTheme({ colors: { headerBg: '' } }, isImage)).toThrow(
      SettingsError,
    );
  });

  it('borne et arrondit les nombres', () => {
    const theme = parseTheme(
      {
        typography: { scale: 400, headingWeight: 649, lineHeight: 1.234 },
        shapes: { buttonRadius: -5 },
        layout: { contentWidth: 'abc' },
      },
      isImage,
    );
    expect(theme.typography.scale).toBe(125);
    expect(theme.typography.headingWeight).toBe(600);
    expect(theme.typography.lineHeight).toBe(1.25);
    expect(theme.shapes.buttonRadius).toBe(0);
    expect(theme.layout.contentWidth).toBe(DEFAULT_THEME.layout.contentWidth);
  });

  it('ignore les choix inconnus', () => {
    const theme = parseTheme(
      {
        typography: { font: 'comic; } body{display:none' },
        effects: { motion: 'turbo', buttonHover: 'fade' },
        shapes: { shadow: 'constructor' },
      },
      isImage,
    );
    expect(theme.typography.font).toBe('quasimoda');
    expect(theme.effects.motion).toBe('normal');
    expect(theme.effects.buttonHover).toBe('fade');
    expect(theme.shapes.shadow).toBe('none');
  });

  it('contrôle les images (logos, icône)', () => {
    const upload = '/uploads/site/0b4e2d6a-1f3c-4a5b-9c8d-7e6f5a4b3c2d.png';
    expect(parseTheme({ logo: upload }, isImage).logo).toBe(upload);
    expect(parseTheme({ favicon: '' }, isImage).favicon).toBeNull();
    for (const bad of ['https://exemple.com/logo.png', "/x.png') ;", 3]) {
      expect(() => parseTheme({ footerLogo: bad }, isImage)).toThrow(
        SettingsError,
      );
    }
  });
});

describe('themeCss', () => {
  it('redéfinit les variables de tokens.css', () => {
    const css = themeCss(DEFAULT_THEME);
    expect(css.startsWith(':root{')).toBe(true);
    expect(css).toContain('--color-secondary:#0086cb');
    expect(css).toContain('--color-footer-bg:var(--color-secondary)');
    expect(css).toContain('--font-family:quasimoda, sans-serif');
    expect(css).toContain('--font-scale:1;');
    expect(css).toContain('--text-transform-ui:uppercase');
    expect(css).toContain('--radius-button:0px');
    expect(css).toContain('--btn-fx-scale:0');
    expect(css).toContain('--logo-height:6.2rem');
    expect(css).toContain("--footer-logo:url('/public/images/logo-white.png')");
  });

  it('traduit les choix en valeurs CSS', () => {
    const css = themeCss(
      parseTheme(
        {
          colors: { footerBg: '#112233' },
          typography: { font: 'georgia', uppercase: false, scale: 110 },
          shapes: { buttonRadius: 24, shadow: 'light' },
          effects: { motion: 'none', buttonHover: 'fade', cardZoom: true },
        },
        isImage,
      ),
    );
    expect(css).toContain('--color-footer-bg:#112233');
    expect(css).toContain("--font-family:Georgia, 'Times New Roman', serif");
    expect(css).toContain('--font-scale:1.1');
    expect(css).toContain('--text-transform-ui:none');
    expect(css).toContain('--radius-button:24px');
    expect(css).toContain('--shadow-card:0 2px 8px rgb(0 0 0 / 12%)');
    expect(css).toContain('--motion:0');
    expect(css).toContain('--btn-fx-scale:1;--btn-fx-opacity:0');
    expect(css).toContain('--card-hover-zoom:1.06');
  });

  it('ne peut jamais fermer la balise <style>', () => {
    expect(themeCss(DEFAULT_THEME)).not.toMatch(/[<>]/);
  });
});
