import { Button, Chip, Modal } from '@heroui/react';
import { AppDialog, Icon } from '@/components/ui';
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
      <dt className="text-muted">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
  const expense =
    input.kind === 'refund' && input.expense_id
      ? view.records.find((item) => item.id === input.expense_id)
      : null;
  return (
    <AppDialog onClose={onClose} title={recordTitle(record)}>
      <Modal.Body>
        <div className="flex flex-col gap-4">
          <div className="justify-between items-center flex">
            <Chip size="sm" variant="soft">
              {recordLabels[input.kind]}
            </Chip>
            <p className="money section-title">{yen(input.amount)}</p>
          </div>
          <dl className="property-list">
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
          </dl>
          {input.kind !== 'settlement' && (
            <AllocationDetails input={input} member={member} />
          )}
          {input.memo && (
            <div>
              <p className="text-sm font-semibold text-muted">メモ</p>
              <p className="whitespace-pre-wrap wrap-anywhere">{input.memo}</p>
            </div>
          )}
        </div>
      </Modal.Body>
      <Modal.Footer>
        {!archived && (
          <Button className="mr-auto" variant="danger-soft" onPress={onDelete}>
            削除
          </Button>
        )}
        <Button variant="tertiary" onPress={onClose}>
          閉じる
        </Button>
        {!archived && (
          <Button variant="primary" onPress={onEdit}>
            <Icon name="edit" />
            編集
          </Button>
        )}
      </Modal.Footer>
    </AppDialog>
  );
}
function AllocationDetails({
  input,
  member,
}: {
  input: Extract<
    MoneyRecord['input'],
    {
      kind: 'expense' | 'refund';
    }
  >;
  member: (id: string) => string;
}) {
  const { mode } = input.allocation;
  const shares = allocationYen(input.amount, input.allocation);
  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold">
        {input.kind === 'expense' ? '負担' : '返金'}の配分（{splitLabels[mode]}
        ）
      </p>
      <div className="flex flex-col divided-list">
        {shares.map(({ memberId, rounded }) => (
          <div key={memberId} className="allocation-detail-row flex">
            <p className="wrap-anywhere">{member(memberId)}</p>
            <p className="money">{yen(rounded)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
