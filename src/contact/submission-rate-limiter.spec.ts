import { SubmissionRateLimiter } from './submission-rate-limiter';

describe('SubmissionRateLimiter', () => {
  let now = 0;
  const clock = () => now;

  beforeEach(() => {
    now = 1_000_000;
  });

  it('autorise jusqu’à la limite puis refuse', () => {
    const limiter = new SubmissionRateLimiter(
      { maxAttempts: 2, windowMs: 1000 },
      clock,
    );

    expect(limiter.tryConsume('ip')).toBe(true);
    expect(limiter.tryConsume('ip')).toBe(true);
    expect(limiter.tryConsume('ip')).toBe(false);
  });

  it('compte chaque client séparément', () => {
    const limiter = new SubmissionRateLimiter(
      { maxAttempts: 1, windowMs: 1000 },
      clock,
    );

    expect(limiter.tryConsume('a')).toBe(true);
    expect(limiter.tryConsume('b')).toBe(true);
    expect(limiter.tryConsume('a')).toBe(false);
  });

  it('libère les tentatives sorties de la fenêtre', () => {
    const limiter = new SubmissionRateLimiter(
      { maxAttempts: 1, windowMs: 1000 },
      clock,
    );

    expect(limiter.tryConsume('ip')).toBe(true);
    now += 1001;
    expect(limiter.tryConsume('ip')).toBe(true);
  });

  it('isLimited consulte la limite sans consommer de tentative', () => {
    const limiter = new SubmissionRateLimiter(
      { maxAttempts: 2, windowMs: 1000 },
      () => 0,
    );
    expect(limiter.isLimited('a')).toBe(false);
    limiter.tryConsume('a');
    expect(limiter.isLimited('a')).toBe(false);
    limiter.tryConsume('a');
    expect(limiter.isLimited('a')).toBe(true);
  });
});
