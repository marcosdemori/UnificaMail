//! Gmail IMAP exposes labels as folders. Deleting a user label folder removes
//! only the label while preserving its messages in `[Gmail]/All Mail`, and the
//! `[Gmail]` / `[Google Mail]` namespace tree is provider-managed.

use crate::{
    accounts::types::TlsMode,
    auth::{
        CheckedIdentity, IdentityEvidence, IdentityVerifier, MailEndpointPolicy, MailLoginPolicy,
        MailProtocolPolicy, OAuthError, OAuthProvider, ProviderRegistration, address_shaped,
    },
    mail::compatibility::ProviderCompatibility,
    net::NetRoute,
    secrets::SecretValue,
};
use std::{
    future::Future,
    pin::Pin,
    sync::{Arc, LazyLock},
};
use url::Url;

const GMAIL_IMAP_HOST: &str = "imap.gmail.com";
const GMAIL_SMTP_HOST: &str = "smtp.gmail.com";
const GMAIL_SCOPES: [&str; 4] = [
    "openid",
    "email",
    "profile",
    "https://mail.google.com/",
];

pub(super) struct GmailCompatibility;

impl ProviderCompatibility for GmailCompatibility {
    fn policy_key(&self) -> &'static str {
        // Keep the standard header policy key so existing Gmail caches are not
        // forced to re-fetch headers.
        "default:v2"
    }

    fn extra_header_fields(&self) -> &'static [&'static str] {
        &[]
    }

    fn original_message_id(&self, _message: &mail_parser::Message<'_>) -> Option<String> {
        None
    }

    fn folder_delete_preserves_messages(&self) -> bool {
        true
    }

    fn is_protected_namespace_folder(&self, remote_name: &str) -> bool {
        const ROOTS: [&str; 2] = ["[gmail]", "[google mail]"];
        let lower = remote_name.to_ascii_lowercase();
        ROOTS
            .iter()
            .any(|root| lower == *root || lower.starts_with(&format!("{root}/")))
    }

    fn uses_overlapping_label_folders(&self) -> bool {
        true
    }
}

fn gmail_env(name: &str, compile_time: Option<&'static str>) -> Option<String> {
    std::env::var(name)
        .ok()
        .map(|value| value.trim().to_owned())
        .filter(|value| !value.is_empty())
        .or_else(|| {
            compile_time
                .map(|value| value.trim().to_owned())
                .filter(|value| !value.is_empty())
        })
}

pub(crate) struct GmailOAuthProvider {
    registration: ProviderRegistration,
}

impl GmailOAuthProvider {
    fn from_env() -> Option<Self> {
        let client_id = gmail_env(
            "UNIFICAMAIL_GMAIL_CLIENT_ID",
            option_env!("UNIFICAMAIL_GMAIL_CLIENT_ID"),
        )?;
        let client_secret = gmail_env(
            "UNIFICAMAIL_GMAIL_CLIENT_SECRET",
            option_env!("UNIFICAMAIL_GMAIL_CLIENT_SECRET"),
        );
        Some(Self {
            registration: ProviderRegistration {
                id: "gmail-oauth".into(),
                client_id,
                client_secret,
                registration_id: "gmail-oauth-v1".into(),
                mail_policy: MailEndpointPolicy::ImapSmtp {
                    imap: MailProtocolPolicy {
                        host: GMAIL_IMAP_HOST.into(),
                        port: 993,
                        tls: TlsMode::Implicit,
                        login: MailLoginPolicy::Mailbox,
                    },
                    smtp: MailProtocolPolicy {
                        host: GMAIL_SMTP_HOST.into(),
                        port: 465,
                        tls: TlsMode::Implicit,
                        login: MailLoginPolicy::Mailbox,
                    },
                },
                authorization_endpoint: Url::parse(
                    "https://accounts.google.com/o/oauth2/v2/auth",
                )
                .expect("static Google authorize endpoint"),
                token_endpoint: Url::parse("https://oauth2.googleapis.com/token")
                    .expect("static Google token endpoint"),
                device_authorization_endpoint: None,
                scopes: GMAIL_SCOPES.iter().map(|s| (*s).to_owned()).collect(),
                resource: None,
                allowed_targets: vec![],
                redirect_path: String::new(),
                extra_authorize_params: vec![
                    ("access_type".into(), "offline".into()),
                    ("prompt".into(), "consent select_account".into()),
                ],
                login_hint: true,
            },
        })
    }
}

struct GmailIdentityVerifier {
    imap: MailProtocolPolicy,
}

impl IdentityVerifier for GmailIdentityVerifier {
    fn check<'a>(
        &'a self,
        evidence: &'a IdentityEvidence<'a>,
        _route: &'a NetRoute,
    ) -> Pin<Box<dyn Future<Output = Result<CheckedIdentity, OAuthError>> + Send + 'a>> {
        Box::pin(async move {
            let claims = evidence.id_token_claims()?;
            if claims.issuer != "https://accounts.google.com"
                && claims.issuer != "accounts.google.com"
            {
                return Err(OAuthError::InvalidResponse);
            }
            if claims.subject.is_empty() {
                return Err(OAuthError::InvalidResponse);
            }
            let mailbox_hint = claims.string("email").and_then(address_shaped);
            Ok(CheckedIdentity {
                issuer: claims.issuer.clone(),
                subject: claims.subject.clone(),
                mailbox_hint,
            })
        })
    }

    fn prove_mailbox<'a>(
        &'a self,
        route: &'a NetRoute,
        bearer: &'a SecretValue,
        mailbox: &'a str,
    ) -> Pin<Box<dyn Future<Output = Result<(), OAuthError>> + Send + 'a>> {
        let host = self.imap.host.clone();
        let port = self.imap.port;
        let tls = self.imap.tls;
        Box::pin(async move {
            crate::imap::prove_mailbox_access(route, &host, port, tls, mailbox, bearer).await
        })
    }
}

impl OAuthProvider for GmailOAuthProvider {
    fn registration(&self) -> &ProviderRegistration {
        &self.registration
    }

    fn identity_verifier(&self) -> Arc<dyn IdentityVerifier> {
        Arc::new(GmailIdentityVerifier {
            imap: self
                .registration
                .mail_policy
                .imap()
                .expect("Gmail OAuth registration has IMAP policy")
                .clone(),
        })
    }
}

static GMAIL_OAUTH: LazyLock<Option<GmailOAuthProvider>> = LazyLock::new(GmailOAuthProvider::from_env);

pub(crate) fn oauth_provider() -> Option<&'static dyn OAuthProvider> {
    GMAIL_OAUTH.as_ref().map(|p| p as &'static dyn OAuthProvider)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn identifies_protected_gmail_namespace_folders() {
        let compat = GmailCompatibility;
        assert!(compat.folder_delete_preserves_messages());
        assert!(compat.uses_overlapping_label_folders());
        for protected in [
            "[Gmail]",
            "[gmail]",
            "[Gmail]/All Mail",
            "[Gmail]/Trash",
            "[Google Mail]",
            "[Google Mail]/Sent Mail",
        ] {
            assert!(
                compat.is_protected_namespace_folder(protected),
                "{protected}"
            );
        }
        for user_folder in ["INBOX", "Projects", "Projects/2026", "[Gmail]Notes", "Work"] {
            assert!(
                !compat.is_protected_namespace_folder(user_folder),
                "{user_folder}"
            );
        }
    }
}
