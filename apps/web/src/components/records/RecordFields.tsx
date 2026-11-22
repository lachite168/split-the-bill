import {
  Label,
  TextArea,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
} from '@heroui/react';
import { Field, FieldSelect, Notice } from '@/components/ui';
import type { Member, PaymentMethod } from '@/api';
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
    <FieldSelect
      label={label}
      value={value}
      onChange={change}
      placeholder="メンバーを選択"
      options={members}
      isRequired
      isDisabled={disabled}
    />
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
    <div className="flex flex-col gap-[18px]">
      {cashFlow && (
        <ToggleButtonGroup
          selectedKeys={[kind]}
          disallowEmptySelection
          fullWidth
          aria-label="記録の種類"
          isDisabled={disabled}
          onSelectionChange={(keys) => {
            const [value] = keys;
            if (value === 'expense' || value === 'refund') selectKind(value);
          }}
        >
          <ToggleButton id="expense">支出</ToggleButton>
          <ToggleButton id="refund">返金</ToggleButton>
        </ToggleButtonGroup>
      )}
      {refund && hasLinkedRefunds && (
        <Notice status="accent">
          この支出を返金に変更すると、関連する返金は単独の記録になります。
        </Notice>
      )}
      {kind === 'expense' && (
        <Field
          label="項目名"
          autoFocus={!disabled}
          isDisabled={disabled}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="例　夕食代"
          isRequired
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
      <Field
        label="金額（円）"
        isDisabled={disabled}
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        inputMode="numeric"
        isRequired
      />
      {cashFlow ? (
        <>
          {refund && (
            <FieldSelect
              label="元の支出（任意）"
              value={expenseId || 'none'}
              onChange={(value) => setExpenseId(value === 'none' ? '' : value)}
              isDisabled={disabled}
              options={[
                { id: 'none', name: '紐付けなし' },
                ...options.records.flatMap((record) =>
                  record.input.kind === 'expense' &&
                  (target.type !== 'edit' || target.record.id !== record.id)
                    ? [
                        {
                          id: record.id,
                          name:
                            record.input.title +
                            ' ・ ' +
                            yen(record.input.amount),
                        },
                      ]
                    : [],
                ),
              ]}
            />
          )}
          <AllocationFields draft={draft} disabled={disabled} />
        </>
      ) : (
        <>
          <FieldSelect
            label="支払い方法（任意）"
            value={method || 'none'}
            onChange={(value) =>
              setMethod(value === 'none' ? '' : (value as PaymentMethod))
            }
            isDisabled={disabled}
            options={[
              { id: 'none', name: '未指定' },
              ...Object.entries(paymentLabels).map(([id, name]) => ({
                id,
                name,
              })),
            ]}
          />
          {method === 'other' && (
            <Field
              label="支払い方法の詳細（任意）"
              isDisabled={disabled}
              value={methodDetail}
              onChange={(event) => setMethodDetail(event.target.value)}
            />
          )}
        </>
      )}
      <TextField value={memo} onChange={setMemo} isDisabled={disabled}>
        <Label>メモ（任意）</Label>
        <TextArea rows={2} />
      </TextField>
    </div>
  );
}
