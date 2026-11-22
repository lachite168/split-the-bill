import { ok } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(
  new URL('../src/styles/theme.css', import.meta.url),
  'utf8',
);

function luminance(hex: string) {
  const [r = 0, g = 0, b = 0] = (hex.match(/\w{2}/g) ?? []).map((channel) => {
    const value = Number.parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

for (const mode of ['light', 'dark']) {
  test(`The ${mode} theme keeps text legible on its surfaces`, () => {
    const palette = css.match(
      new RegExp(`\\[data-theme='${mode}'\\]\\s*\\{([^}]+)\\}`),
    )?.[1];
    ok(palette?.includes(`color-scheme: ${mode};`));

    function color(token: string) {
      const value = palette?.match(new RegExp(`--${token}: (#\\w{6});`))?.[1];
      ok(value, `Missing --${token} in the ${mode} palette`);
      return luminance(value);
    }

    for (const [text, background] of [
      ['foreground', 'background'],
      ['surface-foreground', 'surface'],
      ['muted', 'surface'],
      ['muted', 'walican-hero'],
      ['accent-foreground', 'accent'],
    ] as const) {
      const a = color(text);
      const b = color(background);
      const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      ok(
        contrast >= 4.5,
        `${text} on ${background} has ${contrast.toFixed(2)} contrast`,
      );
    }
  });
}
