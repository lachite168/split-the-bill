import type { Allocation, PaymentMethod, Rational, SplitMode } from '@/api';
import dayjs from './date.ts';

const integerFormat = new Intl.NumberFormat('ja-JP');
const graphemes = new Intl.Segmenter('ja', { granularity: 'grapheme' });

export const splitLabels: Record<SplitMode, string> = {
  equal: '均等',
  fixed: '金額指定',
  ratio: '整数比',
};

export const paymentLabels: Record<PaymentMethod, string> = {
  cash: '現金',
  paypay: 'PayPay',
  bank_transfer: '銀行振込',
  other: 'その他',
};

export const recordLabels = {
  expense: '支出',
  refund: '返金',
  settlement: '精算',
};
export const roomCodeHelp = '半角英数字・ハイフン・アンダースコア、4〜32文字';
export const roomCode = /^[A-Za-z0-9_-]{4,32}$/;

export function textWithin(
  value: string,
  limit: number,
  required = false,
  multiline = false,
) {
  return (
    (!required || Boolean(value.trim())) &&
    (multiline || !/[\n\r\v\f\u0085\u2028\u2029]/u.test(value)) &&
    Array.from(graphemes.segment(value)).length <= limit
  );
}

export function yen(value: number) {
  return `${integerFormat.format(value)}円`;
}

export function roundYen({ whole, numerator, denominator }: Rational) {
  const absolute = Math.abs(numerator);
  return (
    whole + (absolute >= denominator - absolute ? Math.sign(numerator) : 0)
  );
}

export function exactYen({ whole, numerator, denominator }: Rational) {
  if (numerator === 0) return yen(whole);
  const fraction = `${Math.abs(numerator)}/${denominator}`;
  if (whole === 0) return `${numerator < 0 ? '−' : ''}${fraction}円`;
  return `${integerFormat.format(whole)} ${numerator < 0 ? '−' : '+'} ${fraction}円`;
}

export function allocationYen(amount: number, { mode, shares }: Allocation) {
  const denominator =
    mode === 'ratio'
      ? shares.reduce((total, share) => total + (share.value ?? 0), 0)
      : mode === 'equal'
        ? shares.length
        : 1;
  return shares.map((share) => {
    const numerator =
      mode === 'fixed'
        ? (share.value ?? 0)
        : mode === 'ratio'
          ? (share.value ?? 0) * amount
          : amount;
    const remainder = numerator % denominator;
    return {
      memberId: share.member_id,
      rounded: roundYen({
        whole: (numerator - remainder) / denominator,
        numerator: remainder,
        denominator,
      }),
    };
  });
}

export function dateTime(value: string) {
  return dayjs(value).format('YYYY/MM/DD HH:mm');
}

export function generateRoomId() {
  return `room-${hex(crypto.getRandomValues(new Uint8Array(6)))}`;
}

function hex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );
}

export function operationId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const value = hex(bytes);
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

export function integerInput(value: string, min: number, max: number) {
  const parsed = Number(value);
  return /^\d+$/.test(value) &&
    Number.isSafeInteger(parsed) &&
    parsed >= min &&
    parsed <= max
    ? parsed
    : null;
}
