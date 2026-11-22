import { Button, Card } from '@heroui/react';
import { Notice, Icon } from '@/components/ui';
import type { RoomView, Transfer } from '@/api';
import { yen } from '@/lib/format';
import { memberName } from '@/lib/members';

export function SettlementPanel({
  view,
  onAdd,
}: {
  view: RoomView;
  onAdd: (transfer?: Transfer) => void;
}) {
  const { ledger } = view;
  const archived = Boolean(view.room.archived_at);
  return (
    <Card className="panel">
      <div className="panel-header flex">
        <h2 className="panel-title">精算案</h2>
        {!archived && (
          <Button variant="tertiary" onPress={() => onAdd()}>
            <Icon name="payments" />
            精算を記録
          </Button>
        )}
      </div>
      {ledger.status === 'pending' ? (
        <div className="panel-list flex flex-col divided-list">
          {ledger.transfers.map((transfer) => (
            <div
              key={`${transfer.from_id}-${transfer.to_id}-${transfer.amount}`}
              className="transfer-row flex"
            >
              <div className="items-center flex-1 min-w-0 flex gap-[6px]">
                <p className="wrap-anywhere text-sm font-semibold">
                  {memberName(view.members, transfer.from_id)}
                </p>
                <Icon name="arrow-right" size="sm" className="text-muted" />
                <p className="wrap-anywhere text-sm font-semibold">
                  {memberName(view.members, transfer.to_id)}
                </p>
              </div>
              <p className="money wrap-anywhere text-sm font-semibold">
                {yen(transfer.amount)}
              </p>
              {!archived && (
                <Button
                  size="sm"
                  variant="outline"
                  onPress={() => onAdd(transfer)}
                >
                  記録
                </Button>
              )}
            </div>
          ))}
        </div>
      ) : ledger.status === 'complete' ? (
        <Notice className="panel-message" status="success">
          精算完了
        </Notice>
      ) : (
        <p className="panel-note text-muted">まだ記録がありません</p>
      )}
    </Card>
  );
}
