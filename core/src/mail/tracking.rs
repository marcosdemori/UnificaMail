//! Optional opt-in open and link tracking for sent messages.
//!
//! UnificaMail is local-first: tracking is disabled by default and only injects
//! pixels or redirects when the user explicitly configures a self-hosted
//! tracking base URL (such as `unificamail-server`) and opts in per message.

use serde::{Deserialize, Serialize};
use ts_rs::TS;
use url::Url;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum TrackingEventKind {
    Open,
    Click,
}

impl TrackingEventKind {
    pub const fn as_db_str(self) -> &'static str {
        match self {
            Self::Open => "open",
            Self::Click => "click",
        }
    }

    pub fn from_db_str(value: &str) -> Self {
        match value {
            "click" => Self::Click,
            _ => Self::Open,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct TrackedMessageSummary {
    pub id: String,
    pub email_id: Option<String>,
    pub account_id: String,
    pub subject: String,
    pub recipient_summary: String,
    pub open_token: String,
    pub track_opens: bool,
    pub track_links: bool,
    #[ts(type = "number")]
    pub open_count: i64,
    #[ts(type = "number")]
    pub click_count: i64,
    pub last_event_at: Option<String>,
    pub created_at: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct TrackingEventRecord {
    pub id: String,
    pub tracked_message_id: String,
    pub event_kind: TrackingEventKind,
    pub target_url: Option<String>,
    pub user_agent: Option<String>,
    pub occurred_at: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct RegisterTrackedMessageRequest {
    pub email_id: Option<String>,
    pub account_id: String,
    pub subject: String,
    pub recipient_summary: String,
    pub track_opens: bool,
    pub track_links: bool,
}

/// Build an open-tracking pixel `<img>` tag targeting the user's configured
/// tracking base URL. Returns `None` if the base URL is invalid.
pub fn build_open_tracking_pixel(base_url: &str, open_token: &str) -> Option<String> {
    let parsed = Url::parse(base_url.trim()).ok()?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return None;
    }
    let clean_base = base_url.trim().trim_end_matches('/');
    Some(format!(
        r#"<img src="{clean_base}/api/tracking/open/{open_token}.gif" width="1" height="1" alt="" style="display:none;width:1px;height:1px;border:0;" />"#
    ))
}

/// Build a link-tracking redirect URL targeting the user's configured tracking
/// base URL.
pub fn build_link_tracking_url(
    base_url: &str,
    open_token: &str,
    target_url: &str,
) -> Option<String> {
    let parsed_base = Url::parse(base_url.trim()).ok()?;
    let parsed_target = Url::parse(target_url.trim()).ok()?;
    if !matches!(parsed_base.scheme(), "http" | "https")
        || !matches!(parsed_target.scheme(), "http" | "https")
    {
        return None;
    }
    let clean_base = base_url.trim().trim_end_matches('/');
    let encoded = percent_encoding::utf8_percent_encode(
        target_url.trim(),
        percent_encoding::NON_ALPHANUMERIC,
    );
    Some(format!(
        "{clean_base}/api/tracking/click/{open_token}?url={encoded}"
    ))
}
