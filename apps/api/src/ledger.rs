mod model;
mod settlement;
mod validation;

pub use model::{Ledger, MAX_MEMBERS, Member, Record, RecordInput, SettlementStatus};
pub use validation::{validate_record, validate_text};

use crate::error::ApiError;
use model::{Allocation, Amount, Balance, SAFE_MAX, SplitMode};
use num_bigint::BigInt;
use num_rational::BigRational;
use num_traits::Zero;
use settlement::propose_transfers;
use std::collections::HashMap;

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
