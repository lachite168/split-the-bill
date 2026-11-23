import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Box, Button, Card, Stack, Typography } from '@mui/material';
import { AddRounded } from '@mui/icons-material';
import { roomHistoryKey, type Session } from '@/api';
import { CreateRoom } from '@/components/rooms/CreateRoom';
import { JoinRoom } from '@/components/rooms/JoinRoom';
import RoomHistory from '@/components/rooms/RoomHistory';

export default function Home({ userId }: { userId: string }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);

  function open(session: Session) {
    void client.invalidateQueries({ queryKey: roomHistoryKey });
    setCreating(false);
    void navigate(`/rooms/${session.room.id}`);
  }

  return (
    <Stack spacing={{ xs: 3, sm: 4 }}>
      <Box component="header" className="page-heading">
        <Box>
          <Typography component="h1" variant="h3">
            割り勘の部屋
          </Typography>
          <Typography className="home-description" color="text.secondary">
            グループの立て替えを記録して、まとめて精算。
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<AddRounded />}
          onClick={() => setCreating(true)}
        >
          部屋を作る
        </Button>
      </Box>

      <div className="home-grid">
        <RoomHistory userId={userId} />
        <Card
          component="section"
          className="join-panel"
          aria-labelledby="home-join-title"
        >
          <Typography component="h2" variant="h5" id="home-join-title">
            IDで入室
          </Typography>
          <Typography color="text.secondary" variant="body2">
            共有された部屋IDとパスワードを入力します。
          </Typography>
          <JoinRoom inline onEnter={open} />
        </Card>
      </div>
      {creating && (
        <CreateRoom onClose={() => setCreating(false)} onEnter={open} />
      )}
    </Stack>
  );
}
