//! SQLite storage for follow-up queue ("A seguir") and reply reminders.

use chrono::Utc;
use rusqlite::{OptionalExtension, params};
use uuid::Uuid;

use crate::{
    AppError, ErrorCode,
    mail::follow_ups::{
        FollowUpItem, FollowUpKind, FollowUpStatus, ListFollowUpsQuery, UpsertFollowUpRequest,
    },
    storage::Storage,
};

const MAX_NOTE_CHARS: usize = 500;

impl Storage {
    /// Create or update a follow-up or reply reminder for an existing cached message.
    pub(crate) fn upsert_follow_up(
        &self,
        request: &UpsertFollowUpRequest,
    ) -> Result<FollowUpItem, AppError> {
        let note = request
            .note
            .as_deref()
            .map(str::trim)
            .filter(|text| !text.is_empty())
            .map(str::to_owned);
        if let Some(ref text) = note {
            if text.chars().count() > MAX_NOTE_CHARS {
                return Err(AppError::validation("followUp.note"));
            }
        }

        let account_id: String = self
            .db
            .query_row(
                "SELECT account_id FROM messages WHERE id = ?1",
                params![&request.email_id],
                |row| row.get(0),
            )
            .optional()?
            .ok_or_else(|| AppError::new(ErrorCode::NotFound))?;

        let now = Utc::now().to_rfc3339();
        let new_id = Uuid::new_v4().to_string();
        let kind_str = request.kind.as_db_str();

        self.db.execute(
            "INSERT INTO message_follow_ups (
                id, email_id, account_id, kind, status, remind_at, note, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, 'pending', ?5, ?6, ?7, ?7)
             ON CONFLICT(email_id, kind) DO UPDATE SET
                status = 'pending',
                remind_at = excluded.remind_at,
                note = excluded.note,
                updated_at = excluded.updated_at",
            params![
                new_id,
                &request.email_id,
                &account_id,
                kind_str,
                &request.remind_at,
                &note,
                &now,
            ],
        )?;

        self.get_follow_up_by_email(&request.email_id, request.kind)?
            .ok_or_else(|| AppError::new(ErrorCode::Internal))
    }

    pub(crate) fn get_follow_up_by_email(
        &self,
        email_id: &str,
        kind: FollowUpKind,
    ) -> Result<Option<FollowUpItem>, AppError> {
        self.db
            .query_row(
                "SELECT f.id, f.email_id, f.account_id, f.kind, f.status, f.remind_at, f.note,
                        COALESCE(m.subject, ''), m.from_name, COALESCE(m.from_address, ''),
                        f.created_at, f.updated_at
                 FROM message_follow_ups f
                 JOIN messages m ON m.id = f.email_id
                 WHERE f.email_id = ?1 AND f.kind = ?2",
                params![email_id, kind.as_db_str()],
                row_to_follow_up,
            )
            .optional()
            .map_err(Into::into)
    }

    /// List follow-ups, automatically promoting past-due `pending` items to `due`.
    pub(crate) fn list_follow_ups(
        &self,
        query: &ListFollowUpsQuery,
    ) -> Result<Vec<FollowUpItem>, AppError> {
        let now = Utc::now().to_rfc3339();
        self.db.execute(
            "UPDATE message_follow_ups
             SET status = 'due', updated_at = ?1
             WHERE status = 'pending' AND remind_at IS NOT NULL AND remind_at <= ?1",
            params![&now],
        )?;

        let mut sql = String::from(
            "SELECT f.id, f.email_id, f.account_id, f.kind, f.status, f.remind_at, f.note,
                    COALESCE(m.subject, ''), m.from_name, COALESCE(m.from_address, ''),
                    f.created_at, f.updated_at
             FROM message_follow_ups f
             JOIN messages m ON m.id = f.email_id
             WHERE 1 = 1",
        );
        let mut values: Vec<rusqlite::types::Value> = Vec::new();

        if let Some(ref account_id) = query.account_id {
            sql.push_str(" AND f.account_id = ?");
            values.push(account_id.clone().into());
        }
        if let Some(kind) = query.kind {
            sql.push_str(" AND f.kind = ?");
            values.push(kind.as_db_str().to_owned().into());
        }
        if !query.include_completed {
            sql.push_str(" AND f.status IN ('pending', 'due')");
        }
        sql.push_str(
            " ORDER BY CASE f.status WHEN 'due' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END,
                       COALESCE(f.remind_at, f.created_at) ASC",
        );

        let mut stmt = self.db.prepare(&sql)?;
        let rows = stmt.query_map(rusqlite::params_from_iter(values), row_to_follow_up)?;
        let mut items = Vec::new();
        for row in rows {
            items.push(row?);
        }
        Ok(items)
    }

    pub(crate) fn set_follow_up_status(
        &self,
        id: &str,
        status: FollowUpStatus,
    ) -> Result<FollowUpItem, AppError> {
        let now = Utc::now().to_rfc3339();
        let changed = self.db.execute(
            "UPDATE message_follow_ups SET status = ?1, updated_at = ?2 WHERE id = ?3",
            params![status.as_db_str(), &now, id],
        )?;
        if changed == 0 {
            return Err(AppError::new(ErrorCode::NotFound));
        }
        self.db
            .query_row(
                "SELECT f.id, f.email_id, f.account_id, f.kind, f.status, f.remind_at, f.note,
                        COALESCE(m.subject, ''), m.from_name, COALESCE(m.from_address, ''),
                        f.created_at, f.updated_at
                 FROM message_follow_ups f
                 JOIN messages m ON m.id = f.email_id
                 WHERE f.id = ?1",
                params![id],
                row_to_follow_up,
            )
            .optional()?
            .ok_or_else(|| AppError::new(ErrorCode::NotFound))
    }

    pub(crate) fn delete_follow_up(&self, id: &str) -> Result<(), AppError> {
        let changed = self
            .db
            .execute("DELETE FROM message_follow_ups WHERE id = ?1", params![id])?;
        if changed == 0 {
            return Err(AppError::new(ErrorCode::NotFound));
        }
        Ok(())
    }
}

fn row_to_follow_up(row: &rusqlite::Row<'_>) -> rusqlite::Result<FollowUpItem> {
    let kind_str: String = row.get(3)?;
    let status_str: String = row.get(4)?;
    Ok(FollowUpItem {
        id: row.get(0)?,
        email_id: row.get(1)?,
        account_id: row.get(2)?,
        kind: FollowUpKind::from_db_str(&kind_str).unwrap_or(FollowUpKind::FollowUp),
        status: FollowUpStatus::from_db_str(&status_str).unwrap_or(FollowUpStatus::Pending),
        remind_at: row.get(5)?,
        note: row.get(6)?,
        subject: row.get(7)?,
        from_name: row.get(8)?,
        from_address: row.get(9)?,
        created_at: row.get(10)?,
        updated_at: row.get(11)?,
    })
}
