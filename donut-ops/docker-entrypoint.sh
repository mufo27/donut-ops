#!/bin/sh
set -e
echo "[entrypoint] waiting for database..."
until node prisma/wait-db.js; do
  sleep 2
done
echo "[entrypoint] syncing schema..."
npx prisma db push --skip-generate
echo "[entrypoint] seeding if empty..."
if node prisma/seed-check.js; then
  npx tsx prisma/seed.ts
else
  echo "[entrypoint] skip seed (data exists)"
fi
echo "[entrypoint] starting app on :3000..."
exec npm run start
