import { NestExpressApplication } from '@nestjs/platform-express';

/**
 * Lit le flux d'événements de l'API jusqu'à ce que `count` versions de ce type
 * soient reçues ; `afterFirst` est appelée une fois la première arrivée.
 */
export async function listenVersions(
  app: NestExpressApplication,
  authorization: string,
  type: string,
  count: number,
  afterFirst: () => Promise<void>,
): Promise<string[]> {
  await app.listen(0, '127.0.0.1');
  const controller = new AbortController();
  const response = await fetch(`${await app.getUrl()}/api/v1/evenements`, {
    headers: { Authorization: authorization },
    signal: controller.signal,
  });
  expect(response.headers.get('content-type')).toContain('text/event-stream');
  const reader = (response.body as ReadableStream<Uint8Array>).getReader();
  const decoder = new TextDecoder();
  let text = '';
  let started = false;
  const versions = () =>
    text
      .split('\n\n')
      .filter((block) => block.split('\n').includes(`event: ${type}`))
      .map((block) => /^data: (.+)$/m.exec(block)?.[1])
      .filter((data): data is string => data !== undefined)
      .map((data) => (JSON.parse(data) as { version: string }).version);
  while (versions().length < count) {
    const { value, done } = (await reader.read()) as {
      value?: Uint8Array;
      done: boolean;
    };
    if (done) break;
    text += decoder.decode(value, { stream: true });
    if (!started && versions().length === 1) {
      started = true;
      await afterFirst();
    }
  }
  controller.abort();
  return versions();
}
