# ⚓️ CrewLink — Telegram job bot for seafarers

Aggregates maritime vacancies from crewing RSS feeds and public Telegram
channels, extracts **rank / vessel type / salary** from each posting, and pushes
matching jobs to seafarers — always with a **direct link to the source**.

- 🌐 Trilingual UI: Ukrainian / English / Russian
- 🎯 Profile-based matching (rank + vessel type + min salary)
- 🔔 Auto-alerts on new matching vacancies
- ⭐ Saved vacancies
- 🛡 Built-in anti-scam reminder ("never pay for a job")
- 🗄 Zero native deps — uses Node's built-in `node:sqlite`

## Quick start

```bash
npm install
cp .env.example .env          # then paste your @BotFather token into .env
npm start
```

Get a bot token from [@BotFather](https://t.me/BotFather) → `/newbot`.
Put your Telegram numeric id into `ADMIN_IDS` (ask [@userinfobot](https://t.me/userinfobot))
to unlock `/refresh` and `/stats`.

### Test the aggregator without a bot token

```bash
npm run refresh
```

Pulls every source once, stores vacancies, prints a per-source breakdown.

## How it works

```
sources (rss / telegram / seed)  ──►  extract rank·vessel·salary  ──►  SQLite
                                                                          │
        user profile (rank, vessel, salary)  ──►  match & paginate  ◄─────┘
                                                                          │
        scheduler (every REFRESH_MINUTES)  ──►  push new matches  ────────┘
```

- **Sources** are declared in [`src/config.js`](src/config.js). Add an RSS feed
  or a public Telegram channel (`t.me/s/<channel>`) by appending one line.
- **Extractors** live in [`src/extract.js`](src/extract.js) — rank/vessel
  dictionaries + salary regex. Extend the vocabulary there.
- The bot never invents jobs: every card links to the original posting, and
  reminds users to verify the agency and never pay for placement.

## Commands

| Command    | Who    | What                              |
| ---------- | ------ | --------------------------------- |
| `/menu`    | all    | Main menu                         |
| `/find`    | all    | Search jobs matching your profile |
| `/help`    | all    | Help                              |
| `/refresh` | admin  | Force-pull all sources now        |
| `/stats`   | admin  | Users / vacancies / sources       |

## Deploy (later)

The bot uses long polling, so any always-on Node host works (VPS, Railway,
Render, a Raspberry Pi). Set the env vars, run `npm start` under a process
manager (`pm2`, `systemd`), and you're live. The SQLite file lives in `./data`.

## Roadmap ideas

- Region / joining-port filter
- CV upload → one-tap apply where the source supports it
- More sources (JobMarineMan, Sea Career, Crewell RSS, additional TG channels)
- Saved-search digests ("your weekly tanker jobs")
