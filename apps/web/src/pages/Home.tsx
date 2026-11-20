import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import {
  AddRounded,
  ArrowForwardRounded,
  LoginRounded,
} from '@mui/icons-material';
import { roomHistoryKey, type Session } from '@/api';
import { CreateRoom } from '@/components/rooms/CreateRoom';
import { JoinRoom } from '@/components/rooms/JoinRoom';
import RoomHistory from '@/components/rooms/RoomHistory';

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

export default function Home({ userId }: { userId: string }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'create' | 'join' | null>(null);

  function open(session: Session) {
    void client.invalidateQueries({ queryKey: roomHistoryKey });
    setDialog(null);
    void navigate(`/rooms/${session.room.id}`);
  }

  return (
    <Stack spacing={{ xs: 4, md: 6 }}>
      <Box
        component="section"
        className="home-intro"
        aria-labelledby="home-title"
      >
        <Box>
          <Typography component="h1" variant="h2" id="home-title">
            walican
          </Typography>
          <Typography className="home-description" color="text.secondary">
            グループの立替を記録して、割り勘を精算できます。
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

      <RoomHistory userId={userId} />
      {dialog === 'create' && (
        <CreateRoom onClose={() => setDialog(null)} onEnter={open} />
      )}
      {dialog === 'join' && (
        <JoinRoom onClose={() => setDialog(null)} onEnter={open} />
      )}
    </Stack>
  );
}
