//! Endpoint-scoped provider compatibility implementations.

mod gmail;
pub(crate) mod microsoft;
pub(crate) mod oauth;
#[cfg(test)]
mod test_original_id;

use crate::error::AppError;
use crate::mail::compatibility::{ProviderCompatibility, StandardCompatibility};

static STANDARD: StandardCompatibility = StandardCompatibility;
#[cfg(test)]
static ORIGINAL_ID: test_original_id::OriginalIdCompatibility =
    test_original_id::OriginalIdCompatibility;
static GMAIL: gmail::GmailCompatibility = gmail::GmailCompatibility;

/// Where a provider documents third-party / app-password sign-in, when the
/// project keeps a known page. Shared by every host so the same button opens
/// the same page in the desktop and the web workbench.
pub fn help_url(provider_id: &str) -> Result<&'static str, AppError> {
    match provider_id {
        "icloud" => Ok("https://support.apple.com/en-us/102654"),
        "gmail" => Ok("https://support.google.com/accounts/answer/185833"),
        "yahoo" => Ok("https://help.yahoo.com/kb/generate-third-party-passwords-sln15241.html"),
        "yandex" => {
            Ok("https://yandex.com/support/yandex-360/customers/mail/en/mail-clients/others")
        }
        _ => Err(AppError::validation("providerId")),
    }
}

/// Manual accounts use the same adaptation as presets when they connect to the
/// same endpoint. Unknown endpoints retain standard RFC header interpretation.
pub(crate) fn for_imap_host(host: &str) -> &'static dyn ProviderCompatibility {
    #[cfg(test)]
    if host.eq_ignore_ascii_case("imap.original-id.example.test") {
        return &ORIGINAL_ID;
    }
    if host.eq_ignore_ascii_case("imap.gmail.com")
        || host.eq_ignore_ascii_case("imap.googlemail.com")
    {
        &GMAIL
    } else {
        &STANDARD
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registry_requires_the_exact_imap_endpoint() {
        let original_id = for_imap_host("imap.original-id.example.test");
        assert_eq!(
            for_imap_host("IMAP.ORIGINAL-ID.EXAMPLE.TEST").policy_key(),
            original_id.policy_key()
        );
        assert!(!original_id.uses_overlapping_label_folders());
        for host in ["imap.gmail.com", "IMAP.GMAIL.COM", "imap.googlemail.com"] {
            let gmail = for_imap_host(host);
            assert_eq!(gmail.policy_key(), STANDARD.policy_key(), "{host}");
            assert!(gmail.folder_delete_preserves_messages(), "{host}");
            assert!(gmail.is_protected_namespace_folder("[Gmail]"), "{host}");
            assert!(gmail.uses_overlapping_label_folders(), "{host}");
        }
        for host in [
            "imap.example.com",
            "imap.original-id.example.test.evil.example",
            "evil-imap.original-id.example.test",
            "imap.gmail.com.evil.example",
            "evil-imap.gmail.com",
            "original-id.example.test",
            "mail.example.test",
            "imap.original-id.example.test.",
            " imap.original-id.example.test",
            "imap.original-id.example.test:993",
        ] {
            let policy = for_imap_host(host);
            assert_eq!(policy.policy_key(), STANDARD.policy_key(), "{host}");
            assert!(policy.extra_header_fields().is_empty(), "{host}");
            assert!(!policy.folder_delete_preserves_messages(), "{host}");
            assert!(!policy.is_protected_namespace_folder("[Gmail]"), "{host}");
            assert!(!policy.uses_overlapping_label_folders(), "{host}");
        }
    }

    #[test]
    fn unknown_endpoints_ignore_provider_headers() {
        let message = mail_parser::MessageParser::default()
            .parse(b"X-Test-Original-Msgid: <original@example.test>\r\n\r\nbody")
            .unwrap();
        assert_eq!(
            for_imap_host("imap.example.com").original_message_id(&message),
            None
        );
    }

    #[test]
    fn policy_key_bump_triggers_resync() {
        // v1 stamps predate In-Reply-To / References; they must not match.
        assert_ne!(for_imap_host("imap.example.com").policy_key(), "default:v1");
        assert_ne!(
            for_imap_host("imap.original-id.example.test").policy_key(),
            "original-id:v1"
        );
        assert_ne!(
            for_imap_host("imap.original-id.example.test").policy_key(),
            for_imap_host("imap.example.com").policy_key()
        );
    }
}
