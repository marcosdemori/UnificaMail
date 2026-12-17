---
title: Auto-hospedar o UnificaMail Server
description: Compile e execute o UnificaMail Server, configure duas origens HTTPS e faça backup e restauração dos seus dados.
sidebar:
  label: Auto-hospedagem
---

O UnificaMail Server hospeda o espaço de trabalho no navegador para múltiplos usuários. Cada usuário recebe um armazenamento separado para suas caixas de e-mail, incluindo pastas locais persistidas no servidor com importação `.eml`/`.mbox` pelo navegador (até 100 arquivos e 64 MiB por envio; mantenha o limite de corpo do proxy reverso em pelo menos `64m`) e downloads em streaming de `.eml`/`.mbox`. Execute uma instância em uma máquina com armazenamento local persistente e forneça duas origens HTTPS: uma para o espaço de trabalho e outra para o conteúdo isolado dos e-mails.

## Implantar com Compose

A partir da raiz do repositório, prepare os volumes bind no host Linux. O contêiner executa com UID e GID 10001. Gere a chave uma vez e mantenha uma cópia separada e protegida.

```sh
umask 077
mkdir -p unificamail-data secrets
(set -C; openssl rand -hex 32 > secrets/unificamail-master-key)
sudo chown 10001:10001 unificamail-data secrets/unificamail-master-key
sudo chmod 0400 secrets/unificamail-master-key
```

Crie um arquivo `.env` ao lado de `compose.example.yaml` com suas origens e o endereço do peer de proxy como visto pelo contêiner. O peer de exemplo abaixo deve ser substituído pelo endereço real, como o gateway da rede bridge do Docker para um proxy no host. Exponha apenas as portas 80 e 443 no proxy.

```dotenv
UNIFICAMAIL_PUBLIC_ORIGIN=https://mail.example.com
UNIFICAMAIL_BODY_ORIGIN=https://mail-body.example.net
UNIFICAMAIL_TRUSTED_PROXIES=172.17.0.1/32
```

```sh
docker compose -f compose.example.yaml up -d --build
docker compose -f compose.example.yaml ps
docker compose -f compose.example.yaml exec unificamail cat /data/auth/local-setup.token
```

Com o login local ativado, insira o token de uso único na página de configuração do espaço de trabalho e salve seus códigos de recuperação TOTP. O modo local cria uma única conta de administrador: após usar o token, não há como adicionar outra conta local, e hospedagem multiusuário exige OIDC. Para OIDC, registre `https://mail.example.com/api/v1/auth/oidc/callback` no provedor de identidade e configure o issuer e o client ID. Defina as opções a seguir no serviço `unificamail` em `environment` e recrie o contêiner quando alterá-las.

## Variáveis de ambiente

