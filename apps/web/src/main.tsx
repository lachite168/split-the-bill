import React, { useMemo } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import { SnackbarProvider } from 'notistack';
import { usePreferences } from '@/store';
import App from '@/App';
import './style.css';

const accent = '#2365de';
const client = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: false },
    mutations: { retry: false },
  },
});

function makeTheme(mode: 'light' | 'dark') {
  const light = mode === 'light';
  const primary = light ? accent : '#9abfff';
  const text = light ? '#172540' : '#edf3ff';
  const muted = light ? '#50617a' : '#b5c3d9';
  const surface = light ? '#ffffff' : '#17243a';
  const line = light ? '#dce4f0' : '#34445f';
  const control = light ? '#8291aa' : '#7083a3';

  return createTheme({
    palette: {
      mode,
      primary: { main: primary },
      text: { primary: text, secondary: muted },
      background: { default: light ? '#f4f7fc' : '#101a2b', paper: surface },
      divider: line,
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
                  '--variant-containedColor': '#fff',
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
        styleOverrides: { root: { borderRadius: 16, borderColor: line } },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          notchedOutline: { borderColor: control },
        },
      },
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
            '--walican-accent-hover': '#194faf',
            '--walican-line': line,
            '--walican-control': control,
            '--walican-surface': surface,
            '--walican-muted': muted,
            '--walican-fg': primary,
            '--walican-tint': light ? '#e9f1ff' : '#213659',
            '--walican-hover': light ? '#f0f5ff' : '#203252',
            '--walican-amber-bg': light ? '#fff0d7' : '#463721',
            '--walican-amber-fg': light ? '#755018' : '#f5d49d',
            '--walican-teal-bg': light ? '#e4f3f0' : '#1d3b3c',
            '--walican-teal-fg': light ? '#215f59' : '#a2dfd7',
          },
        },
      },
    },
  });
}

function Root() {
  const mode = usePreferences((s) => s.mode);
  const theme = useMemo(() => makeTheme(mode), [mode]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <QueryClientProvider client={client}>
        <SnackbarProvider maxSnack={3} autoHideDuration={3500}>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </SnackbarProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
