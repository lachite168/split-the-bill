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
  ChevronRightRounded,
  FolderOpenOutlined,
  MeetingRoomOutlined,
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
  const hasArchived = entries.some(({ room }) => room.archived_at);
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
      {visible.length > 0 ? (
        <Box component="ul" className="history-list">
          {visible.map(({ room, lastOpened, session }) => (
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
                    {!session && <Chip size="small" label="再入室が必要" />}
                  </Stack>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ overflowWrap: 'anywhere' }}
                  >
                    {room.id} ・ {dateTime(lastOpened)}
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
