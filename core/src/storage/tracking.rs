//! SQLite storage for optional open and link tracking.

use chrono::Utc;
use rusqlite::{OptionalExtension, params};
use uuid::Uuid;

use crate::{
    AppError, ErrorCode,
    mail::tracking::{
        RegisterTrackedMessageRequest, TrackedMessageSummary, TrackingEventKind,
        TrackingEventRecord,
    },
    storage::Storage,
};

impl Storage {
    pub(crate) fn register_tracked_message(
        &self,
        request: &RegisterTrackedMessageRequest,
    ) -> Result<TrackedMessageSummary, AppError> {
        let id = Uuid::new_v4().to_string();
        let open_token = Uuid::new_v4().simple().to_string();
        let now = Utc::now().to_rfc3339();
        self.db.execute(
            "INSERT INTO tracked_messages (
                id, email_id, account_id, subject, recipient_summary, open_token,
                track_opens, track_links, open_count, click_count, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, 0, ?9)",
            params![
                &id,
                &request.email_id,
                &request.account_id,
                &request.subject,
                &request.recipient_summary,
                &open_token,
                i32::from(request.track_opens),
                i32::from(request.track_links),
                &now,
            ],
        )?;
        self.get_tracked_message(&id)?
            .ok_or_else(|| AppError::new(ErrorCode::Internal))
    }

    pub(crate) fn get_tracked_message(
        &self,
        id: &str,
    ) -> Result<Option<TrackedMessageSummary>, AppError> {
        self.db
            .query_row(
                "SELECT id, email_id, account_id, subject, recipient_summary, open_token,
                        track_opens, track_links, open_count, click_count, last_event_at, created_at
                 FROM tracked_messages WHERE id = ?1",
                params![id],
                row_to_tracked_message,
            )
            .optional()
            .map_err(Into::into)
    }

    pub(crate) fn list_tracked_messages(
        &self,
        account_id: Option<&str>,
    ) -> Result<Vec<TrackedMessageSummary>, AppError> {
        let mut sql = String::from(
            "SELECT id, email_id, account_id, subject, recipient_summary, open_token,
                    track_opens, track_links, open_count, click_count, last_event_at, created_at
             FROM tracked_messages",
        );
        let mut values: Vec<rusqlite::types::Value> = Vec::new();
        if let Some(account_id) = account_id {
            sql.push_str(" WHERE account_id = ?");
            values.push(account_id.to_owned().into());
        }
        sql.push_str(" ORDER BY created_at DESC LIMIT 200");
        let mut stmt = self.db.prepare(&sql)?;
        let rows = stmt.query_map(rusqlite::params_from_iter(values), row_to_tracked_message)?;
        let mut items = Vec::new();
        for row in rows {
            items.push(row?);
        }
        Ok(items)
    }

    pub(crate) fn record_tracking_event_by_token(
        &self,
        open_token: &str,
        kind: TrackingEventKind,
        target_url: Option<&str>,
        user_agent: Option<&str>,
    ) -> Result<bool, AppError> {
        let Some(tracked_id): Option<String> = self
            .db
            .query_row(
                "SELECT id FROM tracked_messages WHERE open_token = ?1",
                params![open_token],
                |row| row.get(0),
            )
            .optional()?
        else {
            return Ok(false);
        };
        let event_id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();
        self.db.execute(
            "INSERT INTO tracking_events (id, tracked_message_id, event_kind, target_url, user_agent, occurred_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                &event_id,
                &tracked_id,
                kind.as_db_str(),
                target_url,
                user_agent,
                &now,
            ],
        )?;
        match kind {
            TrackingEventKind::Open => {
                self.db.execute(
                    "UPDATE tracked_messages SET open_count = open_count + 1, last_event_at = ?1 WHERE id = ?2",
                    params![&now, &tracked_id],
                )?;
            }
            TrackingEventKind::Click => {
                self.db.execute(
                    "UPDATE tracked_messages SET click_count = click_count + 1, last_event_at = ?1 WHERE id = ?2",
                    params![&now, &tracked_id],
                )?;
            }
        }
        Ok(true)
    }

    pub(crate) fn list_tracking_events(
        &self,
        tracked_message_id: &str,
    ) -> Result<Vec<TrackingEventRecord>, AppError> {
        let mut stmt = self.db.prepare(
            "SELECT id, tracked_message_id, event_kind, target_url, user_agent, occurred_at
             FROM tracking_events
             WHERE tracked_message_id = ?1
             ORDER BY occurred_at DESC
             LIMIT 100",
        )?;
        let rows = stmt.query_map(params![tracked_message_id], |row| {
            let kind_str: String = row.get(2)?;
            Ok(TrackingEventRecord {
                id: row.get(0)?,
                tracked_message_id: row.get(1)?,
                event_kind: TrackingEventKind::from_db_str(&kind_str),
                target_url: row.get(3)?,
                user_agent: row.get(4)?,
                occurred_at: row.get(5)?,
            })
        })?;
        let mut items = Vec::new();
        for row in rows {
            items.push(row?);
        }
        Ok(items)
    }
}

fn row_to_tracked_message(row: &rusqlite::Row<'_>) -> rusqlite::Result<TrackedMessageSummary> {
    Ok(TrackedMessageSummary {
        id: row.get(0)?,
        email_id: row.get(1)?,
        account_id: row.get(2)?,
        subject: row.get(3)?,
        recipient_summary: row.get(4)?,
        open_token: row.get(5)?,
        track_opens: row.get::<_, i32>(6)? != 0,
        track_links: row.get::<_, i32>(7)? != 0,
        open_count: row.get(8)?,
        click_count: row.get(9)?,
        last_event_at: row.get(10)?,
        created_at: row.get(11)?,
    })
}
