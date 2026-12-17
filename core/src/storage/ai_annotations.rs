//! SQLite storage for per-email AI triage annotations.

use chrono::Utc;
use rusqlite::{OptionalExtension, params};

use crate::{
    AppError, ErrorCode,
    mail::ai_annotations::{AnnotationPriority, EmailAiAnnotation, SaveEmailAnnotationRequest},
    storage::Storage,
};

impl Storage {
    pub(crate) fn save_email_annotation(
        &self,
        request: &SaveEmailAnnotationRequest,
    ) -> Result<EmailAiAnnotation, AppError> {
        let note = request.summary_note.trim();
        if note.is_empty() {
            return Err(AppError::validation("annotation.summaryNote"));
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

        let tags_json = serde_json::to_string(&request.suggested_tags)
            .map_err(|_| AppError::new(ErrorCode::Internal))?;
        let now = Utc::now().to_rfc3339();

        self.db.execute(
            "INSERT INTO email_ai_annotations (
                email_id, account_id, priority, summary_note, category_label,
                suggested_tags_json, model_id, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)
             ON CONFLICT(email_id) DO UPDATE SET
                priority = excluded.priority,
                summary_note = excluded.summary_note,
                category_label = excluded.category_label,
                suggested_tags_json = excluded.suggested_tags_json,
                model_id = excluded.model_id,
                updated_at = excluded.updated_at",
            params![
                &request.email_id,
                &account_id,
                request.priority.as_db_str(),
                note,
                &request.category_label,
                &tags_json,
                &request.model_id,
                &now,
            ],
        )?;

        self.get_email_annotation(&request.email_id)?
            .ok_or_else(|| AppError::new(ErrorCode::Internal))
    }

    pub(crate) fn get_email_annotation(
        &self,
        email_id: &str,
    ) -> Result<Option<EmailAiAnnotation>, AppError> {
        self.db
            .query_row(
                "SELECT email_id, account_id, priority, summary_note, category_label,
                        suggested_tags_json, model_id, created_at, updated_at
                 FROM email_ai_annotations
                 WHERE email_id = ?1",
                params![email_id],
                row_to_annotation,
            )
            .optional()
            .map_err(Into::into)
    }

    pub(crate) fn delete_email_annotation(&self, email_id: &str) -> Result<(), AppError> {
        self.db.execute(
            "DELETE FROM email_ai_annotations WHERE email_id = ?1",
            params![email_id],
        )?;
        Ok(())
    }
}

fn row_to_annotation(row: &rusqlite::Row<'_>) -> rusqlite::Result<EmailAiAnnotation> {
    let priority_str: String = row.get(2)?;
    let tags_json: String = row.get(5)?;
    let suggested_tags = serde_json::from_str(&tags_json).unwrap_or_default();
    Ok(EmailAiAnnotation {
        email_id: row.get(0)?,
        account_id: row.get(1)?,
        priority: AnnotationPriority::from_db_str(&priority_str),
        summary_note: row.get(3)?,
        category_label: row.get(4)?,
        suggested_tags,
        model_id: row.get(6)?,
        created_at: row.get(7)?,
        updated_at: row.get(8)?,
    })
}
