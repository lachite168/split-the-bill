import { createTheme } from '@mui/material/styles';
import themeColors from './theme-colors.json' with { type: 'json' };

const { accent, onAccent } = themeColors;

export function makeTheme(mode: 'light' | 'dark') {
  const light = mode === 'light';
  const colors = themeColors[mode];
  const { primary, text, muted, surface, line, outline, control } = {
    primary: accent,
    outline: colors.line,
    ...colors,
  };

  return createTheme({
    palette: {
      mode,
      primary: { main: primary },
      text: { primary: text, secondary: muted },
      background: { default: colors.background, paper: surface },
      divider: line,
      ...(light ? {} : { action: { active: muted } }),
    },
    typography: {
      fontFamily: 'system-ui, "Noto Sans JP", "Yu Gothic UI", sans-serif',
      h2: { fontWeight: 800, lineHeight: 1.25 },
      h3: {
        fontWeight: 780,
        lineHeight: 1.24,
        fontSize: 'clamp(1.75rem, 4vw, 2.65rem)',
      },
      h5: { fontWeight: 750, letterSpacing: '-0.025em' },
      h6: { fontWeight: 700, lineHeight: 1.35 },
      subtitle1: { fontWeight: 700, lineHeight: 1.5 },
      subtitle2: { fontWeight: 680 },
      button: { textTransform: 'none', fontWeight: 700, letterSpacing: 0 },
    },
    shape: { borderRadius: 10 },
    components: {
      MuiButtonBase: {
        styleOverrides: {
          root: {
            '&.Mui-focusVisible': {
              outline: '2px solid var(--walican-fg)',
              outlineOffset: 3,
            },
          },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            minHeight: 44,
            lineHeight: 1.4,
            variants: [
              {
                props: { variant: 'contained', color: 'primary' },
                style: {
                  '--variant-containedBg': accent,
                  '--variant-containedColor': onAccent,
                  '&:hover': {
                    '--variant-containedBg': 'var(--walican-accent-hover)',
                  },
                },
              },
              {
                props: { variant: 'outlined', color: 'primary' },
                style: { '--variant-outlinedBorder': control },
              },
            ],
          },
        },
      },
      MuiIconButton: {
        styleOverrides: { root: { minWidth: 44, minHeight: 44 } },
      },
      MuiCard: {
        defaultProps: { variant: 'outlined' },
        styleOverrides: { root: { borderRadius: 16, borderColor: outline } },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          notchedOutline: { borderColor: control },
        },
      },
      ...(light
        ? {}
        : {
            MuiToggleButton: {
              styleOverrides: {
                root: {
                  '&.Mui-selected:not(.Mui-disabled)': {
                    color: primary,
                    borderColor: control,
                    '&, &:hover': { backgroundColor: 'var(--walican-tint)' },
                  },
                },
              },
            },
          }),
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 18,
            '& > form': {
              display: 'flex',
              flexDirection: 'column',
              minHeight: 0,
            },
            '@media (max-width: 600px)': {
              margin: 16,
              width: 'calc(100% - 32px)',
              maxHeight: 'calc(100% - 32px)',
            },
          },
        },
      },
      MuiDialogTitle: {
        styleOverrides: { root: { fontWeight: 750 } },
      },
      MuiDialogContent: {
        styleOverrides: {
          root: {
            '.MuiDialogTitle-root + &, form > &:first-child': {
              paddingTop: 10,
            },
          },
        },
      },
      MuiDialogActions: {
        defaultProps: { disableSpacing: true },
        styleOverrides: {
          root: {
            padding: '12px 24px 16px',
            gap: 8,
            flexWrap: 'wrap',
            borderTop: `1px solid ${line}`,
          },
        },
      },
      MuiCssBaseline: {
        styleOverrides: {
          html: {
            colorScheme: mode,
            '--walican-accent': accent,
            '--walican-accent-hover': colors.accentHover,
            '--walican-line': line,
            '--walican-outline': outline,
            '--walican-control': control,
            '--walican-surface': surface,
            '--walican-muted': muted,
            '--walican-fg': primary,
            '--walican-tint': colors.tint,
            '--walican-hover': colors.hover,
            '--walican-amber-bg': colors.amberBackground,
            '--walican-amber-fg': colors.amberText,
            '--walican-teal-bg': colors.tealBackground,
            '--walican-teal-fg': colors.tealText,
          },
        },
      },
    },
  });
}
