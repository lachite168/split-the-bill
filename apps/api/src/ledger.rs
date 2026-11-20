use crate::error::ApiError;
use num_bigint::BigInt;
use num_rational::BigRational;
use num_traits::{ToPrimitive, Zero};
use serde::{Deserialize, Serialize};
use std::{
    cmp::Reverse,
    collections::{HashMap, HashSet},
};
use unicode_segmentation::UnicodeSegmentation;
use utoipa::ToSchema;

pub const SAFE_MAX: i64 = 9_007_199_254_740_991;
const ENTRY_MAX: i64 = 999_999_999;
pub const MAX_MEMBERS: usize = 100;

#[derive(Clone, Debug, Serialize, Deserialize, ToSchema)]
pub struct Member {
    pub id: String,
    pub name: String,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum SplitMode {
    Equal,
    Fixed,
    Ratio,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct Share {
    pub member_id: String,
    /// Omit for equal splits. Use yen for fixed splits and a positive weight for ratios.
    pub value: Option<i64>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct Allocation {
    pub mode: SplitMode,
    pub shares: Vec<Share>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum PaymentMethod {
    Cash,
    Paypay,
    BankTransfer,
    Other,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum RecordInput {
    Expense {
        title: String,
        payer_id: String,
        #[schema(minimum = 1, maximum = 999_999_999)]
        amount: i64,
        allocation: Allocation,
        #[serde(default)]
        memo: String,
    },
    Refund {
        recipient_id: String,
        #[schema(minimum = 1, maximum = 999_999_999)]
        amount: i64,
        allocation: Allocation,
        expense_id: Option<String>,
        #[serde(default)]
        memo: String,
    },
    Settlement {
        from_id: String,
        to_id: String,
        #[schema(minimum = 1, maximum = 9_007_199_254_740_991_f64)]
        amount: i64,
        method: Option<PaymentMethod>,
        method_detail: Option<String>,
        #[serde(default)]
        memo: String,
    },
}

impl RecordInput {
    pub fn uses_member(&self, id: &str) -> bool {
        match self {
            Self::Expense {
                payer_id,
                allocation,
                ..
            }
            | Self::Refund {
                recipient_id: payer_id,
                allocation,
                ..
            } => payer_id == id || allocation.shares.iter().any(|share| share.member_id == id),
            Self::Settlement { from_id, to_id, .. } => from_id == id || to_id == id,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, ToSchema)]
pub struct Record {
    pub id: String,
    pub created_at: String,
    pub input: RecordInput,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, ToSchema)]
pub struct Amount {
    pub whole: i64,
    pub numerator: i64,
    pub denominator: i64,
}

impl TryFrom<&BigRational> for Amount {
    type Error = ApiError;

    fn try_from(value: &BigRational) -> Result<Self, ApiError> {
        let component = |n: &BigInt| {
            n.to_i64()
                .filter(|n| (-SAFE_MAX..=SAFE_MAX).contains(n))
                .ok_or(ApiError::Overflow)
        };
        Ok(Self {
            whole: component(&value.to_integer())?,
            numerator: component(&(value.numer() % value.denom()))?,
            denominator: component(value.denom())?,
        })
    }
}

#[derive(Serialize, ToSchema)]
pub struct Balance {
    pub member_id: String,
    pub amount: Amount,
}

#[derive(Serialize, ToSchema)]
pub struct Transfer {
    pub from_id: String,
    pub to_id: String,
    pub amount: i64,
}

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum SettlementStatus {
    Empty,
    Pending,
    Complete,
}

#[derive(Serialize, ToSchema)]
pub struct Ledger {
    pub expense_total: i64,
    pub refund_total: i64,
    pub balances: Vec<Balance>,
    pub transfers: Vec<Transfer>,
    pub status: SettlementStatus,
}

pub fn validate_text(
    value: &str,
    label: &str,
    max: usize,
    required: bool,
    multiline: bool,
) -> Result<(), ApiError> {
    let has_line_break = value.contains([
        '\n', '\r', '\u{000B}', '\u{000C}', '\u{0085}', '\u{2028}', '\u{2029}',
    ]);
    if (required && value.trim().is_empty())
        || (!multiline && has_line_break)
        || value.graphemes(true).count() > max
    {
        return Err(ApiError::Validation(format!(
            "{label}は{max}文字以内で入力してください"
        )));
    }
    Ok(())
}

pub fn validate_record(
    input: &RecordInput,
    members: &[Member],
    records: &[Record],
) -> Result<(), ApiError> {
    let member_exists = |id: &str| members.iter().any(|member| member.id == id);
    let validate_member = |id: &str| {
        if member_exists(id) {
            Ok(())
        } else {
            Err(ApiError::Validation(
                "現在の部屋からメンバーを選んでください".into(),
            ))
        }
    };
    let validate_allocation = |amount: i64, allocation: &Allocation| {
        if allocation.shares.is_empty() || allocation.shares.len() > members.len() {
            return Err(ApiError::Validation(
                "配分するメンバーを選んでください".into(),
            ));
        }
        let mut seen = HashSet::new();
        let mut total = 0;
        for share in &allocation.shares {
            validate_member(&share.member_id)?;
            if !seen.insert(&share.member_id) {
                return Err(ApiError::Validation(
                    "配分するメンバーが重複しています".into(),
                ));
            }
            match (allocation.mode, share.value) {
                (SplitMode::Equal, None) => {}
                (SplitMode::Fixed, Some(value)) if (0..=amount).contains(&value) => total += value,
                (SplitMode::Ratio, Some(value)) if (1..=10_000).contains(&value) => {}
                _ => {
                    return Err(ApiError::Validation(
                        "配分の金額または比率を確認してください".into(),
                    ));
                }
            }
        }
        if allocation.mode == SplitMode::Fixed && total != amount {
            return Err(ApiError::Validation(
                "指定した配分の合計を記録の金額と一致させてください".into(),
            ));
        }
        Ok(())
    };
    let validate_amount = |amount, max| {
        if (1..=max).contains(&amount) {
            Ok(())
        } else {
            Err(ApiError::Validation(format!(
                "金額は1〜{max}円の整数で入力してください"
            )))
        }
    };
    match input {
        RecordInput::Expense {
            title,
            payer_id,
            amount,
            allocation,
            memo,
        } => {
            validate_text(title, "項目名", 32, true, false)?;
            validate_member(payer_id)?;
            validate_amount(*amount, ENTRY_MAX)?;
            validate_allocation(*amount, allocation)?;
            validate_text(memo, "メモ", 256, false, true)
        }
        RecordInput::Refund {
            recipient_id,
            amount,
            allocation,
            expense_id,
            memo,
        } => {
            validate_member(recipient_id)?;
            validate_amount(*amount, ENTRY_MAX)?;
            validate_allocation(*amount, allocation)?;
            if let Some(id) = expense_id
                && !records
                    .iter()
                    .any(|r| r.id == *id && matches!(r.input, RecordInput::Expense { .. }))
            {
                return Err(ApiError::Validation(
                    "現在の部屋の支出を選んでください".into(),
                ));
            }
            validate_text(memo, "メモ", 256, false, true)
        }
        RecordInput::Settlement {
            from_id,
            to_id,
            amount,
            method,
            method_detail,
            memo,
        } => {
            validate_member(from_id)?;
            validate_member(to_id)?;
            validate_amount(*amount, SAFE_MAX)?;
            if let Some(detail) = method_detail {
                if *method != Some(PaymentMethod::Other) {
                    return Err(ApiError::Validation(
                        "支払い方法の詳細は「その他」の場合に入力してください".into(),
                    ));
                }
                validate_text(detail, "支払い方法の詳細", 256, false, false)?;
            }
            validate_text(memo, "メモ", 256, false, true)
        }
    }
}

fn distribution(amount: i64, allocation: &Allocation) -> impl Iterator<Item = (&str, BigRational)> {
    let denominator = match allocation.mode {
        SplitMode::Equal => allocation.shares.len() as i64,
        SplitMode::Fixed => 1,
        SplitMode::Ratio => allocation
            .shares
            .iter()
            .map(|share| share.value.unwrap_or(0))
            .sum(),
    };
    allocation.shares.iter().map(move |share| {
        let numerator = match allocation.mode {
            SplitMode::Equal => amount,
            SplitMode::Fixed => share.value.unwrap_or(0),
            SplitMode::Ratio => amount * share.value.unwrap_or(0),
        };
        (
            share.member_id.as_str(),
            BigRational::new(numerator.into(), denominator.into()),
        )
    })
}

pub fn calculate(members: &[Member], records: &[Record]) -> Result<Ledger, ApiError> {
    let indexes: HashMap<_, _> = members
        .iter()
        .enumerate()
        .map(|(i, m)| (m.id.as_str(), i))
        .collect();
    let mut balances = vec![BigRational::zero(); members.len()];
    let (mut expense_total, mut refund_total) = (0, 0);
    for record in records {
        match &record.input {
            RecordInput::Expense {
                payer_id,
                amount,
                allocation,
                ..
            } => {
                expense_total = add_total(expense_total, *amount)?;
                balances[indexes[payer_id.as_str()]] += BigInt::from(*amount);
                for (id, share) in distribution(*amount, allocation) {
                    balances[indexes[id]] -= share;
                }
            }
            RecordInput::Refund {
                recipient_id,
                amount,
                allocation,
                ..
            } => {
                refund_total = add_total(refund_total, *amount)?;
                balances[indexes[recipient_id.as_str()]] -= BigInt::from(*amount);
                for (id, share) in distribution(*amount, allocation) {
                    balances[indexes[id]] += share;
                }
            }
            RecordInput::Settlement {
                from_id,
                to_id,
                amount,
                ..
            } => {
                balances[indexes[from_id.as_str()]] += BigInt::from(*amount);
                balances[indexes[to_id.as_str()]] -= BigInt::from(*amount);
            }
        }
    }
    let balances = members
        .iter()
        .zip(&balances)
        .map(|(member, balance)| {
            Ok(Balance {
                member_id: member.id.clone(),
                amount: Amount::try_from(balance)?,
            })
        })
        .collect::<Result<Vec<_>, ApiError>>()?;
    let status = if records.is_empty() {
        SettlementStatus::Empty
    } else if balances.iter().all(|b| b.amount.whole == 0) {
        SettlementStatus::Complete
    } else {
        SettlementStatus::Pending
    };
    let transfers = if matches!(status, SettlementStatus::Pending) {
        propose_transfers(&balances)
    } else {
        Vec::new()
    };
    Ok(Ledger {
        expense_total,
        refund_total,
        balances,
        transfers,
        status,
    })
}

fn add_total(total: i64, amount: i64) -> Result<i64, ApiError> {
    total
        .checked_add(amount)
        .filter(|sum| *sum <= SAFE_MAX)
        .ok_or(ApiError::Overflow)
}

fn propose_transfers(balances: &[Balance]) -> Vec<Transfer> {
    let mut targets: Vec<_> = balances.iter().map(|b| b.amount.whole).collect();
    // Truncation can leave the integers out of balance. The exact amounts sum to
    // zero, so enough same-sign fractions exist to correct the difference by ±1.
    let gap: i64 = targets.iter().sum();
    let adjustment = -gap.signum();
    if adjustment != 0 {
        let mut fractions: Vec<_> = balances
            .iter()
            .enumerate()
            .filter(|(_, b)| b.amount.numerator.signum() == adjustment)
            .collect();
        fractions.sort_by(|(i, a), (j, b)| {
            let a_scaled = i128::from(a.amount.numerator.abs()) * i128::from(b.amount.denominator);
            let b_scaled = i128::from(b.amount.numerator.abs()) * i128::from(a.amount.denominator);
            b_scaled.cmp(&a_scaled).then(i.cmp(j))
        });
        for (i, _) in fractions.into_iter().take(gap.unsigned_abs() as usize) {
            targets[i] += adjustment;
        }
    }
    match_transfers(balances, &targets)
}

fn match_transfers(balances: &[Balance], targets: &[i64]) -> Vec<Transfer> {
    let mut debtors = Vec::new();
    let mut creditors = Vec::new();
    for (i, target) in targets.iter().copied().enumerate() {
        if target.is_negative() {
            debtors.push((i, -target));
        } else if target.is_positive() {
            creditors.push((i, target));
        }
    }
    debtors.sort_by_key(|&(i, amount)| (Reverse(amount), i));
    creditors.sort_by_key(|&(i, amount)| (Reverse(amount), i));
    let (mut from, mut to) = (0, 0);
    let mut transfers = Vec::new();
    while let (Some(debtor), Some(creditor)) = (debtors.get_mut(from), creditors.get_mut(to)) {
        let amount = debtor.1.min(creditor.1).min(SAFE_MAX);
        transfers.push(Transfer {
            from_id: balances[debtor.0].member_id.clone(),
            to_id: balances[creditor.0].member_id.clone(),
            amount,
        });
        debtor.1 -= amount;
        creditor.1 -= amount;
        from += usize::from(debtor.1 == 0);
        to += usize::from(creditor.1 == 0);
    }
    debug_assert_eq!((from, to), (debtors.len(), creditors.len()));
    transfers
}
