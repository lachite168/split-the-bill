import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, CircularProgress, Stack } from '@mui/material';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, errorMessage, roomApi, roomHistoryKey } from '@/api';
import AuthorizedRoom from '@/components/rooms/AuthorizedRoom';
import BackLink from '@/components/rooms/RoomBackLink';
import { JoinRoom } from '@/components/rooms/JoinRoom';
import { roomCode } from '@/lib/format';

export default function Room({ userId }: { userId: string }) {
  const { id = '' } = useParams();
  const normalized = id.toLowerCase();
  const navigate = useNavigate();
  const client = useQueryClient();
  const opening = useQuery({
    queryKey: ['open-room', normalized],
    queryFn: ({ signal }) => roomApi(normalized).renew(signal),
    enabled: roomCode.test(id) && id === normalized,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  useEffect(() => {
    if (id !== normalized && roomCode.test(id)) {
      void navigate(`/rooms/${normalized}`, { replace: true });
    }
  }, [id, navigate, normalized]);

  useEffect(() => {
    if (opening.dataUpdatedAt) {
      void client.invalidateQueries({ queryKey: roomHistoryKey });
    }
  }, [client, opening.dataUpdatedAt]);

  if (!roomCode.test(id))
    return (
      <Stack spacing={2}>
        <BackLink />
        <Alert severity="error">部屋IDの形式が正しくありません。</Alert>
      </Stack>
    );
  if (opening.isSuccess)
    return (
      <AuthorizedRoom
        key={normalized}
        id={normalized}
        userId={userId}
        onExpired={opening.refetch}
      />
    );
  if (opening.isPending)
    return <CircularProgress size={24} aria-label="部屋を読み込み中" />;
  if (!(
    opening.error instanceof ApiError && opening.error.code === 'unauthorized'
  ))
    return (
      <Stack spacing={2}>
        <BackLink />
        <Alert
          severity="error"
          action={
            <Button onClick={() => void opening.refetch()}>再試行</Button>
          }
        >
          {errorMessage(opening.error)}
        </Alert>
      </Stack>
    );

  return (
    <Stack spacing={2}>
      <BackLink />
      <JoinRoom
        key={normalized}
        id={normalized}
        onEnter={() => void opening.refetch()}
        onClose={() => {
          void navigate('/');
        }}
      />
    </Stack>
  );
}
