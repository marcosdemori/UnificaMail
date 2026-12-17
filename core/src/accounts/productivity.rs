//! AccountService delegation for follow-ups, AI annotations, invoices,
//! optional mail tracking, and local calendar events.

use crate::{
    AppError, CalendarEventRecord, CreateInvoiceRequest, EmailAiAnnotation, FollowUpItem,
    FollowUpStatus, InvoiceRecord, InvoiceStatus, ListCalendarEventsQuery, ListFollowUpsQuery,
    ListInvoicesQuery, RegisterTrackedMessageRequest, SaveEmailAnnotationRequest,
    TrackedMessageSummary, TrackingEventKind, TrackingEventRecord, UpsertCalendarEventRequest,
    UpsertFollowUpRequest, accounts::AccountService,
};

impl AccountService {
    pub(crate) fn upsert_follow_up(
        &self,
        request: &UpsertFollowUpRequest,
    ) -> Result<FollowUpItem, AppError> {
        self.storage.upsert_follow_up(request)
    }

    pub(crate) fn list_follow_ups(
        &self,
        query: &ListFollowUpsQuery,
    ) -> Result<Vec<FollowUpItem>, AppError> {
        self.storage.list_follow_ups(query)
    }

    pub(crate) fn set_follow_up_status(
        &self,
        id: &str,
        status: FollowUpStatus,
    ) -> Result<FollowUpItem, AppError> {
        self.storage.set_follow_up_status(id, status)
    }

    pub(crate) fn delete_follow_up(&self, id: &str) -> Result<(), AppError> {
        self.storage.delete_follow_up(id)
    }

    pub(crate) fn save_email_annotation(
        &self,
        request: &SaveEmailAnnotationRequest,
    ) -> Result<EmailAiAnnotation, AppError> {
        self.storage.save_email_annotation(request)
    }

    pub(crate) fn get_email_annotation(
        &self,
        email_id: &str,
    ) -> Result<Option<EmailAiAnnotation>, AppError> {
        self.storage.get_email_annotation(email_id)
    }

    pub(crate) fn delete_email_annotation(&self, email_id: &str) -> Result<(), AppError> {
        self.storage.delete_email_annotation(email_id)
    }

    pub(crate) fn create_invoice(
        &self,
        request: &CreateInvoiceRequest,
    ) -> Result<InvoiceRecord, AppError> {
        self.storage.create_invoice(request)
    }

    pub(crate) fn list_invoices(
        &self,
        query: &ListInvoicesQuery,
    ) -> Result<Vec<InvoiceRecord>, AppError> {
        self.storage.list_invoices(query)
    }

    pub(crate) fn set_invoice_status(
        &self,
        id: &str,
        status: InvoiceStatus,
    ) -> Result<InvoiceRecord, AppError> {
        self.storage.set_invoice_status(id, status)
    }

    pub(crate) fn delete_invoice(&self, id: &str) -> Result<(), AppError> {
        self.storage.delete_invoice(id)
    }

    pub(crate) fn register_tracked_message(
        &self,
        request: &RegisterTrackedMessageRequest,
    ) -> Result<TrackedMessageSummary, AppError> {
        self.storage.register_tracked_message(request)
    }

    pub(crate) fn list_tracked_messages(
        &self,
        account_id: Option<&str>,
    ) -> Result<Vec<TrackedMessageSummary>, AppError> {
        self.storage.list_tracked_messages(account_id)
    }

    pub(crate) fn record_tracking_event_by_token(
        &self,
        open_token: &str,
        kind: TrackingEventKind,
        target_url: Option<&str>,
        user_agent: Option<&str>,
    ) -> Result<bool, AppError> {
        self.storage
            .record_tracking_event_by_token(open_token, kind, target_url, user_agent)
    }

    pub(crate) fn list_tracking_events(
        &self,
        tracked_message_id: &str,
    ) -> Result<Vec<TrackingEventRecord>, AppError> {
        self.storage.list_tracking_events(tracked_message_id)
    }

    pub(crate) fn upsert_calendar_event(
        &self,
        request: &UpsertCalendarEventRequest,
    ) -> Result<CalendarEventRecord, AppError> {
        self.storage.upsert_calendar_event(request)
    }

    pub(crate) fn list_calendar_events(
        &self,
        query: &ListCalendarEventsQuery,
    ) -> Result<Vec<CalendarEventRecord>, AppError> {
        self.storage.list_calendar_events(query)
    }

    pub(crate) fn delete_calendar_event(&self, id: &str) -> Result<(), AppError> {
        self.storage.delete_calendar_event(id)
    }
}
