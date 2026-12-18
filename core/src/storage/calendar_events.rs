//! SQLite storage for local calendar events (`main-calendar`).

use chrono::Utc;
use rusqlite::{OptionalExtension, params};
use uuid::Uuid;

use crate::{
    AppError, ErrorCode,
    mail::calendar_events::{
        CalendarEventRecord, CalendarRsvpStatus, ListCalendarEventsQuery,
        UpsertCalendarEventRequest,
    },
    storage::Storage,
};

impl Storage {
    pub(crate) fn upsert_calendar_event(
        &self,
        request: &UpsertCalendarEventRequest,
    ) -> Result<CalendarEventRecord, AppError> {
        let title = request.title.trim();
        if title.is_empty() {
            return Err(AppError::validation("calendarEvent.title"));
        }
        let id = request
            .id
            .clone()
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        let now = Utc::now().to_rfc3339();

        self.db.execute(
            "INSERT INTO calendar_events (
                id, account_id, email_id, uid, title, description, location,
                starts_at, ends_at, all_day, rsvp_status, organizer, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?13)
             ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                description = excluded.description,
                location = excluded.location,
                starts_at = excluded.starts_at,
                ends_at = excluded.ends_at,
                all_day = excluded.all_day,
                rsvp_status = excluded.rsvp_status,
                organizer = excluded.organizer,
                updated_at = excluded.updated_at",
            params![
                &id,
                &request.account_id,
                &request.email_id,
                &request.uid,
                title,
                &request.description,
                &request.location,
                &request.starts_at,
                &request.ends_at,
                i32::from(request.all_day),
                request.rsvp_status.as_db_str(),
                &request.organizer,
                &now,
            ],
        )?;

        self.get_calendar_event(&id)?
            .ok_or_else(|| AppError::new(ErrorCode::Internal))
    }

    pub(crate) fn get_calendar_event(
        &self,
        id: &str,
    ) -> Result<Option<CalendarEventRecord>, AppError> {
        self.db
            .query_row(
                "SELECT id, account_id, email_id, uid, title, description, location,
                        starts_at, ends_at, all_day, rsvp_status, organizer, created_at, updated_at
                 FROM calendar_events WHERE id = ?1",
                params![id],
                row_to_calendar_event,
            )
            .optional()
            .map_err(Into::into)
    }

    pub(crate) fn list_calendar_events(
        &self,
        query: &ListCalendarEventsQuery,
    ) -> Result<Vec<CalendarEventRecord>, AppError> {
        let mut sql = String::from(
            "SELECT id, account_id, email_id, uid, title, description, location,
                    starts_at, ends_at, all_day, rsvp_status, organizer, created_at, updated_at
             FROM calendar_events WHERE 1 = 1",
        );
        let mut values: Vec<rusqlite::types::Value> = Vec::new();
        if let Some(ref account_id) = query.account_id {
            sql.push_str(" AND account_id = ?");
            values.push(account_id.clone().into());
        }
        if let Some(ref from) = query.from {
            sql.push_str(" AND COALESCE(ends_at, starts_at) >= ?");
            values.push(from.clone().into());
        }
        if let Some(ref to) = query.to {
            sql.push_str(" AND starts_at <= ?");
            values.push(to.clone().into());
        }
        sql.push_str(" ORDER BY starts_at ASC");
        let mut stmt = self.db.prepare(&sql)?;
        let rows = stmt.query_map(rusqlite::params_from_iter(values), row_to_calendar_event)?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub(crate) fn delete_calendar_event(&self, id: &str) -> Result<(), AppError> {
        let changed = self
            .db
            .execute("DELETE FROM calendar_events WHERE id = ?1", params![id])?;
        if changed == 0 {
            return Err(AppError::new(ErrorCode::NotFound));
        }
        Ok(())
    }
}

fn row_to_calendar_event(row: &rusqlite::Row<'_>) -> rusqlite::Result<CalendarEventRecord> {
    let rsvp_str: String = row.get(10)?;
    Ok(CalendarEventRecord {
        id: row.get(0)?,
        account_id: row.get(1)?,
        email_id: row.get(2)?,
        uid: row.get(3)?,
        title: row.get(4)?,
        description: row.get(5)?,
        location: row.get(6)?,
        starts_at: row.get(7)?,
        ends_at: row.get(8)?,
        all_day: row.get::<_, i32>(9)? != 0,
        rsvp_status: CalendarRsvpStatus::from_db_str(&rsvp_str),
        organizer: row.get(11)?,
        created_at: row.get(12)?,
        updated_at: row.get(13)?,
    })
}
