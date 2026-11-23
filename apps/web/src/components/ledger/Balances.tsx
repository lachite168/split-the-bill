import { Card, Divider, Stack, Typography } from '@mui/material';
import type { RoomView } from '@/api';
import TraqAvatar from '@/components/TraqAvatar';
import { exactYen, roundYen, yen } from '@/lib/format';
import { memberName } from '@/lib/members';

export function Balances({ view }: { view: RoomView }) {
  return (
    <Card
      component="section"
      className="panel"
      aria-labelledby="balances-title"
    >
      <Stack direction="row" className="panel-header">
        <Typography component="h2" variant="h6" id="balances-title">
          メンバーの残高
        </Typography>
      </Stack>
      <Stack divider={<Divider />} className="panel-list">
        {view.ledger.balances.map(({ member_id, amount }) => {
          const name = memberName(view.members, member_id);
          const username = view.members.find(
            (member) => member.id === member_id,
          )?.traq_name;
          const rounded = roundYen(amount);
          const sign = Math.sign(amount.whole || amount.numerator);
          return (
            <Stack key={member_id} direction="row" className="list-row">
              <TraqAvatar username={username} />
              <Typography
                sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}
              >
                {name}
              </Typography>
              <Stack
                sx={{
                  textAlign: 'right',
                  minWidth: 0,
                  overflowWrap: 'anywhere',
                }}
              >
                <Typography
                  component="span"
                  className="money"
                  variant="subtitle2"
                  color={sign > 0 ? 'primary' : 'text.primary'}
                >
                  {rounded > 0 ? '+' : ''}
                  {yen(rounded)}
                </Typography>
                {sign !== 0 && (
                  <Typography color="text.secondary" variant="caption">
                    {sign > 0 ? '受け取り' : '支払い'}
                    {amount.numerator !== 0 ? ` ・ ${exactYen(amount)}` : ''}
                  </Typography>
                )}
              </Stack>
            </Stack>
          );
        })}
      </Stack>
    </Card>
  );
}
