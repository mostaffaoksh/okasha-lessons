# Worker deployment (Cloudflare Workers + D1)

الموقع والـAPI شغالين على Cloudflare Workers مع قاعدة D1.

- URL: https://okasha-lessons.mostaffaoksh.workers.dev
- Account: Mostaffaoksh@gmail.com's Account (id d7f093109ba36bffce7be0e195affeaa)
- D1: okasha-db (id 653d8aa4-e949-4026-8b6b-3e63a89f1225, region weur)
- Secret: TEACHER_PASSWORD (set with `wrangler secret put TEACHER_PASSWORD`)
- Cron: every minute (settles active sessions server-side)

## نشر نسخة جديدة
```
cd worker
export CLOUDFLARE_API_TOKEN=...   # token with Workers Scripts:Edit + D1:Edit
export CLOUDFLARE_ACCOUNT_ID=d7f093109ba36bffce7be0e195affeaa
npx wrangler@latest deploy
```

## قاعدة البيانات
```
npx wrangler@latest d1 execute okasha-db --remote --file=schema.sql
```

الأسعار: ٦ ج.م للدقيقة (مصر) و٦٠ ريال للساعة (الخليج) — RATE_PIASTRES في wrangler.toml.
