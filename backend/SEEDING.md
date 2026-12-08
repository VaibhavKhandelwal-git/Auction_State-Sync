# Development seed data

The seed adds eight demo accounts, wallets, 48 auctions (six in each category), and a realistic bid history. It is additive and idempotent: rows use deterministic IDs, duplicate inserts are skipped, and existing records are never updated or deleted.

## Safety

The seed refuses to run unless `GRABIT_SEED_ENV=development` is explicitly set and `DATABASE_URL` points to a loopback host (`localhost`, `127.0.0.1`, or `::1`). Never point it at a shared or production database.

The seed reads its curated, openly licensed product photos from `prisma/seed-images.json` and verifies each direct image URL before any database connection or write. Internet access is required for verification. Each image record keeps its source, creator, and license metadata. Some products have fewer than four suitable Commons photos; the script reports those shortfalls rather than reusing unrelated or duplicate images.

## Run

From PowerShell in the repository root:

```powershell
$env:GRABIT_SEED_ENV = "development"
npm --prefix backend run db:seed
```

To validate image availability without opening a database connection:

```powershell
$env:GRABIT_SEED_ENV = "development"
npm --prefix backend run db:seed -- --dry-run
```

## Demo credentials

All eight accounts use the password `GrabitDemo!2026`. Four seller accounts:

- `mira.seller@grabit.test`
- `kabir.seller@grabit.test`
- `ananya.seller@grabit.test`
- `dev.seller@grabit.test`

Four buyer accounts:

- `ishaan.buyer@grabit.test`
- `tara.buyer@grabit.test`
- `rohan.buyer@grabit.test`
- `sana.buyer@grabit.test`

These are local development-only accounts. Change the password before sharing a development environment.
