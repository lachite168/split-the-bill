use super::model::{Balance, SAFE_MAX, Transfer};
use std::cmp::Reverse;

pub(super) fn propose_transfers(balances: &[Balance]) -> Vec<Transfer> {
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
