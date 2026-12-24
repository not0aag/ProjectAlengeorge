# Contributing

Thanks for helping improve Alengeorge.

## Setup

1. Use Node 20 or 22 (`nvm use`).
2. Run `npm ci`.
3. Run `npm run dev` for the API and Vite UI.

## Checks

Before opening a pull request:

```bash
npm run lint
npm run format:check
npm test
npm run build
```

Keep authentication changes covered by unit or API tests. Do not commit `.env`, SQLite files, or generated secrets in `data/`.

## Style

- ESM only
- Prettier defaults in `.prettierrc.json`
- Accessible form labels and visible focus states on any UI change
