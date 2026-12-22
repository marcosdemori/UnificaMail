import { afterEach, describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { render, screen, waitFor } from '@/test/render'
import { createMockClient } from '@/lib/mock-client'
import { OnboardingBackupImportDialog } from './onboarding-backup-import-dialog'
import {
  clearPendingWebPostSetupOnboarding,
  hasPendingWebPostSetupOnboarding,
  isOnboardingCompleted,
  markOnboardingCompleted,
  setPendingWebPostSetupOnboarding,
} from './onboarding-storage'

describe('onboarding storage scoping and .unificamailbak restore dialog', () => {
  afterEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.restoreAllMocks()
  })

  it('scopes onboarding completion per Web userId and tracks post-setup handoff cleanly', () => {
    expect(isOnboardingCompleted('user-a')).toBe(false)
    expect(isOnboardingCompleted('user-b')).toBe(false)

    markOnboardingCompleted('user-a')
    expect(isOnboardingCompleted('user-a')).toBe(true)
    expect(isOnboardingCompleted('user-b')).toBe(false)
    expect(isOnboardingCompleted()).toBe(false)

    expect(hasPendingWebPostSetupOnboarding()).toBe(false)
    setPendingWebPostSetupOnboarding()
    expect(hasPendingWebPostSetupOnboarding()).toBe(true)
    // Non-destructive read remains true across StrictMode re-renders until cleared.
    expect(hasPendingWebPostSetupOnboarding()).toBe(true)
    clearPendingWebPostSetupOnboarding()
    expect(hasPendingWebPostSetupOnboarding()).toBe(false)
  })

  it('picks, unlocks/previews, and restores a .unificamailbak backup inside onboarding', async () => {
    const client = createMockClient()
    vi.spyOn(client, 'e2eeBackupPick').mockResolvedValue({
      backupToken: 'tok-bak-1',
      fileName: 'desktop-export.unificamailbak',
      sizeBytes: 4096,
    })
    const previewSpy = vi.spyOn(client, 'e2eeBackupPreview').mockResolvedValue({
      vaultId: 'vault-1',
      remoteAccountCount: 2,
      remoteSignatureCount: 1,
      remoteTemplateCount: 3,
      remoteTagCount: 4,
      remoteRuleCount: 2,
      hasRemotePreferences: true,
      hasRemoteSecrets: true,
      sourceKind: 'manualBackup',
      formatVersion: 2,
      appVersion: '0.9.6',
      updatedAtMs: 1_700_000_000_000,
      updatedByDevice: 'Desktop Mac',
      passthroughRecordCount: 0,
      duplicateAccountEmails: [],
      staleDeviceWarning: false,
    })
    const importSpy = vi.spyOn(client, 'e2eeBackupImport').mockResolvedValue({
      appliedRecords: 12,
      accountsNeedingOauth: [],
      accountsNeedingSecurityConfirmation: [],
    })

    const onOpenChange = vi.fn()
    const onImported = vi.fn()

    render(
      <OnboardingBackupImportDialog
        client={client}
        open
        onOpenChange={onOpenChange}
        onImported={onImported}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: /Escolher arquivo/i }))
    expect(await screen.findByText('desktop-export.unificamailbak')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText(/Frase secreta de sincronização/i), 'my-secret-pass')
    await userEvent.click(screen.getByRole('button', { name: /Desbloquear e visualizar/i }))

    expect(await screen.findByTestId('onboarding-backup-preview')).toBeInTheDocument()
    expect(previewSpy).toHaveBeenCalledWith({
      backupToken: 'tok-bak-1',
      passphrase: 'my-secret-pass',
    })

    await userEvent.click(screen.getByRole('button', { name: /Restaurar backup/i }))
    await waitFor(() => {
      expect(importSpy).toHaveBeenCalledWith({
        backupToken: 'tok-bak-1',
        passphrase: 'my-secret-pass',
        strategy: 'merge',
      })
    })
    expect(onImported).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})
