//! Local calendar events DTOs for the dedicated Calendar tab (`main-calendar`).

use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum CalendarRsvpStatus {
    #[default]
    None,
    Accepted,
    Tentative,
    Declined,
}

impl CalendarRsvpStatus {
    pub const fn as_db_str(self) -> &'static str {
        match self {
            Self::None => "none",
            Self::Accepted => "accepted",
            Self::Tentative => "tentative",
            Self::Declined => "declined",
        }
    }

    pub fn from_db_str(value: &str) -> Self {
        match value {
            "accepted" => Self::Accepted,
            "tentative" => Self::Tentative,
            "declined" => Self::Declined,
            _ => Self::None,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct CalendarEventRecord {
    pub id: String,
    pub account_id: String,
    pub email_id: Option<String>,
    pub uid: Option<String>,
    pub title: String,
    pub description: Option<String>,
    pub location: Option<String>,
    pub starts_at: String,
    pub ends_at: Option<String>,
    pub all_day: bool,
    pub rsvp_status: CalendarRsvpStatus,
    pub organizer: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct UpsertCalendarEventRequest {
    pub id: Option<String>,
    pub account_id: String,
    pub email_id: Option<String>,
    pub uid: Option<String>,
    pub title: String,
    pub description: Option<String>,
    pub location: Option<String>,
    pub starts_at: String,
    pub ends_at: Option<String>,
    #[serde(default)]
    pub all_day: bool,
    #[serde(default)]
    pub rsvp_status: CalendarRsvpStatus,
    pub organizer: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ListCalendarEventsQuery {
    pub account_id: Option<String>,
    pub from: Option<String>,
    pub to: Option<String>,
}
