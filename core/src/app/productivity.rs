//! Public `UnificaMailCore` methods for follow-ups, AI annotations, invoices,
//! optional mail tracking, and local calendar events.

use super::UnificaMailCore;
use crate::{
    AppError, CalendarEventRecord, CreateInvoiceRequest, EmailAiAnnotation,
    ExtractedInvoiceCandidate, FollowUpItem, FollowUpStatus, InvoiceRecord, InvoiceStatus,
    ListCalendarEventsQuery, ListFollowUpsQuery, ListInvoicesQuery, RegisterTrackedMessageRequest,
    SaveEmailAnnotationRequest, TrackedMessageSummary, TrackingEventKind, TrackingEventRecord,
    UpsertCalendarEventRequest, UpsertFollowUpRequest,
};

impl UnificaMailCore {
    pub fn upsert_follow_up(
        &self,
        request: &UpsertFollowUpRequest,
    ) -> Result<FollowUpItem, AppError> {
        self.read_accounts()?.upsert_follow_up(request)
    }

    pub fn list_follow_ups(
        &self,
        query: &ListFollowUpsQuery,
    ) -> Result<Vec<FollowUpItem>, AppError> {
        self.read_accounts()?.list_follow_ups(query)
    }

    pub fn set_follow_up_status(
        &self,
        id: &str,
        status: FollowUpStatus,
    ) -> Result<FollowUpItem, AppError> {
        self.read_accounts()?.set_follow_up_status(id, status)
    }

    pub fn delete_follow_up(&self, id: &str) -> Result<(), AppError> {
        self.read_accounts()?.delete_follow_up(id)
    }

    pub fn save_email_annotation(
        &self,
        request: &SaveEmailAnnotationRequest,
    ) -> Result<EmailAiAnnotation, AppError> {
        self.read_accounts()?.save_email_annotation(request)
    }

    pub fn get_email_annotation(
        &self,
        email_id: &str,
    ) -> Result<Option<EmailAiAnnotation>, AppError> {
        self.read_accounts()?.get_email_annotation(email_id)
    }

    pub fn delete_email_annotation(&self, email_id: &str) -> Result<(), AppError> {
        self.read_accounts()?.delete_email_annotation(email_id)
    }

    pub fn create_invoice(
        &self,
        request: &CreateInvoiceRequest,
    ) -> Result<InvoiceRecord, AppError> {
        self.read_accounts()?.create_invoice(request)
    }

    pub fn extract_email_invoice(
        &self,
        email_id: &str,
    ) -> Result<Option<ExtractedInvoiceCandidate>, AppError> {
        let detail = self.get_email(email_id)?;
        let body_text = detail
            .body
            .as_ref()
            .and_then(|b| b.text.as_deref())
            .unwrap_or("");
        Ok(crate::mail::invoices::extract_invoice_candidate(
            detail.summary.from.name.as_deref(),
            &detail.summary.from.address,
            &detail.summary.subject,
            body_text,
        ))
    }

    pub fn list_invoices(&self, query: &ListInvoicesQuery) -> Result<Vec<InvoiceRecord>, AppError> {
        self.read_accounts()?.list_invoices(query)
    }

    pub fn set_invoice_status(
        &self,
        id: &str,
        status: InvoiceStatus,
    ) -> Result<InvoiceRecord, AppError> {
        self.read_accounts()?.set_invoice_status(id, status)
    }

    pub fn delete_invoice(&self, id: &str) -> Result<(), AppError> {
        self.read_accounts()?.delete_invoice(id)
    }

    pub fn register_tracked_message(
        &self,
        request: &RegisterTrackedMessageRequest,
    ) -> Result<TrackedMessageSummary, AppError> {
        self.read_accounts()?.register_tracked_message(request)
    }

    pub fn list_tracked_messages(
        &self,
        account_id: Option<&str>,
    ) -> Result<Vec<TrackedMessageSummary>, AppError> {
        self.read_accounts()?.list_tracked_messages(account_id)
    }

    pub fn record_tracking_event_by_token(
        &self,
        open_token: &str,
        kind: TrackingEventKind,
        target_url: Option<&str>,
        user_agent: Option<&str>,
    ) -> Result<bool, AppError> {
        self.read_accounts()?
            .record_tracking_event_by_token(open_token, kind, target_url, user_agent)
    }

    pub fn list_tracking_events(
        &self,
        tracked_message_id: &str,
    ) -> Result<Vec<TrackingEventRecord>, AppError> {
        self.read_accounts()?
            .list_tracking_events(tracked_message_id)
    }

    pub fn upsert_calendar_event(
        &self,
        request: &UpsertCalendarEventRequest,
    ) -> Result<CalendarEventRecord, AppError> {
        self.read_accounts()?.upsert_calendar_event(request)
    }

    pub fn list_calendar_events(
        &self,
        query: &ListCalendarEventsQuery,
    ) -> Result<Vec<CalendarEventRecord>, AppError> {
        self.read_accounts()?.list_calendar_events(query)
    }

    pub fn delete_calendar_event(&self, id: &str) -> Result<(), AppError> {
        self.read_accounts()?.delete_calendar_event(id)
    }
}
