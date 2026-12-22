use tauri::{AppHandle, Emitter, EventTarget};
use unificamail_core::UnificaMailCore;

use crate::window_chrome::MAIN_WINDOW;

pub(crate) fn after_read(app: &AppHandle, core: &UnificaMailCore, email_id: String) {
    let app = app.clone();
    core.request_neighbor_prefetch(email_id, move |ids| {
        let _ = app.emit_to(
            EventTarget::webview_window(MAIN_WINDOW),
            "unificamail://inbox-bodies-cached",
            ids,
        );
    });
}
