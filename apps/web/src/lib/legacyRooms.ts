import type { LegacyRoom, RoomSummary } from '../api/types.ts';

const storageKey = 'walican-rooms-v1';
type BrowserStorage = Pick<Storage, 'getItem' | 'setItem'>;

type BrowserHistory = {
  state?: {
    rooms?: Record<
      string,
      {
        lastOpened?: string;
        room?: RoomSummary;
        session?: { token?: string };
      }
    >;
  };
};

function read(storage: BrowserStorage): BrowserHistory {
  return JSON.parse(storage.getItem(storageKey) ?? '{}') ?? {};
}

export function legacyRooms(
  storage: BrowserStorage = localStorage,
): LegacyRoom[] {
  try {
    return Object.entries(read(storage).state?.rooms ?? {}).flatMap(
      ([id, entry]) => {
        const token = entry?.session?.token;
        const lastOpened = entry?.lastOpened;
        const room = entry?.room;
        return /^[a-z0-9_-]{4,32}$/.test(id) &&
          typeof room?.name === 'string' &&
          typeof room.created_at === 'string' &&
          Number.isFinite(Date.parse(room.created_at)) &&
          typeof lastOpened === 'string' &&
          Number.isFinite(Date.parse(lastOpened))
          ? [
              {
                room_id: id,
                room,
                token:
                  typeof token === 'string' && /^[a-f0-9]{64}$/.test(token)
                    ? token
                    : undefined,
                last_opened: new Date(lastOpened).toISOString(),
              },
            ]
          : [];
      },
    );
  } catch {
    return [];
  }
}

export function removeImportedRooms(
  imported: LegacyRoom[],
  storage: BrowserStorage = localStorage,
) {
  const history = read(storage);
  const rooms = history.state?.rooms;
  if (!rooms) return;
  for (const { room_id, token, last_opened } of imported) {
    const saved = rooms[room_id];
    if (
      Object.hasOwn(rooms, room_id) &&
      saved &&
      Date.parse(saved.lastOpened ?? '') === Date.parse(last_opened) &&
      saved.session?.token === token
    ) {
      delete rooms[room_id];
    }
  }
  storage.setItem(storageKey, JSON.stringify(history));
}
