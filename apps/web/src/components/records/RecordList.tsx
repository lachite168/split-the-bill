import { Button, Card, Dropdown } from '@heroui/react';
import { Icon } from '@/components/ui';
import type { MoneyRecord, RoomView } from '@/api';
import { dateTime, recordLabels, yen } from '@/lib/format';
import { memberName } from '@/lib/members';

const recordIcons = {
  expense: <Icon name="receipt" size="sm" />,
  refund: <Icon name="replay" size="sm" />,
  settlement: <Icon name="swap" size="sm" />,
};
export function recordTitle(record: MoneyRecord) {
  return record.input.kind === 'expense'
    ? record.input.title
    : recordLabels[record.input.kind];
}
export function RecordsPanel({
  view,
  onOpen,
  onAdd,
}: {
  view: RoomView;
  onOpen: (record: MoneyRecord) => void;
  onAdd: (kind: MoneyRecord['input']['kind']) => void;
}) {
  const archived = Boolean(view.room.archived_at);
  return (
    <Card className="panel">
      <div className="panel-header flex">
        <div className="items-baseline flex gap-[10px]">
          <h2 className="panel-title">記録一覧</h2>
          <p className="text-sm text-muted">{view.records.length}件</p>
        </div>
        {!archived && (
          <div className="record-actions">
            <Button variant="primary" onPress={() => onAdd('expense')}>
              <Icon name="plus" />
              支出を追加
            </Button>
            <Dropdown>
              <Button variant="outline">
                その他の記録
                <Icon name="chevron-down" size="sm" />
              </Button>
              <Dropdown.Popover placement="bottom end">
                <Dropdown.Menu aria-label="その他の記録">
                  <Dropdown.Item
                    id="refund"
                    textValue="返金を追加"
                    onAction={() => onAdd('refund')}
                  >
                    <Icon name="replay" size="sm" />
                    返金を追加
                  </Dropdown.Item>
                  <Dropdown.Item
                    id="settlement"
                    textValue="精算を記録"
                    onAction={() => onAdd('settlement')}
                  >
                    <Icon name="payments" size="sm" />
                    精算を記録
                  </Dropdown.Item>
                </Dropdown.Menu>
              </Dropdown.Popover>
            </Dropdown>
          </div>
        )}
      </div>
      {view.records.length ? (
        <div className="panel-list flex flex-col divided-list">
          {view.records.map((record) => {
            const input = record.input;
            const party =
              input.kind === 'expense'
                ? memberName(view.members, input.payer_id)
                : input.kind === 'refund'
                  ? memberName(view.members, input.recipient_id)
                  : `${memberName(view.members, input.from_id)} → ${memberName(view.members, input.to_id)}`;
            return (
              <Button
                key={record.id}
                className="record-row"
                variant="ghost"
                onPress={() => onOpen(record)}
              >
                <span className={`section-icon record-icon ${input.kind}`}>
                  {recordIcons[input.kind]}
                </span>
                <span className="record-label">
                  <span className="block wrap-anywhere text-sm font-semibold">
                    {recordTitle(record)}
                  </span>
                  <span className="block wrap-anywhere text-xs text-muted">
                    {party} ・ {dateTime(record.created_at)}
                  </span>
                </span>
                <span className="money wrap-anywhere text-sm font-semibold">
                  {yen(input.amount)}
                </span>
                <Icon
                  className="row-chevron text-muted"
                  name="chevron-right"
                  size="sm"
                />
              </Button>
            );
          })}
        </div>
      ) : (
        <div className="empty-state panel-empty">
          <div className="section-icon">
            <Icon name="receipt" />
          </div>
          <h3 className="font-semibold">まだ記録がありません</h3>
          {!archived && (
            <p className="text-sm text-muted">
              「支出を追加」から、誰が何にいくら立て替えたかを記録できます。
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
