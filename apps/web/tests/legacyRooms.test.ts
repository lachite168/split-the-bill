import { deepStrictEqual, equal } from 'node:assert/strict';
import { test } from 'node:test';
import { legacyRooms, removeImportedRooms } from '../src/lib/legacyRooms.ts';

test('Migrates browser history with and without room tokens and preserves newer entries', () => {
  const lastOpened = '2026-11-20T00:00:00.000Z';
  const room = {
    id: 'old-room',
    name: '旅行',
    created_at: lastOpened,
    archived_at: null,
  };
  const saved = {
    state: {
      rooms: {
        'old-room': { room, lastOpened, session: { token: 'a'.repeat(64) } },
        'past-room': { room: { ...room, id: 'past-room' }, lastOpened },
      },
    },
  };
  let data = JSON.stringify(saved);
  const storage = {
    getItem: () => data,
    setItem: (_key: string, value: string) => {
      data = value;
    },
  };
  const entries = legacyRooms(storage);
  deepStrictEqual(
    entries.map((entry) => [entry.room_id, Boolean(entry.token)]),
    [
      ['old-room', true],
      ['past-room', false],
    ],
  );
  saved.state.rooms['old-room'].session.token = 'b'.repeat(64);
  data = JSON.stringify(saved);
  removeImportedRooms(entries, storage);
  equal(legacyRooms(storage).length, 1);
  equal(legacyRooms(storage)[0]?.token, 'b'.repeat(64));
});
