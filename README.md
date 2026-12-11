# DineDesk

[![CI](https://github.com/libenkbw-sketch/dinedesk/actions/workflows/ci.yml/badge.svg)](https://github.com/libenkbw-sketch/dinedesk/actions/workflows/ci.yml)

Backend for a multi-branch restaurant platform: menus, reservations, orders, payments and reporting.

## Quick start

```bash
npm install
cp .env.example .env      # then set your database password
npm run db:migrate
npm run db:seed
npm run dev
curl localhost:3000/ready
```

## Checks

```bash
npm run check   # typecheck + lint + format check
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow.

## Documentation

- [Build journal](docs/journal/) - every step, start to finish
- [Architecture decisions](docs/adr/) end
