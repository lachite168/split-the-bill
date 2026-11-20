use super::model::{Allocation, Member, PaymentMethod, Record, RecordInput, SAFE_MAX, SplitMode};
use crate::error::ApiError;
use std::collections::HashSet;
use unicode_segmentation::UnicodeSegmentation;

const ENTRY_MAX: i64 = 999_999_999;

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
