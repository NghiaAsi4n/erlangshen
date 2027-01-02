# Architecture

The system has two halves. Everything that touches the film runs on the user's computer, in the desktop app and the
local engine. Accounts, plans, AI credits and calls to AI providers run on the server.

The diagram is in the [README](../README.md#architecture).

## Request path and trust

1. Clients call `api-gateway` under `/api/v1`. It applies CORS, a body size limit and rate limits, and verifies the JWT.
2. Requests are forwarded by path. `/internal/*` is never reachable through the gateway.
3. The Node services verify the JWT again themselves. `ai-gateway-service` accepts the user id only together with
   `INTERNAL_SERVICE_SECRET`.
4. `ai-gateway-service` charges credits at `license-service` before it calls a provider, and returns them when the
   provider fails. If `license-service` cannot be reached, the request is refused.

A charge stays pending until the gateway settles or refunds it. If the gateway stops in between, `license-service` returns
the credits itself once the charge is 30 minutes old, the next time the account is read.

## Data

`auth_db`, `license_db` and `catalog_db` are schemas in one PostgreSQL 16 database. Each has its own login, which
can only reach its own schema. Services create and migrate their tables when they start.

## How a script is made

Steps 1 to 3 happen on the user's computer, and the film is never uploaded.

1. FFmpeg cuts the film into scenes.
2. The local engine writes down the dialogue with [faster-whisper](https://github.com/SYSTRAN/faster-whisper), or reads
   an `.srt` / `.vtt` file.
3. The desktop app matches each line of dialogue to its scene.
4. `ai-gateway-service` sends the scene times, notes, dialogue and the user's request (text only) to the AI provider,
   which chooses the scenes that fit the target duration and narrates them. A script costs 5 to 30 credits. Instructions
   saved in the desktop settings are added to the request.
5. The timeline keeps the chosen scenes. The voiceover is recorded per scene, and the export plays each recording when
   its scene starts. A script with a different number of paragraphs than selected scenes is read in one go from the
   start instead.

The model does not see the picture. For a film with little dialogue, write a short note on each scene.

## Desktop sign-in

The desktop app opens a short-lived pairing session with its SHA-256 hardware id and sends the user to the website to
sign in. It then collects the token once and registers the computer as a licensed device.

## Local engine access

Every engine route except `/health` needs an `x-engine-token` header. The engine creates the token on first start in
`%APPDATA%\ErlangShen\engine-token` (`~/ErlangShen/engine-token` elsewhere), and the desktop app reads it from there.

## Desktop settings

Appearance, instructions, notifications and break reminders are kept on the computer. The account, billing, usage,
session and licensed computer pages read the server with the signed-in user's token.

## Where plans are enforced

- The server enforces AI credits and Vbee voices.
- The desktop app checks YouTube download, MP4 export, resolution, hardware encoding, scene reordering and the number of
  projects, because that work happens on the user's own computer.
- An admin can turn maintenance, new sign-ups, desktop sign-in and feedback on or off; `api-gateway` enforces it.
