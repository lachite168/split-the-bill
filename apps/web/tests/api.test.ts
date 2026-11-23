import { deepStrictEqual, equal, ok, rejects } from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { ApiError, roomApi, type RecordInput } from '../src/api.ts';
import {
  pendingRecords,
  submitRecord,
  UnconfirmedRecordError,
} from '../src/lib/recordOperations.ts';

const input: RecordInput = {
  kind: 'settlement',
  from_id: 'a',
  to_id: 'b',
  amount: 42,
  memo: '',
};

function mockStorage(context: TestContext) {
  const entries = new Map<string, string>();
  const localStorage = {
    get length() {
      return entries.size;
    },
    key: (index: number) => Array.from(entries.keys())[index] ?? null,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    removeItem: (key: string) => entries.delete(key),
  };
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: Object.assign(new EventTarget(), { localStorage }),
  });
  context.after(() => {
    Reflect.deleteProperty(globalThis, 'window');
  });
}

test('A lost response survives reopening the room and retrying after session expiry', async (context) => {
  mockStorage(context);
  const scope = 'test-user:trip-2026';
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
      equal(
        headers.get('authorization'),
        attempts < 2 ? 'Bearer example-token' : 'Bearer renewed-token',
      );
      equal(headers.get('idempotency-key'), key);
      deepStrictEqual(JSON.parse(String(options?.body)), input);
      deepStrictEqual(pendingRecords(scope), [{ key, input }]);
      attempts += 1;
      if (attempts === 1) throw new TypeError('Network disconnected');
      if (attempts === 2)
        return Response.json({ code: 'unauthorized' }, { status: 401 });
      return Response.json({ record: { id: 'saved-id', input }, warnings: [] });
    },
  );
  const room = roomApi('trip-2026', 'example-token');
  await rejects(
    submitRecord(scope, { key, input }, room.addRecord),
    UnconfirmedRecordError,
  );
  const [operation] = pendingRecords(scope);
  ok(operation);
  deepStrictEqual(operation, { key, input });
  deepStrictEqual(pendingRecords('other-user:trip-2026'), []);
  deepStrictEqual(pendingRecords('test-user:other-room'), []);
  await rejects(
    submitRecord(scope, operation, room.addRecord),
    UnconfirmedRecordError,
  );
  deepStrictEqual(pendingRecords(scope), [operation]);
  const renewed = roomApi('trip-2026', 'renewed-token');
  const result = await submitRecord(scope, operation, renewed.addRecord);
  equal(result.record.id, 'saved-id');
  deepStrictEqual(pendingRecords(scope), []);
});

test('A confirmed rejection removes only the rejected operation', async (context) => {
  mockStorage(context);
  const unconfirmed = { key: 'first', input };
  await rejects(
    submitRecord('trip-2026', unconfirmed, async () => {
      throw new TypeError('Network disconnected');
    }),
    UnconfirmedRecordError,
  );
  await rejects(
    submitRecord('trip-2026', { key: 'second', input }, async () => {
      throw new ApiError(422, 'オーバーフローしました', 'overflow');
    }),
    ApiError,
  );
  deepStrictEqual(pendingRecords('trip-2026'), [unconfirmed]);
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
