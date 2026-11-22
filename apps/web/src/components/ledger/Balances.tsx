import { Card, Avatar } from '@heroui/react';
import type { RoomView } from '@/api';
import { exactYen, roundYen, yen } from '@/lib/format';
import { memberName } from '@/lib/members';

export function Balances({ view }: { view: RoomView }) {
  return (
    <Card className="panel">
      <div className="panel-header flex">
        <h2 className="panel-title">メンバーの残高</h2>
      </div>
      <div className="panel-list flex flex-col divided-list">
        {view.ledger.balances.map(({ member_id, amount }) => {
          const name = memberName(view.members, member_id);
          const rounded = roundYen(amount);
          const sign = Math.sign(amount.whole || amount.numerator);
          return (
            <div key={member_id} className="list-row flex">
              <Avatar className="member-avatar" aria-hidden="true">
                <Avatar.Fallback>{Array.from(name)[0]}</Avatar.Fallback>
              </Avatar>
              <p className="flex-1 min-w-0 wrap-anywhere">{name}</p>
              <div className="text-right min-w-0 wrap-anywhere flex flex-col">
                <p
                  className="money text-sm font-semibold"
                  data-credit={sign > 0 || undefined}
                >
                  {rounded > 0 ? '+' : ''}
                  {yen(rounded)}
                </p>
                {sign !== 0 && (
                  <p className="text-xs text-muted">
                    {sign > 0 ? '受け取り' : '支払い'}
                    {amount.numerator !== 0 ? ` ・ ${exactYen(amount)}` : ''}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
