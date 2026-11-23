import { Link as RouterLink, Route, Routes } from 'react-router-dom';
import {
  Alert,
  Box,
  Container,
  IconButton,
  Link,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  CallSplitRounded,
  DarkModeOutlined,
  LightModeOutlined,
} from '@mui/icons-material';
import Home from '@/pages/Home';
import Room from '@/pages/Room';
import { usePreferences } from '@/store';
import type { TraqUser } from '@/api';
import TraqAvatar from '@/components/TraqAvatar';

export default function App({ user }: { user: TraqUser }) {
  const { mode, toggle } = usePreferences();
  const themeAction =
    mode === 'light' ? 'ダークモードに切り替え' : 'ライトモードに切り替え';

  return (
    <Box className="app-shell">
      <a href="#main-content" className="skip-link">
        本文へ移動
      </a>
      <Box component="header" className="app-header">
        <Container maxWidth="lg">
          <Stack direction="row" className="header-inner">
            <Link
              component={RouterLink}
              to="/"
              color="text.primary"
              underline="none"
              className="wordmark"
            >
              <span className="brand-icon">
                <CallSplitRounded />
              </span>
              walican
            </Link>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Tooltip title={`@${user.name}`}>
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{ alignItems: 'center' }}
                >
                  <TraqAvatar username={user.name} />
                  <Typography
                    variant="body2"
                    sx={{ display: { xs: 'none', sm: 'block' } }}
                  >
                    {user.displayName.trim() || user.name}
                  </Typography>
                </Stack>
              </Tooltip>
              <Tooltip title={themeAction}>
                <IconButton onClick={toggle} aria-label={themeAction}>
                  {mode === 'light' ? (
                    <DarkModeOutlined />
                  ) : (
                    <LightModeOutlined />
                  )}
                </IconButton>
              </Tooltip>
            </Stack>
          </Stack>
        </Container>
      </Box>
      <Container
        component="main"
        id="main-content"
        tabIndex={-1}
        maxWidth="lg"
        className="app-main"
      >
        <Routes>
          <Route path="/" element={<Home userId={user.id} />} />
          <Route path="/rooms/:id" element={<Room userId={user.id} />} />
          <Route
            path="*"
            element={
              <Alert severity="info">
                ページが見つかりません。{' '}
                <Link component={RouterLink} to="/">
                  開いた部屋へ
                </Link>
              </Alert>
            }
          />
        </Routes>
      </Container>
      <Container component="footer" maxWidth="lg" className="app-footer">
        <Typography variant="body2" color="text.secondary">
          walican
        </Typography>
        <Link
          href="/swagger-ui/"
          variant="body2"
          color="text.secondary"
          underline="hover"
        >
          API ドキュメント
        </Link>
      </Container>
    </Box>
  );
}
