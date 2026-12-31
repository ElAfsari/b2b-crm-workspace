# b2b-crm-workspace

B2B CRM prototype designed to simplify customer relationship management and business workflows. All records are synthetic.

Built with Next.js, React and TypeScript. Data is stored in Postgres and served by a JSON API.

## Run it

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:3000. With no configuration, development uses a local Postgres stored in `.data/`; delete that folder to start over.

## Use Supabase

1. Create a project at supabase.com and copy its **Transaction pooler** connection string (Connect button).
2. Copy `.env.example` to `.env.local` and set `DATABASE_URL`.
3. Run `npm run db:migrate`, start the app, and choose **Reset demo data** to add the demo records.

> There is no sign-in yet: anyone who can reach the app can read, change and reset its data. Do not deploy it publicly until sign-in is added.

## Other commands

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Production build. Running it needs `DATABASE_URL` |
| `npm run db:generate` | Create a migration after changing `lib/server/schema.ts` |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |

## Features

- Accounts, contacts, activities and tasks, with search, filters and overdue flags
- Assistant that sorts a customer message by topic and priority, drafts a reply and creates a follow-up task. It uses keyword rules for now; no AI model is connected
- Conversation review, follow-up reminders and analytics

## API

Requests and responses are JSON. Errors look like `{ "error": "Company name is required" }`.

| Endpoint | Methods | Purpose |
| --- | --- | --- |
| `/api/workspace` | GET | Everything in one response |
| `/api/{accounts,contacts,activities,tasks}` | GET, POST | List, add |
| `/api/{accounts,contacts,activities,tasks}/:id` | PATCH, DELETE | Change the fields sent, delete |
| `/api/conversations` | GET, POST | List; analyze a message (`account`, `message`) |
| `/api/conversations/:id` | PATCH, DELETE | Save the reviewed `draft`, delete |
| `/api/reminders` | POST | Log reminders for due tasks |
| `/api/reset` | POST | Replace all records with the demo data |

`/api/conversations` and `/api/reminders` accept an optional `today` (YYYY-MM-DD) so that due dates follow the caller's time zone.

## Layout

- `app/`: one folder per page, plus the shared layout and styles
- `components/`: the interface
- `app/api/`: the API routes
- `lib/crm/`: types, demo data and rules shared by browser and server, and the browser's data store
- `lib/server/`: database schema, validation and queries
- `drizzle/`: database migrations
- `index.html`: the earlier static version (V3.2), still served by GitHub Pages
