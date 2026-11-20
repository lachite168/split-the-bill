import React, { useMemo, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import {
  Alert,
  Button,
  CircularProgress,
  Container,
  CssBaseline,
  ThemeProvider,
  Typography,
} from '@mui/material';
import { SnackbarProvider } from 'notistack';
import { usePreferences } from '@/store';
import { makeTheme } from '@/theme';
import App from '@/App';
import { api, errorMessage, type TraqUser } from '@/api';
import './style.css';

const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

function SignedInApp({ user }: { user: TraqUser }) {
  const [userClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, retry: false } },
      }),
  );
  return (
    <QueryClientProvider client={userClient}>
      <App user={user} />
    </QueryClientProvider>
  );
}

function Session() {
  const session = useQuery({
    queryKey: ['traq-session'],
    queryFn: ({ signal }) => api.session(signal),
  });
  if (session.isSuccess && session.data)
    return <SignedInApp key={session.data.id} user={session.data} />;
  if (import.meta.env.DEV && session.isSuccess) {
    const { pathname, search, hash } = window.location;
    const params = new URLSearchParams({ returnTo: pathname + search + hash });
    return (
      <Container component="main" maxWidth="sm" sx={{ py: 8 }}>
        <Typography component="h1" variant="h4" gutterBottom>
          walican
        </Typography>
        <Button
          variant="contained"
          href={`http://127.0.0.1:5173/auth/traq/login?${params}`}
        >
          traQ でログイン
        </Button>
      </Container>
    );
  }
  return (
    <Container component="main" maxWidth="sm" sx={{ py: 8 }}>
      {session.isPending ? (
        <CircularProgress size={24} aria-label="ログイン状態を確認中" />
      ) : (
        <Alert
          severity="error"
          action={
            <Button onClick={() => window.location.reload()}>再読み込み</Button>
          }
        >
          {errorMessage(session.error)}
        </Alert>
      )}
    </Container>
  );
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
            <Session />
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
