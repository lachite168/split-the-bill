import { Button, Card } from '@heroui/react';
import { Icon } from '@/components/ui';
import type { Member, RoomView } from '@/api';
import { dateTime } from '@/lib/format';

export default function RoomSettings({
  view,
  editSettings,
  editMember,
  archive,
}: {
  view: RoomView;
  editSettings: () => void;
  editMember: (member?: Member) => void;
  archive: () => void;
}) {
  const archived = Boolean(view.room.archived_at);
  return (
    <div className="flex flex-col gap-4">
      <Card className="panel">
        <div className="panel-header flex">
          <h2 className="panel-title">部屋情報</h2>
          <Button
            variant="tertiary"
            isDisabled={archived}
            onPress={editSettings}
          >
            <Icon name="edit" />
            部屋情報を編集
          </Button>
        </div>
        <dl className="property-list">
          <div>
            <dt className="text-muted">部屋名</dt>
            <dd>{view.room.name}</dd>
          </div>
          <div>
            <dt className="text-muted">部屋ID</dt>
            <dd>{view.room.id}</dd>
          </div>
          <div>
            <dt className="text-muted">作成日時</dt>
            <dd>{dateTime(view.room.created_at)}</dd>
          </div>
        </dl>
      </Card>
      <Card className="panel">
        <div className="panel-header flex">
          <h2 className="panel-title">メンバー</h2>
          <Button
            variant="tertiary"
            isDisabled={archived || view.members.length >= 100}
            onPress={() => editMember()}
          >
            <Icon name="plus" />
            メンバーを追加
          </Button>
        </div>
        <div className="panel-list flex flex-col divided-list">
          {view.members.map((member) => (
            <div key={member.id} className="list-row flex">
              <Icon name="person" size="sm" className="text-muted" />
              <p className="flex-1 wrap-anywhere">{member.name}</p>
              <Button
                variant="ghost"
                isIconOnly
                size="sm"
                aria-label={member.name + 'を編集'}
                onPress={() => editMember(member)}
                isDisabled={archived}
              >
                <Icon name="edit" size="sm" />
              </Button>
            </div>
          ))}
        </div>
      </Card>
      <Card className="panel">
        <div className="panel-header flex">
          <h2 className="panel-title">アーカイブ履歴</h2>
          <Button variant="tertiary" onPress={archive}>
            {archived ? <Icon name="unarchive" /> : <Icon name="archive" />}
            {archived ? 'アーカイブ解除' : 'アーカイブする'}
          </Button>
        </div>
        {view.archive_history.length ? (
          <div className="panel-list flex flex-col divided-list">
            {view.archive_history.map((event, index) => (
              <div key={`${event.at}-${index}`} className="list-row flex">
                <p className="flex-1">
                  {event.archived ? 'アーカイブ' : 'アーカイブ解除'}
                </p>
                <p className="text-sm text-muted">{dateTime(event.at)}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="panel-note text-sm text-muted">
            アーカイブ履歴はまだありません。
          </p>
        )}
      </Card>
    </div>
  );
}
