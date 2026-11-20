import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Alert,
  Button,
  Card,
  Chip,
  FormControlLabel,
  Stack,
  Switch,
  Typography,
} from '@mui/material';
import {
  ArchiveOutlined,
  ArrowForwardRounded,
  MeetingRoomOutlined,
  ReceiptLongOutlined,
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
  return (
    <Box component="section" aria-labelledby="room-history-title">
      <Stack
        direction="row"
        sx={{
          gap: 1.5,
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          mb: 2.25,
        }}
      >
        <Typography component="h2" variant="h5" id="room-history-title">
          開いた部屋
        </Typography>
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
      </Stack>
      {legacy.length > 0 && (
        <Alert
          severity="info"
          sx={{ mb: 2 }}
          action={
            <Button
              color="inherit"
              disabled={importHistory.isPending}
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
        <Alert severity="info" sx={{ mb: 2 }}>
          {importHistory.data.count}件を取り込みました。
          {importHistory.data.requiresPassword > 0 &&
            `${importHistory.data.requiresPassword}件は、開くときに部屋のパスワードが必要です。`}
        </Alert>
      )}
      {importHistory.isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {errorMessage(importHistory.error)}
        </Alert>
      )}
      {history.isPending ? (
        <Typography color="text.secondary" role="status">
          履歴を読み込み中…
        </Typography>
      ) : history.isError ? (
        <Alert
          severity="error"
          action={
            <Button onClick={() => void history.refetch()}>再試行</Button>
          }
        >
          {errorMessage(history.error)}
        </Alert>
      ) : visible.length > 0 ? (
        <Card>
          <Box component="ul" className="history-list">
            {visible.map(({ room, last_opened }) => (
              <li key={room.id}>
                <RouterLink to={`/rooms/${room.id}`} className="history-row">
                  <Box className="section-icon">
                    {room.archived_at ? (
                      <ArchiveOutlined />
                    ) : (
                      <ReceiptLongOutlined />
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
                  <ArrowForwardRounded fontSize="small" color="action" />
                </RouterLink>
              </li>
            ))}
          </Box>
        </Card>
      ) : (
        <Card className="empty-state">
          <Box className="section-icon">
            <MeetingRoomOutlined />
          </Box>
          <Typography component="h3" variant="h6">
            {entries.length
              ? '表示できる部屋がありません'
              : 'まだ開いた部屋がありません'}
          </Typography>
          <Typography color="text.secondary" variant="body2">
            {entries.length
              ? 'アーカイブも表示すると、保管した部屋を確認できます。'
              : '作成した部屋や入室した部屋が、ここに表示されます。'}
          </Typography>
        </Card>
      )}
    </Box>
  );
}
