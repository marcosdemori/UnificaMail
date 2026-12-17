# OpenPGP Test Fixtures

All files in this directory were generated with GnuPG 2.4 in a temporary keyring solely for automated testing (synthetic `example.com` addresses only). After regenerating or editing, verify with:

```sh
cargo test -p unificamail-core --lib openpgp
```

| File | Description |
| --- | --- |
| `gnupg-rsa-public.asc` | RSA-3072 sign/cert primary key + RSA-3072 encryption subkey (2-year expiry), with self-signature and third-party Ed25519 certification |
| `gnupg-rsa-secret.asc` | Secret key for the same keypair (passphrase: `gpg test passphrase`) |
| `gnupg-rsa-fingerprint.txt` | Key fingerprint |
| `pgp-mime-signed.eml` | PGP/MIME signed and encrypted message with protected subject `Quarterly numbers` and attachment `notes.txt` |
| `pgp-mime-other-recipient.eml` | Same payload encrypted only to an unimported key |
| `other-recipient-key-id.txt` | Encryption subkey ID of the unimported key |
| `inline-encrypted.eml` | Plain-text body with an inline PGP encrypted block (unsigned) |
| `signed-mime.eml` | RFC 3156 `multipart/signed` message (unencrypted) |
| `cleartext-signed.eml` | Plain-text cleartext-signed message (including dash-escaped lines) |
| `pgp-mime-signed-inner.eml` | Sign-then-encrypt PGP/MIME message with inner `multipart/signed` |

## Regenerating Keys & Messages

```sh
export GNUPGHOME="$(mktemp -d)"
gpg --batch --pinentry-mode loopback --passphrase 'gpg test passphrase' \
  --quick-gen-key 'GnuPG Test <GnuPG-Test@example.com>' rsa3072 sign 2y
FPR=$(gpg --list-keys --with-colons gnupg-test@example.com | awk -F: '/^fpr/{print $10; exit}')
gpg --batch --pinentry-mode loopback --passphrase 'gpg test passphrase' --quick-add-key "$FPR" rsa3072 encr 2y
gpg --batch --pinentry-mode loopback --passphrase '' --quick-gen-key 'Signer <signer@example.com>' ed25519 cert,sign never
SFPR=$(gpg --list-keys --with-colons signer@example.com | awk -F: '/^fpr/{print $10; exit}')
gpg --batch --pinentry-mode loopback --passphrase '' -u "$SFPR" --quick-sign-key "$FPR"
gpg --armor --export "$FPR" > gnupg-rsa-public.asc
gpg --batch --pinentry-mode loopback --passphrase 'gpg test passphrase' --armor --export-secret-keys "$FPR" > gnupg-rsa-secret.asc
echo "$FPR" > gnupg-rsa-fingerprint.txt
```

Generate the `.eml` fixtures (converting to LF line endings to match `.gitattributes`):

```sh
bash generate-messages.sh .
for f in *.eml; do tr -d '\r' < "$f" > "$f.tmp" && mv "$f.tmp" "$f"; done
```

## Verifying UnificaMail Output with GnuPG

```sh
export UNIFICAMAIL_GPG_INTEROP_DIR="$(mktemp -d)"
cargo test -p unificamail-core --lib openpgp::compose_tests::writes_gnupg_interop_samples_when_asked
export GNUPGHOME="$(mktemp -d)"
gpg --batch --pinentry-mode loopback --passphrase 'gpg test passphrase' --import gnupg-rsa-secret.asc
gpg --verify "$UNIFICAMAIL_GPG_INTEROP_DIR/signed-part.asc" "$UNIFICAMAIL_GPG_INTEROP_DIR/signed-part.txt"
gpg --batch --pinentry-mode loopback --passphrase 'gpg test passphrase' --decrypt "$UNIFICAMAIL_GPG_INTEROP_DIR/encrypted.asc"
```
