import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  CircularProgress,
  Stack,
  Typography,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import { ApiError, errorMessage, roomApi, roomHistoryKey } from '@/api';
import BackLink from './RoomBackLink';
import RoomDashboard from './RoomDashboard';
import RoomDialogs, { type DialogState } from './RoomDialogs';

export default function AuthorizedRoom({
  id,
  onExpired,
}: {
  id: string;
  onExpired: () => void;
}) {
  const access = roomApi(id);
  const client = useQueryClient();
  const queryKey = ['room', id];
  const { enqueueSnackbar } = useSnackbar();
  const [dialog, setDialog] = useState<DialogState | null>(null);

  const room = useQuery({
    queryKey,
    queryFn: ({ signal }) => access.view(signal),
    staleTime: 0,
    refetchInterval: 4_000,
  });
  const error = room.error;
  const expired = error instanceof ApiError && error.code === 'unauthorized';
  useEffect(() => {
    if (expired) onExpired();
  }, [expired, onExpired]);

  function saved(message: string, warnings: string[] = []) {
    setDialog(null);
    void client.invalidateQueries({ queryKey });
    void client.invalidateQueries({ queryKey: roomHistoryKey });
    enqueueSnackbar(message, { variant: 'success' });
    warnings.forEach((warning) =>
      enqueueSnackbar(warning, { variant: 'warning', autoHideDuration: 6500 }),
    );
  }

  const view = room.data;
  if (!view || expired) {
    return (
      <Stack spacing={2}>
        <BackLink />
        {error ? (
          <Alert
            severity="error"
            action={
              <Button color="inherit" onClick={() => void room.refetch()}>
                再試行
              </Button>
            }
          >
            {errorMessage(error)}
          </Alert>
        ) : (
          <Stack
            direction="row"
            spacing={1.5}
            sx={{ alignItems: 'center' }}
            role="status"
          >
            <CircularProgress size={22} aria-hidden="true" />
            <Typography color="text.secondary">部屋を読み込み中…</Typography>
          </Stack>
        )}
      </Stack>
    );
  }
  return (
    <>
      <RoomDashboard
        view={view}
        setDialog={setDialog}
        refreshError={room.error}
      />
      <RoomDialogs
        view={view}
        access={access}
        dialog={dialog}
        setDialog={setDialog}
        saved={saved}
      />
    </>
  );
}
