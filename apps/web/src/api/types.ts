export interface RoomSummary {
  id: string;
  name: string;
  created_at: string;
  archived_at: string | null;
}

export interface Session {
  room: RoomSummary;
  token: string;
  expires_at: string;
}

export interface Member {
  id: string;
  name: string;
  traq_id?: string;
  traq_name?: string;
}

export interface TraqUser {
  id: string;
  name: string;
  displayName: string;
}

export interface VisitedRoom {
  room: RoomSummary;
  last_opened: string;
}

export interface LegacyRoom {
  room_id: string;
  token?: string;
  last_opened: string;
  room: RoomSummary;
}

export type SplitMode = 'equal' | 'fixed' | 'ratio';

export interface Allocation {
  mode: SplitMode;
  shares: Array<{ member_id: string; value?: number }>;
}

export type PaymentMethod = 'cash' | 'paypay' | 'bank_transfer' | 'other';

export interface Expense {
  kind: 'expense';
  title: string;
  payer_id: string;
  amount: number;
  allocation: Allocation;
  memo: string;
}

export interface Refund {
  kind: 'refund';
  recipient_id: string;
  amount: number;
  allocation: Allocation;
  expense_id?: string | null;
  memo: string;
}

export interface Transfer {
  from_id: string;
  to_id: string;
  amount: number;
}

export interface Settlement extends Transfer {
  kind: 'settlement';
  method?: PaymentMethod | null;
  method_detail?: string | null;
  memo: string;
}

export type RecordInput = Expense | Refund | Settlement;

export interface MoneyRecord {
  id: string;
  created_at: string;
  input: RecordInput;
}

export interface Rational {
  whole: number;
  numerator: number;
  denominator: number;
}

export interface RoomView {
  room: RoomSummary;
  members: Member[];
  records: MoneyRecord[];
  archive_history: Array<{ archived: boolean; at: string }>;
  ledger: {
    expense_total: number;
    refund_total: number;
    balances: Array<{ member_id: string; amount: Rational }>;
    transfers: Transfer[];
    status: 'empty' | 'pending' | 'complete';
  };
}
