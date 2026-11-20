use crate::error::ApiError;
use num_bigint::BigInt;
use num_rational::BigRational;
use num_traits::ToPrimitive;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

pub const SAFE_MAX: i64 = 9_007_199_254_740_991;
pub const MAX_MEMBERS: usize = 100;

#[derive(Clone, Debug, Serialize, Deserialize, ToSchema)]
pub struct Member {
    pub id: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub traq_id: Option<uuid::Uuid>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub traq_name: Option<String>,
}

impl Member {
    pub fn link_traq(&mut self, user: &crate::traq::TraqUser) {
        self.name = user.label().to_owned();
        self.traq_id = Some(user.id);
        self.traq_name = Some(user.name.clone());
    }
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
