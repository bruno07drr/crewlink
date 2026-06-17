# Deploying CrewLink

CrewLink is one Node process that runs **the Telegram bot (long polling)** and **the Mini App web server** together. It needs:

- An always-on host
- A public **HTTPS** URL (Telegram Mini Apps require HTTPS) → set as `PUBLIC_URL` and as the bot's Web App button
- Env vars (see `.env.example`)

It uses Node's built-in `node:sqlite`, so there are **no native build steps** — any Node 22.5+ host works.

## Environment variables

| Var | Required | Notes |
|---|---|---|
| `BOT_TOKEN` | yes (for the bot) | from @BotFather |
| `PUBLIC_URL` | yes (for Mini App) | the HTTPS URL the app is served from |
| `ANTHROPIC_API_KEY` | recommended | without it, a heuristic CV parser is used |
| `ADMIN_IDS` | optional | comma-separated Telegram ids for `/refresh` `/stats` |
| `PORT` | optional | default 8080 (most hosts inject this) |
| `DB_PATH` | optional | default `./data/crewlink.db` (resolved to project root) |

Health check endpoint: `GET /health` → `{ ok, vacancies, ai }`.

---

## Local (HTTPS tunnel)

```bash
npm install
cp .env.example .env          # fill BOT_TOKEN, ANTHROPIC_API_KEY
npm start                     # bot + server on :8080
# in another terminal — expose it over HTTPS:
cloudflared tunnel --url http://localhost:8080
```
Put the printed `https://….trycloudflare.com` URL into `PUBLIC_URL` (restart `npm start`) and into @BotFather → Bot Settings → Menu Button.

## Railway

1. New Project → Deploy from GitHub repo.
2. Variables → add `BOT_TOKEN`, `ANTHROPIC_API_KEY`, `PUBLIC_URL` (your Railway domain).
3. Add a **Volume** mounted at `/app/data` so the DB persists.
4. Railway sets `PORT` automatically. Deploy → copy the public domain → set it as `PUBLIC_URL` and in @BotFather.

## Render

1. New → Web Service → connect repo (Docker or Node).
2. Build `npm ci`, start `npm start`. Add a **Disk** at `/app/data`.
3. Set env vars; use the `onrender.com` URL as `PUBLIC_URL`.

## Docker / VPS

```bash
docker build -t crewlink .
docker run -d --name crewlink -p 8080:8080 --env-file .env \
  -v crewlink_data:/app/data crewlink
```
Front it with a reverse proxy (Caddy/Nginx) for TLS, or use Cloudflare. On a bare VPS without Docker, run under `pm2`:
```bash
pm2 start npm --name crewlink -- start
pm2 save && pm2 startup
```

## After deploy — wire the Mini App in @BotFather

1. `/setmenubutton` (or Bot Settings → Menu Button) → set the Web App URL = `PUBLIC_URL`.
2. Optional: `/setdescription`, `/setabouttext`, `/setuserpic`.
3. Test: open the bot → tap the menu button → the Mini App opens.

> Scaling note: long polling is fine for moderate traffic. If you later need multiple instances or webhooks, switch `bot.start()` to webhook mode and add a `/webhook` route — not required for launch.
