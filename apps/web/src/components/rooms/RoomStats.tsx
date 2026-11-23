import { Card, Typography } from '@mui/material';
import type { RoomView } from '@/api';
import { yen } from '@/lib/format';

export default function RoomStats({ view }: { view: RoomView }) {
  const values = [
    {
      key: 'expense',
      label: '支出合計',
      value: yen(view.ledger.expense_total),
    },
    {
      key: 'refund',
      label: '返金合計',
      value: yen(view.ledger.refund_total),
    },
    {
      key: 'members',
      label: 'メンバー',
      value: `${view.members.length}人`,
    },
  ];

  return (
    <Card
      component="section"
      className="panel"
      aria-labelledby="room-summary-title"
    >
      <div className="panel-header">
        <Typography id="room-summary-title" component="h2" variant="h6">
          部屋の概要
        </Typography>
      </div>
      <dl className="room-stats">
        {values.map(({ key, label, value }) => (
          <div key={key} className="room-stat">
            <Typography component="dt" color="text.secondary" variant="body2">
              {label}
            </Typography>
            <Typography component="dd" className="money" variant="subtitle1">
              {value}
            </Typography>
          </div>
        ))}
      </dl>
    </Card>
  );
}
