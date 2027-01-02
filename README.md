# B2B CRM Workspace · V5

B2B CRM prototype designed to simplify customer relationship management and business workflows. All records are synthetic.

Built with Next.js, React and TypeScript. Data is stored in Postgres and served by a JSON API.

## AI Operations Hub

Open **AI Operations → Operations Hub** at `/operations`. The registry groups four existing workflows under the sales assistant and conversation agent. It also lists the Python agent in [`agent/`](agent/README.md). Open a skill to jump directly to its assistant tool.

### Walkthrough

1. Freeze a starting point for completed tasks and reviewed conversations. The server captures counts and denominators from your records. Each workspace gets one timestamped snapshot. Compare it with live rates as work progresses. These rates describe the current backlog and do not establish causal time savings.
2. Select **Restricted**, enable review for all conversations and save. Run inbox triage. The server uses local rules before reserving Claude quota and routes the draft to **Needs review**. Review the draft in Conversations. Existing follow-up and activity creation still run. Nothing is sent to customers.
3. Return to the hub. Check the reviewed count against the baseline and inspect the rules run. **Internal** restores Claude eligibility except for skills marked local. Demo sessions always use rules. Classification is a workspace routing choice, not automated sensitive data detection.
4. In a connected account using synthetic data, run a permitted skill and refresh the hub. Adoption measures Claude answers divided by all recorded answers this UTC month. Coverage counts skills with at least one Claude answer. Neither metric counts distinct employees.

Demo visitors start with sample runs and two sample proposals. The hub labels them as sample data.

### Agents and human approval

Each outside agent gets its own key under **Agent access**, with one of three levels:

- **Human only**: the agent reads and a person does the work.
- **Human in the loop**: the agent proposes tasks. A person approves or rejects each one under **Agent approvals**.
- **Autonomous**: the agent adds tasks itself. Each one is logged in the same list.

The server enforces the level, so a prompt injected into a customer message cannot widen it. A **Restricted** workspace gives agents no customer records. Revoking a key stops its agent at once. The agent in [`agent/`](agent/README.md) uses all of this.

### Cost and rollout

The default $25 monthly budget displays in-app warnings at 80% and 100% on load or refresh. It is advisory. The existing 50-question daily cap remains independent. Estimated spend uses the December 2026 list price of the model that answered, kept in `lib/crm/operations.ts`. A model missing there counts at the highest known price, so spend is not understated. Runs recorded before this change keep the cost they were given. Only successful parsed answers supply token counts. Failed calls, retries, cache pricing and provider-specific adjustments can make invoices differ.

Run `npm ci` and apply `npm run db:migrate` to hosted Postgres before deploying V5. Local development migrates automatically. Migration 0005 only adds user-owned policies, baselines and run metadata. Migration 0006 adds agent keys, of which only a hash is stored, and proposals. No historical costs are inferred. Run logs exclude prompts and answer text. Resetting sample CRM records retains operations history and settings. Deleting the user cascades to these tables.

### API and MCP

- `GET /api/operations` returns the signed-in user's report. POST the full policy or `{"action":"freeze"}` to the same route. A second freeze returns 409.
- `{"action":"createKey","name":"…","level":"Human in the loop"}`, `{"action":"revokeKey","id":"…"}` and `{"action":"decide","id":"…","approve":true}` on the same route manage agent keys and proposals. They need a signed-in person: an agent's key does not open this route.
- `POST /api/mcp` speaks stateless MCP Streamable HTTP. A browser session gets `operations_report` only. An agent sends `Authorization: Bearer <key>` and also gets the tools below. Keys work on this route alone.

| Tool | What it does | Access level |
| --- | --- | --- |
| `operations_report` | Aggregate usage, cost, productivity and baseline | Any |
| `list_open_deals` | Open deals with days overdue and days since contact | Any |
| `account_history` | One account's activities, tasks, deals and messages | Any |
| `record_run` | Reports the model and tokens of an agent run | Any |
| `propose_task` | Proposes a follow-up task, or adds it | Human in the loop, Autonomous |

Try this in the signed-in app's browser console to inspect the tool result without copying credentials.

```js
const response = await fetch("/api/mcp", {
  method: "POST",
  headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
  body: JSON.stringify({
    jsonrpc: "2.0", id: 1, method: "tools/call",
    params: { name: "operations_report", arguments: {} }
  })
});
console.log(JSON.parse((await response.json()).result.content[0].text))
```

## Run it

Requires Node.js 22.18 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:3000. With no configuration, development uses a local Postgres stored in `.data/`; delete that folder to start over. Create an account on the first screen; each new user starts with their own demo records.

## Use a hosted database

1. Create a Postgres database, for example at Neon (copy the pooled connection string) or Supabase (**Connect > Transaction pooler**).
2. Copy `.env.example` to `.env.local` and set `DATABASE_URL`.
3. Run `npm run db:migrate` and start the app.

## Deploy to Vercel

