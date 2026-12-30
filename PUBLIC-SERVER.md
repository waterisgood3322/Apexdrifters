# Apex / Afterdark — Deploy a shared public server

## What players need

The game runs on the server, not a player's laptop. Once an operator deploys it, share the public **HTTPS address**. Players only need a WebGL-capable browser. The server and its website must be served at the same hostname; do not upload just `public/` to a static website.

## Deploy once (Render example)

1. Extract this ZIP. Put the **contents of `apex-afterdark/`**, including `render.yaml` and `Dockerfile`, at the root of a Git repository you control. Use only a hosting service and repository authorized for your use.
2. In the Render dashboard, create a **Blueprint** and select that repository. Review the service and plan before deploying. The included Blueprint defines one Docker web service, port `10000`, and the HTTP health check `/healthz`. The free plan in the example is for testing; it can sleep when idle. Check current plan limits in [Render’s free-service docs](https://render.com/docs/free).
3. After deployment, open the service’s assigned HTTPS URL. Verify that `/healthz` returns `ok`, then open **Multiplayer**. Create a room and test the invite in a different browser or with a friend before distributing the address.

References: [Render Blueprint YAML reference](https://render.com/docs/blueprint-spec), [Render health checks](https://render.com/docs/health-checks).

## Other Node.js or Docker hosts

Run `node server.mjs` using Node.js 20 or newer, or build the included Dockerfile. The host must forward HTTPS traffic to the app bound to `0.0.0.0` at `$PORT` (default `8080`). Set `APEX_PUBLIC=1` for a public deployment. If hosting on your own machine behind a reverse proxy on that same machine, bind Node to loopback instead and expose only the HTTPS proxy. Forward the application from the hostname root. Preserve streaming on `/api/rooms/.../events`: no proxy response buffering or transformations, and allow long-lived connections. The browser uses `Authorization` headers on room streams; avoid logging authorization headers.

**Use one running instance.** Rooms, readiness, and races are in memory. Multiple independent instances behind a load balancer will not share rooms; restarts, host spin-downs, and redeploys clear active rooms. Public hosting adds no accounts, moderation, or cross-server federation. This build is intended for friends or small communities, not competitive or production matchmaking. Unlisted rooms are not shown in the directory, but anyone given a valid link or code can join while the lobby is open.

## Play

- **Create:** Everyone uses the public server's Multiplayer page. Select **Create Room**, then **Copy Invite Link** or **Copy Code**. Listing the room is optional.
- **Join by link:** Open the link, enter a driver name, and select **Join Invited Room**.
- **Join by code:** Open the same public server, enter the 8-character code, and select **Join by Code**. Uppercase, lowercase, and a single middle hyphen are accepted. A code alone does not identify the server.
- **Race:** Guests select **Ready Up**. The room creator starts the race. No player runs a launcher.

## Local smoke test (optional)

Run `node server.mjs` from the extracted folder and open `http://localhost:8080/?mode=multiplayer`. This URL is for your computer only; don't send it to friends over the internet. Older local launchers remain under **Server Operator Tools** for LAN testing. For the intended internet flow, use the deployed HTTPS URL instead.

To test the HTTP API and invite handling without a cloud account, run `node --test test/public-server.test.mjs`.
