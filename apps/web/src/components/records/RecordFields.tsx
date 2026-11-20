import {
  Alert,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import type { Member, PaymentMethod } from '@/api';
import TraqAvatar from '@/components/TraqAvatar';
import { paymentLabels, yen } from '@/lib/format';
import AllocationFields from './AllocationFields';
import type { EditorTarget, RecordDraft } from './useRecordDraft';

function MemberField({
  label,
  value,
  change,
  members,
  disabled,
}: {
  label: string;
  value: string;
  change: (id: string) => void;
  members: Member[];
  disabled: boolean;
}) {
  return (
    <TextField
      select
      label={label}
      value={value}
      onChange={(event) => change(event.target.value)}
      fullWidth
      required
      disabled={disabled}
    >
      <MenuItem value="" disabled>
        メンバーを選択
      </MenuItem>
      {members.map((member) => (
        <MenuItem key={member.id} value={member.id}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <TraqAvatar username={member.traq_name} size={24} />
            <span>
              {member.name}
              {member.traq_name && ` (@${member.traq_name})`}
            </span>
          </Stack>
        </MenuItem>
      ))}
    </TextField>
  );
}

export default function RecordFields({
  draft,
  target,
  disabled,
}: {
  draft: RecordDraft;
  target: EditorTarget;
  disabled: boolean;
}) {
  const {
    kind,
    title,
    setTitle,
    person,
    setPerson,
    recipient,
    setRecipient,
    amount,
    setAmount,
    expenseId,
    setExpenseId,
    memo,
    setMemo,
    method,
    setMethod,
    methodDetail,
    setMethodDetail,
    cashFlow,
    refund,
    options,
    hasLinkedRefunds,
    selectKind,
  } = draft;
  return (
    <Stack spacing={2.25}>
      {cashFlow && (
        <ToggleButtonGroup
          value={kind}
          exclusive
          fullWidth
          aria-label="記録の種類"
          disabled={disabled}
          onChange={(_event, value: 'expense' | 'refund' | null) => {
            if (value !== null) selectKind(value);
          }}
        >
          <ToggleButton value="expense">支出</ToggleButton>
          <ToggleButton value="refund">返金</ToggleButton>
        </ToggleButtonGroup>
      )}
      {refund && hasLinkedRefunds && (
        <Alert severity="info">
          この支出を返金に変更すると、関連する返金は単独の記録になります。
        </Alert>
      )}
      {kind === 'expense' && (
        <TextField
          required
          label="項目名"
          autoFocus
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="例　夕食代"
        />
      )}
      <MemberField
        label={
          refund ? '返金を受け取った人' : cashFlow ? '支払った人' : '渡した人'
        }
        members={options.members}
        value={person}
        change={setPerson}
        disabled={disabled}
      />
      {!cashFlow && (
        <MemberField
          label="受け取った人"
          members={options.members}
          value={recipient}
          change={setRecipient}
          disabled={disabled}
        />
      )}
      <TextField
        required
        label="金額（円）"
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        slotProps={{ htmlInput: { inputMode: 'numeric' } }}
      />
      {cashFlow ? (
        <>
          {refund && (
            <TextField
              select
              label="元の支出（任意）"
              value={expenseId}
              onChange={(event) => setExpenseId(event.target.value)}
              disabled={disabled}
            >
              <MenuItem value="">紐付けなし</MenuItem>
              {options.records.map(
                (record) =>
                  record.input.kind === 'expense' &&
                  (target.type !== 'edit' ||
                    target.record.id !== record.id) && (
                    <MenuItem key={record.id} value={record.id}>
                      {record.input.title} ・ {yen(record.input.amount)}
                    </MenuItem>
                  ),
              )}
            </TextField>
          )}
          <AllocationFields draft={draft} disabled={disabled} />
        </>
      ) : (
        <>
          <TextField
            select
            label="支払い方法（任意）"
            value={method}
            onChange={(event) =>
              setMethod(event.target.value as PaymentMethod | '')
            }
            disabled={disabled}
          >
            <MenuItem value="">未指定</MenuItem>
            {Object.entries(paymentLabels).map(([key, label]) => (
              <MenuItem key={key} value={key}>
                {label}
              </MenuItem>
            ))}
          </TextField>
          {method === 'other' && (
            <TextField
              label="支払い方法の詳細（任意）"
              value={methodDetail}
              onChange={(event) => setMethodDetail(event.target.value)}
            />
          )}
        </>
      )}
      <TextField
        label="メモ（任意）"
        multiline
        minRows={2}
        value={memo}
        onChange={(event) => setMemo(event.target.value)}
      />
    </Stack>
  );
}
