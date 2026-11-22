import { Card, Chip, Label, Switch } from '@heroui/react';
import { Icon } from '@/components/ui';
import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useQueries } from '@tanstack/react-query';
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
    <section aria-labelledby="room-history-title">
      <div className="gap-3 flex-wrap items-center justify-between mb-[18px] flex">
        <h2 id="room-history-title" className="section-title">
          開いた部屋
        </h2>
        <Switch size="sm" isSelected={showArchived} onChange={setShowArchived}>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
          <Switch.Content>
            <Label>アーカイブも表示</Label>
          </Switch.Content>
        </Switch>
      </div>
      {visible.length > 0 ? (
        <Card>
          <ul className="history-list">
            {visible.map(({ room, lastOpened }) => (
              <li key={room.id}>
                <RouterLink to={`/rooms/${room.id}`} className="history-row">
                  <div className="section-icon">
                    {room.archived_at ? (
                      <Icon name="archive" />
                    ) : (
                      <Icon name="receipt" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="gap-1.5 items-center flex-wrap flex">
                      <h3 className="wrap-anywhere font-semibold">
                        {room.name}
                      </h3>
                      {room.archived_at && (
                        <Chip size="sm" variant="soft">
                          アーカイブ済み
                        </Chip>
                      )}
                    </div>
                    <p className="wrap-anywhere text-sm text-muted">
                      {room.id} ・ {dateTime(lastOpened)}
                    </p>
                  </div>
                  <Icon name="arrow-right" size="sm" className="text-muted" />
                </RouterLink>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Card className="empty-state">
          <div className="section-icon">
            <Icon name="door" />
          </div>
          <h3 className="panel-title">
            {entries.length
              ? '表示できる部屋がありません'
              : 'まだ開いた部屋がありません'}
          </h3>
          <p className="text-sm text-muted">
            {entries.length
              ? 'アーカイブも表示すると、保管した部屋を確認できます。'
              : '作成した部屋や入室した部屋が、ここに表示されます。'}
          </p>
        </Card>
      )}
    </section>
  );
}
