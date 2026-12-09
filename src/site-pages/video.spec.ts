import { parseVideoUrl } from './video';

describe('parseVideoUrl', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube'],
    ['https://youtu.be/dQw4w9WgXcQ?t=10', 'youtube'],
    ['https://www.youtube.com/shorts/dQw4w9WgXcQ', 'youtube'],
    ['https://m.youtube.com/watch?v=dQw4w9WgXcQ&feature=share', 'youtube'],
    ['https://vimeo.com/76979871', 'vimeo'],
    ['https://player.vimeo.com/video/76979871', 'vimeo'],
  ])('reconnaît %s', (url, provider) => {
    expect(parseVideoUrl(url)?.provider).toBe(provider);
  });

  it('intègre YouTube sans cookie', () => {
    expect(parseVideoUrl('https://youtu.be/dQw4w9WgXcQ')?.embedUrl).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
    );
  });

  it.each([
    'https://www.youtube.com/watch?v=<script>',
    'javascript:alert(1)',
    'https://exemple.fr/video.mp4',
    'pas une adresse',
  ])('refuse %s', (url) => {
    expect(parseVideoUrl(url)).toBeNull();
  });
});
