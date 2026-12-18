//! Local-first Invoice / Nota Fiscal ledger DTOs and deterministic extractor.
//!
//! Recognizes Brazilian NF-e / NFS-e / boletos / faturas and international
//! invoices from message subjects and plain-text bodies without requiring cloud
//! services or external APIs.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum InvoiceStatus {
    #[default]
    Pending,
    Paid,
    Archived,
}

impl InvoiceStatus {
    pub const fn as_db_str(self) -> &'static str {
        match self {
            Self::Pending => "pending",
            Self::Paid => "paid",
            Self::Archived => "archived",
        }
    }

    pub fn from_db_str(value: &str) -> Self {
        match value {
            "paid" => Self::Paid,
            "archived" => Self::Archived,
            _ => Self::Pending,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct InvoiceRecord {
    pub id: String,
    pub email_id: Option<String>,
    pub account_id: String,
    pub issuer_name: String,
    pub issuer_document: Option<String>,
    pub invoice_number: Option<String>,
    pub access_key: Option<String>,
    #[ts(type = "number")]
    pub amount_cents: i64,
    pub currency: String,
    pub issued_at: Option<String>,
    pub due_at: Option<String>,
    pub status: InvoiceStatus,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct CreateInvoiceRequest {
    pub email_id: Option<String>,
    pub account_id: String,
    pub issuer_name: String,
    pub issuer_document: Option<String>,
    pub invoice_number: Option<String>,
    pub access_key: Option<String>,
    #[ts(type = "number")]
    pub amount_cents: i64,
    pub currency: Option<String>,
    pub issued_at: Option<String>,
    pub due_at: Option<String>,
    pub status: Option<InvoiceStatus>,
    pub notes: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ListInvoicesQuery {
    pub account_id: Option<String>,
    pub status: Option<InvoiceStatus>,
    pub search: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ExtractedInvoiceCandidate {
    pub issuer_name: String,
    pub issuer_document: Option<String>,
    pub invoice_number: Option<String>,
    pub access_key: Option<String>,
    #[ts(type = "number")]
    pub amount_cents: i64,
    pub currency: String,
    pub due_at: Option<String>,
}

const INVOICE_KEYWORDS: &[&str] = &[
    "nota fiscal",
    "nf-e",
    "nfe",
    "nfs-e",
    "nfse",
    "danfe",
    "fatura",
    "boleto",
    "recibo",
    "invoice",
    "receipt",
    "billing statement",
];

/// Deterministically extract a candidate invoice / Nota Fiscal from subject +
/// body text. Returns `None` when the text does not look like an invoice.
pub fn extract_invoice_candidate(
    from_name: Option<&str>,
    from_address: &str,
    subject: &str,
    body_text: &str,
) -> Option<ExtractedInvoiceCandidate> {
    let combined_lower = format!("{} {}", subject, body_text).to_ascii_lowercase();
    if !INVOICE_KEYWORDS
        .iter()
        .any(|kw| combined_lower.contains(kw))
    {
        return None;
    }

    let full_text = format!("{subject}\n{body_text}");
    let issuer_name = from_name
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(from_address)
        .to_owned();

    let issuer_document = find_cnpj(&full_text);
    let access_key = find_nfe_access_key(&full_text);
    let invoice_number = find_invoice_number(&full_text);
    let (amount_cents, currency) = find_amount(&full_text).unwrap_or((0, "BRL".to_owned()));
    let due_at = find_due_date(&full_text);

    Some(ExtractedInvoiceCandidate {
        issuer_name,
        issuer_document,
        invoice_number,
        access_key,
        amount_cents,
        currency,
        due_at,
    })
}

fn find_cnpj(text: &str) -> Option<String> {
    // Matches XX.XXX.XXX/XXXX-XX
    let bytes = text.as_bytes();
    if bytes.len() < 18 {
        return None;
    }
    for i in 0..=bytes.len() - 18 {
        let s = &bytes[i..i + 18];
        if s[0].is_ascii_digit()
            && s[1].is_ascii_digit()
            && s[2] == b'.'
            && s[3].is_ascii_digit()
            && s[4].is_ascii_digit()
            && s[5].is_ascii_digit()
            && s[6] == b'.'
            && s[7].is_ascii_digit()
            && s[8].is_ascii_digit()
            && s[9].is_ascii_digit()
            && s[10] == b'/'
            && s[11].is_ascii_digit()
            && s[12].is_ascii_digit()
            && s[13].is_ascii_digit()
            && s[14].is_ascii_digit()
            && s[15] == b'-'
            && s[16].is_ascii_digit()
            && s[17].is_ascii_digit()
        {
            return std::str::from_utf8(s).ok().map(str::to_owned);
        }
    }
    None
}

fn find_nfe_access_key(text: &str) -> Option<String> {
    // 44 consecutive digits (NF-e chave de acesso)
    let mut run = String::new();
    for ch in text.chars() {
        if ch.is_ascii_digit() {
            run.push(ch);
            if run.len() == 44 {
                return Some(run);
            }
        } else {
            run.clear();
        }
    }
    None
}

fn find_invoice_number(text: &str) -> Option<String> {
    let lower = text.to_ascii_lowercase();
    for marker in [
        "nº ",
        "no. ",
        "nf-e ",
        "nfe ",
        "nfs-e ",
        "invoice #",
        "fatura #",
        "número: ",
    ] {
        if let Some(pos) = lower.find(marker) {
            let rest = &text[pos + marker.len()..];
            let token: String = rest
                .trim_start()
                .chars()
                .take_while(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '/')
                .collect();
            if token.len() >= 2 && token.len() <= 32 && token.chars().any(|c| c.is_ascii_digit()) {
                return Some(token);
            }
        }
    }
    None
}

fn find_amount(text: &str) -> Option<(i64, String)> {
    for (marker, currency, br_format) in [
        ("R$", "BRL", true),
        ("BRL ", "BRL", true),
        ("US$", "USD", false),
        ("USD ", "USD", false),
        ("$", "USD", false),
        ("€", "EUR", true),
    ] {
        if let Some(pos) = text.find(marker) {
            let rest = text[pos + marker.len()..].trim_start();
            let raw: String = rest
                .chars()
                .take_while(|c| c.is_ascii_digit() || *c == '.' || *c == ',')
                .collect();
            if let Some(cents) = parse_money_to_cents(&raw, br_format) {
                return Some((cents, currency.to_owned()));
            }
        }
    }
    None
}

fn parse_money_to_cents(raw: &str, prefer_comma_decimal: bool) -> Option<i64> {
    let trimmed = raw.trim_matches(|c| c == '.' || c == ',');
    if trimmed.is_empty() {
        return None;
    }
    let normalized = if prefer_comma_decimal && trimmed.contains(',') {
        trimmed.replace('.', "").replace(',', ".")
    } else {
        trimmed.replace(',', "")
    };
    let value: f64 = normalized.parse().ok()?;
    if !value.is_finite() || value < 0.0 {
        return None;
    }
    Some((value * 100.0).round() as i64)
}

fn find_due_date(text: &str) -> Option<String> {
    let lower = text.to_ascii_lowercase();
    for marker in ["vencimento:", "vencimento ", "due date:", "due:"] {
        if let Some(pos) = lower.find(marker) {
            let rest = text[pos + marker.len()..].trim_start();
            let token: String = rest
                .chars()
                .take_while(|c| c.is_ascii_digit() || *c == '/' || *c == '-')
                .collect();
            if token.len() == 10 {
                // Convert DD/MM/YYYY to YYYY-MM-DD when possible
                let bytes = token.as_bytes();
                if bytes[2] == b'/' && bytes[5] == b'/' {
                    return Some(format!(
                        "{}-{}-{}",
                        &token[6..10],
                        &token[3..5],
                        &token[0..2]
                    ));
                }
                if bytes[4] == b'-' && bytes[7] == b'-' {
                    return Some(token);
                }
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_brazilian_nfe_metadata() {
        let candidate = extract_invoice_candidate(
            Some("Empresa Alpha LTDA"),
            "nfe@alpha.com.br",
            "Nota Fiscal NF-e 0004821 emitida",
            "CNPJ: 12.345.678/0001-99\nValor: R$ 1.250,50\nVencimento: 25/12/2026\nChave: 35261212345678000199550010000048211000048210",
        )
        .expect("should extract invoice");
        assert_eq!(candidate.issuer_name, "Empresa Alpha LTDA");
        assert_eq!(
            candidate.issuer_document.as_deref(),
            Some("12.345.678/0001-99")
        );
        assert_eq!(candidate.invoice_number.as_deref(), Some("0004821"));
        assert_eq!(candidate.amount_cents, 125_050);
        assert_eq!(candidate.currency, "BRL");
        assert_eq!(candidate.due_at.as_deref(), Some("2026-12-25"));
        assert_eq!(
            candidate.access_key.as_deref(),
            Some("35261212345678000199550010000048211000048210")
        );
    }

    #[test]
    fn ignores_non_invoice_email() {
        assert!(
            extract_invoice_candidate(
                Some("João"),
                "joao@example.com",
                "Almoço amanhã?",
                "Vamos almoçar às 12h?"
            )
            .is_none()
        );
    }
}
