import { createTheme } from '@mui/material/styles';
import themeColors from './theme-colors.json' with { type: 'json' };

const { accent, onAccent, success } = themeColors;

export function makeTheme(mode: 'light' | 'dark') {
  const colors = themeColors[mode];
  const { text, muted, surface, neutral, line, control, segment, action } =
    colors;
  const fill = themeColors.light.action;
  const fillHover = themeColors.light.actionHover;

  return createTheme({
    palette: {
      mode,
      primary: { main: action },
      success: { main: success },
      warning: { main: colors.warning },
      error: { main: colors.dangerText },
      text: { primary: text, secondary: muted },
      background: { default: colors.background, paper: surface },
      divider: line,
      action: { active: muted },
    },
    typography: {
      fontFamily: 'system-ui, "Noto Sans JP", "Yu Gothic UI", sans-serif',
      h3: {
        fontSize: 'clamp(1.875rem, 4.5vw, 2.55rem)',
        fontWeight: 730,
        lineHeight: 1.2,
        letterSpacing: '-0.035em',
      },
      h5: { fontSize: '1.25rem', fontWeight: 720, lineHeight: 1.35 },
      h6: { fontSize: '1.075rem', fontWeight: 700, lineHeight: 1.45 },
      subtitle1: { fontWeight: 670, lineHeight: 1.45 },
      subtitle2: { fontWeight: 650, fontSize: '0.875rem' },
      body2: { lineHeight: 1.6 },
      button: { textTransform: 'none', fontWeight: 660, letterSpacing: 0 },
    },
    shape: { borderRadius: 12 },
    components: {
      MuiButtonBase: {
        styleOverrides: {
          root: {
            '&.Mui-focusVisible': {
              outline: '2px solid var(--walican-focus)',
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
            paddingInline: 16,
            lineHeight: 1.4,
            variants: [
              {
                props: { variant: 'contained', color: 'primary' },
                style: {
                  '--variant-containedBg': fill,
                  '--variant-containedColor': onAccent,
                  '&:hover': { '--variant-containedBg': fillHover },
                },
              },
              {
                props: { variant: 'outlined', color: 'primary' },
                style: {
                  '--variant-outlinedBorder': line,
                  '--variant-outlinedColor': text,
                  '&:hover': {
                    '--variant-outlinedBg': neutral,
                    '--variant-outlinedBorder': control,
                  },
                },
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
        styleOverrides: {
          root: {
            borderRadius: 20,
            borderColor: line,
            backgroundImage: 'none',
          },
        },
      },
      MuiChip: {
        styleOverrides: { root: { borderRadius: 100, fontWeight: 650 } },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            '&.MuiAlert-standardError': {
              color: colors.dangerText,
              backgroundColor: `color-mix(in oklab, ${colors.danger} 12%, ${surface})`,
            },
            '&.MuiAlert-standardWarning': {
              color: 'var(--walican-warning-fg)',
              backgroundColor: 'var(--walican-warning-soft)',
            },
            '&.MuiAlert-standardSuccess': {
              color: 'var(--walican-success-fg)',
              backgroundColor: 'var(--walican-success-soft)',
            },
          },
        },
      },
      MuiTextField: {
        defaultProps: { size: 'small' },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            backgroundColor: surface,
            '&:not(.MuiInputBase-multiline)': { minHeight: 44 },
            '&:hover:not(.Mui-disabled) .MuiOutlinedInput-notchedOutline': {
              borderColor: text,
            },
          },
          notchedOutline: { borderColor: control },
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            minHeight: 44,
            fontWeight: 650,
            textTransform: 'none',
            '&.Mui-selected:not(.Mui-disabled)': {
              color: action,
              borderColor: action,
              '&, &:hover': { backgroundColor: 'var(--walican-tint)' },
            },
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 24,
            backgroundImage: 'none',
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
        styleOverrides: { root: { paddingTop: 20, fontWeight: 720 } },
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
            '--walican-focus': action,
            '--walican-fg': text,
            '--walican-muted': muted,
            '--walican-line': line,
            '--walican-surface': surface,
            '--walican-neutral': neutral,
            '--walican-segment': segment,
            '--walican-tint': `color-mix(in oklab, ${accent} 12%, ${surface})`,
            '--walican-hover': `color-mix(in oklab, ${surface} 95%, ${text})`,
            '--walican-success-soft': `color-mix(in oklab, ${success} 14%, ${surface})`,
            '--walican-warning-soft': `color-mix(in oklab, ${colors.warning} 15%, ${surface})`,
            '--walican-warning-fg':
              mode === 'light' ? '#855600' : colors.warning,
            '--walican-success-fg': mode === 'light' ? '#087137' : success,
          },
        },
      },
    },
  });
}
