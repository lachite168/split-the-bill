import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Stack, Typography } from '@mui/material';
import {
  AddRounded,
  MeetingRoomOutlined,
  ReceiptLongOutlined,
} from '@mui/icons-material';
import type { Session } from '@/api';
import { CreateRoom } from '@/components/rooms/CreateRoom';
import { JoinRoom } from '@/components/rooms/JoinRoom';
import RoomHistory from '@/components/rooms/RoomHistory';
import { useRooms } from '@/store';

export default function Home() {
  const enter = useRooms((state) => state.enter);
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'create' | 'join' | null>(null);

  function open(session: Session) {
    enter(session);
    setDialog(null);
    void navigate(`/rooms/${session.room.id}`);
  }

  return (
    <Stack spacing={{ xs: 4, md: 5 }}>
      <Box component="section" className="home-hero">
        <div className="hero-copy">
          <Typography component="h1" variant="h2">
            みんなの支出を、
            <br />
            ひとつの部屋に。
          </Typography>
          <Typography className="hero-description">
            旅行や食事の立替を共有して、誰が誰にいくら払うかを確認できます。
          </Typography>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            className="hero-actions"
          >
            <Button
              className="hero-primary"
              variant="contained"
              startIcon={<AddRounded />}
              onClick={() => setDialog('create')}
            >
              部屋を作る
            </Button>
            <Button
              className="hero-secondary"
              variant="outlined"
              startIcon={<MeetingRoomOutlined />}
              onClick={() => setDialog('join')}
            >
              IDで入室
            </Button>
          </Stack>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="art-dots" />
          <div className="art-paper art-paper-back" />
          <div className="art-paper art-paper-front">
            <ReceiptLongOutlined />
            <span />
            <span />
            <span />
          </div>
          <div className="art-coin">¥</div>
        </div>
      </Box>

      <RoomHistory />
      {dialog === 'create' && (
        <CreateRoom onClose={() => setDialog(null)} onEnter={open} />
      )}
      {dialog === 'join' && (
        <JoinRoom onClose={() => setDialog(null)} onEnter={open} />
      )}
    </Stack>
  );
}
