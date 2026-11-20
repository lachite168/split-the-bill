import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Stack,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import {
  AddRounded,
  ArchiveOutlined,
  LinkRounded,
  PaymentsOutlined,
  ReceiptLongOutlined,
  ReplayRounded,
  SettingsOutlined,
  SwapHorizRounded,
} from '@mui/icons-material';
import { errorMessage, type RoomView } from '@/api';
import { dateTime } from '@/lib/format';
import { Balances } from '@/components/ledger/Balances';
import { SettlementPanel } from '@/components/ledger/SettlementPanel';
import { RecordsPanel } from '@/components/records/RecordList';
import BackLink from './RoomBackLink';
import RoomStats from './RoomStats';
import RoomSettings from './RoomSettings';
import type { DialogState } from './RoomDialogs';

type Screen = 'records' | 'settlement' | 'settings';

export default function RoomDashboard({
  view,
  setDialog,
  refreshError,
}: {
  view: RoomView;
  setDialog: (dialog: DialogState) => void;
  refreshError: Error | null;
}) {
  const [screen, setScreen] = useState<Screen>('records');
  const archived = Boolean(view.room.archived_at);
  const startRecord = (kind: 'expense' | 'refund' | 'settlement') =>
    setDialog({ type: 'record', target: { type: 'new', kind } });

  return (
    <Stack spacing={2.5}>
      <BackLink />
      <Stack className="room-heading" direction="row">
        <Box sx={{ minWidth: 0 }}>
          <Stack
            direction="row"
            sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}
          >
            <Typography
              component="h1"
              variant="h3"
              sx={{ overflowWrap: 'anywhere' }}
            >
              {view.room.name}
            </Typography>
            {archived && (
              <Chip
                size="small"
                icon={<ArchiveOutlined />}
                label="アーカイブ済み"
              />
            )}
          </Stack>
          <Typography
            color="text.secondary"
            variant="body2"
            sx={{ mt: 0.75, overflowWrap: 'anywhere' }}
          >
            部屋ID　{view.room.id}
          </Typography>
        </Box>
        <Button
          variant="outlined"
          startIcon={<LinkRounded />}
          onClick={() => setDialog({ type: 'share' })}
        >
          共有リンク
        </Button>
      </Stack>

      {archived && (
        <Alert
          severity="info"
          action={
            <Button
              color="inherit"
              onClick={() => setDialog({ type: 'archive' })}
            >
              アーカイブ解除
            </Button>
          }
        >
          アーカイブ日時　
          {view.room.archived_at && dateTime(view.room.archived_at)}
        </Alert>
      )}
      {refreshError !== null && (
        <Alert severity="warning">{errorMessage(refreshError)}</Alert>
      )}

      <RoomStats view={view} />
      <Box className="room-tabs">
        <Tabs
          value={screen}
          onChange={(_event, value: Screen) => setScreen(value)}
          aria-label="部屋のメニュー"
          variant="scrollable"
          scrollButtons={false}
        >
          <Tab
            id="records-tab"
            aria-controls="room-tab-panel"
            value="records"
            label="記録"
            icon={<ReceiptLongOutlined />}
            iconPosition="start"
          />
          <Tab
            id="settlement-tab"
            aria-controls="room-tab-panel"
            value="settlement"
            label="精算"
            icon={<SwapHorizRounded />}
            iconPosition="start"
          />
          <Tab
            id="settings-tab"
            aria-controls="room-tab-panel"
            value="settings"
            label="設定"
            icon={<SettingsOutlined />}
            iconPosition="start"
          />
        </Tabs>
      </Box>

      <Box
        id="room-tab-panel"
        role="tabpanel"
        aria-labelledby={`${screen}-tab`}
      >
        {screen === 'records' && (
          <Stack spacing={2}>
            {!archived && (
              <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
                <Button
                  variant="contained"
                  startIcon={<AddRounded />}
                  onClick={() => startRecord('expense')}
                >
                  支出を追加
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<ReplayRounded />}
                  onClick={() => startRecord('refund')}
                >
                  返金を追加
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<PaymentsOutlined />}
                  onClick={() => startRecord('settlement')}
                >
                  精算を記録
                </Button>
              </Stack>
            )}
            <Box className="room-columns">
              <RecordsPanel
                view={view}
                onOpen={(record) =>
                  setDialog({ type: 'record-detail', record })
                }
                onAdd={() => startRecord('expense')}
              />
              <Balances view={view} />
            </Box>
          </Stack>
        )}
        {screen === 'settlement' && (
          <Box className="room-columns">
            <SettlementPanel
              view={view}
              onAdd={(transfer) =>
                setDialog({
                  type: 'record',
                  target: { type: 'new', kind: 'settlement', transfer },
                })
              }
            />
            <Balances view={view} />
          </Box>
        )}
        {screen === 'settings' && (
          <RoomSettings
            view={view}
            editSettings={() => setDialog({ type: 'settings' })}
            editMember={(member) => setDialog({ type: 'member', member })}
            archive={() => setDialog({ type: 'archive' })}
          />
        )}
      </Box>
    </Stack>
  );
}
