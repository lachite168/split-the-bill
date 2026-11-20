import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import {
  AddRounded,
  ArrowForwardRounded,
  LoginRounded,
} from '@mui/icons-material';
import type { Session } from '@/api';
import { CreateRoom } from '@/components/rooms/CreateRoom';
import { JoinRoom } from '@/components/rooms/JoinRoom';
import RoomHistory from '@/components/rooms/RoomHistory';
import { useRooms } from '@/store';

const roomActions = [
  {
    key: 'create',
    label: '部屋を作る',
    description: 'メンバーを登録して、支出を記録',
    icon: <AddRounded />,
  },
  {
    key: 'join',
    label: 'IDで入室',
    description: '部屋IDとパスワードで参加',
    icon: <LoginRounded />,
  },
] as const;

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
    <Stack spacing={{ xs: 4, md: 6 }}>
      <Box
        component="section"
        className="home-hero"
        aria-labelledby="home-title"
      >
        <Box className="hero-copy">
          <Typography component="h1" variant="h2" id="home-title">
            旅行や食事の
            <br />
            割り勘をかんたんに。
          </Typography>
          <Typography className="hero-description" color="text.secondary">
            みんなの立替をひとつの部屋にまとめて、誰が誰にいくら払うかを確認できます。
          </Typography>
        </Box>
        <Box className="home-actions">
          {roomActions.map(({ key, label, description, icon }) => (
            <ButtonBase
              key={key}
              className={`home-action home-action-${key}`}
              aria-labelledby={`home-action-${key}-label`}
              aria-describedby={`home-action-${key}-description`}
              onClick={() => setDialog(key)}
            >
              <span className="section-icon">{icon}</span>
              <span className="home-action-copy">
                <Typography
                  component="span"
                  variant="subtitle1"
                  id={`home-action-${key}-label`}
                >
                  {label}
                </Typography>
                <Typography
                  component="span"
                  variant="body2"
                  id={`home-action-${key}-description`}
                >
                  {description}
                </Typography>
              </span>
              <ArrowForwardRounded
                className="home-action-arrow"
                fontSize="small"
              />
            </ButtonBase>
          ))}
        </Box>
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
