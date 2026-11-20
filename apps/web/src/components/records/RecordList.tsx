import {
  Box,
  Button,
  ButtonBase,
  Card,
  Divider,
  Stack,
  Typography,
} from '@mui/material';
import {
  AddRounded,
  ChevronRightRounded,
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
  onAdd: () => void;
}) {
  return (
    <Card className="panel">
      <Stack direction="row" className="panel-header">
        <Typography component="h2" variant="h6">
          金銭記録
        </Typography>
        <Typography color="text.secondary" variant="body2">
          {view.records.length}件
        </Typography>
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
          {!view.room.archived_at && (
            <Button startIcon={<AddRounded />} onClick={onAdd}>
              支出を追加
            </Button>
          )}
        </Box>
      )}
    </Card>
  );
}
