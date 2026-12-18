//! Test-only compatibility fixture for servers that rewrite the submitted
//! Message-ID and preserve the original in `X-Test-Original-Msgid`. It keeps the
//! sent-copy reconciliation hooks covered; no shipped provider uses it.

use crate::mail::compatibility::ProviderCompatibility;

const ORIGINAL_MESSAGE_ID: &str = "X-Test-Original-Msgid";
const MAX_MESSAGE_ID_BYTES: usize = 998;

pub(super) struct OriginalIdCompatibility;

impl ProviderCompatibility for OriginalIdCompatibility {
    fn policy_key(&self) -> &'static str {
        // v2: In-Reply-To and References joined the base header set (see default:v2).
        "original-id:v2"
    }

    fn extra_header_fields(&self) -> &'static [&'static str] {
        &[ORIGINAL_MESSAGE_ID]
    }

    fn original_message_id(&self, message: &mail_parser::Message<'_>) -> Option<String> {
        let mut headers = message.parts.first()?.headers.iter().filter(|header| {
            header
                .name
                .as_str()
                .eq_ignore_ascii_case(ORIGINAL_MESSAGE_ID)
        });
        let header = headers.next()?;
        if headers.next().is_some() {
            return None;
        }
        // Inspect original bytes: decoding/unfolding an unstructured header can
        // discard controls or make several values look like one identity.
        let raw = message
            .raw_message
            .get(header.offset_start as usize..header.offset_end as usize)?;
        let raw = std::str::from_utf8(raw).ok()?;
        let value = raw
            .strip_suffix("\r\n")
            .or_else(|| raw.strip_suffix('\n'))
            .unwrap_or(raw);
        if value.len() > MAX_MESSAGE_ID_BYTES {
            return None;
        }
        let value = value.trim_matches(' ');
        let inner = value.strip_prefix('<')?.strip_suffix('>')?;
        let (left, right) = inner.split_once('@')?;
        // UnificaMail creates dot-atom Message-IDs. Restrict reconciliation to that
        // unambiguous form instead of accepting obsolete or quoted syntax.
        if !dot_atom(left) || !dot_atom(right) {
            return None;
        }
        Some(inner.to_owned())
    }
}

fn dot_atom(value: &str) -> bool {
    value.split('.').all(|atom| {
        !atom.is_empty()
            && atom.bytes().all(|byte| {
                byte.is_ascii_alphanumeric()
                    || matches!(
                        byte,
                        b'!' | b'#'
                            | b'$'
                            | b'%'
                            | b'&'
                            | b'\''
                            | b'*'
                            | b'+'
                            | b'-'
                            | b'/'
                            | b'='
                            | b'?'
                            | b'^'
                            | b'_'
                            | b'`'
                            | b'{'
                            | b'|'
                            | b'}'
                            | b'~'
                    )
            })
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn original(headers: &str) -> Option<String> {
        let raw = format!("Message-ID: <rewritten@example.test>\r\n{headers}\r\nbody");
        let message = mail_parser::MessageParser::default().parse(raw.as_bytes())?;
        OriginalIdCompatibility.original_message_id(&message)
    }

    #[test]
    fn reads_original_id_for_standard_and_subdomain_senders_without_changing_case() {
        for id in [
            "A8b-123@example.test",
            "A8b-123@mail.example.test",
            "A8b-123@MAIL.EXAMPLE.TEST",
        ] {
            assert_eq!(
                original(&format!("x-test-original-msgid: <{id}>\r\n")),
                Some(id.into())
            );
        }
        assert_eq!(original("Subject: no provider identity\r\n"), None);
    }

    #[test]
    fn rejects_duplicate_and_multiple_original_ids() {
        for headers in [
            "X-Test-Original-Msgid: <a@example.test> <b@example.test>\r\n",
            "X-Test-Original-Msgid: <a@example.test>, <b@example.test>\r\n",
            "X-Test-Original-Msgid: <a@example.test>\r\nx-test-original-msgid: <a@example.test>\r\n",
            "X-Test-Original-Msgid: <a@example.test>\r\nX-Test-Original-Msgid: \r\n",
        ] {
            assert_eq!(original(headers), None, "{headers:?}");
        }
    }

    #[test]
    fn rejects_malformed_control_and_oversized_values() {
        for value in [
            "",
            "a@example.test",
            "<>",
            "<a>",
            "<@example.test>",
            "<a@>",
            "<a@@example.test>",
            "<<a@example.test>>",
            "<a b@example.test>",
            "<a@q..com>",
            "<.a@example.test>",
            "<a@example.test.>",
            "<用户@example.test>",
            "<a\t@example.test>",
            "\t<a@example.test>",
            "<a\0@example.test>",
            "<a\u{7f}@example.test>",
            "<a\r\n @example.test>",
            "<a@example.test> (comment)",
            "=?UTF-8?Q?<a@example.test>?=",
        ] {
            assert_eq!(
                original(&format!("X-Test-Original-Msgid: {value}\r\n")),
                None,
                "{value:?}"
            );
        }
        let long = format!("<{}@example.test>", "a".repeat(MAX_MESSAGE_ID_BYTES));
        assert_eq!(
            original(&format!("X-Test-Original-Msgid: {long}\r\n")),
            None
        );
        let padding = " ".repeat(MAX_MESSAGE_ID_BYTES);
        assert_eq!(
            original(&format!(
                "X-Test-Original-Msgid: {padding}<a@example.test>\r\n"
            )),
            None
        );
    }
}
