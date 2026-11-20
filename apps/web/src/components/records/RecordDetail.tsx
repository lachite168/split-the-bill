import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Stack,
  Typography,
} from '@mui/material';
import { EditOutlined } from '@mui/icons-material';
import type { MoneyRecord, RoomView } from '@/api';
import {
  allocationYen,
  dateTime,
  paymentLabels,
  recordLabels,
  splitLabels,
  yen,
} from '@/lib/format';
import { memberName } from '@/lib/members';
import { recordTitle } from './RecordList';

export function RecordDetail({
  record,
  view,
  onClose,
  onEdit,
  onDelete,
}: {
  record: MoneyRecord;
  view: RoomView;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const input = record.input;
  const archived = Boolean(view.room.archived_at);
  const member = (id: string) => memberName(view.members, id);
  const property = (label: string, value: string) => (
    <div>
      <Typography component="dt" color="text.secondary">
        {label}
      </Typography>
      <Typography component="dd">{value}</Typography>
    </div>
  );
  const expense =
    input.kind === 'refund' && input.expense_id
      ? view.records.find((item) => item.id === input.expense_id)
      : null;
  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="record-detail-title"
    >
      <DialogTitle id="record-detail-title" sx={{ overflowWrap: 'anywhere' }}>
        {recordTitle(record)}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Stack
            direction="row"
            sx={{ justifyContent: 'space-between', alignItems: 'center' }}
          >
            <Chip label={recordLabels[input.kind]} size="small" />
            <Typography className="money" variant="h5">
              {yen(input.amount)}
            </Typography>
          </Stack>
          <Box component="dl" className="property-list">
            {property('登録日時', dateTime(record.created_at))}
            {input.kind === 'expense' &&
              property('支払った人', member(input.payer_id))}
            {input.kind === 'refund' &&
              property('返金を受け取った人', member(input.recipient_id))}
            {expense && property('元の支出', recordTitle(expense))}
            {input.kind === 'settlement' && (
              <>
                {property('渡した人', member(input.from_id))}
                {property('受け取った人', member(input.to_id))}
                {input.method &&
                  property('支払い方法', paymentLabels[input.method])}
                {input.method_detail &&
                  property('支払い方法の詳細', input.method_detail)}
              </>
            )}
          </Box>
          {input.kind !== 'settlement' && (
            <AllocationDetails input={input} member={member} />
          )}
          {input.memo && (
            <Box>
              <Typography variant="subtitle2" color="text.secondary">
                メモ
              </Typography>
              <Typography
                sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
              >
                {input.memo}
              </Typography>
            </Box>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        {!archived && (
          <Button onClick={onDelete} color="error" sx={{ mr: 'auto' }}>
            削除
          </Button>
        )}
        <Button onClick={onClose}>閉じる</Button>
        {!archived && (
          <Button
            onClick={onEdit}
            variant="contained"
            startIcon={<EditOutlined />}
          >
            編集
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

function AllocationDetails({
  input,
  member,
}: {
  input: Extract<MoneyRecord['input'], { kind: 'expense' | 'refund' }>;
  member: (id: string) => string;
}) {
  const { mode } = input.allocation;
  const shares = allocationYen(input.amount, input.allocation);
  return (
    <Box>
      <Typography variant="subtitle2" sx={{ mb: 0.75 }}>
        {input.kind === 'expense' ? '負担' : '返金'}の配分（{splitLabels[mode]}
        ）
      </Typography>
      <Stack divider={<Divider />}>
        {shares.map(({ memberId, rounded }) => (
          <Stack
            key={memberId}
            direction="row"
            className="allocation-detail-row"
          >
            <Typography sx={{ overflowWrap: 'anywhere' }}>
              {member(memberId)}
            </Typography>
            <Typography className="money">{yen(rounded)}</Typography>
          </Stack>
        ))}
      </Stack>
    </Box>
  );
}
