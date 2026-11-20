import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useQueries } from '@tanstack/react-query';
import {
  Box,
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
  HistoryRounded,
  MeetingRoomOutlined,
  ReceiptLongOutlined,
} from '@mui/icons-material';
import { ApiError, roomApi } from '@/api';
import { dateTime } from '@/lib/format';
import { useRooms } from '@/store';

export default function RoomHistory() {
  const rooms = useRooms((state) => state.rooms);
  const [showArchived, setShowArchived] = useState(false);
  const entries = Object.values(rooms).sort((a, b) =>
    b.lastOpened.localeCompare(a.lastOpened),
  );
  const visible = entries.filter(
    (entry) => showArchived || !entry.room.archived_at,
  );
  const summaries = useQueries({
    queries: entries.flatMap(({ room, session }) => {
      if (!session) return [];
      const { id } = room;
      const { token } = session;
      return [
        {
          queryKey: ['room-summary', id, token],
          queryFn: async ({ signal }: { signal: AbortSignal }) => {
            try {
              return await roomApi(id, token).summary(signal);
            } catch (error) {
              if (error instanceof ApiError && error.status === 401)
                useRooms.getState().expire(id, token);
              throw error;
            }
          },
          staleTime: 0,
          refetchInterval: 5_000,
        },
      ];
    }),
  });

  useEffect(() => {
    for (const result of summaries) {
      if (result.data) useRooms.getState().remember(result.data);
    }
  }, [summaries]);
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
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
          <HistoryRounded color="primary" />
          <Typography component="h2" variant="h5" id="room-history-title">
            開いた部屋
          </Typography>
        </Stack>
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
      {visible.length > 0 ? (
        <Box className="room-grid">
          {visible.map(({ room, lastOpened }) => (
            <Card
              key={room.id}
              component={RouterLink}
              to={`/rooms/${room.id}`}
              className="history-card"
            >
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
                  {room.id} ・ {dateTime(lastOpened)}
                </Typography>
              </Box>
              <ArrowForwardRounded fontSize="small" color="action" />
            </Card>
          ))}
        </Box>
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
