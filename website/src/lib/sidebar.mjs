/**
 * The guide's sidebar, by page id without its language; titles come from
 * each page. Listed by hand because Starlight's autogeneration only looks in
 * its own content directory. guides.test.ts checks that every page is listed
 * and exists in both languages.
 */
export const sidebar = [
  {
    label: 'Primeiros passos',
    translations: { en: 'Getting Started' },
    items: ['docs', 'docs/install', 'docs/add-account', 'docs/self-hosting'],
  },
  {
    label: 'Uso diário',
    translations: { en: 'Everyday Mail' },
    items: ['docs/reading', 'docs/writing', 'docs/contacts'],
  },
  {
    label: 'Tradução e IA',
    translations: { en: 'Translation & AI' },
    items: ['docs/translation', 'docs/ai', 'docs/external-ai'],
  },
  {
    label: 'Configurações, privacidade e ajuda',
    translations: { en: 'Settings, Privacy & Help' },
    items: ['docs/settings', 'docs/privacy', 'docs/troubleshooting'],
  },
]
