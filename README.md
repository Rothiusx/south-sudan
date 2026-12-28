# South Sudan guild loot app

Shows who got which item in our WoW Forever raids, why, and who else wanted it. The full plan is in [PLAN.md](PLAN.md).

## Local setup

You need [Bun](https://bun.sh) and Docker.

1. `bun install`
2. Copy `.env.example` to `.env.local` and fill it in. See [Discord](#discord) for the `DISCORD_*` values.
3. `docker compose up -d --wait` starts Postgres
4. `bun run db:migrate` creates the tables
5. `bun run dev`, then open <http://localhost:3000>

`docker compose down` stops the database and keeps its data. `docker compose down -v` deletes the data too.

`bun run db:studio` opens a browser view of the database.

### Discord

1. Create an application in the [Discord developer portal](https://discord.com/developers/applications). No bot is needed.
2. Under **OAuth2**, add the redirect URL `<BETTER_AUTH_URL>/api/auth/callback/discord` for every address the app runs on.
3. Copy the client ID and secret into the env vars.
4. In Discord, turn on **Settings → Advanced → Developer Mode**. Then right-click the server, the roles and the admin's user to copy their IDs.

## Commands

| Command               | What it does                                |
| --------------------- | ------------------------------------------- |
| `bun run check`       | Lint and formatting. `bun run fix` fixes it |
| `bun run typecheck`   | Type check                                  |
| `bun run test`        | Tests. Don't use `bun test`                 |
| `bun run db:generate` | New migration after a change in `src/db`    |
| `bun run db:migrate`  | Runs migrations on the configured database  |

## Deploy to Vercel

1. Create a Neon database in **Frankfurt** (`aws-eu-central-1`), the same region as `fra1` in `vercel.json`.
2. Run `bun run db:migrate` with `DATABASE_URL_DIRECT` set to Neon's direct connection string. Do this again before deploying a new migration.
3. Import the repo in Vercel and add the env vars from `.env.example`. `DATABASE_URL` is the pooled connection string.
4. Set `BETTER_AUTH_URL` to the production address and add its redirect URL in Discord.

Discord login only works on addresses registered as a redirect URL, so it doesn't work on Vercel's preview deployments.
