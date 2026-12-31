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

## Layout

- `app/`: page, layout and styles
- `components/`: the workspace interface
- `lib/crm/`: types, demo data, rules and storage
- `index.html`: the earlier static version (V3.2), still served by GitHub Pages
