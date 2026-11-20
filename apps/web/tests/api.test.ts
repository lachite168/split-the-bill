import { deepStrictEqual, equal, rejects } from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError, roomApi, type RecordInput } from '../src/api.ts';

test('Creating the same operation again sends the same key and body', async (context) => {
  const input: RecordInput = {
    kind: 'settlement',
    from_id: 'a',
    to_id: 'b',
    amount: 42,
    memo: '',
  };
  const key = '07814cf0-567f-4f02-afa0-4ad97927165e';
  let attempts = 0;
  context.mock.method(
    globalThis,
    'fetch',
    async (path: string, options?: RequestInit) => {
      equal(path, '/api/rooms/trip-2026/records');
      equal(options?.method, 'POST');
      equal(options?.cache, 'no-store');
      const headers = new Headers(options?.headers);
      equal(headers.get('authorization'), 'Bearer example-token');
      equal(headers.get('idempotency-key'), key);
      deepStrictEqual(JSON.parse(String(options?.body)), input);
      attempts += 1;
      if (attempts === 1) throw new TypeError('Network disconnected');
      return Response.json({ record: { id: 'saved-id', input }, warnings: [] });
    },
  );
  const room = roomApi('trip-2026', 'example-token');
  await rejects(room.addRecord(input, key), TypeError);
  equal((await room.addRecord(input, key)).record.id, 'saved-id');
});

test('Server errors retain their status, code, and display message', async (context) => {
  context.mock.method(globalThis, 'fetch', async () =>
    Response.json(
      { code: 'overflow', message: 'オーバーフローしました' },
      { status: 422 },
    ),
  );
  await rejects(
    roomApi('trip-2026', 'example-token').archive(true, false),
    (error: unknown) =>
      error instanceof ApiError &&
      error.status === 422 &&
      error.code === 'overflow' &&
      error.message === 'オーバーフローしました',
  );
});
