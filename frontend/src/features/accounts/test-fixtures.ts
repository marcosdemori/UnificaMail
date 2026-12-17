import { mergeMockProfiles } from '@/lib/mock-profiles'
import { DEFAULT_MAIL_SETTINGS } from '@/features/mail/mail-defaults'
import { vi } from 'vitest'
import type { Account, AccountSyncState, FolderSyncState } from '@/generated/accounts'
import type { StartupStatus } from '@/generated/startup'
import { DEFAULT_APPEARANCE } from '@/lib/appearance'
import { UnificaMailClientError, type UnificaMailClient } from '@/lib/unificamail-client'
import { DEFAULT_BADGE, DEFAULT_NOTIFICATIONS } from '@/features/notifications/defaults'
import { DEFAULT_NOW } from '@/features/now/modules/defaults'
import { DEFAULT_LAYOUT } from '@/features/shell/layout-defaults'
import { mockMcpAgents } from '@/features/mcp/mock-agents'

export function exampleAccount(): Account & { imap: import('@/generated/accounts').ConnectionConfig; smtp: import('@/generated/accounts').ConnectionConfig; authentication: Extract<Account['authentication'], { kind: 'password' }> }
export function exampleAccount(overrides: Partial<Account>): Account & { imap: import('@/generated/accounts').ConnectionConfig; smtp: import('@/generated/accounts').ConnectionConfig }
export function exampleAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', revision: 3,
    displayName: 'Trabalho', color: null, senderName: null, useProviderIcon: true, syncWindow: null, emailAddress: 'work@example.com', providerId: null,
    mailboxSourceId: 'source-a', imap: { host: 'imap.example.com', port: 993, tls: 'implicit', username: 'receive@example.com' },
    smtp: { host: 'smtp.example.com', port: 465, tls: 'implicit', username: 'send@example.com' },
    authentication: { kind: 'password', mode: 'shared', imap: { id: 'auth-a', generation: 1, passwordConfigured: true, trust: 'trusted' }, smtp: { id: 'auth-a', generation: 1, passwordConfigured: true, trust: 'trusted' } },
    route: { kind: 'direct' }, routeRevision: 1, defaultRouteRevision: null, connectionStatus: 'unverified',
    createdAt: '2026-10-16T00:00:00Z', updatedAt: '2026-10-16T00:00:00Z', ...overrides,
  }
}

/** Use the same account identity with an Exchange-only connection. */
export function exampleEwsAccount(base: ReturnType<typeof exampleAccount>): Account {
  const { imap, smtp, ...common } = base
  void smtp
  return {
    ...common, backend: 'ews', ews: { url: 'https://example.invalid/EWS/Exchange.asmx', username: imap.username },
    authentication: { kind: 'ewsNtlm', credential: exampleAccount().authentication.imap },
  }
}

export function exampleFolderSyncState(folderId: string, overrides: Partial<FolderSyncState> = {}): FolderSyncState {
  return { folderId, phase: 'idle', lastSyncedAt: '2026-10-18T08:00:00.000Z', failure: null, failureSince: null, dataRevision: 0, ...overrides }
}

/** A POP3 mailbox: `smtp` present makes it a sender, absent keeps it receive-only. */
export function examplePop3Account(overrides: Partial<Extract<Account, { backend: 'pop3' }>> = {}): Extract<Account, { backend: 'pop3' }> {
  const base: Account = {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', revision: 4,
    displayName: 'E-mail antigo', color: null, senderName: null, useProviderIcon: false, syncWindow: null,
    emailAddress: 'me@pop3.example.com', providerId: 'pop3', mailboxSourceId: 'source-p',
    backend: 'pop3',
    pop3: {
      host: 'pop3.example.com', port: 995, tls: 'implicit', username: 'me',
      leaveOnServer: 'keepForever', deleteOnServerWhenDeletedLocally: false, supportsUidl: true,
      markHistoryReadOnFirstSync: false,
    },
    authentication: { kind: 'pop3', pop3: { id: 'auth-p', generation: 1, credentialConfigured: true, trust: 'trusted' } },
    route: { kind: 'direct' }, routeRevision: 1, defaultRouteRevision: null,
    connectionStatus: 'unverified', createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z',
  }
  return { ...base, ...overrides } as Extract<Account, { backend: 'pop3' }>
}

export function exampleSyncState(overrides: Partial<AccountSyncState> = {}): AccountSyncState {
  return {
    accountId: exampleAccount().id, mailboxSourceId: 'source-a', generation: 1, sequence: 1, folderRevision: 0,
    phase: 'idle', lastSyncedAt: '2026-10-18T08:00:00.000Z', failure: null, failureSince: null, folders: [], ...overrides,
  }
}

