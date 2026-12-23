#!/bin/sh
set -e
echo "[entrypoint] waiting for database..."
until node prisma/wait-db.js; do
  sleep 2
done
if [ "$BRANCHFLOW_ENV" = demo ] && [ "$BRANCHFLOW_SEED_DEMO" = 1 ]; then
node -e 'const u=new URL(process.env.DATABASE_URL); if(u.hostname!=="postgres" || u.pathname!=="/donutops") process.exit(1)'
echo "[entrypoint] syncing schema..."
npx prisma db push --skip-generate
echo "[entrypoint] seeding if empty..."
if node prisma/seed-check.js; then
  npx tsx prisma/seed.ts
else
  if [ "$?" -ne 1 ]; then echo "[entrypoint] seed check failed"; exit 1; fi
  echo "[entrypoint] skip seed (data exists)"
fi
fi
echo "[entrypoint] starting app on :3000..."
exec npm run start
