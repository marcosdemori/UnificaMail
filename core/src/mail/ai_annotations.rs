//! Per-email AI annotation DTOs (auto-triage note, priority, suggested tags).

use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum AnnotationPriority {
    Low,
    #[default]
    Normal,
    High,
    Urgent,
}

impl AnnotationPriority {
    pub const fn as_db_str(self) -> &'static str {
        match self {
            Self::Low => "low",
            Self::Normal => "normal",
            Self::High => "high",
            Self::Urgent => "urgent",
        }
    }

    pub fn from_db_str(value: &str) -> Self {
        match value {
            "low" => Self::Low,
            "high" => Self::High,
            "urgent" => Self::Urgent,
            _ => Self::Normal,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct EmailAiAnnotation {
    pub email_id: String,
    pub account_id: String,
    pub priority: AnnotationPriority,
    pub summary_note: String,
    pub category_label: Option<String>,
    pub suggested_tags: Vec<String>,
    pub model_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct SaveEmailAnnotationRequest {
    pub email_id: String,
    pub priority: AnnotationPriority,
    pub summary_note: String,
    pub category_label: Option<String>,
    pub suggested_tags: Vec<String>,
    pub model_id: Option<String>,
}
