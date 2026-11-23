import {
  Box,
  Button,
  ButtonBase,
  Card,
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
  onAdd: (kind: 'expense' | 'refund') => void;
}) {
  const archived = Boolean(view.room.archived_at);

  return (
    <Card component="section" className="panel" aria-labelledby="records-title">
      <Stack direction="row" className="panel-header">
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'baseline' }}>
          <Typography id="records-title" component="h2" variant="h6">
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
            <Button variant="outlined" onClick={() => onAdd('refund')}>
              返金を追加
            </Button>
          </div>
        )}
      </Stack>
      {view.records.length ? (
        <Box component="ul" className="record-list panel-list">
          {view.records.map((record) => {
            const input = record.input;
            const party =
              input.kind === 'expense'
                ? memberName(view.members, input.payer_id)
                : input.kind === 'refund'
                  ? memberName(view.members, input.recipient_id)
                  : `${memberName(view.members, input.from_id)} → ${memberName(view.members, input.to_id)}`;
            return (
              <li key={record.id}>
                <ButtonBase
                  className="record-row"
                  onClick={() => onOpen(record)}
                >
                  <Box
                    component="span"
                    className={`section-icon record-icon ${input.kind}`}
                    aria-hidden="true"
                  >
                    {recordIcons[input.kind]}
                  </Box>
                  <Box component="span" className="record-label">
                    <Typography
                      component="span"
                      variant="subtitle2"
                      sx={{ display: 'block', overflowWrap: 'anywhere' }}
                    >
                      {recordTitle(record)}
                    </Typography>
                    <Typography
                      component="span"
                      variant="caption"
                      color="text.secondary"
                      sx={{ overflowWrap: 'anywhere' }}
                    >
                      {input.kind === 'expense' ? '支出 ・ ' : ''}
                      {party} ・ {dateTime(record.created_at)}
                    </Typography>
                  </Box>
                  <Typography
                    component="span"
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
              </li>
            );
          })}
        </Box>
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
              立て替えた支出を追加して始めましょう。
            </Typography>
          )}
        </Box>
      )}
    </Card>
  );
}
