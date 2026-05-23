# Outlook Mail Panel

Cloudflare Workers + Pages app for managing multiple Outlook and Hotmail mailboxes through Microsoft Graph.

## Import format

Bulk import supports one account per line:

```text
email----password----client_id----refresh_token
```

Passwords and refresh tokens are treated as secrets. The backend does not store raw import lines and encrypts imported tokens before saving them to D1.

## Local setup

1. Create D1 and KV resources.
2. Fill `worker/wrangler.toml` bindings.
3. Set Worker secrets:

```powershell
wrangler secret put JWT_SECRET
wrangler secret put ADMIN_PASSWORD_HASH
wrangler secret put TOKEN_ENCRYPTION_KEY
wrangler secret put MICROSOFT_CLIENT_SECRET
```

For development only, `ADMIN_PASSWORD` can be used instead of `ADMIN_PASSWORD_HASH`.
