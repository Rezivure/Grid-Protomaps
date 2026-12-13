import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../src/index.ts';

const archive = Uint8Array.from({ length: 256 }, (_, index) => index);

for (const [range, start, end] of [
  ['bytes=0-126', 0, 126],
  ['bytes=128-159', 128, 159],
  ['bytes=0-0', 0, 0],
  ['bytes=240-', 240, 255],
  ['bytes=240-999', 240, 255],
] as const) {
  test(`returns matching headers and bytes for ${range}`, async () => {
    const env = {
      BUCKET: {
        async get(_key: string, options?: { range: { offset: number; length?: number } }) {
          const offset = options?.range.offset ?? 0;
          const body = archive.slice(offset, offset + (options?.range.length ?? archive.length));
          // R2 size is the full object size, even for a partial response.
          return { size: archive.length, range: { offset, length: body.length }, body };
        },
      },
    };
    const response = await worker.fetch(
      new Request('https://maps.example/v1/test.pmtiles', { headers: { Range: range } }),
      env,
      {},
    );
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('Content-Range'), `bytes ${start}-${end}/${archive.length}`);
    assert.equal(response.headers.get('Content-Length'), String(end - start + 1));
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), archive.slice(start, end + 1));
  });
}
