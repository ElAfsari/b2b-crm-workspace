# b2b-crm-workspace

B2B CRM prototype designed to simplify customer relationship management and business workflows. All records are synthetic.

Built with Next.js, React and TypeScript. Data is currently kept in the browser's local storage.

## Run it

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Other commands

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Production build |

## Features

- Accounts, contacts, activities and tasks, with search, filters and overdue flags
- Assistant that sorts a customer message by topic and priority, drafts a reply and creates a follow-up task. It uses keyword rules for now; no AI model is connected
- Conversation review, follow-up reminders and analytics

## Layout

- `app/`: one folder per page, plus the shared layout and styles
- `components/`: the interface
- `lib/crm/`: types, demo data, rules and storage
- `index.html`: the earlier static version (V3.2), still served by GitHub Pages
