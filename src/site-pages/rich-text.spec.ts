import { isSafeUrl, renderRichText } from './rich-text';

describe('renderRichText', () => {
  it('met en forme paragraphes, gras, italique et sauts de ligne', () => {
    expect(
      renderRichText('Un **gras** et un *italique*\nà la ligne\n\nSuite'),
    ).toBe(
      '<p>Un <strong>gras</strong> et un <em>italique</em><br />à la ligne</p>\n<p>Suite</p>',
    );
  });

  it('crée listes et sous-titres', () => {
    expect(renderRichText('## Titre\n- un\n- deux\n1. a\n2. b')).toBe(
      '<h3>Titre</h3>\n<ul><li>un</li><li>deux</li></ul>\n<ol><li>a</li><li>b</li></ol>',
    );
    expect(renderRichText('### Petit')).toBe('<h4>Petit</h4>');
  });

  it('crée des liens sûrs ; externes dans un nouvel onglet', () => {
    expect(renderRichText('[Contact](/contact/)')).toBe(
      '<p><a href="/contact/">Contact</a></p>',
    );
    expect(renderRichText('[Site](https://exemple.fr/?a=1&b=2)')).toBe(
      '<p><a href="https://exemple.fr/?a=1&amp;b=2" target="_blank" rel="noopener">Site</a></p>',
    );
    // Adresse dangereuse : texte seul.
    expect(renderRichText('[clic](javascript:alert)')).toBe('<p>clic</p>');
    expect(renderRichText('[clic](javascript:alert(1))')).not.toContain('<a');
  });

  it('échappe tout HTML saisi', () => {
    const html = renderRichText('<img src=x onerror="alert(1)"> **<b>x</b>**');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    expect(html).toContain('<strong>&lt;b&gt;x&lt;/b&gt;</strong>');
  });

  it('valide les adresses', () => {
    expect(isSafeUrl('/projets/')).toBe(true);
    expect(isSafeUrl('mailto:contact@ouest-structures.com')).toBe(true);
    expect(isSafeUrl('tel:+33 2 99 00 00 00')).toBe(true);
    expect(isSafeUrl('//pirate.example')).toBe(false);
    expect(isSafeUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeUrl('data:text/html,x')).toBe(false);
  });
});
