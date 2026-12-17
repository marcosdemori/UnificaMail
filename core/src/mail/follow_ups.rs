//! Follow-up queue ("A seguir") and sent-message reply reminders (`send-reminders`).

use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum FollowUpKind {
    FollowUp,
    ReplyReminder,
}

impl FollowUpKind {
    pub const fn as_db_str(self) -> &'static str {
        match self {
            Self::FollowUp => "follow_up",
            Self::ReplyReminder => "reply_reminder",
        }
    }

    pub fn from_db_str(value: &str) -> Option<Self> {
        match value {
            "follow_up" => Some(Self::FollowUp),
            "reply_reminder" => Some(Self::ReplyReminder),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum FollowUpStatus {
    Pending,
    Due,
    Completed,
    Replied,
    Cancelled,
}

impl FollowUpStatus {
    pub const fn as_db_str(self) -> &'static str {
        match self {
            Self::Pending => "pending",
            Self::Due => "due",
            Self::Completed => "completed",
            Self::Replied => "replied",
            Self::Cancelled => "cancelled",
        }
    }

    pub fn from_db_str(value: &str) -> Option<Self> {
        match value {
            "pending" => Some(Self::Pending),
            "due" => Some(Self::Due),
            "completed" => Some(Self::Completed),
            "replied" => Some(Self::Replied),
            "cancelled" => Some(Self::Cancelled),
            _ => None,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct FollowUpItem {
    pub id: String,
    pub email_id: String,
    pub account_id: String,
    pub kind: FollowUpKind,
    pub status: FollowUpStatus,
    pub remind_at: Option<String>,
    pub note: Option<String>,
    pub subject: String,
    pub from_name: Option<String>,
    pub from_address: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct UpsertFollowUpRequest {
    pub email_id: String,
    pub kind: FollowUpKind,
    pub remind_at: Option<String>,
    pub note: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ListFollowUpsQuery {
    pub account_id: Option<String>,
    pub kind: Option<FollowUpKind>,
    #[serde(default)]
    #[ts(as = "Option<bool>", optional)]
    pub include_completed: bool,
}
