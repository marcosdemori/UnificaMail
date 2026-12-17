/**
 * The text of the saved sync recovery key file.
 *
 * The phrase is the vault key in readable form, so the file says plainly what
 * it is and what happens if it leaks. Bilingual on purpose: the same file may be
 * opened on a machine set to either language.
 */
export const RECOVERY_KEY_FILE_NAME = 'UnificaMail-sync-recovery-key.txt'

export function recoveryKeyText(words: readonly string[]): string {
  return [
    'Chave de recuperação de sincronização do UnificaMail / UnificaMail sync recovery key',
    '',
    'Usada em “Configurações → Sincronização e backup”. Se esquecer a senha de sincronização, informe as 24 palavras abaixo para definir uma nova senha; os dados já sincronizados não precisam ser criptografados novamente.',
    'Use it in Settings → Sync & Backup. If you forget your sync passphrase, enter these 24 words to set a new one; synced data does not need to be re-encrypted.',
    '',
    'Tão importante quanto a senha de sincronização: quem a tiver consegue abrir todos os dados sincronizados. Guarde offline; não tire captura de tela, não envie nem compartilhe com outras pessoas.',
    'As important as your sync passphrase: it unlocks all synced data. Keep it offline — never screenshot, upload or share it.',
    '',
    words.join(' '),
    '',
  ].join('\n')
}
