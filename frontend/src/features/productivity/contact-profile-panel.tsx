import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { t } from '@/i18n'
import { Button } from '@/components/ui/button'

type GithubProfile = {
  login: string
  html_url: string
  name?: string | null
  bio?: string | null
  company?: string | null
  public_repos?: number
  followers?: number
}

export function ContactProfilePanel({
  name,
  address,
}: {
  name?: string | null
  address: string
}) {
  useTranslation()
  const [open, setOpen] = useState(false)
  const [github, setGithub] = useState<GithubProfile | null>(null)
  const [githubLoading, setGithubLoading] = useState(false)
  const [githubError, setGithubError] = useState<string | null>(null)

  const domain = address.includes('@') ? address.split('@')[1] : ''

  const lookupGithub = async () => {
    setGithubLoading(true)
    setGithubError(null)
    try {
      const response = await fetch(
        `https://api.github.com/search/users?q=${encodeURIComponent(address)}+in:email`,
        { headers: { Accept: 'application/vnd.github+json' } },
      )
      if (!response.ok) {
        setGithubError(t('mail:contactGithubNotFound'))
        return
      }
      const data = (await response.json()) as { items?: { login: string; html_url: string }[] }
      const first = data.items?.[0]
      if (!first) {
        setGithubError(t('mail:contactGithubNotFound'))
        return
      }
      const detailRes = await fetch(`https://api.github.com/users/${encodeURIComponent(first.login)}`, {
        headers: { Accept: 'application/vnd.github+json' },
      })
      if (detailRes.ok) {
        setGithub((await detailRes.json()) as GithubProfile)
      } else {
        setGithub({ login: first.login, html_url: first.html_url })
      }
    } catch {
      setGithubError(t('mail:contactGithubNotFound'))
    } finally {
      setGithubLoading(false)
    }
  }

  return (
    <div className="px-4">
      <Button size="xs" variant="ghost" onClick={() => setOpen((v) => !v)}>
        {open ? t('mail:contactProfileHide') : t('mail:contactProfileShow')}
      </Button>
      {open && (
        <div className="mt-1.5 flex flex-col gap-2 rounded-lg border border-border/70 bg-muted/30 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate font-semibold text-foreground">{name || address}</p>
              <p className="truncate text-muted-foreground">{address}</p>
              {domain && <p className="text-[11px] text-muted-foreground">{domain}</p>}
            </div>
            <Button size="xs" variant="outline" disabled={githubLoading} onClick={() => void lookupGithub()}>
              {githubLoading ? '...' : t('mail:contactLookupGithub')}
            </Button>
          </div>
          {githubError && <p className="text-muted-foreground">{githubError}</p>}
          {github && (
            <div className="rounded-md border border-border/60 bg-background p-2">
              <a
                href={github.html_url}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-primary hover:underline"
              >
                @{github.login}
              </a>
              {github.name && <span className="ml-1.5 text-muted-foreground">({github.name})</span>}
              {github.bio && <p className="mt-1 text-foreground/85">{github.bio}</p>}
              {(github.public_repos !== undefined || github.followers !== undefined) && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Repos: {github.public_repos ?? 0} · Followers: {github.followers ?? 0}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
