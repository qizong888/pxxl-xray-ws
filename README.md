# pxxl-xray-ws

Minimal XRay VLESS + WebSocket server for Pxxl (free tier).

## How it works

- `server.js` downloads the official XRay binary from GitHub releases at startup.
- It writes a VLESS + WebSocket config from environment variables and spawns XRay.
- Pxxl's edge terminates TLS; the container serves plain VLESS + WS on `$PORT`.

## Deploy on Pxxl

1. Push this repo to GitHub.
2. Log in at `app.pxxl.app` with GitHub OAuth and install the Pxxl GitHub App on this repo.
3. Create a project from this repo (Node, `npm start`).
4. Set environment variables (never commit them):
   - `UUID` — VLESS client id, a fresh UUIDv4
   - `WSPATH` — WebSocket path, must start with `/` (e.g. `/ws`)
   - `PORT` — injected by Pxxl, do not set it manually
5. Deploy and wait for Deployed.

## Client

VLESS + WS + TLS, host/SNI = the Pxxl domain, port 443, path = `WSPATH`, uuid = `UUID`.
