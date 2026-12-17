//! Local-first heuristic phishing detection.
//!
//! Runs purely on parsed headers, sanitized HTML, and extracted links without
//! making any network requests or blocking message rendering.

use std::collections::HashSet;

use scraper::{Html, Selector};
use serde::{Deserialize, Serialize};
use ts_rs::TS;
use url::{Host, Url};

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum PhishingSeverity {
    Low,
    Medium,
    High,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum PhishingReason {
    #[serde(rename_all = "camelCase")]
    LinkTextDomainMismatch {
        displayed_domain: String,
        target_domain: String,
    },
    #[serde(rename_all = "camelCase")]
    PunycodeDomain { domain: String },
    #[serde(rename_all = "camelCase")]
    IpAddressLink { host: String },
    #[serde(rename_all = "camelCase")]
    DisplayNameEmailSpoofing {
        claimed_domain: String,
        sender_domain: String,
    },
    #[serde(rename_all = "camelCase")]
    SuspiciousReplyTo {
        from_domain: String,
        reply_to_domain: String,
    },
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct PhishingReport {
    pub severity: PhishingSeverity,
    pub reasons: Vec<PhishingReason>,
}

/// Combined local security inspection for an email message.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct EmailSecurityInspection {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub phishing: Option<PhishingReport>,
    #[ts(type = "number")]
    pub tracking_pixels_removed: u32,
    pub tracker_domains: Vec<String>,
}

const MAX_REASONS: usize = 8;

/// Analyze a message's headers, sanitized HTML, and extracted link URLs for
/// common phishing indicators. Returns `None` when no indicators are found.
pub fn analyze_email(
    from_name: Option<&str>,
    from_address: &str,
    reply_to: Option<&str>,
    sanitized_html: Option<&str>,
    links: &[String],
) -> Option<PhishingReport> {
    let mut reasons = Vec::new();
    let mut seen_punycode = HashSet::new();
    let mut seen_ip = HashSet::new();
    let mut seen_mismatch = HashSet::new();

    let from_domain = email_domain(from_address);

    if let Some(domain) = from_domain.as_deref() {
        if is_punycode_domain(domain) && seen_punycode.insert(domain.to_owned()) {
            reasons.push(PhishingReason::PunycodeDomain {
                domain: domain.to_owned(),
            });
        }
        if let Some(name) = from_name {
            if let Some(claimed) = extract_embedded_email_domain(name) {
                if !domains_related(&claimed, domain) {
                    reasons.push(PhishingReason::DisplayNameEmailSpoofing {
                        claimed_domain: claimed,
                        sender_domain: domain.to_owned(),
                    });
                }
            }
        }
        if let Some(reply) = reply_to {
            if let Some(reply_domain) = email_domain(reply) {
                if !domains_related(&reply_domain, domain) {
                    reasons.push(PhishingReason::SuspiciousReplyTo {
                        from_domain: domain.to_owned(),
                        reply_to_domain: reply_domain,
                    });
                }
            }
        }
    }

    for link in links {
        if reasons.len() >= MAX_REASONS {
            break;
        }
        let Ok(parsed) = Url::parse(link) else {
            continue;
        };
        match parsed.host() {
            Some(Host::Ipv4(addr)) => {
                let host = addr.to_string();
                if seen_ip.insert(host.clone()) {
                    reasons.push(PhishingReason::IpAddressLink { host });
                }
            }
            Some(Host::Ipv6(addr)) => {
                let host = addr.to_string();
                if seen_ip.insert(host.clone()) {
                    reasons.push(PhishingReason::IpAddressLink { host });
                }
            }
            Some(Host::Domain(domain)) => {
                let lower = domain.to_ascii_lowercase();
                if is_punycode_domain(&lower) && seen_punycode.insert(lower.clone()) {
                    reasons.push(PhishingReason::PunycodeDomain { domain: lower });
                }
            }
            None => {}
        }
    }

    if let Some(html) = sanitized_html {
        if reasons.len() < MAX_REASONS {
            detect_html_link_mismatches(html, links, &mut seen_mismatch, &mut reasons);
        }
    }

    if reasons.is_empty() {
        return None;
    }

    let severity = compute_severity(&reasons);
    Some(PhishingReport { severity, reasons })
}

fn compute_severity(reasons: &[PhishingReason]) -> PhishingSeverity {
    let mut severity = PhishingSeverity::Low;
    for reason in reasons {
        let weight = match reason {
            PhishingReason::LinkTextDomainMismatch { .. }
            | PhishingReason::DisplayNameEmailSpoofing { .. } => PhishingSeverity::High,
            PhishingReason::IpAddressLink { .. } | PhishingReason::PunycodeDomain { .. } => {
                PhishingSeverity::Medium
            }
            PhishingReason::SuspiciousReplyTo { .. } => PhishingSeverity::Low,
        };
        if weight > severity {
            severity = weight;
        }
    }
    if reasons.len() >= 2 && severity == PhishingSeverity::Low {
        severity = PhishingSeverity::Medium;
    }
    severity
}

fn detect_html_link_mismatches(
    html: &str,
    links: &[String],
    seen: &mut HashSet<(String, String)>,
    reasons: &mut Vec<PhishingReason>,
) {
    let Ok(selector) = Selector::parse("a") else {
        return;
    };
    let document = Html::parse_fragment(html);
    for anchor in document.select(&selector) {
        if reasons.len() >= MAX_REASONS {
            break;
        }
        let target_url = anchor
            .value()
            .attr("data-unificamail-link")
            .and_then(|idx| idx.parse::<usize>().ok())
            .and_then(|idx| links.get(idx))
            .map(String::as_str)
            .or_else(|| anchor.value().attr("href"));
        let Some(target_url) = target_url else {
            continue;
        };
        let Ok(target_parsed) = Url::parse(target_url) else {
            continue;
        };
        let Some(target_domain) = target_parsed.host_str().map(str::to_ascii_lowercase) else {
            continue;
        };
        let visible_text: String = anchor.text().collect();
        let trimmed = visible_text.trim();
        let Some(displayed_domain) = extract_url_domain_from_text(trimmed) else {
            continue;
        };
        if !domains_related(&displayed_domain, &target_domain)
            && seen.insert((displayed_domain.clone(), target_domain.clone()))
        {
            reasons.push(PhishingReason::LinkTextDomainMismatch {
                displayed_domain,
                target_domain,
            });
        }
    }
}

fn extract_url_domain_from_text(text: &str) -> Option<String> {
    if text.len() > 256 || text.contains(char::is_whitespace) {
        return None;
    }
    let candidate = if text.starts_with("http://") || text.starts_with("https://") {
        text.to_owned()
    } else if text.starts_with("www.") && text.contains('.') {
        format!("https://{text}")
    } else {
        return None;
    };
    let parsed = Url::parse(&candidate).ok()?;
    let host = parsed.host_str()?;
    if !host.contains('.') {
        return None;
    }
    Some(host.to_ascii_lowercase())
}

fn extract_embedded_email_domain(display_name: &str) -> Option<String> {
    for token in display_name.split(|c: char| c.is_whitespace() || matches!(c, '<' | '>' | '"' | '\'' | '(' | ')' | ',')) {
        if let Some(domain) = email_domain(token) {
            return Some(domain);
        }
    }
    None
}

fn email_domain(address: &str) -> Option<String> {
    let trimmed = address.trim().trim_matches(|c| matches!(c, '<' | '>'));
    let (_, domain) = trimmed.rsplit_once('@')?;
    let domain = domain.trim().to_ascii_lowercase();
    if domain.is_empty() || !domain.contains('.') {
        return None;
    }
    Some(domain)
}

fn is_punycode_domain(domain: &str) -> bool {
    domain
        .split('.')
        .any(|label| label.to_ascii_lowercase().starts_with("xn--"))
}

fn registrable_tail(domain: &str) -> &str {
    let parts: Vec<&str> = domain.split('.').collect();
    if parts.len() >= 3 && parts[parts.len() - 1].len() == 2 && parts[parts.len() - 2].len() <= 3 {
        // Common ccTLD like .com.br, .co.uk
        let suffix_len = parts[parts.len() - 3].len()
            + 1
            + parts[parts.len() - 2].len()
            + 1
            + parts[parts.len() - 1].len();
        &domain[domain.len() - suffix_len..]
    } else if parts.len() >= 2 {
        let suffix_len = parts[parts.len() - 2].len() + 1 + parts[parts.len() - 1].len();
        &domain[domain.len() - suffix_len..]
    } else {
        domain
    }
}

fn domains_related(a: &str, b: &str) -> bool {
    let a = a.trim_start_matches("www.").to_ascii_lowercase();
    let b = b.trim_start_matches("www.").to_ascii_lowercase();
    a == b || registrable_tail(&a) == registrable_tail(&b)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clean_email_produces_no_report() {
        let report = analyze_email(
            Some("Banco Exemplo"),
            "contato@bancoexemplo.com.br",
            Some("suporte@bancoexemplo.com.br"),
            Some(r#"<a data-unificamail-link="0">https://bancoexemplo.com.br/login</a>"#),
            &["https://app.bancoexemplo.com.br/login".to_owned()],
        );
        assert!(report.is_none());
    }

    #[test]
    fn detects_mismatched_link_text_domain() {
        let report = analyze_email(
            Some("Suporte"),
            "aviso@service.example",
            None,
            Some(r#"<a data-unificamail-link="0">https://paypal.com/verify</a>"#),
            &["https://evil-login.example/steal".to_owned()],
        )
        .expect("should flag mismatch");
        assert_eq!(report.severity, PhishingSeverity::High);
        assert!(matches!(
            report.reasons[0],
            PhishingReason::LinkTextDomainMismatch { .. }
        ));
    }

    #[test]
    fn detects_display_name_spoofing_and_ip_link() {
        let report = analyze_email(
            Some("seguranca@itau.com.br"),
            "alerta@golpe.xyz",
            None,
            None,
            &["http://198.51.100.42/confirm".to_owned()],
        )
        .expect("should flag spoofing");
        assert_eq!(report.severity, PhishingSeverity::High);
        assert_eq!(report.reasons.len(), 2);
    }

    #[test]
    fn detects_punycode_domain() {
        let report = analyze_email(
            Some("Support"),
            "help@xn--pypal-4ve.com",
            None,
            None,
            &[],
        )
        .expect("should flag punycode");
        assert_eq!(report.severity, PhishingSeverity::Medium);
    }
}
