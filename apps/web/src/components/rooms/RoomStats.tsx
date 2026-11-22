import { Card } from '@heroui/react';
import { Icon } from '@/components/ui';
import type { RoomView } from '@/api';
import { yen } from '@/lib/format';

export default function RoomStats({ view }: { view: RoomView }) {
  const values = [
    {
      key: 'expense',
      label: '支出合計',
      value: yen(view.ledger.expense_total),
      icon: <Icon name="receipt" />,
    },
    {
      key: 'refund',
      label: '返金合計',
      value: yen(view.ledger.refund_total),
      icon: <Icon name="replay" />,
    },
    {
      key: 'members',
      label: 'メンバー',
      value: `${view.members.length}人`,
      icon: <Icon name="people" />,
    },
  ];
  return (
    <Card className="room-stats">
      <dl aria-label="部屋の概要" className="room-stats-grid">
        {values.map(({ key, label, value, icon }) => (
          <div key={key} className="room-stat">
            <span className="section-icon">{icon}</span>
            <div className="stat-content">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="money panel-title">{value}</dd>
            </div>
          </div>
        ))}
      </dl>
    </Card>
  );
}
