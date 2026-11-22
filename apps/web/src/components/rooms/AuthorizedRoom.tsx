import { Button, Spinner, toast } from '@heroui/react';
import { Notice } from '@/components/ui';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, errorMessage, roomApi } from '@/api';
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
  const [dialog, setDialog] = useState<DialogState | null>(null);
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
    toast.success(message, { timeout: 3500 });
    warnings.forEach((warning) => toast.warning(warning, { timeout: 6500 }));
  }
  const view = room.data;
  if (!opening.isSuccess || !view) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        {error ? (
          <Notice
            action={
              <Button
                variant="tertiary"
                onPress={() =>
                  void (opening.isError ? opening.refetch() : room.refetch())
                }
              >
                再試行
              </Button>
            }
            status="danger"
          >
            {errorMessage(error)}
          </Notice>
        ) : (
          <div role="status" className="items-center flex gap-3">
            <Spinner size="sm" aria-hidden="true" />
            <p className="text-muted">部屋を読み込み中…</p>
          </div>
        )}
      </div>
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