1. In Vercel, choose **Add New > Project** and import this repository. Before deploying, add the environment variable `BETTER_AUTH_SECRET` for **Production**, with the output of `openssl rand -base64 32`.
2. The first deployment stops with `DATABASE_URL is not set`. That is expected.
3. In the project's **Storage** tab, create a **Neon** Postgres database in Washington, D.C. (`iad1`), where Vercel runs new projects by default. Leave Neon's own Auth off. When connecting it to the project, select only the **Production** environment, so that previews of branches cannot touch live data. This sets `DATABASE_URL`.
4. Redeploy. Each production deployment applies new migrations before it builds.
5. Optional: add `ANTHROPIC_API_KEY` for **Production** and redeploy. Read the cost note below first.

Every push to `main` then deploys by itself. Other hosts work too: set the variables in `.env.example`, run `npm run db:migrate`, then `npm run build` and `npm start`.

## Connect Claude

The assistant works without Claude, using simple keyword rules and templates. To connect it, sign in or set a key, then restart the app:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

A deployment needs `ANTHROPIC_API_KEY`. Every answer names its engine, so you can see whether Claude or the rules wrote it. If Claude is unavailable, the rules answer.

- **Cost:** Anthropic bills each question. A user can ask 50 a day (`DAILY_LIMIT` in `lib/server/assistant.ts`), after which the rules answer. Anyone can create an account, so also set a spend limit in the Claude Console.
- **Data:** a question sends the chosen account's name, region, contact names, recent activities, deals, tasks and messages to Anthropic, but not the contacts' email address field. The model, Claude Opus 5.6, requires 30-day data retention.
- **Control:** summaries, emails and suggested tasks are only shown. A task is saved when you add it, and nothing is sent to customers.

## Users

**Try the demo** on the sign-in page opens the app without an account. Each visitor gets their own sample records, which are deleted after 7 days (`DEMO_DAYS` in `lib/demo.ts`). The assistant always uses its rules in a demo, so visitors cost nothing at Anthropic.

People sign in with an email and password (Better Auth). Every record belongs to one user: the API only reads and writes rows of the signed-in user, and the database refuses links between records of different users.

A production deployment also needs `BETTER_AUTH_SECRET` and, outside Vercel, `BETTER_AUTH_URL`; see `.env.example`. Anyone can create an account. Emails are not verified and there is no password reset yet, because both need an email service.

## Other commands

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Production build. Running it needs `DATABASE_URL` |
| `npm run db:generate` | Create a migration after changing `lib/server/schema.ts` |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |

## Features

- Accounts, contacts, deals, activities and tasks, with search, filters and overdue flags
- Deals pipeline: a board to drag deals from lead to won, or a list. Values are in whole euros
- Analytics dashboard: pipeline by stage, forecast, win rate, deal value by month and activity per week, for all accounts or one
- CSV export of any list as filtered, and CSV import with a preview
- AI assistant (Claude, with keyword rules as the fallback):
  - sorts a customer message by topic and priority, drafts a reply and creates a follow-up task
  - summarizes an account and suggests next steps
  - drafts emails
  - finds tasks in meeting notes
- Conversation review, follow-up reminders and analytics

## CSV files

Each page has **Import CSV** and **Export CSV**. An export can be imported again. In the import window you can download a template with the right headings.

- Accounts are matched by name, so import accounts first.
- An import saves every row or, if any row has a problem, none, and lists the rows to fix. Rows equal to an existing record are skipped.
- Commas, semicolons and tabs all work as separators, up to 1000 rows a file. Dates are written YYYY-MM-DD.

## API

Requests and responses are JSON. All endpoints below need a signed-in session and return 401 without one; sign-in itself is under `/api/auth`. Errors look like `{ "error": "Company name is required" }`.

| Endpoint | Methods | Purpose |
| --- | --- | --- |
| `/api/workspace` | GET | Everything in one response |
| `/api/{accounts,contacts,deals,activities,tasks}` | GET, POST | List, add |
| `/api/import/{accounts,contacts,deals,activities,tasks}` | POST | Add many `rows`, or none if one is wrong |
| `/api/{accounts,contacts,deals,activities,tasks}/:id` | PATCH, DELETE | Change the fields sent, delete |
| `/api/conversations` | GET, POST | List; analyze a message (`account`, `message`) |
| `/api/conversations/:id` | PATCH, DELETE | Save the reviewed `draft`, delete |
| `/api/assistant/summary` | POST | Summary and next steps for an `account` |
| `/api/assistant/email` | POST | Email draft (`account`, `purpose`, optional `contact` id) |
| `/api/assistant/tasks` | POST | Tasks found in a `note` about an `account` |
| `/api/reminders` | POST | Log reminders for due tasks |
| `/api/reset` | POST | Replace all of the user's records with the demo data |

`/api/conversations`, `/api/assistant/*` and `/api/reminders` accept an optional `today` (YYYY-MM-DD) so that due dates follow the caller's time zone.

## Layout

- `app/`: one folder per page, plus the shared layout and styles
- `components/`: the interface
- `app/api/`: the API routes
- `lib/crm/`: types, demo data and rules shared by browser and server, and the browser's data store
- `lib/server/`: database schema, validation and queries
- `drizzle/`: database migrations, applied by `scripts/migrate.mts`
- `index.html`: the earlier static version (V3.2), still served by GitHub Pages
