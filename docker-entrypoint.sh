#!/bin/sh
set -e

echo "Applying database migrations..."
npx prisma migrate deploy

echo "Seeding demo data if the database is empty..."
node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.newHire.count().then((c) => { console.log('existing hires: ' + c); process.exit(c === 0 ? 0 : 1); }).catch(() => process.exit(1));
" \
  && npx prisma db seed \
  || echo "Database already has data — skipping seed."

exec npm run start
