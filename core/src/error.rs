use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum ErrorCode {
    Validation,
    NotFound,
    Conflict,
    IdempotencyConflict,
    /// The draft belongs to a live send queue item and cannot be changed.
    DraftLocked,
    /// The draft's sending address is no longer one of its account's
    /// addresses (the alias was removed or changed).
    SenderUnavailable,
    /// The caller is not allowed to perform this action.
    Forbidden,
    /// Sending already started; it can no longer be canceled.
    AlreadySending,
    /// Deleting for good needs the user's explicit confirmation first.
    ConfirmationRequired,
    /// Removing an account or switching its mailbox source would destroy
    /// authoritative local-only mail without explicit confirmation.
    AuthoritativeDestroyConfirmationRequired,
    /// The deletion already reached the server; it can no longer be undone.
    AlreadyDeleting,
    /// The move to another folder already reached the server; it can no
    /// longer be undone.
    AlreadyMoving,
    /// The message body is not downloaded yet; fetch it, then retry.
    BodyNotCached,
    /// A network or protocol failure prevented a complete message body fetch.
    BodyFetchFailed,
    /// The draft's attachments would exceed the total size allowed.
    AttachmentTooLarge,
    /// The draft already carries as many attachments as allowed.
    TooManyAttachments,
    UnsupportedImage,
    AttachmentOpenFailed,
    Unsupported,
    Network,
    Proxy,
    Tls,
    Certificate,
    Timeout,
    Authentication,
    SignInRequired,
    ProviderPolicy,
    CredentialUntrusted,
    CredentialMissing,
    Protocol,
    FolderUnavailable,
    /// A folder with the same name already exists under the same parent.
    FolderAlreadyExists,
    /// The mail server refused the requested folder operation.
    FolderRejected,
    #[serde(rename = "oauthNetwork")]
    OAuthNetwork,
    #[serde(rename = "oauthProxy")]
    OAuthProxy,
    #[serde(rename = "oauthTls")]
    OAuthTls,
    #[serde(rename = "oauthRateLimited")]
    OAuthRateLimited,
    #[serde(rename = "oauthServerUnavailable")]
    OAuthServerUnavailable,
    #[serde(rename = "oauthTimeout")]
    OAuthTimeout,
    #[serde(rename = "oauthAuthorizationDenied")]
    OAuthAuthorizationDenied,
    #[serde(rename = "oauthSessionExpired")]
    OAuthSessionExpired,
    #[serde(rename = "oauthInvalidResponse")]
    OAuthInvalidResponse,
    #[serde(rename = "oauthReauthorizationRequired")]
    OAuthReauthorizationRequired,
    /// The mail server would not open the mailbox with the new sign-in.
    #[serde(rename = "oauthMailboxRefused")]
    OAuthMailboxRefused,
    /// A personal account was used in the organization entry.
    #[serde(rename = "oauthUsePersonalEntry")]
    OAuthUsePersonalEntry,
    /// An organization account was used in the personal entry.
    #[serde(rename = "oauthUseOrganizationEntry")]
    OAuthUseOrganizationEntry,
    /// No translation service is chosen yet, or its key is missing.
    TranslationNotConfigured,
    /// The user has not agreed to send mail text to the chosen service.
    TranslationConsentRequired,
    TranslationKeyRejected,
    TranslationQuotaExceeded,
    TranslationRateLimited,
    TranslationNetwork,
    TranslationProxy,
    TranslationTimeout,
    TranslationUnavailable,
    TranslationInvalidResponse,
    TranslationLanguageUnsupported,
    TranslationTooLarge,
    TranslationCancelled,
    /// The AI connection does not exist.
    AiNotConfigured,
    /// 401 / 403: the key is wrong or lacks permission.
    AiKeyRejected,
    /// 402: out of credit.
    AiQuotaExceeded,
    /// 404 on a test call: no such model.
    AiModelNotFound,
    AiRateLimited,
    /// Any other 3xx / 4xx.
    AiRequestRejected,
    /// 5xx.
    AiUnavailable,
    AiNetwork,
    AiProxy,
    AiTimeout,
    /// The answer cannot be read, or is over the size cap.
    AiInvalidResponse,
    /// The assistant is turned off in the settings.
    AssistantDisabled,
    /// Two assistant runs are already going, or the conversation is busy.
    AssistantBusy,
    /// The conversation is too long for the model; start a new one.
    AssistantContextFull,
    /// E2EE sync backend is not configured yet.
    SyncNotConfigured,
    /// E2EE sync vault is locked and needs its sync passphrase.
    SyncLocked,
    /// Sync passphrase failed to unwrap the vault key.
    SyncPassphraseInvalid,
    /// The recovery phrase is malformed, or belongs to a different vault.
    SyncRecoveryKeyInvalid,
    /// The recovery phrase is for another vault than the one this device holds.
    SyncRecoveryKeyVaultMismatch,
    /// Remote vault or backup uses a newer format version than this build supports.
    SyncVaultIncompatible,
    /// Remote vault or backup failed authenticated decryption or MAC verification.
    SyncCorruptData,
    /// Concurrent remote modification (HTTP 412).
    SyncRemoteConflict,
    /// Sync backend rejected authentication (401/403).
    SyncAuthFailed,
    /// Target sync repository, bucket, or snippet was not found (or token lacks access).
    SyncResourceNotFound,
    /// Target sync parent folder does not exist and server refused automatic creation (e.g. WebDAV MKCOL 409).
    SyncDirectoryMissing,
    /// Network failure reaching the sync backend.
    SyncNetwork,
    /// Proxy failure reaching the sync backend (never falls back to direct).
    SyncProxy,
    /// TLS failure reaching the sync backend.
    SyncTls,
    /// Sync backend presented an untrusted TLS certificate.
    SyncCertificate,
    /// Sync backend request timed out.
    SyncTimeout,
    /// Sync backend is temporarily unavailable or over quota.
    SyncUnavailable,
    /// No usable OpenPGP key was found in the data.
    OpenPgpNoKeys,
    /// The key data is larger than the importer accepts.
    OpenPgpKeyTooLarge,
    /// A secret key is protected and no passphrase was given.
    OpenPgpPassphraseRequired,
    /// The passphrase does not unlock the secret key.
    OpenPgpWrongPassphrase,
    /// No stored secret key can decrypt the message.
    OpenPgpNoSecretKey,
    /// The encrypted message is damaged, unsupported or lacks integrity protection.
    OpenPgpDecryptFailed,
    /// The online key lookup could not reach any key directory.
    OpenPgpLookupFailed,
    /// Some recipient has no usable public key, so the message cannot be encrypted.
    OpenPgpRecipientKeyMissing,
    /// The sending address has no usable personal key to sign or encrypt with.
    OpenPgpSenderKeyMissing,
    StorageUnavailable,
    StorageIncompatible,
    AlreadyOpen,
    SecretStoreLocked,
    SecretStoreUnavailable,
    SecretMissing,
    CoreNotReady,
    Internal,
}

