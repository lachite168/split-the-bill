import { useState } from 'react';
import type {
  Allocation,
  Member,
  MoneyRecord,
  PaymentMethod,
  RecordInput,
  SplitMode,
  Transfer,
} from '@/api';
import { integerInput, textWithin, yen } from '@/lib/format';
import type { PendingRecord } from '@/lib/recordOperations';

export type EditorTarget =
  | { type: 'new'; kind: RecordInput['kind']; transfer?: Transfer }
  | { type: 'retry'; operation: PendingRecord }
  | { type: 'edit'; record: MoneyRecord };

export type RecordDraft = ReturnType<typeof useRecordDraft>;

export function useRecordDraft(
  target: EditorTarget,
  members: Member[],
  records: MoneyRecord[],
) {
  const initial =
    target.type === 'new'
      ? target
      : (target.type === 'edit' ? target.record : target.operation).input;
  const current = 'type' in initial ? null : initial;
  const transfer = target.type === 'new' ? target.transfer : undefined;
  const initialKind = initial.kind;
  const [options] = useState({ members, records });
  const [kind, setKind] = useState(initialKind);
  const [title, setTitle] = useState(
    current?.kind === 'expense' ? current.title : '',
  );
  const [person, setPerson] = useState(
    (current?.kind === 'expense'
      ? current.payer_id
      : current?.kind === 'refund'
        ? current.recipient_id
        : current?.from_id) ??
      transfer?.from_id ??
      (initialKind === 'expense' ? (members[0]?.id ?? '') : ''),
  );
  const [recipient, setRecipient] = useState(
    (current?.kind === 'settlement' ? current.to_id : undefined) ??
      transfer?.to_id ??
      '',
  );
  const [expenseId, setExpenseId] = useState(
    current?.kind === 'refund' ? (current.expense_id ?? '') : '',
  );
  const [amount, setAmount] = useState(
    current ? String(current.amount) : transfer ? String(transfer.amount) : '',
  );
  const [memo, setMemo] = useState(current?.memo ?? '');
  const [method, setMethod] = useState<PaymentMethod | ''>(
    current?.kind === 'settlement' ? (current.method ?? '') : '',
  );
  const [methodDetail, setMethodDetail] = useState(
    current?.kind === 'settlement' ? (current.method_detail ?? '') : '',
  );
  const originalAllocation =
    current && current.kind !== 'settlement' ? current.allocation : null;
  const [mode, setMode] = useState<SplitMode>(
    originalAllocation?.mode ?? 'equal',
  );
  const [shares, setShares] = useState<Record<string, string>>(() =>
    originalAllocation
      ? Object.fromEntries(
          originalAllocation.shares.map((share) => [
            share.member_id,
            share.value?.toString() ?? '',
          ]),
        )
      : Object.fromEntries(
          initialKind === 'expense'
            ? members.map((member) => [member.id, ''])
            : [],
        ),
  );
  const cashFlow = kind !== 'settlement';
  const refund = kind === 'refund';
  const limit = cashFlow ? 999_999_999 : Number.MAX_SAFE_INTEGER;
  const targetLabel = refund ? '返金を配分する人' : '負担する人';
  const selected = Object.keys(shares).length;
  const fixedTotal =
    mode === 'fixed'
      ? Object.values(shares).reduce(
          (sum, value) => sum + (integerInput(value, 0, limit) ?? 0),
          0,
        )
      : 0;

  function readInput(): RecordInput {
    const total = integerInput(amount, 1, limit);
    if (total === null)
      throw new Error(`金額は1〜${yen(limit)}の整数で入力してください`);
    if (!person) throw new Error('メンバーを選んでください');
    if (!textWithin(memo, 256, false, true))
      throw new Error('メモは256文字以内で入力してください');
    if (kind === 'settlement') {
      if (!recipient) throw new Error('受け取った人を選んでください');
      if (method === 'other' && !textWithin(methodDetail, 256))
        throw new Error('支払い方法の詳細は256文字以内で入力してください');
      return {
        kind,
        from_id: person,
        to_id: recipient,
        amount: total,
        memo,
        method: method || null,
        method_detail: method === 'other' ? methodDetail || null : null,
      };
    }
    if (selected === 0) throw new Error(`${targetLabel}を選んでください`);
    const allocation: Allocation = {
      mode,
      shares: Object.entries(shares).map(([member_id, input]) => {
        if (mode === 'equal') return { member_id };
        const value =
          mode === 'ratio'
            ? integerInput(input, 1, 10_000)
            : integerInput(input, 0, total);
        if (value === null) {
          throw new Error(
            mode === 'ratio'
              ? '比率は1〜10,000の整数で入力してください'
              : '配分額を0円以上の整数で入力してください',
          );
        }
        return { member_id, value };
      }),
    };
    if (mode === 'fixed' && fixedTotal !== total)
      throw new Error('指定した配分の合計を記録の金額と一致させてください');
    if (kind === 'refund') {
      return {
        kind,
        recipient_id: person,
        amount: total,
        allocation,
        expense_id: expenseId || null,
        memo,
      };
    }
    if (!textWithin(title, 32, true))
      throw new Error('項目名は1〜32文字で入力してください');
    return { kind, title, payer_id: person, amount: total, allocation, memo };
  }
  const hasLinkedRefunds =
    target.type === 'edit' &&
    current?.kind === 'expense' &&
    options.records.some(
      (record) =>
        record.input.kind === 'refund' &&
        record.input.expense_id === target.record.id,
    );

  function selectKind(value: RecordInput['kind']) {
    setKind(value);
    setShares({});
    setMode('equal');
  }

  function selectMode(value: SplitMode) {
    setMode(value);
    setShares((values) =>
      Object.fromEntries(
        Object.keys(values).map((id) => [id, value === 'ratio' ? '1' : '']),
      ),
    );
  }
  return {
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
    targetLabel,
    selected,
    fixedTotal,
    options,
    mode,
    shares,
    hasLinkedRefunds,
    setShares,
    selectKind,
    selectMode,
    readInput,
  };
}
