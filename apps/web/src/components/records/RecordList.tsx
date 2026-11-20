import { useState } from 'react';
import {
  Box,
  Button,
  ButtonBase,
  Card,
  Divider,
  ListItemIcon,
  Menu,
  MenuItem,
  Stack,
  Typography,
} from '@mui/material';
import {
  AddRounded,
  ChevronRightRounded,
  ExpandMoreRounded,
  PaymentsOutlined,
  ReceiptLongOutlined,
  ReplayRounded,
  SwapHorizRounded,
} from '@mui/icons-material';
import type { MoneyRecord, RoomView } from '@/api';
import { dateTime, recordLabels, yen } from '@/lib/format';
import { memberName } from '@/lib/members';

const recordIcons = {
  expense: <ReceiptLongOutlined fontSize="small" />,
  refund: <ReplayRounded fontSize="small" />,
  settlement: <SwapHorizRounded fontSize="small" />,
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
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const archived = Boolean(view.room.archived_at);

  function addOtherRecord(kind: 'refund' | 'settlement') {
    setMenuAnchor(null);
    onAdd(kind);
  }

  return (
    <Card className="panel">
      <Stack direction="row" className="panel-header">
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'baseline' }}>
          <Typography component="h2" variant="h6">
            記録一覧
          </Typography>
          <Typography color="text.secondary" variant="body2">
            {view.records.length}件
          </Typography>
        </Stack>
        {!archived && (
          <div className="record-actions">
            <Button
              variant="contained"
              startIcon={<AddRounded />}
              onClick={() => onAdd('expense')}
            >
              支出を追加
            </Button>
            <Button
              variant="outlined"
              endIcon={<ExpandMoreRounded />}
              id="other-records-button"
              aria-haspopup="menu"
              aria-controls={menuAnchor ? 'other-records-menu' : undefined}
              aria-expanded={Boolean(menuAnchor)}
              onClick={(event) => setMenuAnchor(event.currentTarget)}
            >
              その他の記録
            </Button>
            <Menu
              anchorEl={menuAnchor}
              open={Boolean(menuAnchor)}
              onClose={() => setMenuAnchor(null)}
              slotProps={{
                list: {
                  id: 'other-records-menu',
                  'aria-labelledby': 'other-records-button',
                },
              }}
            >
              <MenuItem onClick={() => addOtherRecord('refund')}>
                <ListItemIcon>
                  <ReplayRounded fontSize="small" />
                </ListItemIcon>
                返金を追加
              </MenuItem>
              <MenuItem onClick={() => addOtherRecord('settlement')}>
                <ListItemIcon>
                  <PaymentsOutlined fontSize="small" />
                </ListItemIcon>
                精算を記録
              </MenuItem>
            </Menu>
          </div>
        )}
      </Stack>
      {view.records.length ? (
        <Stack divider={<Divider />} className="panel-list">
          {view.records.map((record) => {
            const input = record.input;
            const party =
              input.kind === 'expense'
                ? memberName(view.members, input.payer_id)
                : input.kind === 'refund'
                  ? memberName(view.members, input.recipient_id)
                  : `${memberName(view.members, input.from_id)} → ${memberName(view.members, input.to_id)}`;
            return (
              <ButtonBase
                key={record.id}
                className="record-row"
                onClick={() => onOpen(record)}
              >
                <Box className={`section-icon record-icon ${input.kind}`}>
                  {recordIcons[input.kind]}
                </Box>
                <Box className="record-label">
                  <Typography
                    variant="subtitle2"
                    sx={{ overflowWrap: 'anywhere' }}
                  >
                    {recordTitle(record)}
                  </Typography>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ overflowWrap: 'anywhere' }}
                  >
                    {party} ・ {dateTime(record.created_at)}
                  </Typography>
                </Box>
                <Typography
                  variant="subtitle2"
                  className="money"
                  sx={{ overflowWrap: 'anywhere' }}
                >
                  {yen(input.amount)}
                </Typography>
                <ChevronRightRounded
                  color="action"
                  fontSize="small"
                  className="row-chevron"
                />
              </ButtonBase>
            );
          })}
        </Stack>
      ) : (
        <Box className="empty-state panel-empty">
          <Box className="section-icon">
            <ReceiptLongOutlined />
          </Box>
          <Typography component="h3" variant="subtitle1">
            まだ記録がありません
          </Typography>
          {!archived && (
            <Typography color="text.secondary" variant="body2">
              「支出を追加」から、誰が何にいくら立て替えたかを記録できます。
            </Typography>
          )}
        </Box>
      )}
    </Card>
  );
}