| Variável | Finalidade e padrão |
| --- | --- |
| `UNIFICAMAIL_BIND`, `UNIFICAMAIL_BODY_BIND` | Escuta em `0.0.0.0:8080` e `0.0.0.0:8081` por padrão. O Compose publica cada porta no loopback do host. |
| `UNIFICAMAIL_PUBLIC_ORIGIN`, `UNIFICAMAIL_BODY_ORIGIN` | Origens HTTPS públicas distintas e sem caminho. Sem valores explícitos, o binário usa HTTP loopback e as portas de escuta. |
| `UNIFICAMAIL_TRUSTED_PROXIES` | IPs ou CIDRs de peers separados por vírgula confiáveis para `X-Forwarded-For`. Padrão: loopback. Use o intervalo mais restrito possível e sobrescreva cabeçalhos de encaminhamento recebidos no proxy público. |
| `UNIFICAMAIL_DATA_DIR`, `UNIFICAMAIL_STATIC_DIR` | Dados persistentes e frontend compilado. A imagem usa `/data` e `/app/static`. |
| `UNIFICAMAIL_MASTER_KEY_FILE` ou `UNIFICAMAIL_MASTER_KEY` | Chave obrigatória de 32 bytes em hex, Base64 ou Base64url. A forma em arquivo lê um segredo somente leitura montado fora de `/data`. |
| `UNIFICAMAIL_AUTH_MODE` | `local`, `oidc` ou `both`. Padrão: `local`, ou `both` quando OIDC está configurado. `local` cria uma conta de administrador e não adiciona usuários locais; multiusuário exige OIDC. |
| `UNIFICAMAIL_OIDC_ISSUER`, `UNIFICAMAIL_OIDC_CLIENT_ID`, `UNIFICAMAIL_OIDC_CLIENT_SECRET_FILE` | Issuer HTTPS, client ID e arquivo opcional com client secret. `UNIFICAMAIL_OIDC_CLIENT_SECRET` também aceita o segredo diretamente. |
| `UNIFICAMAIL_OIDC_REDIRECT_URI`, `UNIFICAMAIL_OIDC_SCOPES` | Padrão: origem principal mais `/api/v1/auth/oidc/callback`, e `openid profile email`. |
| `UNIFICAMAIL_OIDC_PROVIDER_NAME`, `UNIFICAMAIL_OIDC_ROLE_CLAIM`, `UNIFICAMAIL_OIDC_ALLOWED_SUBS` | Nome de exibição, claim opcional de papel e lista separada por vírgula de subjects permitidos. Uma lista vazia admite identidades do issuer configurado. |
| `UNIFICAMAIL_MAX_ACTIVE_USERS`, `UNIFICAMAIL_IDLE_EVICT_SECS` | Limite de usuários ativos em memória e tempo de inatividade para remoção. Padrão: 64 e 1800 segundos. |
| `UNIFICAMAIL_REMOTE_MCP_ENABLED`, `UNIFICAMAIL_MCP_OAUTH_MODE` | Padrão: `false` e `disabled` (`none` é equivalente). MCP remoto exige escolha explícita de `builtin` ou `external_oidc`. |
| `UNIFICAMAIL_MCP_OAUTH_SCOPES` | Escopos de recurso OIDC externos. Padrão: os escopos OIDC configurados. |
| `UNIFICAMAIL_MCP_OAUTH_DCR_ENABLED`, `UNIFICAMAIL_MCP_OAUTH_DCR_ALLOWED_HOSTS` | DCR vem desativado por padrão. Ativá-lo requer MCP remoto, OAuth integrado e uma lista não vazia separada por vírgula de hosts exatos de callback. |
| `UNIFICAMAIL_ALLOWED_PRIVATE_HOSTS`, `UNIFICAMAIL_ALLOW_PRIVATE_OUTBOUND` | Nomes de host ou IPs exatos autorizados a acessar endereços privados, e uma opção ampla de saída para rede privada. Padrão: lista vazia e `false`. Endereços link-local e metadados IPv6 conhecidos do EC2 permanecem bloqueados. |
| `UNIFICAMAIL_ALLOW_CUSTOM_PROXIES` | Padrão: `false`. Ative para proxies SOCKS5 ou HTTP CONNECT confiáveis configurados na conta ou serviço relevante. Um proxy privado também requer uma exceção de host privado. |

### Habilitar acesso opcional

Para expor o MCP remoto, defina `UNIFICAMAIL_REMOTE_MCP_ENABLED=true` e escolha explicitamente o modo OAuth. Use `builtin` para a página de consentimento própria do UnificaMail, ou configure um issuer OIDC e escolha `external_oidc`. Depois, ative o MCP para o usuário nas Configurações da Web e copie o endpoint na página de configurações de MCP.

Para registro dinâmico (DCR), defina também `UNIFICAMAIL_MCP_OAUTH_DCR_ENABLED=true` no modo integrado e configure `UNIFICAMAIL_MCP_OAUTH_DCR_ALLOWED_HOSTS` com os nomes de host exatos de callback dos clientes. Cada callback deve usar HTTPS ou HTTP loopback. A lista usa correspondência exata de host, sem curingas nem subdomínios implícitos.

Para endpoints privados de e-mail, identidade ou IA, defina `UNIFICAMAIL_ALLOWED_PRIVATE_HOSTS` apenas com os hosts confiáveis. Use a opção ampla somente em uma instância cujos usuários você confia para acessar a rede privada. Ative proxies personalizados separadamente. As páginas Conta e Segurança e Configurações de MCP na Web mostram as opções atuais da instância.

### Compatibilidade de rede

