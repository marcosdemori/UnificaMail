//! Selective tracking pixel detection and stripping for sanitized email HTML.
//!
//! Removes hidden or 1x1 tracking beacons and known email-tracking pixel URLs
//! even when remote images are allowed by the user.

use std::collections::HashSet;

use scraper::{Html, Node};
use serde::{Deserialize, Serialize};
use ts_rs::TS;
use url::Url;

const REMOTE_SLOT: &str = "data-unificamail-remote";

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct TrackingPixelReport {
    pub stripped_html: String,
    #[ts(type = "number")]
    pub removed_count: u32,
    pub tracker_domains: Vec<String>,
}

const KNOWN_TRACKER_HOST_SUFFIXES: &[&str] = &[
    "emltrk.com",
    "mailtrack.io",
    "pixel.mailchimp.com",
    "spop1024.com",
    "t.dripemail2.com",
    "t.sidekickopen.com",
    "track.hubspot.com",
    "tracking.tldrnewsletter.com",
    "trk.klclick.com",
    "url.emailprotection.link",
    "yesware.com",
];

const KNOWN_TRACKER_PATH_FRAGMENTS: &[&str] = &[
    "/track/open",
    "/wf/open",
    "/api/track/open",
    "/open/pixel",
    "/pixel.gif",
    "/pixel.png",
    "/beacon.gif",
    "/beacon.png",
    "/t/o/",
    "/trace/img/",
    "/mailtrack/trace",
    "/o/e/",
];

/// Returns `true` when `url` matches a known email open-tracking pixel pattern.
pub fn is_tracking_pixel_url(raw_url: &str) -> bool {
    let Ok(url) = Url::parse(raw_url) else {
        return false;
    };
    let host = url.host_str().unwrap_or_default().to_ascii_lowercase();
    if KNOWN_TRACKER_HOST_SUFFIXES
        .iter()
        .any(|suffix| host == *suffix || host.ends_with(&format!(".{suffix}")))
    {
        return true;
    }
    let path = url.path().to_ascii_lowercase();
    if KNOWN_TRACKER_PATH_FRAGMENTS
        .iter()
        .any(|fragment| path.contains(fragment))
    {
        return true;
    }
    false
}

/// Returns `true` if an `<img>` element's dimensions, inline style, or URL
/// indicate a tracking pixel.
pub fn is_tracking_pixel_element(
    width: Option<&str>,
    height: Option<&str>,
    style: Option<&str>,
    url: Option<&str>,
) -> bool {
    if url.is_some_and(is_tracking_pixel_url) {
        return true;
    }
    if is_tiny_dimension(width) && is_tiny_dimension(height) {
        return true;
    }
    if let Some(style) = style
        && is_hidden_or_tiny_style(style)
    {
        return true;
    }
    false
}

/// Strip tracking pixel `<img>` elements from an already-sanitized HTML body.
/// `remote_urls` is the ordered remote image table for `data-unificamail-remote`
/// indices.
pub fn strip_tracking_pixels(sanitized_html: &str, remote_urls: &[String]) -> TrackingPixelReport {
    let mut document = Html::parse_fragment(sanitized_html);
    let mut to_detach = Vec::new();
    let mut domains = HashSet::new();

    for node in document.tree.root().descendants() {
        let Node::Element(element) = node.value() else {
            continue;
        };
        if !element.name().eq_ignore_ascii_case("img") {
            continue;
        }
        let remote_url = element
            .attr(REMOTE_SLOT)
            .and_then(|idx| idx.parse::<usize>().ok())
            .and_then(|idx| remote_urls.get(idx))
            .map(String::as_str)
            .or_else(|| element.attr("src"));

        if is_tracking_pixel_element(
            element.attr("width"),
            element.attr("height"),
            element.attr("style"),
            remote_url,
        ) {
            to_detach.push(node.id());
            if let Some(host) = remote_url
                .and_then(|raw| Url::parse(raw).ok())
                .and_then(|parsed| parsed.host_str().map(str::to_ascii_lowercase))
            {
                domains.insert(host);
            }
        }
    }

    let removed_count = u32::try_from(to_detach.len()).unwrap_or(u32::MAX);
    for id in to_detach {
        if let Some(mut node) = document.tree.get_mut(id) {
            node.detach();
        }
    }

    let mut tracker_domains: Vec<String> = domains.into_iter().collect();
    tracker_domains.sort();

    TrackingPixelReport {
        stripped_html: if removed_count == 0 {
            sanitized_html.to_owned()
        } else {
            document.root_element().inner_html()
        },
        removed_count,
        tracker_domains,
    }
}

fn is_tiny_dimension(raw: Option<&str>) -> bool {
    let Some(value) = raw.map(str::trim) else {
        return false;
    };
    let numeric = value
        .strip_suffix("px")
        .or_else(|| value.strip_suffix("PX"))
        .unwrap_or(value)
        .trim();
    numeric
        .parse::<f32>()
        .is_ok_and(|px| (0.0..=1.0).contains(&px))
}

fn is_hidden_or_tiny_style(style: &str) -> bool {
    let mut tiny_w = false;
    let mut tiny_h = false;
    for decl in style.split(';') {
        let Some((prop, val)) = decl.split_once(':') else {
            continue;
        };
        let prop = prop.trim().to_ascii_lowercase();
        let val = val
            .trim()
            .trim_end_matches("!important")
            .trim()
            .to_ascii_lowercase();
        match prop.as_str() {
            "display" if val == "none" => return true,
            "visibility" if val == "hidden" => return true,
            "opacity" if val == "0" || val == "0.0" => return true,
            "width" if is_tiny_dimension(Some(&val)) => tiny_w = true,
            "height" if is_tiny_dimension(Some(&val)) => tiny_h = true,
            _ => {}
        }
    }
    tiny_w && tiny_h
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strips_1x1_and_known_tracker_while_keeping_real_images() {
        let html = concat!(
            r#"<p>Olá</p>"#,
            r#"<img data-unificamail-remote="0" width="600" height="300" alt="Banner">"#,
            r#"<img data-unificamail-remote="1" width="1" height="1" alt="">"#,
            r#"<img data-unificamail-remote="2" alt="">"#
        );
        let urls = vec![
            "https://cdn.example.com/banner.png".to_owned(),
            "https://analytics.example.com/spacer.png".to_owned(),
            "https://track.hubspot.com/e2t/o/abc".to_owned(),
        ];
        let report = strip_tracking_pixels(html, &urls);
        assert_eq!(report.removed_count, 2);
        assert!(
            report
                .stripped_html
                .contains(r#"data-unificamail-remote="0""#)
        );
        assert!(
            !report
                .stripped_html
                .contains(r#"data-unificamail-remote="1""#)
        );
        assert!(
            !report
                .stripped_html
                .contains(r#"data-unificamail-remote="2""#)
        );
        assert_eq!(
            report.tracker_domains,
            vec!["analytics.example.com", "track.hubspot.com"]
        );
    }

    #[test]
    fn strips_hidden_style_pixel() {
        let html = r#"<img src="https://img.example.com/x.png" style="display: none !important;">"#;
        let report = strip_tracking_pixels(html, &[]);
        assert_eq!(report.removed_count, 1);
        assert!(!report.stripped_html.contains("<img"));
    }
}
