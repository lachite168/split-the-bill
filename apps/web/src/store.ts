import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { RoomSummary, Session } from '@/api';

export interface VisitedRoom {
  room: RoomSummary;
  lastOpened: string;
  session?: { token: string; expires_at: string };
}

interface RoomsState {
  rooms: Record<string, VisitedRoom>;
  enter: (session: Session) => void;
  reopen: (id: string, token: string, expires_at: string) => void;
  remember: (room: RoomSummary) => void;
  expire: (id: string, token: string) => void;
}

export const useRooms = create(
  persist<RoomsState>(
    (set, get) => ({
      rooms: {},
      enter: ({ room, token, expires_at }) =>
        set((state) => ({
          rooms: {
            ...state.rooms,
            [room.id]: {
              room,
              lastOpened: new Date().toISOString(),
              session: { token, expires_at },
            },
          },
        })),
      reopen: (id, token, expires_at) => {
        const entry = get().rooms[id];
        if (entry?.session?.token !== token) return;
        set((state) => ({
          rooms: {
            ...state.rooms,
            [id]: {
              ...entry,
              lastOpened: new Date().toISOString(),
              session: { token, expires_at },
            },
          },
        }));
      },
      remember: (room) => {
        const entry = get().rooms[room.id];
        if (
          !entry ||
          (entry.room.name === room.name &&
            entry.room.archived_at === room.archived_at)
        )
          return;
        set((state) => ({
          rooms: { ...state.rooms, [room.id]: { ...entry, room } },
        }));
      },
      expire: (id, token) => {
        const entry = get().rooms[id];
        if (entry?.session?.token !== token) return;
        set((state) => ({
          rooms: { ...state.rooms, [id]: { ...entry, session: undefined } },
        }));
      },
    }),
    { name: 'walican-rooms-v1' },
  ),
);

export const usePreferences = create(
  persist<{ mode: 'light' | 'dark'; toggle: () => void }>(
    (set) => ({
      mode: 'light',
      toggle: () =>
        set((s) => ({ mode: s.mode === 'light' ? 'dark' : 'light' })),
    }),
    { name: 'walican-preferences' },
  ),
);
