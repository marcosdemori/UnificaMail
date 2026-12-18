import { render } from '@/test/render'
import { describe, expect, it } from 'vitest'
import { AccountAvatar } from './account-avatar'
import { ACCOUNT_COLORS, accountTextColor } from './account-color'
import { ICLOUD_PROVIDER, YAHOO_PROVIDER, YANDEX_PROVIDER } from './providers'

describe('account avatar', () => {
  it('defaults a known provider to its bundled logo with the account color as a thin border and requested size', () => {
    const { container } = render(<AccountAvatar displayName="Trabalho" color="#2563eb" providerId="yahoo" className="size-[18px] text-[10px]" />)
    const avatar = container.querySelector('[data-slot="account-avatar"]')!
    const logo = avatar.querySelector('img')!
    expect(logo).toHaveAttribute('src', YAHOO_PROVIDER.logo)
    expect(logo).toHaveAttribute('alt', '')
    expect(logo).toHaveAttribute('aria-hidden', 'true')
    expect(avatar).toHaveAttribute('aria-hidden', 'true')
    expect(avatar).toHaveStyle({ borderColor: '#2563eb' })
    expect(avatar).toHaveClass('border-2', 'p-px')
    expect(avatar).not.toHaveStyle({ backgroundColor: '#2563eb' })
    expect(avatar).not.toHaveClass('bg-background')
    expect(avatar).toHaveClass('size-[18px]')
    expect(avatar).not.toHaveTextContent('T')
  })

  it('rounds only official launcher icons, which are published as full-bleed squares', () => {
    const { container } = render(<>
      <AccountAvatar displayName="Yandex" color={null} providerId="yandex" />
      <AccountAvatar displayName="Yahoo" color={null} providerId="yahoo" />
    </>)
    const [yandex, yahoo] = [...container.querySelectorAll('[data-slot="account-avatar"] img')]
    expect(yandex).toHaveAttribute('src', YANDEX_PROVIDER.logo)
    expect(yandex).toHaveClass('rounded-[22.5%]')
    expect(yahoo).not.toHaveClass('rounded-[22.5%]')
  })

  it('uses the original colored initial when the account disables its provider icon', () => {
    const { container } = render(<AccountAvatar displayName=" mail" color="#16a34a" providerId="yahoo" useProviderIcon={false} />)
    const avatar = container.querySelector('[data-slot="account-avatar"]')!
    expect(avatar.querySelector('img')).toBeNull()
    expect(avatar).toHaveTextContent(/^M$/)
    expect(avatar).toHaveStyle({ backgroundColor: '#16a34a' })
  })

  it.each([YAHOO_PROVIDER, YANDEX_PROVIDER, ICLOUD_PROVIDER])('reuses the account icon preference for $id without a network logo lookup', (provider) => {
    const { container, rerender } = render(<AccountAvatar displayName="Caixa" color="#2563eb" providerId={provider.id} />)
    const logo = container.querySelector('img')!
    expect(logo).toHaveAttribute('src', provider.logo)
    expect(logo.getAttribute('src')).not.toMatch(/^https?:/)
    expect(logo).toHaveAttribute('alt', '')
    rerender(<AccountAvatar displayName="Caixa" color="#2563eb" providerId={provider.id} useProviderIcon={false} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-slot="account-avatar"]')).toHaveTextContent(/^C$/)
  })

  it.each([undefined, null, 'future-provider'])('falls back to the neutral initial for provider %s without a bundled logo', (providerId) => {
    const { container } = render(<AccountAvatar displayName="Pessoal" color={null} providerId={providerId} />)
    const avatar = container.querySelector('[data-slot="account-avatar"]')!
    expect(avatar.querySelector('img, svg')).toBeNull()
    expect(avatar).toHaveTextContent(/^P$/)
    expect(avatar).toHaveClass('bg-muted', 'text-muted-foreground')
    expect(avatar).not.toHaveAttribute('style')
  })

  it('keeps preferences independent for two accounts from the same provider', () => {
    const { container, rerender } = render(<>
      <AccountAvatar displayName="Trabalho" color="#2563eb" providerId="yahoo" useProviderIcon />
      <AccountAvatar displayName="Pessoal" color="#16a34a" providerId="yahoo" useProviderIcon={false} />
    </>)
    const avatars = () => container.querySelectorAll('[data-slot="account-avatar"]')
    expect(avatars()[0].querySelector('img')).not.toBeNull()
    expect(avatars()[1]).toHaveTextContent(/^P$/)
    rerender(<>
      <AccountAvatar displayName="Trabalho" color="#2563eb" providerId="yahoo" useProviderIcon={false} />
      <AccountAvatar displayName="Pessoal" color="#16a34a" providerId="yahoo" useProviderIcon={false} />
    </>)
    expect(avatars()[0]).toHaveTextContent(/^T$/)
    expect(avatars()[1]).toHaveTextContent(/^P$/)
    expect(container.querySelector('img')).toBeNull()
  })

  it('keeps white text on every preset and switches to black on a light custom color', () => {
    for (const preset of ACCOUNT_COLORS) expect(accountTextColor(preset.value)).toBe('#ffffff')
    expect(accountTextColor('#fde68a')).toBe('#000000')
    expect(accountTextColor('#FFFFFF')).toBe('#000000')
    expect(accountTextColor('#000000')).toBe('#ffffff')
    const { container } = render(<AccountAvatar displayName="Claro" color="#fde68a" providerId={null} />)
    expect(container.querySelector('[data-slot="account-avatar"]')).toHaveStyle({ backgroundColor: '#fde68a', color: '#000000' })
  })

  it('omits the border ring around a provider logo when showColorRing is false', () => {
    const { container } = render(<AccountAvatar displayName="Trabalho" color="#2563eb" providerId="yahoo" showColorRing={false} />)
    const avatar = container.querySelector('[data-slot="account-avatar"]')!
    expect(avatar.querySelector('img')).toHaveAttribute('src', YAHOO_PROVIDER.logo)
    expect(avatar).not.toHaveAttribute('style')
    expect(avatar).not.toHaveClass('border-2', 'p-px')
  })
})
