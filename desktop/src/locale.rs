//! Platform locale detection stays in the desktop host.
use std::sync::OnceLock;
use unificamail_core::SupportedLocale;

pub(crate) fn system_locale() -> SupportedLocale {
    static LOCALE: OnceLock<SupportedLocale> = OnceLock::new();
    *LOCALE.get_or_init(|| SupportedLocale::from_system_tag(sys_locale::get_locale().as_deref()))
}
