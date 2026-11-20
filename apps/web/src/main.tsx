import React, { useMemo } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import { SnackbarProvider } from 'notistack';
import { usePreferences } from '@/store';
import App from '@/App';
import './style.css';
const client = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: false },
    mutations: { retry: false },
  },
});
function Root() {
  const mode = usePreferences((s) => s.mode);
  const theme = useMemo(
    () =>
      createTheme({
        palette: {
          mode,
          primary: { main: mode === 'light' ? '#216553' : '#93dac2' },
          background: {
            default: mode === 'light' ? '#f7f9f7' : '#101b18',
            paper: mode === 'light' ? '#ffffff' : '#182622',
          },
        },
        typography: {
          fontFamily: '"Noto Sans JP", system-ui, sans-serif',
          h2: { fontWeight: 800, lineHeight: 1.2 },
          h3: {
            fontWeight: 780,
            lineHeight: 1.18,
            fontSize: 'clamp(1.75rem, 4vw, 2.85rem)',
          },
          h5: { fontWeight: 750 },
          h6: { fontWeight: 700 },
          subtitle1: { fontWeight: 700 },
          subtitle2: { fontWeight: 680 },
          button: { textTransform: 'none', fontWeight: 680 },
        },
        shape: { borderRadius: 12 },
        components: {
          MuiButton: {
            defaultProps: { disableElevation: true },
            styleOverrides: { root: { minHeight: 38, whiteSpace: 'nowrap' } },
          },
          MuiCard: { defaultProps: { variant: 'outlined' } },
          MuiDialogTitle: { styleOverrides: { root: { fontWeight: 750 } } },
          MuiDialogContent: {
            styleOverrides: { root: { paddingTop: '10px !important' } },
          },
          MuiDialogActions: {
            styleOverrides: { root: { padding: '12px 24px 20px' } },
          },
          MuiCssBaseline: {
            styleOverrides: {
              html: {
                colorScheme: mode,
                '--walican-line': mode === 'light' ? '#dce6e0' : '#31423b',
                '--walican-tint': mode === 'light' ? '#e7f3ed' : '#233d33',
                '--walican-fg': mode === 'light' ? '#216553' : '#93dac2',
                '--walican-hover': mode === 'light' ? '#f1f7f3' : '#20332c',
                '--walican-amber-bg': mode === 'light' ? '#fbf1dc' : '#473923',
                '--walican-amber-fg': mode === 'light' ? '#79501a' : '#f2cf8f',
                '--walican-blue-bg': mode === 'light' ? '#e9f0ff' : '#2a3a52',
                '--walican-blue-fg': mode === 'light' ? '#3a5994' : '#bacdfa',
              },
            },
          },
        },
      }),
    [mode],
  );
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
