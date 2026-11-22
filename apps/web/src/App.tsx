import { useEffect, useLayoutEffect } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { Button, Toast } from '@heroui/react';
import { Icon, Notice } from '@/components/ui';
import Home from '@/pages/Home';
import Room from '@/pages/Room';
import { usePreferences, useRooms } from '@/store';

export default function App() {
  const { mode, toggle } = usePreferences();

  useLayoutEffect(() => {
    document.documentElement.dataset['theme'] = mode;
  }, [mode]);

  useEffect(() => {
    function syncRooms(event: StorageEvent) {
      if (event.key === useRooms.persist.getOptions().name && event.newValue) {
        void useRooms.persist.rehydrate();
      }
    }
    window.addEventListener('storage', syncRooms);
    return () => window.removeEventListener('storage', syncRooms);
  }, []);

  const themeAction =
    mode === 'light' ? 'ダークモードに切り替え' : 'ライトモードに切り替え';

  return (
    <div className="app-shell">
      <Toast.Provider placement="bottom end" maxVisibleToasts={3} />
      <a href="#main-content" className="skip-link">
        本文へ移動
      </a>
      <header className="app-header">
        <div className="app-container header-inner">
          <Link to="/" className="wordmark">
            <span className="brand-icon">
              <Icon name="split" />
            </span>
            walican
          </Link>
          <Button
            variant="ghost"
            isIconOnly
            onPress={toggle}
            aria-label={themeAction}
          >
            <Icon name={mode === 'light' ? 'moon' : 'sun'} />
          </Button>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="app-container app-main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/rooms/:id" element={<Room />} />
          <Route
            path="*"
            element={
              <Notice status="accent">
                ページが見つかりません。{' '}
                <Link className="text-link" to="/">
                  開いた部屋へ
                </Link>
              </Notice>
            }
          />
        </Routes>
      </main>
      <footer className="app-container app-footer">
        <span>walican</span>
        <a href="/swagger-ui/">API ドキュメント</a>
      </footer>
    </div>
  );
}