export function testClient(rows: Account[] = [], startup: StartupStatus = { state: 'ready', revision: 1 }) {
  let preferences: import('@/generated/accounts').AppSettings = { profiles: { profiles: [], activeProfileId: null, shortcutSlots: [] }, general: { language: 'pt-BR', autoUpdate: true, updateSource: 'github', closeBehavior: 'ask', releaseUiInBackground: false, showMenuBarIcon: true, hideDockInBackground: false, silentStart: false, singleKeyShortcuts: true, startupView: 'inbox', downloadDirectory: null, askDownloadLocation: true }, network: { route: { kind: 'system' } }, mail: DEFAULT_MAIL_SETTINGS, appearance: DEFAULT_APPEARANCE, security: { remoteImages: 'ask', senderAvatars: false, trustedImageSenders: [], trustedImageDomains: [] }, layout: DEFAULT_LAYOUT, notifications: DEFAULT_NOTIFICATIONS, badge: DEFAULT_BADGE, now: DEFAULT_NOW, compose: { defaultAccountId: '', undoSendSeconds: 0, openMode: 'window' }, mcp: { enabled: false, allowTrash: false }, assistant: { enabled: true, model: null, consented: null, excludedAccounts: [], organize: 'direct' as const, aiDrafts: 'direct' as const, send: 'confirm' as const, instructions: '', saveHistory: true, readHtml: false, summary: { auto: false, senders: [], style: 'brief' as const, language: { mode: 'interface' as const }, collapsed: false }, actionItems: { autoExtract: false, promptDismissed: false } }, translation: { provider: null, microsoftRegion: '', route: { kind: 'inherit' }, targetLanguage: 'auto', suggest: true, neverSuggest: [], alwaysTranslate: [], includeQuotes: false, comparisonLayout: 'inline', comparisonStyle: 'quote', consentedProvider: null, consentedAi: null } }
  let networkProxyPasswordConfigured = false
  let settingsRevision = 0
  let autostart = { enabled: false, available: true }
  let defaultMailClient = { isDefault: false, available: true, opensSystemSettings: false }
  const settingsSnapshot = () => ({ settings: preferences, effectiveLocale: preferences.general.language === 'en' ? 'en' as const : 'pt-BR' as const, revision: settingsRevision, stored: true, recovered: false })
  let mcpAgents = mockMcpAgents({ command: '/opt/UnificaMail/unificamail-mcp', args: ['--discovery', '/data/mcp-discovery.json'], display: { command: '/opt/UnificaMail/unificamail-mcp', discovery: '~/data/mcp-discovery.json' } })
  return {
    available: true,
    getAutostart: vi.fn<UnificaMailClient['getAutostart']>().mockImplementation(async () => ({ ...autostart })),
    setAutostart: vi.fn<UnificaMailClient['setAutostart']>().mockImplementation(async (enabled) => (autostart = { enabled, available: true })),
    getDefaultMailClient: vi.fn<UnificaMailClient['getDefaultMailClient']>().mockImplementation(async () => ({ ...defaultMailClient })),
    setDefaultMailClient: vi.fn<UnificaMailClient['setDefaultMailClient']>().mockImplementation(async () => (defaultMailClient = { ...defaultMailClient, isDefault: true })),
    getStartupStatus: vi.fn<UnificaMailClient['getStartupStatus']>().mockResolvedValue(startup),
    retryStartup: vi.fn<UnificaMailClient['retryStartup']>().mockResolvedValue(startup),
    listAccounts: vi.fn<UnificaMailClient['listAccounts']>().mockResolvedValue(rows),
    discoverEwsSettings: vi.fn<UnificaMailClient['discoverEwsSettings']>().mockResolvedValue({ status: 'notFound', endpoint: null, source: null, targetGrant: null }),
    getAccount: vi.fn<UnificaMailClient['getAccount']>().mockImplementation(async (id) => rows.find((row) => row.id === id) ?? exampleAccount()),
    createAccount: vi.fn<UnificaMailClient['createAccount']>().mockImplementation(async ({ config }) => exampleAccount({ useProviderIcon: config.useProviderIcon ?? true, syncWindow: config.syncWindow ?? null })),
    beginOAuthAccount: vi.fn<UnificaMailClient['beginOAuthAccount']>().mockResolvedValue({ sessionId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' }),
    finishOAuthAccount: vi.fn<UnificaMailClient['finishOAuthAccount']>().mockResolvedValue({ kind: 'verified', emailAddress: 'lin@outlook.com' }),
    confirmOAuthMailbox: vi.fn<UnificaMailClient['confirmOAuthMailbox']>().mockImplementation(async ({ emailAddress }) => ({ kind: 'verified', emailAddress })),
    createOAuthAccount: vi.fn<UnificaMailClient['createOAuthAccount']>().mockImplementation(async ({ profile }) => exampleAccount({ useProviderIcon: profile.useProviderIcon, syncWindow: profile.syncWindow ?? null })),
    finishOAuthReauthorization: vi.fn<UnificaMailClient['finishOAuthReauthorization']>().mockImplementation(async () => exampleAccount()),
    cancelOAuthAccount: vi.fn<UnificaMailClient['cancelOAuthAccount']>().mockResolvedValue(undefined),
    reauthorizeOAuthAccount: vi.fn<UnificaMailClient['reauthorizeOAuthAccount']>().mockResolvedValue({ sessionId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' }),
    updateConnection: vi.fn<UnificaMailClient['updateConnection']>().mockImplementation(async ({ accountId, expectedRevision }) => ({ ...(rows.find((row) => row.id === accountId) ?? exampleAccount()), revision: expectedRevision + 1 })),
    updateProfile: vi.fn<UnificaMailClient['updateProfile']>().mockImplementation(async ({ accountId, profile }) => ({ ...(rows.find((row) => row.id === accountId) ?? exampleAccount()), ...profile, useProviderIcon: profile.useProviderIcon ?? true, syncWindow: profile.syncWindow ?? null })),
    updateAccountRoute: vi.fn<UnificaMailClient['updateAccountRoute']>().mockImplementation(async ({ accountId, expectedRevision, route }) => {
      const base = rows.find((row) => row.id === accountId) ?? exampleAccount()
      const nextRoute: Account['route'] = route.kind === 'custom'
        ? {
            kind: 'custom',
            proxyKind: route.proxyKind,
            host: route.host,
            port: route.port,
            dns: route.dns,
            imageProxyDns: Boolean(route.imageProxyDns && route.confirmImageProxyDns),
            authentication: route.authentication ? { username: route.authentication.username, passwordConfigured: true, trust: 'trusted' } : null,
          }
        : { kind: route.kind }
      return { ...base, revision: expectedRevision + 1, route: nextRoute, routeRevision: base.routeRevision + 1 }
    }),
    removeAccount: vi.fn<UnificaMailClient['removeAccount']>().mockImplementation(async ({ accountId }) => ({ accountId, draftIds: [], credentialsPending: false })),
    onAccountRemoved: vi.fn<UnificaMailClient['onAccountRemoved']>().mockReturnValue(() => undefined),
    verifyAccountConnection: vi.fn<UnificaMailClient['verifyAccountConnection']>().mockImplementation(async (accountId, revision) => ({
      accountId, revision,
      imap: { status: 'verified', stage: 'complete', code: null },
      smtp: { status: 'verified', stage: 'complete', code: null },
    })),
    verifyDraftConnection: vi.fn<UnificaMailClient['verifyDraftConnection']>().mockResolvedValue({
      verificationId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      imap: { status: 'verified', stage: 'complete', code: null },
      smtp: { status: 'verified', stage: 'complete', code: null },
    }),
    openProviderHelp: vi.fn<UnificaMailClient['openProviderHelp']>().mockResolvedValue(undefined),
    listFolders: vi.fn<UnificaMailClient['listFolders']>().mockResolvedValue([]),
    createFolder: vi.fn<UnificaMailClient['createFolder']>().mockImplementation(async (accountId, name, parentId = null) => ({ id: 'new-folder', accountId, parentId, name: name.trim(), role: 'other', origin: accountId === 'local' ? 'local' : 'remote', selectable: true, countsKnown: true, unreadCount: 0, totalCount: 0, archivedCount: 0, archivedUnreadCount: 0 })),
    renameFolder: vi.fn<UnificaMailClient['renameFolder']>().mockImplementation(async (folderId, name) => ({ id: folderId, accountId: 'account-1', parentId: null, name: name.trim(), role: 'other', origin: 'remote', selectable: true, countsKnown: true, unreadCount: 0, totalCount: 0, archivedCount: 0, archivedUnreadCount: 0 })),
    deleteFolder: vi.fn<UnificaMailClient['deleteFolder']>().mockImplementation(async (folderId, strategy) => ({ folderId, deletedFolderIds: [folderId], movedMessages: 0, trashFolderId: strategy === 'moveToTrash' ? 'trash-1' : null })),
    emptyFolder: vi.fn<UnificaMailClient['emptyFolder']>().mockImplementation(async (folderId) => ({ folderId, deletedCount: 0 })),
    getFolderRoleOverrides: vi.fn<UnificaMailClient['getFolderRoleOverrides']>().mockImplementation(async (accountId) => ({
      accountId,
      roles: (['archive', 'sent', 'drafts', 'junk', 'trash'] as const).map((role) => ({
        role,
        effectiveFolderId: null,
        detectedFolderId: null,
        overrideFolderId: null,
      })),
    })),
    setFolderRoleOverride: vi.fn<UnificaMailClient['setFolderRoleOverride']>().mockImplementation(async (accountId, role, folderId = null) => ({
      accountId,
      roles: (['archive', 'sent', 'drafts', 'junk', 'trash'] as const).map((entryRole) => ({
        role: entryRole,
        effectiveFolderId: entryRole === role ? folderId : null,
        detectedFolderId: null,
        overrideFolderId: entryRole === role ? folderId : null,
      })),
    })),
    setFolderPreferences: vi.fn<UnificaMailClient['setFolderPreferences']>().mockImplementation(async (patch) => ({
      id: patch.folderId,
      accountId: 'acct-1',
      parentId: null,
      name: 'Folder',
      role: 'other',
      origin: 'remote',
      selectable: true,
      countsKnown: true,
      unreadCount: 0,
      totalCount: 0,
      archivedCount: 0,
      archivedUnreadCount: 0,
      ...(patch.pinned ? { pinnedPosition: 0 } : {}),
      ...(patch.pinnedAlias ? { pinnedAlias: patch.pinnedAlias } : {}),
      ...(patch.hidden ? { hidden: true } : {}),
      ...(patch.syncPaused ? { syncPaused: true } : {}),
    })),
    reorderPinnedFolders: vi.fn<UnificaMailClient['reorderPinnedFolders']>().mockResolvedValue(undefined),
    reorderFolders: vi.fn<UnificaMailClient['reorderFolders']>().mockResolvedValue(undefined),
    resetFolderOrder: vi.fn<UnificaMailClient['resetFolderOrder']>().mockResolvedValue(undefined),
    createLocalFolder: vi.fn<UnificaMailClient['createLocalFolder']>().mockImplementation(async (name, parentId = null) => ({ id: 'local-folder', accountId: 'local', parentId, name: name.trim(), role: 'other', origin: 'local', selectable: true, countsKnown: true, unreadCount: 0, totalCount: 0, archivedCount: 0, archivedUnreadCount: 0 })),
    renameLocalFolder: vi.fn<UnificaMailClient['renameLocalFolder']>().mockImplementation(async (folderId, name) => ({ id: folderId, accountId: 'local', parentId: null, name, role: 'other', origin: 'local', selectable: true, countsKnown: true, unreadCount: 0, totalCount: 0, archivedCount: 0, archivedUnreadCount: 0 })),
    deleteLocalFolder: vi.fn<UnificaMailClient['deleteLocalFolder']>().mockImplementation(async (folderId) => ({ folderId, movedMessages: 0, trashFolderId: 'local-trash' })),
    saveEmailsToLocal: vi.fn<UnificaMailClient['saveEmailsToLocal']>().mockImplementation(async (emailIds) => ({ copiedIds: emailIds.map(() => 'local-copy'), deletion: null })),
    importLocalMessages: vi.fn<UnificaMailClient['importLocalMessages']>().mockResolvedValue(null),
    undoLocalImport: vi.fn<UnificaMailClient['undoLocalImport']>().mockResolvedValue(0),
    exportLocalMessage: vi.fn<UnificaMailClient['exportLocalMessage']>().mockResolvedValue('cancelled'),
    exportLocalFolder: vi.fn<UnificaMailClient['exportLocalFolder']>().mockResolvedValue('cancelled'),
    listSyncStates: vi.fn<UnificaMailClient['listSyncStates']>().mockResolvedValue(rows.map((account) => exampleSyncState({ accountId: account.id, mailboxSourceId: account.mailboxSourceId }))),
    setFlag: vi.fn<UnificaMailClient['setFlag']>().mockResolvedValue('queued'),
    onFlagWriteBack: vi.fn<UnificaMailClient['onFlagWriteBack']>().mockReturnValue(() => undefined),
    deleteEmails: vi.fn<UnificaMailClient['deleteEmails']>().mockResolvedValue({ batchId: 'batch-1', undoUntil: '2099-01-01T00:00:00.000Z', permanent: false, skippedIds: [] }),
    undoDelete: vi.fn<UnificaMailClient['undoDelete']>().mockResolvedValue(undefined),
    moveEmails: vi.fn<UnificaMailClient['moveEmails']>().mockResolvedValue({ batchId: 'move-1', undoUntil: '2099-01-01T00:00:00.000Z', undoable: true, serverCopiesGone: 0, skippedIds: [] }),
    undoMove: vi.fn<UnificaMailClient['undoMove']>().mockResolvedValue(undefined),
    getVerificationCode: vi.fn<UnificaMailClient['getVerificationCode']>().mockImplementation(async (emailId) => ({ emailId, state: 'notFound', code: null, recognitionId: null })),
    copyVerificationCode: vi.fn<UnificaMailClient['copyVerificationCode']>().mockImplementation(async (emailId) => ({ emailId, accountId: rows[0]?.id ?? 'account', cleanup: 'disabled', deletion: null })),
    undoVerificationCodeDelete: vi.fn<UnificaMailClient['undoVerificationCodeDelete']>().mockResolvedValue(undefined),
    onVerificationCodeCopied: vi.fn<UnificaMailClient['onVerificationCodeCopied']>().mockReturnValue(() => undefined),
    onVerificationCodeChanged: vi.fn<UnificaMailClient['onVerificationCodeChanged']>().mockReturnValue(() => undefined),
    archiveEmails: vi.fn<UnificaMailClient['archiveEmails']>().mockResolvedValue({ processedCount: 1, changedCount: 1, undoToken: 'archive-1', skippedIds: [] }),
    archiveInboxCategory: vi.fn<UnificaMailClient['archiveInboxCategory']>().mockResolvedValue({ processedCount: 0, changedCount: 0, undoToken: null, skippedIds: [] }),
    unarchiveEmails: vi.fn<UnificaMailClient['unarchiveEmails']>().mockResolvedValue({ processedCount: 1, changedCount: 1, undoToken: 'unarchive-1', skippedIds: [] }),
    setFlags: vi.fn<UnificaMailClient['setFlags']>().mockImplementation(async (emailIds) => ({ results: emailIds.map((emailId) => ({ emailId, outcome: 'queued' as const, code: null })) })),
    markScopeRead: vi.fn<UnificaMailClient['markScopeRead']>().mockResolvedValue({ changedCount: 0 }),
    selectEmails: vi.fn<UnificaMailClient['selectEmails']>().mockResolvedValue({ items: [], truncated: false }),
    listSenderRules: vi.fn<UnificaMailClient['listSenderRules']>().mockResolvedValue({ rules: [], ownAddresses: [] }),
    setSenderRule: vi.fn<UnificaMailClient['setSenderRule']>().mockResolvedValue({ isPriority: false, isBlocked: false }),
    listContactAggregations: vi.fn<UnificaMailClient['listContactAggregations']>().mockResolvedValue([]),
    setContactAggregation: vi.fn<UnificaMailClient['setContactAggregation']>().mockResolvedValue([]),
    renameContactAggregation: vi.fn<UnificaMailClient['renameContactAggregation']>().mockImplementation(async (address, customName, senderName) => ({
      address: address.trim().toLowerCase(),
      name: senderName?.trim() || null,
      senderName: senderName?.trim() || undefined,
      customName: customName?.trim() || undefined,
      displayName: customName?.trim() || senderName?.trim() || address.trim().toLowerCase(),
      multiSenderAddress: false,
      messageCount: 0,
      latestReceivedAt: null,
      createdAt: '2026-10-18T00:00:00.000Z',
    })),
    inspectContactAggregation: vi.fn<UnificaMailClient['inspectContactAggregation']>().mockImplementation(async (address) => ({
      address: address.trim().toLowerCase(),
      distinctSenderNames: [],
      distinctSenderCount: 0,
      isSharedAddress: false,
      existingSubRuleCount: 0,
      hasAddressRule: false,
    })),
    suggestContacts: vi.fn<UnificaMailClient['suggestContacts']>().mockResolvedValue([]),
    undoArchive: vi.fn<UnificaMailClient['undoArchive']>().mockResolvedValue(undefined),
    snoozeEmails: vi.fn<UnificaMailClient['snoozeEmails']>().mockResolvedValue({ processedCount: 1, changedCount: 1, undoToken: 'snooze-1', skippedIds: [] }),
    unsnoozeEmails: vi.fn<UnificaMailClient['unsnoozeEmails']>().mockResolvedValue({ processedCount: 1, changedCount: 1, undoToken: 'unsnooze-1', skippedIds: [] }),
    undoSnooze: vi.fn<UnificaMailClient['undoSnooze']>().mockResolvedValue(undefined),
    acknowledgeSnooze: vi.fn<UnificaMailClient['acknowledgeSnooze']>().mockResolvedValue(undefined),
    onSnoozeDue: vi.fn<UnificaMailClient['onSnoozeDue']>().mockReturnValue(() => undefined),
    onMailStateChanged: vi.fn<UnificaMailClient['onMailStateChanged']>().mockReturnValue(() => undefined),
    onDeletions: vi.fn<UnificaMailClient['onDeletions']>().mockReturnValue(() => undefined),
    onMoves: vi.fn<UnificaMailClient['onMoves']>().mockReturnValue(() => undefined),
    refreshSync: vi.fn<UnificaMailClient['refreshSync']>().mockResolvedValue(undefined),
    listBackfillTasks: vi.fn<UnificaMailClient['listBackfillTasks']>().mockResolvedValue([]),
    loadOlderFolder: vi.fn<UnificaMailClient['loadOlderFolder']>().mockResolvedValue([]),
    controlBackfill: vi.fn<UnificaMailClient['controlBackfill']>().mockResolvedValue([]),
    onBackfill: vi.fn<UnificaMailClient['onBackfill']>().mockReturnValue(() => undefined),
    getAvatar: vi.fn<UnificaMailClient['getAvatar']>().mockResolvedValue(null),
    saveAttachmentArchive: vi.fn<UnificaMailClient['saveAttachmentArchive']>().mockResolvedValue({
      status: 'saved',
      revealToken: 'reveal-archive-1',
      usedDefaultDirectory: false,
      fallbackFromMissingDirectory: false,
    }),
    saveAttachment: vi.fn<UnificaMailClient['saveAttachment']>().mockResolvedValue({
      status: 'saved',
      revealToken: 'reveal-file-1',
      usedDefaultDirectory: false,
      fallbackFromMissingDirectory: false,
    }),
    attachmentImagePreview: vi.fn<NonNullable<UnificaMailClient['attachmentImagePreview']>>().mockResolvedValue(
      new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]).buffer,
    ),
    bodyImagePreview: vi.fn<NonNullable<UnificaMailClient['bodyImagePreview']>>().mockResolvedValue(
      new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]).buffer,
    ),
    copyBodyImage: vi.fn<NonNullable<UnificaMailClient['copyBodyImage']>>().mockResolvedValue(undefined),
    saveBodyImage: vi.fn<NonNullable<UnificaMailClient['saveBodyImage']>>().mockResolvedValue({
      status: 'saved',
      revealToken: 'reveal-body-image',
      usedDefaultDirectory: false,
      fallbackFromMissingDirectory: false,
    }),
    copyBodyImageUrl: vi.fn<NonNullable<UnificaMailClient['copyBodyImageUrl']>>().mockResolvedValue(undefined),
    revealSavedAttachment: vi.fn<UnificaMailClient['revealSavedAttachment']>().mockResolvedValue(undefined),
    clearImageCache: vi.fn<UnificaMailClient['clearImageCache']>().mockResolvedValue(undefined),
    translationStatus: vi.fn<UnificaMailClient['translationStatus']>().mockImplementation(async (emailId) => ({ emailId, targetLanguage: 'en', detectedLanguage: null, detectionReliable: false, suggested: false, autoTranslate: false, translation: null })),
    translateEmail: vi.fn<UnificaMailClient['translateEmail']>().mockRejectedValue(new Error('not configured')),
    cancelTranslation: vi.fn<UnificaMailClient['cancelTranslation']>().mockResolvedValue(undefined),
    clearTranslation: vi.fn<UnificaMailClient['clearTranslation']>().mockResolvedValue(undefined),
    clearTranslations: vi.fn<UnificaMailClient['clearTranslations']>().mockResolvedValue(undefined),
    translationCacheStats: vi.fn<UnificaMailClient['translationCacheStats']>().mockResolvedValue({ count: 0, bytes: 0 }),
    translationKeys: vi.fn<UnificaMailClient['translationKeys']>().mockResolvedValue([]),
    setTranslationKey: vi.fn<UnificaMailClient['setTranslationKey']>().mockResolvedValue([]),
    removeTranslationKey: vi.fn<UnificaMailClient['removeTranslationKey']>().mockResolvedValue([]),
    translationProxyPassword: vi.fn<UnificaMailClient['translationProxyPassword']>().mockResolvedValue({ configured: false }),
    setTranslationProxyPassword: vi.fn<UnificaMailClient['setTranslationProxyPassword']>().mockResolvedValue({ configured: true }),
    removeTranslationProxyPassword: vi.fn<UnificaMailClient['removeTranslationProxyPassword']>().mockResolvedValue({ configured: false }),
    testTranslation: vi.fn<UnificaMailClient['testTranslation']>().mockRejectedValue(new Error('not configured')),
    aiState: vi.fn<UnificaMailClient['aiState']>().mockResolvedValue({ connections: [], defaultModel: null, translationModel: null, route: { kind: 'direct' }, proxyPasswordSet: false }),
    aiSaveConnection: vi.fn<UnificaMailClient['aiSaveConnection']>().mockRejectedValue(new Error('not configured')),
    aiRemoveConnection: vi.fn<UnificaMailClient['aiRemoveConnection']>().mockRejectedValue(new Error('not configured')),
    aiSaveModel: vi.fn<UnificaMailClient['aiSaveModel']>().mockRejectedValue(new Error('not configured')),
    aiRemoveModel: vi.fn<UnificaMailClient['aiRemoveModel']>().mockRejectedValue(new Error('not configured')),
    aiSetDefaultModel: vi.fn<UnificaMailClient['aiSetDefaultModel']>().mockRejectedValue(new Error('not configured')),
    aiSetTranslationModel: vi.fn<UnificaMailClient['aiSetTranslationModel']>().mockRejectedValue(new Error('not configured')),
    aiSetRoute: vi.fn<UnificaMailClient['aiSetRoute']>().mockRejectedValue(new Error('not configured')),
    aiSetProxyPassword: vi.fn<UnificaMailClient['aiSetProxyPassword']>().mockRejectedValue(new Error('not configured')),
    aiRemoveProxyPassword: vi.fn<UnificaMailClient['aiRemoveProxyPassword']>().mockRejectedValue(new Error('not configured')),
    aiCatalog: vi.fn<UnificaMailClient['aiCatalog']>().mockResolvedValue({ providers: [], updatedAt: null, stale: false, refreshError: null }),
    aiListModels: vi.fn<UnificaMailClient['aiListModels']>().mockResolvedValue([]),
    aiTest: vi.fn<UnificaMailClient['aiTest']>().mockRejectedValue(new Error('not configured')),
    aiProviderIcon: vi.fn<UnificaMailClient['aiProviderIcon']>().mockResolvedValue(null),
    onSyncState: vi.fn<UnificaMailClient['onSyncState']>().mockReturnValue(() => undefined),
    onResync: vi.fn<UnificaMailClient['onResync']>().mockReturnValue(() => undefined),
    listEmails: vi.fn<UnificaMailClient['listEmails']>().mockResolvedValue({ items: [], nextCursor: null, coverage: { headersComplete: true, bodiesComplete: true, indexedBodies: 0, syncedAfter: null, syncedBefore: null, windowCapped: false, historyReachedEnd: false } }),
    listMailTags: vi.fn<UnificaMailClient['listMailTags']>().mockResolvedValue([]),
    createMailTag: vi.fn<UnificaMailClient['createMailTag']>().mockImplementation(async (request) => ({
      id: 'tag-1',
      name: request.name,
      color: request.color,
      sortOrder: 0,
      unreadCount: 0,
      totalCount: 0,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    })),
    updateMailTag: vi.fn<UnificaMailClient['updateMailTag']>().mockImplementation(async (request) => ({
      id: request.id,
      name: request.name ?? 'Tag',
      color: request.color ?? '#2563eb',
      sortOrder: 0,
      unreadCount: 0,
      totalCount: 0,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    })),
    deleteMailTag: vi.fn<UnificaMailClient['deleteMailTag']>().mockResolvedValue(undefined),
    reorderMailTags: vi.fn<UnificaMailClient['reorderMailTags']>().mockResolvedValue([]),
    setEmailTags: vi.fn<UnificaMailClient['setEmailTags']>().mockImplementation(async (request) => ({
      changedCount: request.emailIds.length,
      processedCount: request.emailIds.length,
      skippedIds: [],
    })),
    getMailOverview: vi.fn<UnificaMailClient['getMailOverview']>().mockResolvedValue({ newMail: { total: 0, accounts: [], latest: [], senders: [] }, starredUnread: 0, unreadSenders: [], verificationCodes: [], codeCandidates: [], recentAttachments: [], generatedAt: new Date(0).toISOString() }),
    getEmail: vi.fn<UnificaMailClient['getEmail']>().mockRejectedValue(new Error('not found')),
    getConversation: vi.fn<UnificaMailClient['getConversation']>().mockRejectedValue(new Error('not found')),
    fetchBody: vi.fn<UnificaMailClient['fetchBody']>().mockRejectedValue(new Error('unavailable')),
    requestPreviews: vi.fn<UnificaMailClient['requestPreviews']>().mockResolvedValue(undefined),
    onEmailPreviews: vi.fn<UnificaMailClient['onEmailPreviews']>().mockReturnValue(() => undefined),
    prepareBody: vi.fn<UnificaMailClient['prepareBody']>().mockResolvedValue({ documentToken: 'test-document' }),
    releaseBody: vi.fn<UnificaMailClient['releaseBody']>().mockResolvedValue(undefined),
    bodyDelivered: vi.fn<UnificaMailClient['bodyDelivered']>().mockResolvedValue(true),
    imageStatus: vi.fn<UnificaMailClient['imageStatus']>().mockResolvedValue([]),
    retryImages: vi.fn<UnificaMailClient['retryImages']>().mockResolvedValue({ documentToken: 'retry-document' }),
    bodyLinks: vi.fn<UnificaMailClient['bodyLinks']>().mockImplementation(async (_id, documentToken) => ({ documentToken, links: [] })),
    requestLink: vi.fn<UnificaMailClient['requestLink']>().mockResolvedValue(undefined),
    openLink: vi.fn<UnificaMailClient['openLink']>().mockResolvedValue({ mailto: null }),
    copyLink: vi.fn<NonNullable<UnificaMailClient['copyLink']>>().mockResolvedValue({ kind: 'web' }),
    openContextLink: vi.fn<NonNullable<UnificaMailClient['openContextLink']>>().mockResolvedValue({ mailto: null }),
    linkKind: vi.fn<NonNullable<UnificaMailClient['linkKind']>>().mockResolvedValue({ kind: 'web' }),
    onLinkRequest: vi.fn<UnificaMailClient['onLinkRequest']>().mockReturnValue(() => undefined),
    getCalendarItems: vi.fn<UnificaMailClient['getCalendarItems']>().mockResolvedValue([]),
    listDocumentActions: vi.fn<UnificaMailClient['listDocumentActions']>().mockImplementation(async (_id, documentToken) => ({ documentToken, items: [] })),
    onActionItemRequest: vi.fn<UnificaMailClient['onActionItemRequest']>().mockReturnValue(() => undefined),
    setActionItemStatus: vi.fn<UnificaMailClient['setActionItemStatus']>().mockResolvedValue(undefined),
    openActionItemCalendar: vi.fn<UnificaMailClient['openActionItemCalendar']>().mockResolvedValue('saved'),
    saveActionItemIcs: vi.fn<UnificaMailClient['saveActionItemIcs']>().mockResolvedValue('saved'),
    copyActionItemText: vi.fn<UnificaMailClient['copyActionItemText']>().mockResolvedValue(undefined),
    getActionItemCapabilities: vi.fn<UnificaMailClient['getActionItemCapabilities']>().mockResolvedValue({ calendarWrite: false, remindersWrite: false }),
    addActionItemNative: vi.fn<UnificaMailClient['addActionItemNative']>().mockResolvedValue('unsupported'),
    openCalendarPrivacySettings: vi.fn<UnificaMailClient['openCalendarPrivacySettings']>().mockResolvedValue(undefined),
    getSettings: vi.fn<UnificaMailClient['getSettings']>().mockImplementation(async () => settingsSnapshot()),
    listSystemFonts: vi.fn<UnificaMailClient['listSystemFonts']>().mockResolvedValue([
      { family: 'Georgia', label: 'Georgia' },
      { family: 'Menlo', label: 'Menlo' },
      { family: 'Noto Serif SC', label: 'Noto Serif SC' },
      { family: 'PingFang SC', label: 'PingFang SC (simplificado)' },
    ]),
    updateSettings: vi.fn<UnificaMailClient['updateSettings']>().mockImplementation(async (patch) => {
      preferences = {
        ...preferences,
        ...patch,
        general: patch.general ? { ...patch.general, downloadDirectory: preferences.general.downloadDirectory } : preferences.general,
        layout: { ...preferences.layout, ...patch.layout },
        profiles: mergeMockProfiles(preferences.profiles, patch.profiles),
      }
      settingsRevision += 1
      return settingsSnapshot()
    }),
    networkProxyPassword: vi.fn<UnificaMailClient['networkProxyPassword']>().mockImplementation(async () => ({ configured: networkProxyPasswordConfigured })),
    setNetworkProxyPassword: vi.fn<UnificaMailClient['setNetworkProxyPassword']>().mockImplementation(async () => {
      networkProxyPasswordConfigured = true
      return { configured: true }
    }),
    removeNetworkProxyPassword: vi.fn<UnificaMailClient['removeNetworkProxyPassword']>().mockImplementation(async () => {
      networkProxyPasswordConfigured = false
      return { configured: false }
    }),
    testNetworkRoute: vi.fn<UnificaMailClient['testNetworkRoute']>().mockImplementation(async (request) => ({
      ok: true,
      targetHost: 'github.com',
      targetPort: 443,
      checkedSystemProxy: request.kind === 'system',
      detectedSystemProxy: null,
      steps: request.kind === 'system'
        ? [{ step: 'targetConnect', status: 'passed', durationMs: 36, failure: null, httpStatus: null }]
        : [
            { step: 'proxyConnect', status: 'passed', durationMs: 3, failure: null, httpStatus: null },
            { step: 'targetConnect', status: 'passed', durationMs: 95, failure: null, httpStatus: null },
          ],
    })),
    pickDownloadDirectory: vi.fn<UnificaMailClient['pickDownloadDirectory']>().mockImplementation(async () => {
      const hadDirectory = Boolean(preferences.general.downloadDirectory)
      preferences = {
        ...preferences,
        general: {
          ...preferences.general,
          downloadDirectory: '/Users/test/Downloads',
          askDownloadLocation: hadDirectory ? preferences.general.askDownloadLocation : false,
        },
      }
      settingsRevision += 1
      return settingsSnapshot()
    }),
    clearDownloadDirectory: vi.fn<UnificaMailClient['clearDownloadDirectory']>().mockImplementation(async () => {
      preferences = {
        ...preferences,
        general: {
          ...preferences.general,
          downloadDirectory: null,
          askDownloadLocation: true,
        },
      }
      settingsRevision += 1
      return settingsSnapshot()
    }),
    onSettingsChanged: vi.fn<UnificaMailClient['onSettingsChanged']>().mockImplementation(async () => () => undefined),
    testNotification: vi.fn<UnificaMailClient['testNotification']>().mockResolvedValue(undefined),
    previewSound: vi.fn<UnificaMailClient['previewSound']>().mockResolvedValue(undefined),
    onNotificationOpen: vi.fn<UnificaMailClient['onNotificationOpen']>().mockReturnValue(() => undefined),
    createDraft: vi.fn<UnificaMailClient['createDraft']>().mockRejectedValue(new Error('unused')),
    createDraftFrom: vi.fn<UnificaMailClient['createDraftFrom']>().mockRejectedValue(new Error('unused')),
    listDrafts: vi.fn<UnificaMailClient['listDrafts']>().mockResolvedValue([]),
    getDraft: vi.fn<UnificaMailClient['getDraft']>().mockRejectedValue(new Error('unused')),
    prepareDraftBody: vi.fn<UnificaMailClient['prepareDraftBody']>().mockResolvedValue({ documentToken: 'test-draft-document' }),
    updateDraft: vi.fn<UnificaMailClient['updateDraft']>().mockRejectedValue(new Error('unused')),
    deleteDraft: vi.fn<UnificaMailClient['deleteDraft']>().mockResolvedValue(undefined),
    addAttachments: vi.fn<UnificaMailClient['addAttachments']>().mockResolvedValue(null),
    addDroppedAttachments: vi.fn<UnificaMailClient['addDroppedAttachments']>().mockResolvedValue(null),
    addInlineImages: vi.fn<UnificaMailClient['addInlineImages']>().mockResolvedValue(null),
    addInlineImageBytes: vi.fn<UnificaMailClient['addInlineImageBytes']>().mockRejectedValue(new Error('unused')),
    inlineImagePreview: vi.fn<UnificaMailClient['inlineImagePreview']>().mockRejectedValue(new Error('unused')),
    listIdentities: vi.fn<UnificaMailClient['listIdentities']>().mockResolvedValue([]),
    saveIdentity: vi.fn<UnificaMailClient['saveIdentity']>().mockResolvedValue([]),
    saveIdentitySmtp: vi.fn<UnificaMailClient['saveIdentitySmtp']>().mockResolvedValue([]),
    removeIdentitySmtp: vi.fn<UnificaMailClient['removeIdentitySmtp']>().mockResolvedValue([]),
    verifyIdentitySmtp: vi.fn<UnificaMailClient['verifyIdentitySmtp']>().mockResolvedValue({ status: 'verified', stage: 'complete', code: null }),
    saveIdentityPrimary: vi.fn<UnificaMailClient['saveIdentityPrimary']>().mockResolvedValue([]),
    listIdentitySuggestions: vi.fn<UnificaMailClient['listIdentitySuggestions']>().mockResolvedValue([]),
    dismissIdentitySuggestion: vi.fn<UnificaMailClient['dismissIdentitySuggestion']>().mockResolvedValue([]),
    deleteIdentity: vi.fn<UnificaMailClient['deleteIdentity']>().mockResolvedValue([]),
    setDefaultIdentity: vi.fn<UnificaMailClient['setDefaultIdentity']>().mockResolvedValue([]),
    onIdentitiesChanged: vi.fn<UnificaMailClient['onIdentitiesChanged']>().mockReturnValue(() => undefined),
    openPgpState: vi.fn<UnificaMailClient['openPgpState']>().mockResolvedValue({ keys: [], ownAddresses: [], senderKeys: [] }),
    previewOpenPgpImport: vi.fn<UnificaMailClient['previewOpenPgpImport']>().mockResolvedValue({ candidates: [], skipped: 0 }),
    importOpenPgpKeys: vi.fn<UnificaMailClient['importOpenPgpKeys']>().mockResolvedValue({ outcomes: [], state: { keys: [], ownAddresses: [], senderKeys: [] } }),
    deleteOpenPgpKey: vi.fn<UnificaMailClient['deleteOpenPgpKey']>().mockResolvedValue({ keys: [], ownAddresses: [], senderKeys: [] }),
    exportOpenPgpPublicKey: vi.fn<UnificaMailClient['exportOpenPgpPublicKey']>().mockResolvedValue(''),
    decryptOpenPgpMessage: vi.fn<UnificaMailClient['decryptOpenPgpMessage']>().mockResolvedValue({ status: 'notEncrypted' }),
    prepareOpenPgpBody: vi.fn<UnificaMailClient['prepareOpenPgpBody']>().mockResolvedValue({ documentToken: 'openpgp-token' }),
    generateOpenPgpKey: vi.fn<UnificaMailClient['generateOpenPgpKey']>().mockResolvedValue({ fingerprint: '', state: { keys: [], ownAddresses: [], senderKeys: [] } }),
    setOpenPgpExpiry: vi.fn<UnificaMailClient['setOpenPgpExpiry']>().mockResolvedValue({ keys: [], ownAddresses: [], senderKeys: [] }),
    revokeOpenPgpKey: vi.fn<UnificaMailClient['revokeOpenPgpKey']>().mockResolvedValue({ keys: [], ownAddresses: [], senderKeys: [] }),
    setOpenPgpSenderDefaults: vi.fn<UnificaMailClient['setOpenPgpSenderDefaults']>().mockResolvedValue({ keys: [], ownAddresses: [], senderKeys: [] }),
    lookupOpenPgpKey: vi.fn<UnificaMailClient['lookupOpenPgpKey']>().mockResolvedValue({ status: 'notFound' }),
    saveOpenPgpSecretKeyBackup: vi.fn<UnificaMailClient['saveOpenPgpSecretKeyBackup']>().mockResolvedValue({ status: 'downloaded' }),
    openPgpComposeStatus: vi.fn<UnificaMailClient['openPgpComposeStatus']>().mockResolvedValue({ senderKey: null, encryptByDefault: false, signByDefault: false, recipients: [] }),
    saveOpenPgpAttachment: vi.fn<UnificaMailClient['saveOpenPgpAttachment']>().mockResolvedValue({
      status: 'saved',
      revealToken: 'reveal-decrypted-1',
      usedDefaultDirectory: false,
      fallbackFromMissingDirectory: false,
    }),
    setOpenPgpSenderKey: vi.fn<UnificaMailClient['setOpenPgpSenderKey']>().mockResolvedValue({ keys: [], ownAddresses: [], senderKeys: [] }),
    listSignatures: vi.fn<UnificaMailClient['listSignatures']>().mockResolvedValue({ signatures: [], accountDefaults: [] }),
    saveSignature: vi.fn<UnificaMailClient['saveSignature']>().mockResolvedValue({ signatures: [], accountDefaults: [] }),
    deleteSignature: vi.fn<UnificaMailClient['deleteSignature']>().mockResolvedValue({ signatures: [], accountDefaults: [] }),
    setDefaultSignature: vi.fn<UnificaMailClient['setDefaultSignature']>().mockResolvedValue({ signatures: [], accountDefaults: [] }),
    setAccountDefaultSignature: vi.fn<UnificaMailClient['setAccountDefaultSignature']>().mockResolvedValue({ signatures: [], accountDefaults: [] }),
    addSignatureImages: vi.fn<UnificaMailClient['addSignatureImages']>().mockResolvedValue(null),
    addSignatureImageBytes: vi.fn<UnificaMailClient['addSignatureImageBytes']>().mockRejectedValue(new Error('unused')),
    signatureImagePreview: vi.fn<UnificaMailClient['signatureImagePreview']>().mockRejectedValue(new Error('unused')),
    onSignaturesChanged: vi.fn<UnificaMailClient['onSignaturesChanged']>().mockReturnValue(() => undefined),
    applyDraftSignature: vi.fn<UnificaMailClient['applyDraftSignature']>().mockRejectedValue(new Error('unused')),
    listTemplates: vi.fn<UnificaMailClient['listTemplates']>().mockResolvedValue({ templates: [], defaults: [], accountDefaults: [] }),
    saveTemplate: vi.fn<UnificaMailClient['saveTemplate']>().mockResolvedValue({ templates: [], defaults: [], accountDefaults: [] }),
    saveTemplateFromDraft: vi.fn<UnificaMailClient['saveTemplateFromDraft']>().mockResolvedValue({ templates: [], defaults: [], accountDefaults: [] }),
    deleteTemplate: vi.fn<UnificaMailClient['deleteTemplate']>().mockResolvedValue({ templates: [], defaults: [], accountDefaults: [] }),
    setDefaultTemplate: vi.fn<UnificaMailClient['setDefaultTemplate']>().mockResolvedValue({ templates: [], defaults: [], accountDefaults: [] }),
    setAccountDefaultTemplate: vi.fn<UnificaMailClient['setAccountDefaultTemplate']>().mockResolvedValue({ templates: [], defaults: [], accountDefaults: [] }),
    templateImagePreview: vi.fn<UnificaMailClient['templateImagePreview']>().mockRejectedValue(new Error('unused')),
    addTemplateAttachments: vi.fn<UnificaMailClient['addTemplateAttachments']>().mockResolvedValue(null),
    onTemplatesChanged: vi.fn<UnificaMailClient['onTemplatesChanged']>().mockReturnValue(() => undefined),
    applyDraftTemplate: vi.fn<UnificaMailClient['applyDraftTemplate']>().mockRejectedValue(new Error('unused')),
    removeAttachment: vi.fn<UnificaMailClient['removeAttachment']>().mockRejectedValue(new Error('unused')),
    attachmentPolicy: vi.fn<UnificaMailClient['attachmentPolicy']>().mockResolvedValue({ maxTotalBytes: 20 * 1024 * 1024, maxCount: 20, serverLimitMb: null }),
    onFilesDropped: vi.fn<UnificaMailClient['onFilesDropped']>().mockReturnValue(() => undefined),
    queueSend: vi.fn<UnificaMailClient['queueSend']>().mockRejectedValue(new Error('unused')),
    listOutbox: vi.fn<UnificaMailClient['listOutbox']>().mockResolvedValue([]),
    getOutbox: vi.fn<UnificaMailClient['getOutbox']>().mockRejectedValue(new Error('unused')),
    cancelOutbox: vi.fn<UnificaMailClient['cancelOutbox']>().mockRejectedValue(new Error('unused')),
    deleteFailedOutbox: vi.fn<UnificaMailClient['deleteFailedOutbox']>().mockRejectedValue(new Error('unused')),
    deleteOutbox: vi.fn<UnificaMailClient['deleteOutbox']>().mockRejectedValue(new Error('unused')),
    sendOutboxNow: vi.fn<UnificaMailClient['sendOutboxNow']>().mockRejectedValue(new Error('unused')),
    retryOutboxNow: vi.fn<UnificaMailClient['retryOutboxNow']>().mockRejectedValue(new Error('unused')),
    retrySentCopy: vi.fn<UnificaMailClient['retrySentCopy']>().mockRejectedValue(new Error('unused')),
    removeLocalCopy: vi.fn<UnificaMailClient['removeLocalCopy']>().mockRejectedValue(new Error('unused')),
    resolveUnknown: vi.fn<UnificaMailClient['resolveUnknown']>().mockRejectedValue(new Error('unused')),
    openComposer: vi.fn<UnificaMailClient['openComposer']>().mockResolvedValue(undefined),
    focusComposer: vi.fn<UnificaMailClient['focusComposer']>().mockResolvedValue(false),
    setInlineComposer: vi.fn<UnificaMailClient['setInlineComposer']>().mockResolvedValue(undefined),
    closeComposer: vi.fn<UnificaMailClient['closeComposer']>().mockResolvedValue(undefined),
    cancelComposerClose: vi.fn<UnificaMailClient['cancelComposerClose']>().mockResolvedValue(undefined),
    onOutbox: vi.fn<UnificaMailClient['onOutbox']>().mockReturnValue(() => undefined),
    onSentCopiesChanged: vi.fn<UnificaMailClient['onSentCopiesChanged']>().mockReturnValue(() => undefined),
    onDrafts: vi.fn<UnificaMailClient['onDrafts']>().mockReturnValue(() => undefined),
    onAppClosing: vi.fn<UnificaMailClient['onAppClosing']>().mockReturnValue(() => undefined),
    onAppCloseCancelled: vi.fn<UnificaMailClient['onAppCloseCancelled']>().mockReturnValue(() => undefined),
    onComposerCloseRequested: vi.fn<UnificaMailClient['onComposerCloseRequested']>().mockReturnValue(() => undefined),
    getUpdateState: vi.fn<UnificaMailClient['getUpdateState']>().mockResolvedValue({ canInstall: true, phase: 'idle' }),
    acknowledgeUpdateInstalled: vi.fn<UnificaMailClient['acknowledgeUpdateInstalled']>().mockResolvedValue(undefined),
    checkForUpdates: vi.fn<UnificaMailClient['checkForUpdates']>().mockResolvedValue({ canInstall: true, phase: 'idle' }),
    downloadUpdate: vi.fn<UnificaMailClient['downloadUpdate']>().mockResolvedValue({ canInstall: true, phase: 'idle' }),
    cancelUpdate: vi.fn<UnificaMailClient['cancelUpdate']>().mockResolvedValue({ canInstall: true, phase: 'available', version: '0.2.0', current: '0.1.0', notes: null, date: null }),
    restartToUpdate: vi.fn<UnificaMailClient['restartToUpdate']>().mockResolvedValue({ canInstall: true, phase: 'ready', version: '0.2.0', current: '0.1.0', notes: null, date: null }),
    openExternalLink: vi.fn<UnificaMailClient['openExternalLink']>().mockResolvedValue(undefined),
    getMcpStatus: vi.fn<UnificaMailClient['getMcpStatus']>().mockResolvedValue({ state: 'off' }),
    setMcpEnabled: vi.fn<UnificaMailClient['setMcpEnabled']>().mockImplementation(async (enabled) => {
      preferences = {
        ...preferences,
        mcp: { ...preferences.mcp, enabled, ...(enabled ? {} : { allowTrash: false }) },
      }
      settingsRevision += 1
      return enabled ? { state: 'running', clients: [] } : { state: 'off' }
    }),
    setMcpAllowTrash: vi.fn<UnificaMailClient['setMcpAllowTrash']>().mockImplementation(async (allowTrash) => {
      if (allowTrash && !preferences.mcp.enabled) {
        throw new UnificaMailClientError({ code: 'conflict', message: '', field: null })
      }
      preferences = { ...preferences, mcp: { ...preferences.mcp, allowTrash } }
      settingsRevision += 1
      return preferences.mcp.enabled ? { state: 'running', clients: [] } : { state: 'off' }
    }),
    getMcpClientConfig: vi.fn<UnificaMailClient['getMcpClientConfig']>().mockResolvedValue({ command: '/opt/UnificaMail/unificamail-mcp', args: ['--discovery', '/data/mcp-discovery.json'], display: { command: '/opt/UnificaMail/unificamail-mcp', discovery: '~/data/mcp-discovery.json' } }),
    getMcpAgents: vi.fn<UnificaMailClient['getMcpAgents']>().mockImplementation(async () => structuredClone(mcpAgents)),
    setupMcpAgent: vi.fn<UnificaMailClient['setupMcpAgent']>().mockImplementation(async (id, replace = false) => {
      const agent = mcpAgents.find((item) => item.id === id)!
      if (!agent.available) return { state: 'unavailable', agent: structuredClone(agent) }
      if (agent.method === 'deeplink') return { state: 'handoff', agent: structuredClone(agent) }
      if (agent.configuration === 'conflict' && !replace) return { state: 'conflict', agent: structuredClone(agent) }
      const state = agent.configuration === 'configured' ? 'unchanged' : 'configured'
      mcpAgents = mcpAgents.map((item) => item.id === id ? { ...item, configuration: 'configured' } : item)
      return { state, agent: structuredClone(mcpAgents.find((item) => item.id === id)!) }
    }),
    removeMcpAgent: vi.fn<UnificaMailClient['removeMcpAgent']>().mockImplementation(async (id) => {
      mcpAgents = mcpAgents.map((item) => item.id === id ? { ...item, configuration: 'missing' } : item)
      return { state: 'removed', agent: structuredClone(mcpAgents.find((item) => item.id === id)!) }
    }),
    diagnoseMcp: vi.fn<UnificaMailClient['diagnoseMcp']>().mockResolvedValue({ ok: true, code: 'ready', toolCount: 25 }),
    reportUiFailure: vi.fn<UnificaMailClient['reportUiFailure']>().mockResolvedValue(undefined),
    onMcpStatus: vi.fn<UnificaMailClient['onMcpStatus']>().mockReturnValue(() => undefined),
    assistantStart: vi.fn<UnificaMailClient['assistantStart']>(),
    assistantCancel: vi.fn<UnificaMailClient['assistantCancel']>().mockResolvedValue(undefined),
    assistantSnapshot: vi.fn<UnificaMailClient['assistantSnapshot']>(),
    assistantRespond: vi.fn<UnificaMailClient['assistantRespond']>().mockResolvedValue(undefined),
    assistantGrantConsent: vi.fn<UnificaMailClient['assistantGrantConsent']>().mockResolvedValue({ connectionId: '00000000-0000-4000-8000-0000000000a1', baseUrl: 'https://api.example.test/v1' }),
    assistantRevokeConsent: vi.fn<UnificaMailClient['assistantRevokeConsent']>().mockResolvedValue(undefined),
    onAssistantEvent: vi.fn<UnificaMailClient['onAssistantEvent']>().mockReturnValue(() => undefined),
    assistantListConversations: vi.fn<UnificaMailClient['assistantListConversations']>().mockResolvedValue({ items: [], nextCursor: null }),
    assistantGetConversation: vi.fn<UnificaMailClient['assistantGetConversation']>().mockRejectedValue(new Error('no conversation')),
    assistantDeleteConversation: vi.fn<UnificaMailClient['assistantDeleteConversation']>().mockResolvedValue(undefined),
    assistantClearConversations: vi.fn<UnificaMailClient['assistantClearConversations']>().mockResolvedValue(undefined),
    assistantEmailSummary: vi.fn<UnificaMailClient['assistantEmailSummary']>().mockResolvedValue(null),
    assistantEmailActionItems: vi.fn<UnificaMailClient['assistantEmailActionItems']>().mockResolvedValue(null),
    assistantClearEmailSummaries: vi.fn<UnificaMailClient['assistantClearEmailSummaries']>().mockResolvedValue(0),
    composeAssistState: vi.fn<UnificaMailClient['composeAssistState']>().mockResolvedValue({ usable: false, consented: false, service: '' }),
    composeAssistGrantConsent: vi.fn<UnificaMailClient['composeAssistGrantConsent']>().mockResolvedValue({ connectionId: 'c1', baseUrl: 'https://api.example.test/v1' }),
    composeAssistStart: vi.fn<UnificaMailClient['composeAssistStart']>().mockRejectedValue(new Error('no compose run')),
    composeAssistCancel: vi.fn<UnificaMailClient['composeAssistCancel']>().mockResolvedValue(undefined),
    composeAssistSnapshot: vi.fn<UnificaMailClient['composeAssistSnapshot']>().mockRejectedValue(new Error('no compose run')),
    onAssistantConversationsChanged: vi.fn<UnificaMailClient['onAssistantConversationsChanged']>().mockReturnValue(() => undefined),
    onUpdateState: vi.fn<UnificaMailClient['onUpdateState']>().mockReturnValue(() => undefined),
    e2eeSyncStatus: vi.fn<UnificaMailClient['e2eeSyncStatus']>().mockResolvedValue({
      phase: 'unconfigured',
      autoSync: true,
      categories: { accounts: true, secrets: false, composeAssets: true, organize: true, preferences: true, networkRoutes: false },
      backend: null,
      route: { kind: 'inherit' },
      routePasswordConfigured: false,
      deviceId: null,
      vaultId: null,
      remoteAppVersion: null,
      remoteUpdatedByDevice: null,
      pendingChanges: 0,
      lastSyncAt: null,
      lastError: null,
      accountsNeedingOauth: [],
      accountsNeedingSecurityConfirmation: [],
      skippedAttachmentsCount: 0,
    }),
    e2eeSyncSaveConfig: vi.fn<UnificaMailClient['e2eeSyncSaveConfig']>(),
    e2eeSyncTestConnection: vi.fn<UnificaMailClient['e2eeSyncTestConnection']>(),
    e2eeSyncSetupOrUnlock: vi.fn<UnificaMailClient['e2eeSyncSetupOrUnlock']>(),
    e2eeSyncRunNow: vi.fn<UnificaMailClient['e2eeSyncRunNow']>(),
    e2eeSyncRestoreFromRemote: vi.fn<UnificaMailClient['e2eeSyncRestoreFromRemote']>(),
    e2eeSyncLock: vi.fn<UnificaMailClient['e2eeSyncLock']>(),
    e2eeSyncDisconnect: vi.fn<UnificaMailClient['e2eeSyncDisconnect']>(),
    e2eeSyncChangePassphrase: vi.fn<UnificaMailClient['e2eeSyncChangePassphrase']>(),
    e2eeSyncRecoveryKey: vi.fn<UnificaMailClient['e2eeSyncRecoveryKey']>(),
    e2eeSyncResetPassphrase: vi.fn<UnificaMailClient['e2eeSyncResetPassphrase']>(),
    e2eeSyncClearRemoteSecrets: vi.fn<UnificaMailClient['e2eeSyncClearRemoteSecrets']>(),
    onE2eeSync: vi.fn<UnificaMailClient['onE2eeSync']>().mockReturnValue(() => undefined),
    e2eeBackupExport: vi.fn<UnificaMailClient['e2eeBackupExport']>().mockResolvedValue('saved'),
    e2eeBackupPick: vi.fn<UnificaMailClient['e2eeBackupPick']>().mockResolvedValue(null),
    e2eeBackupPreview: vi.fn<UnificaMailClient['e2eeBackupPreview']>(),
    e2eeBackupImport: vi.fn<UnificaMailClient['e2eeBackupImport']>(),
    saveSyncRecoveryKey: vi.fn<UnificaMailClient['saveSyncRecoveryKey']>().mockResolvedValue('saved'),
  }
}
