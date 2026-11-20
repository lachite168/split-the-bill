import { useEffect } from 'react';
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
import { usePreferences, useRooms } from '@/store';

export default function App() {
  const { mode, toggle } = usePreferences();
  useEffect(() => {
    function syncRooms(event: StorageEvent) {
      if (event.key === useRooms.persist.getOptions().name && event.newValue) {
        void useRooms.persist.rehydrate();
      }
    }
    window.addEventListener('storage', syncRooms);
    return () => window.removeEventListener('storage', syncRooms);
  }, []);
  return (
    <Box className="app-shell">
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
            <Tooltip title={mode === 'light' ? 'ダークモード' : 'ライトモード'}>
              <IconButton onClick={toggle} aria-label="テーマを切り替え">
                {mode === 'light' ? (
                  <DarkModeOutlined />
                ) : (
                  <LightModeOutlined />
                )}
              </IconButton>
            </Tooltip>
          </Stack>
        </Container>
      </Box>
      <Container component="main" maxWidth="lg" className="app-main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/rooms/:id" element={<Room />} />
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
