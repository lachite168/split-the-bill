import { create } from 'zustand';
import { persist } from 'zustand/middleware';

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
