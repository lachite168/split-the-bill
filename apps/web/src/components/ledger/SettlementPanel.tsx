import { Alert, Button, Card, Divider, Stack, Typography } from '@mui/material';
import {
  ArrowForwardRounded,
  CheckCircleOutlineRounded,
  PaymentsOutlined,
} from '@mui/icons-material';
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
    <Card
      component="section"
      className="panel"
      aria-labelledby="settlement-title"
    >
      <Stack direction="row" className="panel-header">
        <Typography component="h2" variant="h6" id="settlement-title">
          精算案
        </Typography>
        {!archived && (
          <Button
            variant="outlined"
            startIcon={<PaymentsOutlined />}
            onClick={() => onAdd()}
          >
            精算を記録
          </Button>
        )}
      </Stack>
      {ledger.status === 'pending' ? (
        <Stack divider={<Divider />} className="panel-list">
          {ledger.transfers.map((transfer, index) => (
            <Stack
              key={`${transfer.from_id}-${transfer.to_id}-${index}`}
              className="transfer-row"
              direction="row"
            >
              <Stack
                direction="row"
                spacing={0.75}
                sx={{ alignItems: 'center', flex: 1, minWidth: 0 }}
              >
                <Typography
                  component="span"
                  variant="subtitle2"
                  sx={{ overflowWrap: 'anywhere' }}
                >
                  {memberName(view.members, transfer.from_id)}
                </Typography>
                <ArrowForwardRounded fontSize="small" color="action" />
                <Typography
                  component="span"
                  variant="subtitle2"
                  sx={{ overflowWrap: 'anywhere' }}
                >
                  {memberName(view.members, transfer.to_id)}
                </Typography>
              </Stack>
              <Typography
                component="span"
                className="money"
                variant="subtitle2"
                sx={{ overflowWrap: 'anywhere' }}
              >
                {yen(transfer.amount)}
              </Typography>
              {!archived && (
                <Button
                  size="small"
                  variant="outlined"
                  aria-label={`${memberName(view.members, transfer.from_id)}から${memberName(view.members, transfer.to_id)}への精算を記録`}
                  onClick={() => onAdd(transfer)}
                >
                  記録
                </Button>
              )}
            </Stack>
          ))}
        </Stack>
      ) : ledger.status === 'complete' ? (
        <Alert
          className="panel-message"
          severity="success"
          icon={<CheckCircleOutlineRounded />}
        >
          精算完了
        </Alert>
      ) : (
        <Typography color="text.secondary" className="panel-note">
          支出や返金を記録すると、誰が誰にいくら支払うかが表示されます。
        </Typography>
      )}
    </Card>
  );
}
