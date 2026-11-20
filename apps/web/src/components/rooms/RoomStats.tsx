import { Box, Card, Typography } from '@mui/material';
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
    <Box className="room-stats">
      {values.map((stat) => (
        <Card key={stat.key} className="stat-card">
          <Box className="section-icon">{stat.icon}</Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography color="text.secondary" variant="body2">
              {stat.label}
            </Typography>
            <Typography
              className="money"
              variant="h6"
              sx={{ overflowWrap: 'anywhere' }}
            >
              {stat.value}
            </Typography>
          </Box>
        </Card>
      ))}
    </Box>
  );
}
