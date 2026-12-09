/**
 * Texte mis en forme des pages créées dans l'administration.
 *
 * Syntaxe volontairement réduite (pas de HTML libre : rien ne peut casser la
 * page ni y injecter de script) :
 *   ligne vide          → nouveau paragraphe
 *   **gras**  *italique*  [texte du lien](https://…)
 *   - élément           → liste à puces      1. élément → liste numérotée
 *   ## Sous-titre       → h3                 ### Petit titre → h4
 *
 * Tout le texte est échappé avant la mise en forme.
 */

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

/** Adresses acceptées pour un lien ou un bouton. */
const SAFE_URL =
  /^(?:https?:\/\/[^\s]+|mailto:[^\s]+|tel:[+\d\s.-]+|\/(?!\/)[^\s]*|#[\w-]*)$/i;

export function isSafeUrl(url: string): boolean {
  return url.length <= 500 && SAFE_URL.test(url);
}

/** Lien externe : ouvert dans un nouvel onglet. */
export function isExternalUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

/** Mise en forme d'une ligne (texte déjà échappé). */
function inline(escaped: string): string {
  return (
    escaped
      // [texte](adresse) : adresse refusée → texte seul.
      .replace(
        /\[([^\]]+)\]\(([^)\s]+)\)/g,
        (_, label: string, raw: string) => {
          // L'adresse a été échappée avec le reste : on la retrouve telle quelle.
          const url = raw.replace(/&amp;/g, '&');
          if (!isSafeUrl(url)) return label;
          const external = isExternalUrl(url)
            ? ' target="_blank" rel="noopener"'
            : '';
          return `<a href="${escapeHtml(url)}"${external}>${label}</a>`;
        },
      )
      .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*\w])\*(?=\S)([^*]*?\S)\*(?!\*)/g, '$1<em>$2</em>')
  );
}

type Chunk =
  | { kind: 'p'; lines: string[] }
  | { kind: 'ul' | 'ol'; items: string[] }
  | { kind: 'h3' | 'h4'; text: string };

const BULLET = /^\s*[-•*]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const HEADING = /^(#{2,3})\s+(.*)$/;

function chunks(text: string): Chunk[] {
  const result: Chunk[] = [];
  // Paragraphe ou liste en cours (les lignes suivantes s'y ajoutent).
  const open: {
    paragraph: string[] | null;
    list: { kind: 'ul' | 'ol'; items: string[] } | null;
  } = { paragraph: null, list: null };
  const close = () => {
    open.paragraph = null;
    open.list = null;
  };

  for (const rawLine of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.trimEnd();
    if (line.trim() === '') {
      close();
      continue;
    }
    const heading = HEADING.exec(line);
    const item = BULLET.exec(line) ?? NUMBERED.exec(line);
    if (heading) {
      close();
      result.push({
        kind: heading[1].length === 2 ? 'h3' : 'h4',
        text: heading[2].trim(),
      });
    } else if (item) {
      const kind = BULLET.test(line) ? 'ul' : 'ol';
      if (open.list?.kind !== kind) {
        open.paragraph = null;
        open.list = { kind, items: [] };
        result.push(open.list);
      }
      open.list.items.push(item[1]);
    } else {
      if (!open.paragraph) {
        open.list = null;
        open.paragraph = [];
        result.push({ kind: 'p', lines: open.paragraph });
      }
      open.paragraph.push(line.trim());
    }
  }
  return result;
}

/** HTML sûr du texte mis en forme. */
export function renderRichText(text: string): string {
  return chunks(text)
    .map((chunk) => {
      switch (chunk.kind) {
        case 'p':
          return `<p>${chunk.lines.map((l) => inline(escapeHtml(l))).join('<br />')}</p>`;
        case 'ul':
        case 'ol':
          return `<${chunk.kind}>${chunk.items
            .map((item) => `<li>${inline(escapeHtml(item))}</li>`)
            .join('')}</${chunk.kind}>`;
        default:
          return `<${chunk.kind}>${inline(escapeHtml(chunk.text))}</${chunk.kind}>`;
      }
    })
    .join('\n');
}