/// Public errors use fixed text and field names, never lower-level error strings.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct AppError {
    pub code: ErrorCode,
    pub message: String,
    pub field: Option<String>,
    /// Affected item count for confirmation guards (such as authoritative mail count).
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "number")]
    pub affected_count: Option<u32>,
}

impl AppError {
    pub fn new(code: ErrorCode) -> Self {
        let message = match code {
            ErrorCode::Validation => {
                "Parâmetros de configuração inválidos. Verifique os campos marcados."
            }
            ErrorCode::NotFound => "A conta não existe.",
            ErrorCode::Conflict => "A configuração foi modificada. Recarregue e tente novamente.",
            ErrorCode::IdempotencyConflict => {
                "Este identificador de requisição já foi usado para outro conteúdo. Envie novamente."
            }
            ErrorCode::DraftLocked => {
                "Esta mensagem já está na fila de envio e não pode ser alterada."
            }
            ErrorCode::SenderUnavailable => {
                "Este endereço de remetente não está mais disponível. Escolha outro remetente."
            }
            ErrorCode::Forbidden => {
                "O chamador atual não tem permissão para executar esta operação."
            }
            ErrorCode::AlreadySending => "O envio já começou e não pode ser cancelado.",
            ErrorCode::ConfirmationRequired => {
                "É necessária uma confirmação antes da exclusão permanente."
            }
            ErrorCode::AuthoritativeDestroyConfirmationRequired => {
                "Esta operação excluirá permanentemente cópias de mensagens guardadas apenas neste dispositivo. Migre-as primeiro para uma pasta local ou confirme explicitamente."
            }
            ErrorCode::AlreadyDeleting => "A exclusão já começou e não pode ser desfeita.",
            ErrorCode::AlreadyMoving => "A movimentação já começou e não pode ser desfeita.",
            ErrorCode::BodyNotCached => {
                "O corpo da mensagem ainda não foi baixado. Abra esta mensagem primeiro."
            }
            ErrorCode::BodyFetchFailed => {
                "Não foi possível baixar o corpo completo da mensagem. Verifique a rede e tente novamente."
            }
            ErrorCode::AttachmentTooLarge => "O tamanho total dos anexos excede o limite.",
            ErrorCode::TooManyAttachments => "O número de anexos atingiu o limite.",
            ErrorCode::UnsupportedImage => {
                "Imagem não suportada. Apenas imagens PNG (incluindo APNG), JPEG, GIF, WebP, AVIF, BMP e ICO são aceitas."
            }
            ErrorCode::Unsupported => {
                "Esta versão ainda não oferece suporte a este método de autenticação."
            }
            ErrorCode::Network => "Falha na conexão de rede. Tente novamente mais tarde.",
            ErrorCode::Proxy => {
                "Falha na conexão com o proxy. Verifique as configurações de proxy."
            }
            ErrorCode::Tls => {
                "Não foi possível estabelecer uma conexão segura. Verifique a configuração de criptografia do servidor."
            }
            ErrorCode::AttachmentOpenFailed => {
                "Não foi possível abrir este anexo com o programa padrão do sistema."
            }
            ErrorCode::Certificate => {
                "Não foi possível verificar o certificado do servidor de e-mail. Verifique a conexão nas configurações da conta, examine o certificado e decida se confia nele."
            }
            ErrorCode::Timeout => "Tempo de conexão esgotado. Tente novamente mais tarde.",
            ErrorCode::Authentication => {
                "O servidor de e-mail recusou o login da conta. Verifique a senha ou o código de autorização."
            }
            ErrorCode::SignInRequired => {
                "O login da caixa de e-mail expirou. Entre novamente nas configurações da conta."
            }
            ErrorCode::ProviderPolicy => {
                "A política de segurança do provedor de e-mail bloqueou a conexão. Consulte primeiro o aviso de segurança no site oficial e tente novamente manualmente depois de resolver."
            }
            ErrorCode::CredentialUntrusted => {
                "As credenciais da conta precisam ser confirmadas novamente. Resolva isso nas configurações da conta."
            }
            ErrorCode::CredentialMissing => {
                "As credenciais da conta não foram encontradas. Digite-as novamente nas configurações da conta."
            }
            ErrorCode::Protocol => "O servidor de e-mail retornou uma resposta não reconhecida.",
            ErrorCode::FolderUnavailable => "O servidor de e-mail recusou o acesso a esta pasta.",
            ErrorCode::FolderAlreadyExists => "Já existe uma pasta com o mesmo nome neste local.",
            ErrorCode::FolderRejected => "O servidor de e-mail recusou esta operação de pasta.",
            ErrorCode::OAuthProxy => {
                "Não foi possível conectar ao provedor de e-mail pelo proxy configurado. Verifique as configurações de proxy."
            }
            ErrorCode::OAuthTls => {
                "Não foi possível estabelecer uma conexão segura com o provedor de e-mail. Verifique a rede e tente novamente."
            }
            ErrorCode::OAuthRateLimited => {
                "Muitas tentativas. Aguarde alguns minutos e tente novamente."
            }
            ErrorCode::OAuthServerUnavailable => {
                "O provedor de e-mail não permite login no momento. Tente novamente mais tarde."
            }
            ErrorCode::OAuthNetwork => {
                "Não foi possível conectar ao provedor de e-mail no momento. Verifique a rede e tente novamente."
            }
            ErrorCode::OAuthTimeout => {
                "O provedor de e-mail demorou demais para responder. Tente novamente mais tarde."
            }
            ErrorCode::OAuthAuthorizationDenied => {
                "O acesso do UnificaMail à caixa de e-mail não foi permitido durante o login. Para continuar, entre novamente e escolha permitir."
            }
            ErrorCode::OAuthSessionExpired => "Este login expirou. Entre novamente.",
            ErrorCode::OAuthInvalidResponse => "O login não foi concluído. Entre novamente.",
            ErrorCode::OAuthReauthorizationRequired => {
                "O login da caixa de e-mail expirou. Entre novamente."
            }
            ErrorCode::OAuthMailboxRefused => {
                "Não foi possível abrir esta caixa de e-mail com esta conta Microsoft. Verifique o endereço de e-mail (para contas registradas com domínio não Microsoft, informe o alias @outlook.com / @hotmail.com / @live.com). No Outlook.com, confirme que o IMAP está ativado na versão web e que o login não foi bloqueado em account.live.com/activity; ao usar proxy, confirme que o nó libera a porta 993; contas corporativas ou escolares podem exigir que o administrador permita IMAP."
            }
            ErrorCode::OAuthUsePersonalEntry => {
                "Esta é uma conta Microsoft pessoal. Adicione-a pela opção \"Outlook\"."
            }
            ErrorCode::OAuthUseOrganizationEntry => {
                "Esta é uma conta corporativa ou escolar. Adicione-a pela opção \"Microsoft 365 / Exchange\"."
            }
            ErrorCode::TranslationNotConfigured => {
                "Nenhum serviço de tradução foi configurado. Escolha e configure um nas configurações."
            }
            ErrorCode::TranslationConsentRequired => {
                "Antes de traduzir, é necessário concordar em enviar o texto das mensagens ao serviço de tradução escolhido."
            }
            ErrorCode::TranslationKeyRejected => {
                "O serviço de tradução não aceitou esta chave. Verifique e digite novamente."
            }
            ErrorCode::TranslationQuotaExceeded => {
                "A cota disponível do serviço de tradução acabou. Verifique no provedor ou troque a chave."
            }
            ErrorCode::TranslationRateLimited => {
                "Muitas solicitações de tradução. Aguarde um momento e tente novamente."
            }
            ErrorCode::TranslationNetwork => {
                "Não foi possível conectar ao serviço de tradução no momento. Verifique a rede e tente novamente."
            }
            ErrorCode::TranslationProxy => {
                "Não foi possível conectar ao serviço de tradução pelo proxy configurado. Verifique as configurações de proxy."
            }
            ErrorCode::TranslationTimeout => {
                "O serviço de tradução demorou demais para responder. Tente novamente mais tarde."
            }
            ErrorCode::TranslationUnavailable => {
                "O serviço de tradução está temporariamente indisponível. Tente novamente mais tarde."
            }
            ErrorCode::TranslationInvalidResponse => {
                "O conteúdo retornado pelo serviço de tradução não pôde ser usado. Tente novamente mais tarde."
            }
            ErrorCode::TranslationLanguageUnsupported => {
                "O serviço de tradução escolhido não suporta este idioma de destino."
            }
            ErrorCode::TranslationTooLarge => "Esta mensagem é grande demais para ser traduzida.",
            ErrorCode::TranslationCancelled => "A tradução foi cancelada.",
            ErrorCode::AiNotConfigured => "Este serviço de IA não existe mais. Escolha novamente.",
            ErrorCode::AiKeyRejected => {
                "O provedor não aceitou esta chave. Verifique e digite novamente."
            }
            ErrorCode::AiQuotaExceeded => "O saldo ou a cota do provedor é insuficiente.",
            ErrorCode::AiModelNotFound => "O provedor não encontrou este modelo. Escolha outro.",
            ErrorCode::AiRateLimited => {
                "Muitas solicitações. Aguarde um momento e tente novamente."
            }
            ErrorCode::AiRequestRejected => {
                "O provedor recusou esta solicitação. Verifique o endereço da API e o modelo."
            }
            ErrorCode::AiUnavailable => {
                "O provedor está temporariamente indisponível. Tente novamente mais tarde."
            }
            ErrorCode::AiNetwork => {
                "Não foi possível conectar ao provedor. Verifique a rede e o endereço da API."
            }
            ErrorCode::AiProxy => {
                "Não foi possível conectar ao provedor pelo proxy configurado. Verifique as configurações de proxy."
            }
            ErrorCode::AiTimeout => {
                "O provedor demorou demais para responder. Tente novamente mais tarde."
            }
            ErrorCode::AiInvalidResponse => {
                "O conteúdo retornado pelo provedor não pôde ser usado. Verifique o endereço da API e o protocolo."
            }
            ErrorCode::AssistantDisabled => {
                "O assistente está desativado. Você pode reativá-lo nas configurações."
            }
            ErrorCode::AssistantBusy => {
                "O assistente está ocupado. Aguarde a tarefa atual terminar e tente novamente."
            }
            ErrorCode::AssistantContextFull => {
                "Esta conversa ficou longa demais. Inicie uma nova conversa."
            }
            ErrorCode::SyncNotConfigured => {
                "O back-end de sincronização ainda não foi configurado. Preencha-o primeiro nas configurações de sincronização e backup."
            }
            ErrorCode::SyncLocked => {
                "O cofre de sincronização ainda não foi desbloqueado. Digite a senha de sincronização."
            }
            ErrorCode::SyncPassphraseInvalid => {
                "A senha de sincronização está incorreta. Não foi possível descriptografar os dados remotos ou de backup."
            }
            ErrorCode::SyncRecoveryKeyInvalid => {
                "A chave de recuperação está incorreta. Confira estas 24 palavras; ela só pode ser usada para o cofre de sincronização para o qual foi gerada."
            }
            ErrorCode::SyncRecoveryKeyVaultMismatch => {
                "Esta chave de recuperação pertence a outro cofre de sincronização. Este dispositivo já está vinculado a outro cofre ou já tem dados locais. Desconecte primeiro a sincronização, entre nesse cofre com a senha de sincronização e redefina a senha."
            }
            ErrorCode::SyncVaultIncompatible => {
                "O formato do backup ou da sincronização remota é de uma versão superior ao UnificaMail atual. Atualize e tente novamente."
            }
            ErrorCode::SyncCorruptData => {
                "A verificação dos dados de sincronização ou backup falhou. O conteúdo pode estar corrompido ou adulterado; os dados locais foram preservados."
            }
            ErrorCode::SyncRemoteConflict => {
                "O arquivo de sincronização remoto foi modificado simultaneamente por outro dispositivo. Tente novamente mais tarde."
            }
            ErrorCode::SyncAuthFailed => {
                "O back-end de sincronização recusou a autenticação. Verifique a conta, a chave ou o token de acesso."
            }
            ErrorCode::SyncResourceNotFound => {
                "O recurso de sincronização remoto não foi encontrado. Verifique o nome do repositório, o bucket, o ID do snippet ou as permissões do token."
            }
            ErrorCode::SyncDirectoryMissing => {
                "A pasta pai remota não existe e o servidor não permite criá-la automaticamente. Crie-a manualmente no site ou no cliente do serviço de armazenamento."
            }
            ErrorCode::SyncNetwork => {
                "Não foi possível conectar ao back-end de sincronização no momento. Verifique a rede e o endereço."
            }
            ErrorCode::SyncProxy => {
                "Não foi possível conectar ao back-end pelo proxy definido na rota de sincronização. Verifique as configurações de proxy."
            }
            ErrorCode::SyncTls => {
                "Não foi possível estabelecer uma conexão segura com o back-end de sincronização. Verifique o certificado ou a configuração de criptografia."
            }
            ErrorCode::SyncCertificate => {
                "O certificado do back-end de sincronização não é confiável para o sistema. Teste a conexão e confira a impressão digital antes de decidir se confia nele."
            }
            ErrorCode::SyncTimeout => {
                "O back-end de sincronização demorou demais para responder. Tente novamente mais tarde."
            }
            ErrorCode::SyncUnavailable => {
                "O back-end de sincronização está temporariamente indisponível ou sem cota. Tente novamente mais tarde."
            }
            ErrorCode::OpenPgpNoKeys => "Nenhuma chave OpenPGP utilizável foi encontrada.",
            ErrorCode::OpenPgpKeyTooLarge => {
                "O arquivo de chave é grande demais para ser importado."
            }
            ErrorCode::OpenPgpPassphraseRequired => {
                "Esta chave privada é protegida por senha. Digite a senha."
            }
            ErrorCode::OpenPgpWrongPassphrase => {
                "Senha incorreta. Não foi possível desbloquear a chave privada."
            }
            ErrorCode::OpenPgpNoSecretKey => {
                "Não há chave privada capaz de descriptografar esta mensagem."
            }
            ErrorCode::OpenPgpDecryptFailed => {
                "Não foi possível descriptografar esta mensagem. Ela pode estar corrompida ou usar um formato não suportado."
            }
            ErrorCode::OpenPgpLookupFailed => {
                "Não foi possível buscar chaves públicas online no momento. Verifique a rede ou as configurações de proxy."
            }
            ErrorCode::OpenPgpRecipientKeyMissing => {
                "Algum destinatário não tem chave pública utilizável, então não é possível enviar criptografado."
            }
            ErrorCode::OpenPgpSenderKeyMissing => {
                "O endereço do remetente não tem chave pessoal utilizável para assinar ou criptografar."
            }
            ErrorCode::StorageUnavailable => {
                "Não foi possível ler ou gravar os dados locais. Verifique o espaço disponível e as permissões de acesso."
            }
            ErrorCode::StorageIncompatible => {
                "A versão dos dados locais é superior ou incompatível com este programa; os dados originais foram preservados. Se você acabou de atualizar, confirme que abriu a versão mais recente do UnificaMail (e não um atalho que aponta para um diretório de instalação antigo)."
            }
            ErrorCode::AlreadyOpen => {
                "Este diretório de dados já está aberto por outra instância do UnificaMail."
            }
            ErrorCode::SecretStoreLocked => {
                "O cofre de credenciais do sistema está bloqueado. Desbloqueie e tente novamente."
            }
            ErrorCode::SecretStoreUnavailable => {
                "O cofre de credenciais do sistema está temporariamente indisponível. Tente novamente mais tarde."
            }
            ErrorCode::SecretMissing => "A credencial necessária não existe. Digite-a novamente.",
            ErrorCode::CoreNotReady => {
                "O núcleo local ainda não está pronto. Aguarde um momento e tente novamente."
            }
            ErrorCode::Internal => "Não foi possível concluir a operação. Tente novamente.",
        };
        Self {
            code,
            message: message.to_owned(),
            field: None,
            affected_count: None,
        }
    }
    pub fn validation(field: &str) -> Self {
        Self {
            field: Some(field.to_owned()),
            ..Self::new(ErrorCode::Validation)
        }
    }
    pub fn authoritative_destroy_confirmation_required(count: u32) -> Self {
        Self {
            affected_count: Some(count),
            ..Self::new(ErrorCode::AuthoritativeDestroyConfirmationRequired)
        }
    }
}
impl std::fmt::Display for AppError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.message)
    }
}
impl std::error::Error for AppError {}
impl From<rusqlite::Error> for AppError {
    fn from(_: rusqlite::Error) -> Self {
        Self::new(ErrorCode::StorageUnavailable)
    }
}
impl From<crate::secrets::SecretStoreError> for AppError {
    fn from(value: crate::secrets::SecretStoreError) -> Self {
        Self::new(match value {
            crate::secrets::SecretStoreError::Locked => ErrorCode::SecretStoreLocked,
            _ => ErrorCode::SecretStoreUnavailable,
        })
    }
}

/// Transport envelope; the host creates the request ID, never the client principal.
#[derive(Debug, Serialize, TS)]
#[serde(untagged)]
pub enum ApiResult<T> {
    Success(ApiSuccess<T>),
    Failure(ApiFailure),
}

#[derive(Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ApiSuccess<T> {
    #[ts(type = "true")]
    ok: bool,
    data: T,
    request_id: String,
}

#[derive(Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ApiFailure {
    #[ts(type = "false")]
    ok: bool,
    error: AppError,
    request_id: String,
}

impl<T> ApiResult<T> {
    pub fn from_result(result: Result<T, AppError>, request_id: String) -> Self {
        match result {
            Ok(data) => Self::Success(ApiSuccess {
                ok: true,
                data,
                request_id,
            }),
            Err(error) => Self::Failure(ApiFailure {
                ok: false,
                error,
                request_id,
            }),
        }
    }
}
