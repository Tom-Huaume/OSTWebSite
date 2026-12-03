import type { NextFunction, Request, Response } from 'express';
import { isMediaPath, legacyMediaFallback, mediaUrl } from './media';

describe('médias des fiches projet', () => {
  it.each([
    '2026/04/photo.jpg',
    '2021/08/scan-1183x622.JPEG',
    '2020/01/a.b.png',
  ])('accepte %s', (path) => {
    expect(isMediaPath(path)).toBe(true);
  });

  it.each([
    '../secret.jpg',
    '2026/../../secret.jpg',
    '/2026/04/photo.jpg',
    '2026/04/photo.php',
    '2026/04/pho to.jpg',
    '',
  ])('refuse %s', (path) => {
    expect(isMediaPath(path)).toBe(false);
  });

  it('construit l’URL publique', () => {
    expect(mediaUrl('2026/04/photo.jpg')).toBe('/medias/2026/04/photo.jpg');
  });

  describe('repli vers le site historique', () => {
    const fallback = legacyMediaFallback(
      new URL('https://www.ouest-structures.com/'),
    );

    function run(method: string, path: string) {
      const redirect = jest.fn();
      const next: NextFunction = jest.fn();
      fallback(
        { method, path } as Request,
        { redirect } as unknown as Response,
        next,
      );
      return { redirect, next };
    }

    it('redirige un média absent vers le dossier uploads d’origine', () => {
      const { redirect, next } = run('GET', '/2026/04/photo.jpg');

      expect(redirect).toHaveBeenCalledWith(
        302,
        'https://www.ouest-structures.com/voy_content/uploads/2026/04/photo.jpg',
      );
      expect(next).not.toHaveBeenCalled();
    });

    it.each([
      ['GET', '/../wp-config.php'],
      ['GET', '/2026/04/photo.php'],
      ['POST', '/2026/04/photo.jpg'],
    ])('laisse passer %s %s (404)', (method, path) => {
      const { redirect, next } = run(method, path);

      expect(redirect).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalled();
    });
  });
});
