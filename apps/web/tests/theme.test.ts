import { equal, ok } from 'node:assert/strict';
import { test } from 'node:test';
import { getContrastRatio } from '@mui/material/styles';
import { makeTheme } from '../src/theme.ts';
import colors from '../src/theme-colors.json' with { type: 'json' };

test('The light and dark themes use HeroUI default surfaces and readable text', () => {
  for (const mode of ['light', 'dark'] as const) {
    const theme = makeTheme(mode);
    const { background, text } = theme.palette;

    equal(theme.palette.mode, mode);
    equal(background.default, colors[mode].background);
    equal(background.paper, colors[mode].surface);
    ok(getContrastRatio(text.primary, background.paper) >= 4.5);
    ok(getContrastRatio(text.secondary, background.default) >= 4.5);
    ok(getContrastRatio(theme.palette.primary.main, background.paper) >= 4.5);
  }
});

test('Primary button text stays readable on the action and hover colors', () => {
  ok(getContrastRatio(colors.onAccent, colors.light.action) >= 4.5);
  ok(getContrastRatio(colors.onAccent, colors.light.actionHover) >= 4.5);
});
