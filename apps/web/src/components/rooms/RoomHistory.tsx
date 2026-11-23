import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  FormControlLabel,
  Stack,
  Switch,
  Typography,
} from '@mui/material';
import {
  ArchiveOutlined,
  ChevronRightRounded,
  FolderOpenOutlined,
  MeetingRoomOutlined,
} from '@mui/icons-material';
import { api, errorMessage, roomHistoryKey } from '@/api';
import { dateTime } from '@/lib/format';
import { legacyRooms, removeImportedRooms } from '@/lib/legacyRooms';

export default function RoomHistory({ userId }: { userId: string }) {
  const client = useQueryClient();
  const [showArchived, setShowArchived] = useState(false);
  const [legacy, setLegacy] = useState(legacyRooms);
  const history = useQuery({
    queryKey: roomHistoryKey,
    queryFn: ({ signal }) => api.history(signal),
  });
  const importHistory = useMutation({
    mutationFn: async () => {
      let count = 0;
      let requiresPassword = 0;
      for (let start = 0; start < legacy.length; start += 100) {
        const batch = legacy.slice(start, start + 100);
        const imported = await api.importHistory(userId, batch);
        removeImportedRooms(
          batch.filter((entry) => imported.room_ids.includes(entry.room_id)),
        );
        count += imported.room_ids.length;
        requiresPassword += imported.requires_password;
      }
      return { count, requiresPassword };
    },
    onSettled: () => {
      setLegacy(legacyRooms());
      void client.invalidateQueries({ queryKey: roomHistoryKey });
    },
  });
  const entries = history.data ?? [];
  const visible = entries.filter(
    (entry) => showArchived || !entry.room.archived_at,
  );
  const hasArchived = entries.some(({ room }) => room.archived_at);

  return (
    <Card
      component="section"
      className="history-panel"
      aria-labelledby="room-history-title"
    >
      <div className="history-header">
        <Typography component="h2" variant="h5" id="room-history-title">
          開いた部屋
        </Typography>
        {hasArchived && (
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={showArchived}
                onChange={(event) => setShowArchived(event.target.checked)}
              />
            }
            label="アーカイブも表示"
            sx={{ mr: 0 }}
          />
        )}
      </div>
      {legacy.length > 0 && (
        <Alert
          severity="info"
          className="panel-message"
          action={
            <Button
              color="inherit"
              loading={importHistory.isPending}
              onClick={() => importHistory.mutate()}
            >
              取り込む
            </Button>
          }
        >
          このブラウザの旧履歴を、ログイン中のtraQユーザーに取り込めます。
        </Alert>
      )}
      {importHistory.isSuccess && (
        <Alert severity="success" className="panel-message">
          {importHistory.data.count}件を取り込みました。
          {importHistory.data.requiresPassword > 0 &&
            `${importHistory.data.requiresPassword}件は、開くときに部屋のパスワードが必要です。`}
        </Alert>
      )}
      {importHistory.isError && (
        <Alert severity="error" className="panel-message">
          {errorMessage(importHistory.error)}
        </Alert>
      )}
      {history.isPending ? (
        <Stack
          direction="row"
          spacing={1.5}
          className="panel-note"
          role="status"
        >
          <CircularProgress size={20} aria-hidden="true" />
          <Typography color="text.secondary">履歴を読み込み中…</Typography>
        </Stack>
      ) : history.isError ? (
        <Alert
          severity="error"
          className="panel-message"
          action={
            <Button onClick={() => void history.refetch()}>再試行</Button>
          }
        >
          {errorMessage(history.error)}
        </Alert>
      ) : visible.length > 0 ? (
        <Box component="ul" className="history-list">
          {visible.map(({ room, last_opened }) => (
            <li key={room.id}>
              <RouterLink to={`/rooms/${room.id}`} className="history-row">
                <Box className="section-icon" aria-hidden="true">
                  {room.archived_at ? (
                    <ArchiveOutlined />
                  ) : (
                    <MeetingRoomOutlined />
                  )}
                </Box>
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Stack
                    direction="row"
                    sx={{ gap: 0.75, alignItems: 'center', flexWrap: 'wrap' }}
                  >
                    <Typography
                      component="h3"
                      variant="subtitle1"
                      sx={{ overflowWrap: 'anywhere' }}
                    >
                      {room.name}
                    </Typography>
                    {room.archived_at && (
                      <Chip size="small" label="アーカイブ済み" />
                    )}
                  </Stack>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ overflowWrap: 'anywhere' }}
                  >
                    {room.id} ・ {dateTime(last_opened)}
                  </Typography>
                </Box>
                <ChevronRightRounded fontSize="small" color="action" />
              </RouterLink>
            </li>
          ))}
        </Box>
      ) : (
        <div className="empty-state history-empty">
          <Box className="section-icon" aria-hidden="true">
            <FolderOpenOutlined />
          </Box>
          <Typography component="h3" variant="h6">
            {entries.length
              ? '表示中の部屋はありません'
              : 'まだ開いた部屋がありません'}
          </Typography>
          <Typography color="text.secondary" variant="body2">
            {entries.length
              ? '「アーカイブも表示」をオンにすると、保管した部屋を開けます。'
              : '作成した部屋や入室した部屋が、ここに表示されます。'}
          </Typography>
        </div>
      )}
    </Card>
  );
}
