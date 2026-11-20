import { equal, ok } from 'node:assert/strict';
import { test } from 'node:test';
import { makeTheme } from '../src/theme.ts';

test('Light theme initializes without a toggle button override', () => {
  const theme = makeTheme('light');

  equal(theme.palette.mode, 'light');
  equal(Object.hasOwn(theme.components ?? {}, 'MuiToggleButton'), false);
});

test('Dark theme initializes with the toggle button contrast override', () => {
  const theme = makeTheme('dark');

  equal(theme.palette.mode, 'dark');
  ok(theme.components?.MuiToggleButton?.styleOverrides?.root);
});
