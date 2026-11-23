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
  ArchiveOutlined,
  LinkRounded,
  ReceiptLongOutlined,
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

const screens = [
  { key: 'records', label: '記録', icon: <ReceiptLongOutlined /> },
  { key: 'settlement', label: '精算', icon: <SwapHorizRounded /> },
  { key: 'settings', label: '設定', icon: <SettingsOutlined /> },
] as const;

type Screen = (typeof screens)[number]['key'];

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
  const archivedAt = view.room.archived_at;
  function openArchive() {
    setDialog({
      type: 'archive',
      archived: !archivedAt,
      confirmUnsettled: !archivedAt && view.ledger.status === 'pending',
    });
  }
  const panels = {
    records: (
      <div className="room-columns">
        <RecordsPanel
          view={view}
          onOpen={(record) => setDialog({ type: 'record-detail', record })}
          onAdd={(kind) =>
            setDialog({ type: 'record', target: { type: 'new', kind } })
          }
        />
        <div className="room-sidebar">
          <RoomStats view={view} />
          <Balances view={view} />
        </div>
      </div>
    ),
    settlement: (
      <div className="room-columns">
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
      </div>
    ),
    settings: (
      <RoomSettings
        view={view}
        editSettings={() => setDialog({ type: 'settings' })}
        editMember={(member) => setDialog({ type: 'member', member })}
        archive={openArchive}
      />
    ),
  };

  return (
    <Stack spacing={{ xs: 2, sm: 3 }}>
      <Box>
        <BackLink />
        <div className="page-heading room-heading">
          <div>
            <Stack
              direction="row"
              sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}
            >
              <Typography component="h1" variant="h3">
                {view.room.name}
              </Typography>
              {archivedAt ? (
                <Chip
                  size="small"
                  icon={<ArchiveOutlined />}
                  label="アーカイブ済み"
                />
              ) : view.ledger.status === 'complete' ? (
                <Chip
                  size="small"
                  className="status-chip status-complete"
                  label="精算完了"
                />
              ) : view.ledger.status === 'pending' ? (
                <Chip
                  size="small"
                  className="status-chip status-pending"
                  label="未精算"
                />
              ) : null}
            </Stack>
            <Typography
              color="text.secondary"
              variant="body2"
              sx={{ mt: 0.75, overflowWrap: 'anywhere' }}
            >
              部屋ID <span className="room-id">{view.room.id}</span>
            </Typography>
          </div>
          <Button
            variant="outlined"
            startIcon={<LinkRounded />}
            onClick={() => setDialog({ type: 'share' })}
          >
            招待リンク
          </Button>
        </div>
      </Box>

      {archivedAt && (
        <Alert
          severity="info"
          className="archive-notice"
          action={
            <Button color="inherit" onClick={openArchive}>
              アーカイブ解除
            </Button>
          }
        >
          閲覧専用です。編集するにはアーカイブを解除してください。
          <Typography
            component="span"
            variant="caption"
            sx={{ display: 'block' }}
          >
            アーカイブ日時 {dateTime(archivedAt)}
          </Typography>
        </Alert>
      )}
      {refreshError !== null && (
        <Alert severity="warning">{errorMessage(refreshError)}</Alert>
      )}

      <Tabs
        className="room-tabs"
        value={screen}
        onChange={(_event, value: Screen) => setScreen(value)}
        aria-label="部屋のメニュー"
      >
        {screens.map(({ key, label, icon }) => (
          <Tab
            key={key}
            id={`${key}-tab`}
            aria-controls={`${key}-panel`}
            value={key}
            label={label}
            icon={icon}
            iconPosition="start"
          />
        ))}
      </Tabs>
      {screens.map(({ key }) => (
        <Box
          key={key}
          id={`${key}-panel`}
          role="tabpanel"
          aria-labelledby={`${key}-tab`}
          hidden={screen !== key}
          tabIndex={0}
        >
          {screen === key && panels[key]}
        </Box>
      ))}
    </Stack>
  );
}
