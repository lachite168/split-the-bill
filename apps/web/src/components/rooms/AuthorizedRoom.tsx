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
import { ApiError, errorMessage, roomApi } from '@/api';
import { recordLabels, yen } from '@/lib/format';
import { pendingRecords, watchPendingRecords } from '@/lib/recordOperations';
import { useRooms } from '@/store';
import BackLink from './RoomBackLink';
import RoomDashboard from './RoomDashboard';
import RoomDialogs, { type DialogState } from './RoomDialogs';

export default function AuthorizedRoom({
  id,
  token,
}: {
  id: string;
  token: string;
}) {
  const access = roomApi(id, token);
  const client = useQueryClient();
  const queryKey = ['room', id, token];
  const { enqueueSnackbar } = useSnackbar();
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [pending, setPending] = useState(() => pendingRecords(id));
  useEffect(
    () => watchPendingRecords(id, () => setPending(pendingRecords(id))),
    [id],
  );

  function openDialog(next: DialogState) {
    const operation = pending[0];
    setDialog(
      operation && next.type === 'record' && next.target.type === 'new'
        ? { type: 'record', target: { type: 'retry', operation } }
        : next,
    );
  }

  const opening = useQuery({
    queryKey: ['open-room', id, token],
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async ({ signal }) => {
      const { expires_at } = await access.renew(signal);
      useRooms.getState().reopen(id, token, expires_at);
      return true;
    },
  });
  const room = useQuery({
    queryKey,
    queryFn: ({ signal }) => access.view(signal),
    enabled: opening.isSuccess,
    staleTime: 0,
    refetchInterval: 4_000,
  });
  const error = opening.error ?? room.error;
  useEffect(() => {
    if (error instanceof ApiError && error.status === 401)
      useRooms.getState().expire(id, token);
  }, [error, id, token]);

  const summary = room.data?.room;
  useEffect(() => {
    if (summary) useRooms.getState().remember(summary);
  }, [summary]);

  function saved(message: string, warnings: string[] = []) {
    setDialog(null);
    void client.invalidateQueries({ queryKey });
    void client.invalidateQueries({ queryKey: ['room-summary', id, token] });
    enqueueSnackbar(message, { variant: 'success' });
    warnings.forEach((warning) =>
      enqueueSnackbar(warning, { variant: 'warning', autoHideDuration: 6500 }),
    );
  }

  const view = room.data;
  if (!opening.isSuccess || !view) {
    return (
      <Stack spacing={2}>
        <BackLink />
        {error ? (
          <Alert
            severity="error"
            action={
              <Button
                color="inherit"
                onClick={() =>
                  void (opening.isError ? opening.refetch() : room.refetch())
                }
              >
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
      {pending.map((operation) => (
        <Alert
          key={operation.key}
          severity="warning"
          sx={{ mb: 2 }}
          action={
            <Button
              color="inherit"
              onClick={() =>
                openDialog({
                  type: 'record',
                  target: { type: 'retry', operation },
                })
              }
            >
              保存結果を確認
            </Button>
          }
        >
          {recordLabels[operation.input.kind]}（{yen(operation.input.amount)}
          ）の保存結果が未確認です。
        </Alert>
      ))}
      <RoomDashboard
        view={view}
        setDialog={openDialog}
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
