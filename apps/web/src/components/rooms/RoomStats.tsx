import { Card, Typography } from '@mui/material';
import {
  PeopleOutlineRounded,
  ReceiptLongOutlined,
  ReplayRounded,
} from '@mui/icons-material';
import type { RoomView } from '@/api';
import { yen } from '@/lib/format';

export default function RoomStats({ view }: { view: RoomView }) {
  const values = [
    {
      key: 'expense',
      label: '支出合計',
      value: yen(view.ledger.expense_total),
      icon: <ReceiptLongOutlined />,
    },
    {
      key: 'refund',
      label: '返金合計',
      value: yen(view.ledger.refund_total),
      icon: <ReplayRounded />,
    },
    {
      key: 'members',
      label: 'メンバー',
      value: `${view.members.length}人`,
      icon: <PeopleOutlineRounded />,
    },
  ];

  return (
    <Card className="room-stats" component="dl" aria-label="部屋の概要">
      {values.map(({ key, label, value, icon }) => (
        <div key={key} className="room-stat">
          <span className="section-icon">{icon}</span>
          <div className="stat-content">
            <Typography component="dt" color="text.secondary" variant="body2">
              {label}
            </Typography>
            <Typography component="dd" className="money" variant="h6">
              {value}
            </Typography>
          </div>
        </div>
      ))}
    </Card>
  );
}
