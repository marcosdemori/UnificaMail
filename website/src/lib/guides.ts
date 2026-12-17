/**
 * Maps a guide file to its Starlight id, which is also its URL:
 *
 *   pt-BR/index.md     → pt-BR/docs
 *   en/add-account.md  → en/docs/add-account
 */
export function guideId(entry: string): string {
  const match = entry.match(/^(pt-BR|en)\/(.+?)\.mdx?$/)
  if (!match) throw new Error(`Guide outside pt-BR/ or en/: ${entry}`)
  const [, locale, path] = match
  const page = path === 'index' ? '' : `/${path.replace(/\/index$/, '').toLowerCase()}`
  return `${locale}/docs${page}`
}
