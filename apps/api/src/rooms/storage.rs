use crate::{
    AppState,
    error::ApiError,
    ledger::{self, Ledger, MAX_MEMBERS, Member, Record},
    traq::TraqUser,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{Any, AnyConnection, Transaction};
use utoipa::ToSchema;
use uuid::Uuid;

#[derive(Clone, Serialize, Deserialize, ToSchema)]
pub struct ArchiveEvent {
    pub(super) archived: bool,
    pub(super) at: DateTime<Utc>,
}

#[derive(Clone, Serialize, Deserialize, ToSchema)]
pub struct RoomSummary {
    pub(super) id: String,
    pub(super) name: String,
    pub(super) created_at: DateTime<Utc>,
    pub(super) archived_at: Option<DateTime<Utc>>,
}

#[derive(Serialize, Deserialize)]
pub(super) struct Room {
    pub(super) summary: RoomSummary,
    pub(super) members: Vec<Member>,
    pub(super) records: Vec<Record>,
    pub(super) archive_history: Vec<ArchiveEvent>,
}

impl Room {
    pub(super) async fn load(
        db: &mut AnyConnection,
        id: &str,
        lock: bool,
    ) -> Result<Self, ApiError> {
        let statement = if lock {
            "SELECT data FROM rooms WHERE id = ? FOR UPDATE"
        } else {
            "SELECT data FROM rooms WHERE id = ?"
        };
        let data: String = sqlx::query_scalar(statement)
            .bind(id)
            .fetch_optional(db)
            .await?
            .ok_or(ApiError::NotFound)?;
        Ok(serde_json::from_str(&data).map_err(anyhow::Error::from)?)
    }

    pub(super) fn ensure_editable(&self) -> Result<(), ApiError> {
        if self.summary.archived_at.is_some() {
            return Err(ApiError::Archived);
        }
        Ok(())
    }

    pub(super) async fn save(&self, db: &mut AnyConnection) -> Result<(), ApiError> {
        sqlx::query("UPDATE rooms SET data = ? WHERE id = ?")
            .bind(serde_json::to_string(self).map_err(anyhow::Error::from)?)
            .bind(&self.summary.id)
            .execute(db)
            .await?;
        Ok(())
    }

    pub(super) fn ledger(&self) -> Result<Ledger, ApiError> {
        ledger::calculate(&self.members, &self.records)
    }

    pub(super) fn ensure_member_available(
        &self,
        traq_id: Uuid,
        except: Option<&str>,
    ) -> Result<(), ApiError> {
        if self
            .members
            .iter()
            .any(|member| member.traq_id == Some(traq_id) && Some(member.id.as_str()) != except)
        {
            return Err(ApiError::Conflict("このtraQユーザーは登録済みです".into()));
        }
        Ok(())
    }

    pub(super) fn add_member(&mut self, user: &TraqUser) -> Result<Member, ApiError> {
        if self.members.len() >= MAX_MEMBERS {
            return Err(ApiError::Validation("メンバーは最大100人です".into()));
        }
        self.ensure_member_available(user.id, None)?;
        let mut member = Member {
            id: new_id(),
            name: String::new(),
            traq_id: None,
            traq_name: None,
        };
        member.link_traq(user);
        self.members.push(member.clone());
        Ok(member)
    }
}

pub(super) fn new_id() -> String {
    Uuid::now_v7().to_string()
}

pub(super) async fn edit_room(
    state: &AppState,
    id: &str,
) -> Result<(Transaction<'static, Any>, Room), ApiError> {
    let mut tx = state.db.begin_write().await?;
    let room = Room::load(&mut tx, id, state.db.lock_rows()).await?;
    Ok((tx, room))
}
