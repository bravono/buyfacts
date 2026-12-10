# BuyFacts Deployment & Operations Guide

## Server Overview

Application Path:

```bash
/var/www/buyfacts
```

Nginx Site Config:

```bash
/etc/nginx/sites-enabled/buyfacts
```

Application Port:

```bash
3000
```

Database:

```text
PostgreSQL
Database Name: buyfacts
Host: localhost
Port: 5432
```

Process Manager:

```text
PM2
```

---

# Architecture

```text
Internet
   ↓
Nginx
   ↓
localhost:3000
   ↓
Next.js
   ↓
Prisma + PrismaPg
   ↓
PostgreSQL
```

---

# Critical Deployment Rule

Always use the PM2 ecosystem file.

CORRECT:

```bash
sudo pm2 start ecosystem.config.js
```

Restart:

```bash
sudo pm2 restart ecosystem.config.js --update-env
```

NEVER do this:

```bash
sudo pm2 start ./node_modules/next/dist/bin/next --name buyfacts --cwd /var/www/buyfacts -- start
```

This bypasses environment loading and can break database access.

---

# Standard Deployment Procedure

```bash
cd /var/www/buyfacts

git pull

npm install

npm run build

sudo pm2 restart ecosystem.config.js --update-env

sudo pm2 save
```

Verify:

```bash
sudo pm2 list
```

Open site:

```bash
https://dev.buyfacts.com
```

---

# PM2 Commands

View running applications:

```bash
sudo pm2 list
```

View logs:

```bash
sudo pm2 logs buyfacts
```

View last 100 lines:

```bash
sudo pm2 logs buyfacts --lines 100
```

View process details:

```bash
sudo pm2 describe buyfacts
```

View process environment:

```bash
sudo pm2 env <process-id>
```

Example:

```bash
sudo pm2 env 3
```

Check DATABASE_URL:

```bash
sudo pm2 env <process-id> | grep DATABASE_URL
```

Save PM2 configuration:

```bash
sudo pm2 save
```

---

# Application Logs

Output Log:

```bash
sudo tail -f /root/.pm2/logs/buyfacts-out.log
```

Error Log:

```bash
sudo tail -f /root/.pm2/logs/buyfacts-error.log
```

View recent errors:

```bash
sudo tail -100 /root/.pm2/logs/buyfacts-error.log
```

---

# Nginx Operations

Test configuration:

```bash
sudo nginx -t
```

Reload:

```bash
sudo systemctl reload nginx
```

Restart:

```bash
sudo systemctl restart nginx
```

Nginx Access Log:

```bash
sudo tail -f /var/log/nginx/access.log
```

Nginx Error Log:

```bash
sudo tail -f /var/log/nginx/error.log
```

---

# PostgreSQL Operations

Check service:

```bash
sudo systemctl status postgresql
```

Open PostgreSQL shell:

```bash
sudo -u postgres psql
```

Open buyfacts database:

```bash
sudo -u postgres psql -d buyfacts
```

Exit PostgreSQL shell:

```sql
\q
```

Test database:

```bash
sudo -u postgres psql -d buyfacts -c "SELECT 1;"
```

Expected:

```text
 ?column?
----------
        1
```

Connect with connection string:

```bash
psql "postgresql://postgres:<password>@localhost:5432/buyfacts"
```

Expected:

```text
buyfacts=#
```

---

# Environment Variables

Main environment file:

```bash
/var/www/buyfacts/.env
```

Verify DATABASE_URL:

```bash
grep "^DATABASE_URL=" .env
```

Verify running application sees DATABASE_URL:

```bash
sudo pm2 env <process-id> | grep DATABASE_URL
```

---

# Troubleshooting

## Site returns Unexpected Error

Check:

```bash
sudo pm2 logs buyfacts --lines 100
```

Errors are almost always here.

---

## Login fails

Check PM2 logs:

```bash
sudo pm2 logs buyfacts --lines 100
```

Verify database access:

```bash
sudo -u postgres psql -d buyfacts -c "SELECT 1;"
```

Verify DATABASE_URL in running process:

```bash
sudo pm2 env <process-id> | grep DATABASE_URL
```

---

## Database Errors

Verify postgres service:

```bash
sudo systemctl status postgresql
```

Verify connection string:

```bash
grep "^DATABASE_URL=" .env
```

Verify PostgreSQL accepts connection:

```bash
psql "postgresql://postgres:<password>@localhost:5432/buyfacts"
```

---

## Error:

```text
SASL: SCRAM-SERVER-FIRST-MESSAGE:
client password must be a string
```

Root Cause Previously Encountered:

Application was started directly with:

```bash
pm2 start next
```

instead of:

```bash
pm2 start ecosystem.config.js
```

Result:

```text
DATABASE_URL not properly loaded into runtime
```

Fix:

```bash
sudo pm2 restart ecosystem.config.js --update-env
```

Verify:

```bash
sudo pm2 env <process-id> | grep DATABASE_URL
```

---

## Error:

```text
EADDRINUSE: address already in use :::3000
```

Meaning:

Another process is already listening on port 3000.

Find it:

```bash
sudo ss -tulpn | grep 3000
```

Do not start another instance.

---

## Site Down

Check Nginx:

```bash
sudo systemctl status nginx
```

Check PM2:

```bash
sudo pm2 list
```

Check Port 3000:

```bash
sudo ss -tulpn | grep 3000
```

Expected:

```text
next-server listening on :3000
```

---

# Useful Diagnostics

Find what owns port 3000:

```bash
sudo ss -tulpn | grep 3000
```

Find Next.js process:

```bash
ps aux | grep next
```

Check PM2 environment:

```bash
sudo pm2 env <process-id>
```

Check all logs:

```bash
sudo pm2 logs
```

View live application errors:

```bash
sudo tail -f /root/.pm2/logs/buyfacts-error.log
```

---

# Lessons Learned (2026-12-09)

Issue:

```text
Unexpected login errors
Database inaccessible
```

Observed Error:

```text
SASL: SCRAM-SERVER-FIRST-MESSAGE:
client password must be a string
```

Investigation Findings:

✅ PostgreSQL running

✅ DATABASE_URL correct

✅ Manual database connection works

✅ Application code uses process.env.DATABASE_URL

✅ Environment file exists

Root Cause:

Application was started outside ecosystem.config.js and runtime environment variables were not properly loaded.

Resolution:

```bash
sudo pm2 restart ecosystem.config.js --update-env
```

Outcome:

✅ Login fixed

✅ Database connectivity restored

✅ Application functional