Um proxy TUN local como Clash/Mihomo ou sing-box resolve hosts IMAP, SMTP e de imagens remotas para suas próprias faixas de fake-IP (`198.18.0.0/15`, `2001:2::/48`). O UnificaMail aceita esses endereços somente quando o destino é informado como nome de host: o TLS continua verificando o certificado para esse nome, de modo que o mapeamento não consegue redirecionar a conexão para um peer não verificado. Um destino escrito como endereço fake-IP literal continua sendo rejeitado, e endereços link-local e de metadados em nuvem permanecem bloqueados.

Quando o proxy oferecer um endpoint SOCKS5 ou HTTP CONNECT, configure-o na conta ou serviço e deixe o proxy resolver o nome, em vez de depender da faixa de fake-IP.

## Terminar TLS em duas origens

Aponte ambos os nomes DNS para o proxy reverso. Mantenha seus upstreams separados. Não compartilhe cookies entre origens, não registre em log URLs de corpo contendo tokens temporários e não remova os cabeçalhos de isolamento do UnificaMail. Sirva ambas as origens em HTTPS e preserve o host e o esquema ao encaminhar.

### Caddy

```caddyfile
mail.example.com {
    reverse_proxy 127.0.0.1:8080 {
        header_up X-Forwarded-For {http.request.remote.host}
    }
}

mail-body.example.net {
    log {
        output discard
    }
    reverse_proxy 127.0.0.1:8081
}
```

### Nginx

Forneça certificados para ambos os nomes DNS usando seu gerenciador de certificados.

```nginx
server {
    listen 443 ssl;
    server_name mail.example.com;
    ssl_certificate /etc/letsencrypt/live/mail.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/mail.example.com/privkey.pem;
    client_max_body_size 64m;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_buffering off;
        proxy_read_timeout 3600s;
    }
}

server {
    listen 443 ssl;
    server_name mail-body.example.net;
    ssl_certificate /etc/letsencrypt/live/mail-body.example.net/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/mail-body.example.net/privkey.pem;
    access_log off;

    location / {
        proxy_pass http://127.0.0.1:8081;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto https;
    }
}
```

## Backup e restauração

Pare o UnificaMail antes de copiar `/data` para obter um snapshot consistente de SQLite, anexos e credenciais. Inclua `auth/unificamail-auth.sqlite3`, cada `users/<UUID>/unificamail.sqlite3`, seu `vault.enc` e todos os outros arquivos em `/data`. Guarde a chave mestra correspondente em um backup separado e protegido. Um backup online com o comando `.backup` do SQLite é consistente para um único banco de dados, mas não captura anexos nem gera um snapshot completo da instância. Evite copiar um arquivo SQLite individual enquanto estiver sendo gravado.

```sh
docker compose -f compose.example.yaml stop unificamail
sudo tar -czf unificamail-data-backup.tar.gz unificamail-data
sudo chmod 0600 unificamail-data-backup.tar.gz
docker compose -f compose.example.yaml start unificamail
```

Para restaurar, pare a instância de destino, extraia o arquivo em um diretório de dados vazio, restaure a propriedade para UID/GID 10001 e monte a chave mestra correspondente. Preserve os nomes dos diretórios de usuário e restaure o banco de autenticação junto com os dados dos usuários. Inicie a instância e verifique o login, uma mensagem e anexo conhecidos e uma conexão de caixa de e-mail.

## Compilar imagens amd64 e arm64

O Docker Buildx pode compilar cada destino com o Dockerfile do repositório. Para envio multiplataforma, configure um builder com ambas as plataformas disponíveis por workers nativos ou emulação e autentique-se no seu registro. Substitua o nome da imagem por um registro e repositório sob seu controle.

```sh
docker buildx build --platform linux/amd64,linux/arm64 \
  --tag registry.example.com/team/unificamail-server:your-tag --push .
docker buildx imagetools inspect registry.example.com/team/unificamail-server:your-tag
# Ou compile uma única plataforma diretamente no armazenamento local de imagens.
docker buildx build --platform linux/arm64 --tag unificamail-server:local --load .
```

Para usar uma imagem de registro, defina `UNIFICAMAIL_IMAGE` no `.env` e execute `docker compose -f compose.example.yaml pull` seguido de `docker compose -f compose.example.yaml up -d --no-build`.
