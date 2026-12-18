//! Shared RPC commands for follow-ups, per-email AI annotations, invoices,
//! optional mail tracking, and local calendar events.

use serde::Deserialize;
use serde_json::Value;
use unificamail_core::{
    AppError, CreateInvoiceRequest, FollowUpStatus, InvoiceStatus, ListCalendarEventsQuery,
    ListFollowUpsQuery, ListInvoicesQuery, RegisterTrackedMessageRequest,
    SaveEmailAnnotationRequest, UpsertCalendarEventRequest, UpsertFollowUpRequest,
};

use crate::{EmailIdArgs, HostRpcContext, parse_args, to_json};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct IdArgs {
    pub id: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct UpsertFollowUpArgs {
    pub request: UpsertFollowUpRequest,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ListFollowUpsArgs {
    #[serde(default)]
    pub query: ListFollowUpsQuery,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SetFollowUpStatusArgs {
    pub id: String,
    pub status: FollowUpStatus,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SaveAnnotationArgs {
    pub request: SaveEmailAnnotationRequest,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreateInvoiceArgs {
    pub request: CreateInvoiceRequest,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ListInvoicesArgs {
    #[serde(default)]
    pub query: ListInvoicesQuery,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SetInvoiceStatusArgs {
    pub id: String,
    pub status: InvoiceStatus,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RegisterTrackedMessageArgs {
    pub request: RegisterTrackedMessageRequest,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ListTrackedMessagesArgs {
    pub account_id: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ListTrackingEventsArgs {
    pub tracked_message_id: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct UpsertCalendarEventArgs {
    pub request: UpsertCalendarEventRequest,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ListCalendarEventsArgs {
    #[serde(default)]
    pub query: ListCalendarEventsQuery,
}

pub async fn dispatch<C: HostRpcContext>(
    ctx: &C,
    command: &str,
    payload: Value,
) -> Option<Result<Value, AppError>> {
    match command {
        "follow_ups_upsert" => Some(
            async {
                let args: UpsertFollowUpArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| core.upsert_follow_up(&args.request))
                        .await?,
                )
            }
            .await,
        ),
        "follow_ups_list" => Some(
            async {
                let args: ListFollowUpsArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| core.list_follow_ups(&args.query))
                        .await?,
                )
            }
            .await,
        ),
        "follow_ups_set_status" => Some(
            async {
                let args: SetFollowUpStatusArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| core.set_follow_up_status(&args.id, args.status))
                        .await?,
                )
            }
            .await,
        ),
        "follow_ups_delete" => Some(
            async {
                let args: IdArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| core.delete_follow_up(&args.id))
                        .await?,
                )
            }
            .await,
        ),
        "annotations_save" => Some(
            async {
                let args: SaveAnnotationArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| core.save_email_annotation(&args.request))
                        .await?,
                )
            }
            .await,
        ),
        "annotations_get" => Some(
            async {
                let args: EmailIdArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| core.get_email_annotation(&args.email_id))
                        .await?,
                )
            }
            .await,
        ),
        "annotations_delete" => Some(
            async {
                let args: EmailIdArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| core.delete_email_annotation(&args.email_id))
                        .await?,
                )
            }
            .await,
        ),
        "invoices_create" => Some(
            async {
                let args: CreateInvoiceArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| core.create_invoice(&args.request))
                        .await?,
                )
            }
            .await,
        ),
        "invoices_extract_from_email" => Some(
            async {
                let args: EmailIdArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| core.extract_email_invoice(&args.email_id))
                        .await?,
                )
            }
            .await,
        ),
        "invoices_list" => Some(
            async {
                let args: ListInvoicesArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| core.list_invoices(&args.query))
                        .await?,
                )
            }
            .await,
        ),
        "invoices_set_status" => Some(
            async {
                let args: SetInvoiceStatusArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| core.set_invoice_status(&args.id, args.status))
                        .await?,
                )
            }
            .await,
        ),
        "invoices_delete" => Some(
            async {
                let args: IdArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| core.delete_invoice(&args.id))
                        .await?,
                )
            }
            .await,
        ),
        "tracking_register_message" => Some(
            async {
                let args: RegisterTrackedMessageArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| core.register_tracked_message(&args.request))
                        .await?,
                )
            }
            .await,
        ),
        "tracking_list_messages" => Some(
            async {
                let args: ListTrackedMessagesArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| {
                        core.list_tracked_messages(args.account_id.as_deref())
                    })
                    .await?,
                )
            }
            .await,
        ),
        "tracking_list_events" => Some(
            async {
                let args: ListTrackingEventsArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| core.list_tracking_events(&args.tracked_message_id))
                        .await?,
                )
            }
            .await,
        ),
        "calendar_events_upsert" => Some(
            async {
                let args: UpsertCalendarEventArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| core.upsert_calendar_event(&args.request))
                        .await?,
                )
            }
            .await,
        ),
        "calendar_events_list" => Some(
            async {
                let args: ListCalendarEventsArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| core.list_calendar_events(&args.query))
                        .await?,
                )
            }
            .await,
        ),
        "calendar_events_delete" => Some(
            async {
                let args: IdArgs = parse_args(payload)?;
                to_json(
                    ctx.run_core(move |core| core.delete_calendar_event(&args.id))
                        .await?,
                )
            }
            .await,
        ),
        _ => None,
    }
}
