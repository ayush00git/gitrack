# gitrack

Tracks every pull request and issue you've opened on GitHub, across all the public repositories you contribute to. The inbox answers three questions: what needs you now, what you're waiting on, and what got merged.

gitrack is read-only: it never changes anything on GitHub. It isn't affiliated with GitHub.

## What it does

- **Choose your repositories:** after signing in you see every public repository where you've opened a pull request or an issue. Tick the ones you want; gitrack loads nothing else. You can change them any time under Repositories.
- **Inbox:** opens with one sentence, such as "5 need you, 4 waiting, and 9 merged". Below it, every repository with open pull requests is a block in the colour of its state, listing them with the reason in plain words. Click a block for everything in that repository.
- **Pull requests and Issues:** everything in the chosen repositories, with search, filters and sorting kept in the URL, so you can bookmark a view. More loads as you scroll.
- **Profile card:** your merged pull requests as a city for your GitHub profile. Every project is a building, every merge a lit window, and the latest ones are links below it. Off until you switch it on.
- **Cmd/Ctrl+K:** jump to any pull request, issue or repository.
- **Sync:** starts with the last 3 months, newest first. **Load 3 more months**, at the end of every list, goes further back. After that it fetches only what changed: when you open the app with data older than five minutes, when you return to the tab, or when you press the refresh button.

## Setup

You need Node.js 22.13 or newer, and PostgreSQL (developed on version 16).

### 1. Install

```bash
npm install
cp .env.example .env
```

Generate a value for `AUTH_SECRET` and another for `TOKEN_ENCRYPTION_KEY` in `.env`, running this once for each:

```bash
openssl rand -base64 32
```

### 2. Create the databases

On Debian or Ubuntu, with a password of your choice:

```bash
sudo apt install -y postgresql
sudo -u postgres psql <<'SQL'
CREATE ROLE gitrack LOGIN PASSWORD 'choose-a-password';
CREATE DATABASE gitrack OWNER gitrack;
CREATE DATABASE gitrack_test OWNER gitrack;
SQL
```

Put the user and password into `DATABASE_URL` and `TEST_DATABASE_URL`, then create the tables:

```bash
npm run db:migrate
```

`gitrack_test` is **erased on every test run**. The tests refuse to run if the database in `TEST_DATABASE_URL` has a name that doesn't end in `_test`.

### 3. Create a GitHub OAuth app

1. Open <https://github.com/settings/applications/new>.
2. Enter:
   - **Homepage URL:** `http://localhost:3000`
   - **Authorization callback URL:** `http://localhost:3000/api/auth/callback/github`
3. Register the app and generate a client secret.
4. Put the client ID in `AUTH_GITHUB_ID` and the secret in `AUTH_GITHUB_SECRET`.

Apps with expiring tokens work too: gitrack renews them.

### 4. Start

```bash
npm run dev
```

Open <http://localhost:3000>. For a production build, run `npm run build` and then `npm start`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the development server |
| `npm run build` / `npm start` | Builds and serves for production |
| `npm run typecheck` | Checks types |
| `npm run lint` | Runs ESLint |
| `npm test` | Rebuilds the test database from the migrations, then runs all tests |
| `npm run db:migrate` | Applies new migrations to `DATABASE_URL` |
| `npm run db:generate` | Writes a migration after a change to `src/db/schema.ts` |

## How it works

Pages read only from PostgreSQL. A sync copies data from GitHub's GraphQL API into it, on the server.

| Path | Contents |
| --- | --- |
| `src/lib/inbox` | The inbox rules, as a pure function. The priority order is documented in `classify.ts` |
| `src/lib/sync` | The sync: lock, search, mapping and storage |
| `src/lib/github` | GraphQL client, queries, tokens and error handling |
| `src/lib/data` | All reads, always bound to one user |
| `src/lib/auth`, `src/lib/crypto` | Sign-in, account deletion, token encryption |
| `src/db`, `drizzle` | Schema and migrations |
| `src/components`, `src/app` | Interface, pages and API routes |

### The profile card

People paste a snippet from the Card page into their README once. Its images (`/card/<login>/…`) and links (`/card/<login>/open/<n>`) are drawn from the current data, so the snippet never changes. GitHub allows one link per image, which is why each merged pull request is an image of its own.

Viewing a card refreshes its numbers when they are older than about a day, using its owner's own GitHub access. Images are cached for half an hour, and GitHub keeps its own copy for a while too.

The code is in `src/lib/card`. Letters are drawn as outlines because such images can't load fonts; `node scripts/build-card-glyphs.mjs` creates them from Bricolage Grotesque (SIL Open Font License).

### Privacy and security

- Profile cards are the only thing other people can see, and only of users who switched theirs on.
- Sign-in asks for the `read:user` scope only.
- Access tokens are encrypted with AES-256-GCM before they're stored, and each is bound to its user. They're never sent to the browser or logged. The session cookie holds only an internal user id.
- Every query is limited to the signed-in user.
- Deleting your account (avatar menu, then Account) removes all stored data and asks GitHub to revoke gitrack's access.
- If `TOKEN_ENCRYPTION_KEY` changes, stored tokens can't be read and everyone has to sign in again.

## Known limits

- **Three months by default.** Older items are left out, open pull requests included, until you choose **Load 3 more months**.
- **New repositories aren't added by themselves.** When you contribute somewhere new, it shows up on the Repositories page for you to tick.
- **Public repositories only.** Reading private ones would take GitHub's `repo` scope, which includes write access.
- **Push times are estimates.** GitHub doesn't expose them, so gitrack uses commit dates. If you push a commit you made long before, a pull request can stay under "Needs you" until you reply or push something newer.
- **Conflicts can show up late.** GitHub works them out in the background. Until it has, gitrack reports nothing rather than guessing.
- **Archived repositories** are left out of the inbox, because nobody can act there. Their pull requests are still in the lists.
- **Very busy pull requests:** only the most recent comments, reviews and review threads are read.
- **Linked items:** up to five are shown per pull request or issue, with a count of the rest.
- **Incomplete answers from GitHub** are counted and shown as a warning. A closed pull request or an issue that was missing is fetched again only when it next changes.
- **Syncs run inside the web server.** If it stops during a sync, the sync can be restarted after two minutes. An interrupted import starts over, but keeps what it already saved.

## License

[Apache 2.0](LICENSE)
