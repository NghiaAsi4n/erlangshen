# Configuration

Services read environment variables. Docker Compose and `scripts/start-backend.ps1` load them from `.env`; copy
[`.env.example`](../.env.example) to start. Never commit `.env`.

## Required in production

Services refuse to start when one of their secrets is missing or is a published default. Docker Compose refuses to start
without the secrets and the database passwords.

| Variable | Description |
| :--- | :--- |
| `NODE_ENV` | Anything other than `development` / `test` counts as production, including unset. |
| `JWT_SECRET` | Signs access tokens. At least 32 characters. Verified by every Node service. |
| `INTERNAL_SERVICE_SECRET` | Authenticates calls between services. At least 32 characters. |
| `DATABASE_URL` | PostgreSQL connection string of a service. Compose builds it from the passwords below. |
| `POSTGRES_PASSWORD` | Database owner (Compose). Letters and digits only, like the three below. |
| `AUTH_DB_PASSWORD`, `LICENSE_DB_PASSWORD`, `CATALOG_DB_PASSWORD` | Login of each service (Compose). |

## Accounts and network

| Variable | Default | Description |
| :--- | :--- | :--- |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | – | First admin, created on an empty store outside development. Without a password, this admin signs in with the Google account of that address. |
| `GOOGLE_CLIENT_ID` | – | OAuth client id, see [below](#google-sign-in). While empty, only the first admin and the development accounts can sign in. |
| `CORS_ORIGINS` | local apps | Comma-separated browser origins that the gateway allows. |
| `TRUST_PROXY` | `false` | Set to `true` only behind a reverse proxy that appends `X-Forwarded-For`. Without it, all clients behind a proxy share one rate limit. |
| `HOST` | `127.0.0.1` | Interface a Node service listens on. |
| `GATEWAY_BIND`, `GATEWAY_PORT` | `127.0.0.1`, `8080` | Host address and port of the gateway in Compose. |
| `POSTGRES_USER`, `POSTGRES_DB` | `erlangshen` | Database owner and database name in Compose. |
| `POSTGRES_PORT` | `15432` | Host port of PostgreSQL in Compose. |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8080/api/v1` | Public address of the gateway, used by the website. |
| `AUTH_SERVICE_URL`, `LICENSE_SERVICE_URL`, `CATALOG_SERVICE_URL`, `AI_GATEWAY_URL` | `localhost` ports | Addresses the services use to reach each other. Compose sets them itself. |
| `DEV_DATA_DIR` | in memory | Folder of the embedded PostgreSQL in development. |

## AI providers

Keys that are set are tried in the order Gemini, DeepSeek, OpenAI until one delivers, unless the user picks a model.
Outside development, script writing answers 503 without any key.

| Variable | Default | Description |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | – | One or more keys, separated by commas. The next one is used when one is refused, out of credit or over its quota. |
| `DEEPSEEK_API_KEY`, `OPENAI_API_KEY` | – | Keys of the other providers. |
| `GEMINI_MODEL` | `gemini-3.8-flash` | Preferred Gemini model. |
| `DEEPSEEK_MODEL` | `deepseek-flash` | Preferred DeepSeek model. |
| `OPENAI_MODEL` | `gpt-4o-mini` | Preferred OpenAI model. |
| `THIRD_PARTY_BASE_URL`, `THIRD_PARTY_API_KEY`, `THIRD_PARTY_MODELS` | – | A third-party server with the chat API of OpenAI. All three are needed, and the address must be https. |
| `VBEE_APP_ID`, `VBEE_API_TOKEN` | – | Paid Vbee voices. Without both they are hidden. Edge-TTS needs no key. |

The third-party server is used only when the user picks one of its models, or when no other key is set, because it can
cost a lot per script. The dialogue goes through that server.

## Payments

`VIETQR_ACCOUNT_NO`, `VIETQR_BANK_BIN`, `VIETQR_BANK_NAME` and `VIETQR_ACCOUNT_NAME` are the bank account shown at
checkout. Outside development, checkout answers 503 while the account number is empty.

## Local engine

| Variable | Default | Description |
| :--- | :--- | :--- |
| `WHISPER_MODEL` | `small` | Speech recognition model, downloaded on first use (`small` is about 500 MB). `base` is faster, `medium` more accurate. |
| `ERLANGSHEN_ENGINE_TOKEN` | generated | Overrides the [engine token](architecture.md#local-engine-access). |

## Google sign-in

The browser gets an ID token from Google's button, and `auth-service` checks its signature, audience, issuer and expiry
against Google's public keys. No client secret is involved.

1. In the [Google Cloud console](https://console.cloud.google.com/apis/credentials), configure the consent screen, then
   create an **OAuth client ID** of type **Web application**.
2. Under **Authorized JavaScript origins** add `http://localhost` and `http://localhost:3000`, plus the public address of
   the website when it is deployed.
3. Put the client id in `.env` as `GOOGLE_CLIENT_ID` and restart the backend.
