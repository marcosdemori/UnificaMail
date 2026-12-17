//! SQLite storage for the local Invoice / Nota Fiscal ledger.

use chrono::Utc;
use rusqlite::{OptionalExtension, params};
use uuid::Uuid;

use crate::{
    AppError, ErrorCode,
    mail::invoices::{CreateInvoiceRequest, InvoiceRecord, InvoiceStatus, ListInvoicesQuery},
    storage::Storage,
};

impl Storage {
    pub(crate) fn create_invoice(
        &self,
        request: &CreateInvoiceRequest,
    ) -> Result<InvoiceRecord, AppError> {
        let issuer = request.issuer_name.trim();
        if issuer.is_empty() {
            return Err(AppError::validation("invoice.issuerName"));
        }
        let id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();
        let currency = request
            .currency
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("BRL")
            .to_ascii_uppercase();
        let status = request.status.unwrap_or(InvoiceStatus::Pending);

        self.db.execute(
            "INSERT INTO invoices (
                id, email_id, account_id, issuer_name, issuer_document, invoice_number,
                access_key, amount_cents, currency, issued_at, due_at, status, notes,
                created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?14)",
            params![
                &id,
                &request.email_id,
                &request.account_id,
                issuer,
                &request.issuer_document,
                &request.invoice_number,
                &request.access_key,
                request.amount_cents,
                &currency,
                &request.issued_at,
                &request.due_at,
                status.as_db_str(),
                &request.notes,
                &now,
            ],
        )?;

        self.get_invoice(&id)?
            .ok_or_else(|| AppError::new(ErrorCode::Internal))
    }

    pub(crate) fn get_invoice(&self, id: &str) -> Result<Option<InvoiceRecord>, AppError> {
        self.db
            .query_row(
                "SELECT id, email_id, account_id, issuer_name, issuer_document, invoice_number,
                        access_key, amount_cents, currency, issued_at, due_at, status, notes,
                        created_at, updated_at
                 FROM invoices WHERE id = ?1",
                params![id],
                row_to_invoice,
            )
            .optional()
            .map_err(Into::into)
    }

    pub(crate) fn list_invoices(
        &self,
        query: &ListInvoicesQuery,
    ) -> Result<Vec<InvoiceRecord>, AppError> {
        let mut sql = String::from(
            "SELECT id, email_id, account_id, issuer_name, issuer_document, invoice_number,
                    access_key, amount_cents, currency, issued_at, due_at, status, notes,
                    created_at, updated_at
             FROM invoices WHERE 1 = 1",
        );
        let mut values: Vec<rusqlite::types::Value> = Vec::new();
        if let Some(ref account_id) = query.account_id {
            sql.push_str(" AND account_id = ?");
            values.push(account_id.clone().into());
        }
        if let Some(status) = query.status {
            sql.push_str(" AND status = ?");
            values.push(status.as_db_str().to_owned().into());
        }
        if let Some(ref search) = query.search {
            let pattern = format!("%{}%", search.trim());
            if pattern.len() > 2 {
                sql.push_str(
                    " AND (issuer_name LIKE ? OR COALESCE(issuer_document, '') LIKE ? OR COALESCE(invoice_number, '') LIKE ?)",
                );
                values.push(pattern.clone().into());
                values.push(pattern.clone().into());
                values.push(pattern.into());
            }
        }
        sql.push_str(" ORDER BY COALESCE(due_at, issued_at, created_at) DESC");

        let mut stmt = self.db.prepare(&sql)?;
        let rows = stmt.query_map(rusqlite::params_from_iter(values), row_to_invoice)?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub(crate) fn set_invoice_status(
        &self,
        id: &str,
        status: InvoiceStatus,
    ) -> Result<InvoiceRecord, AppError> {
        let now = Utc::now().to_rfc3339();
        let changed = self.db.execute(
            "UPDATE invoices SET status = ?1, updated_at = ?2 WHERE id = ?3",
            params![status.as_db_str(), &now, id],
        )?;
        if changed == 0 {
            return Err(AppError::new(ErrorCode::NotFound));
        }
        self.get_invoice(id)?
            .ok_or_else(|| AppError::new(ErrorCode::NotFound))
    }

    pub(crate) fn delete_invoice(&self, id: &str) -> Result<(), AppError> {
        let changed = self
            .db
            .execute("DELETE FROM invoices WHERE id = ?1", params![id])?;
        if changed == 0 {
            return Err(AppError::new(ErrorCode::NotFound));
        }
        Ok(())
    }
}

fn row_to_invoice(row: &rusqlite::Row<'_>) -> rusqlite::Result<InvoiceRecord> {
    let status_str: String = row.get(11)?;
    Ok(InvoiceRecord {
        id: row.get(0)?,
        email_id: row.get(1)?,
        account_id: row.get(2)?,
        issuer_name: row.get(3)?,
        issuer_document: row.get(4)?,
        invoice_number: row.get(5)?,
        access_key: row.get(6)?,
        amount_cents: row.get(7)?,
        currency: row.get(8)?,
        issued_at: row.get(9)?,
        due_at: row.get(10)?,
        status: InvoiceStatus::from_db_str(&status_str),
        notes: row.get(12)?,
        created_at: row.get(13)?,
        updated_at: row.get(14)?,
    })
}
