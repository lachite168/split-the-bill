import { equal, ok } from 'node:assert/strict';
import { test } from 'node:test';
import type { RoomSummary } from '../src/api.ts';

test('Expiring a session preserves its room history and newer tokens', async (context) => {
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      },
    },
  });
  context.after(() => {
    Reflect.deleteProperty(globalThis, 'window');
  });
  const { useRooms } = await import('../src/store.ts');
  const room: RoomSummary = {
    id: 'trip-2026',
    name: '旅行',
    created_at: '2026-11-20T00:00:00Z',
    archived_at: null,
  };
  useRooms
    .getState()
    .enter({ room, token: 'latest', expires_at: '2026-12-20T00:00:00Z' });
  useRooms.getState().expire(room.id, 'older');
  equal(useRooms.getState().rooms[room.id]?.session?.token, 'latest');
  useRooms.getState().expire(room.id, 'latest');
  useRooms
    .getState()
    .remember({ ...room, archived_at: '2026-11-21T00:00:00Z' });
  const entry = useRooms.getState().rooms[room.id];
  equal(entry?.session, undefined);
  equal(entry?.room.name, '旅行');
  ok(entry?.room.archived_at);
  const saved = storage.get('walican-rooms-v1') ?? '';
  ok(saved.includes(room.id));
  equal(saved.includes('latest'), false);
});
