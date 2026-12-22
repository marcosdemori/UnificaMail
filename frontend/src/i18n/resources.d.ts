import 'i18next'
import common from '../../../locales/pt-BR/common.json'
import settings from '../../../locales/pt-BR/settings.json'
import accounts from '../../../locales/pt-BR/accounts.json'
import mail from '../../../locales/pt-BR/mail.json'
import composer from '../../../locales/pt-BR/composer.json'
import errors from '../../../locales/pt-BR/errors.json'
import updater from '../../../locales/pt-BR/updater.json'
import now from '../../../locales/pt-BR/now.json'
import ai from '../../../locales/pt-BR/ai.json'
import appMenu from '../../../locales/pt-BR/appMenu.json'
import profiles from '../../../locales/pt-BR/profiles.json'
import contacts from '../../../locales/pt-BR/contacts.json'
import onboarding from '../../../locales/pt-BR/onboarding.json'
import notifications from '../../../locales/pt-BR/notifications.json'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common'
    returnNull: false
    resources: { common: typeof common; settings: typeof settings; accounts: typeof accounts; mail: typeof mail; composer: typeof composer; errors: typeof errors; updater: typeof updater; now: typeof now; ai: typeof ai; appMenu: typeof appMenu; onboarding: typeof onboarding; profiles: typeof profiles; contacts: typeof contacts; notifications: typeof notifications }
  }
}
