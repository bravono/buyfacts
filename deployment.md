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
PM2 (fork mode, 1 instance via ecosystem.config.js)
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

# Operational Dos and Don'ts

## ✅ DOs (Best Practices)

* **DO always manage the app via `ecosystem.config.js`:**
  * Run `sudo pm2 start ecosystem.config.js` or `sudo pm2 restart ecosystem.config.js --update-env`.
  * Keep `exec_mode: "fork"` and `instances: 1` explicitly defined in `ecosystem.config.js` to avoid Next.js IPC/cluster disconnects.
  * Set `max_restarts`, `restart_delay`, and `max_memory_restart` in `ecosystem.config.js` to prevent sub-second crash loops and out-of-memory kills.
* **DO verify port `3000` ownership before and after restarts:**
  * Check `sudo ss -tulpn | grep :3000` and compare the listening PID with `sudo pm2 describe buyfacts` to confirm Nginx is routing to your active PM2-managed process rather than an orphan.
* **DO use `npm ci` and atomic release directories for deployments:**
  * Build new versions in isolated timestamped folders (`releases/<timestamp>`), verify `npm ci` and `npm run build` succeed, and atomically flip the `current` symlink before reloading PM2.
  * Keep the last 3–5 releases on disk so you can execute an instant rollback in under 2 seconds without rebuilding.
* **DO lock down `.env` file permissions and access:**
  * Keep `.env` in a persistent location with `chmod 600` (`-rw-------`) so secrets are never world-readable.
  * Edit `.env` via `sudo nano` and reload with `--update-env` so Next.js picks up changes immediately.
* **DO keep `pm2-logrotate` active:**
  * Maintain `pm2-logrotate` (`max_size 50M`, `retain 7`) so error spikes never fill the VPS disk.
* **DO enforce SSH key authentication and scoped `sudo`:**
  * Keep `PermitRootLogin no` and `PasswordAuthentication no` in `/etc/ssh/sshd_config`, and limit `sudo` rights to only what each team member requires.

## ❌ DON'Ts (Avoid These Mistakes)

* **DON'T start Next.js with ad-hoc PM2 CLI commands:**
  * Never run `sudo pm2 start ./node_modules/next/dist/bin/next ...` or `sudo pm2 start npm -- start` directly; doing so bypasses `ecosystem.config.js` environment loading and breaks `DATABASE_URL` resolution.
* **DON'T run Next.js in PM2 `cluster` mode:**
  * Next.js manages its own internal worker lifecycle; running it in `cluster` mode triggers `SIGINT` restart loops and bloats `/root/.pm2/pm2.log`.
* **DON'T run two PM2 daemons (user-level and `root`) on the same server:**
  * Never start `pm2` as `ahbideen` while production is managed under `sudo pm2` (`root`), as the second instance will either collide on port `3000` (`EADDRINUSE`) or leave an orphaned `next-server` serving stale code.
* **DON'T build or install dependencies directly inside a live production folder:**
  * Running `npm install` or `npm run build` in-place risks leaving a half-installed `node_modules` directory or broken `.bin/next` symlink if a command is interrupted.
* **DON'T promote a failing build as your baseline `initial` release:**
  * Always verify that `curl -fsS http://127.0.0.1:3000` and browser checks pass before pointing `current` to a new release or saving it as your rollback baseline.
* **DON'T leave `.env` with `644` (`-rw-r--r--`) permissions or log in directly as `root` over SSH:**
  * World-readable `.env` files expose database credentials and API keys to any local user on the machine.

---

# Standard Deployment Procedure

```bash
cd /var/www/buyfacts

git pull

npm ci

npm run build

sudo pm2 restart ecosystem.config.js --update-env

sudo pm2 save
```

Verify:

```bash
sudo pm2 list
sudo ss -tulpn | grep :3000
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
sudo pm2 logs buyfacts --lines 100 --nostream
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

Set secure permissions (`600`):

```bash
sudo chmod 600 /var/www/buyfacts/.env
```

Verify DATABASE_URL:

```bash
grep "^DATABASE_URL=" /var/www/buyfacts/.env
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
sudo pm2 logs buyfacts --lines 100 --nostream
```

Confirm which process is actually listening on port `3000` (`sudo ss -tulpn | grep :3000`) and verify the PID matches `sudo pm2 describe buyfacts` so traffic isn't hitting an orphaned process.

---

## Login fails

Check PM2 logs:

```bash
sudo pm2 logs buyfacts --lines 100 --nostream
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
grep "^DATABASE_URL=" /var/www/buyfacts/.env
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

Find it and inspect ownership/parent PID:

```bash
sudo ss -tulpn | grep 3000
sudo pm2 describe buyfacts | grep -E "pid|exec cwd|status|restarts"
ps -fp <PID>
```

Stop the non-PM2/stale process if it is an orphan, then restart PM2 cleanly:

```bash
pm2 kill 2>/dev/null || true
sudo kill -9 <ORPHAN_PID> 2>/dev/null || true
sudo pm2 restart ecosystem.config.js --update-env
sudo pm2 save
```

Do not leave competing instances running on port `3000`.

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
sudo ss -tulpn | grep :3000
```

Expected:

```text
next-server listening on :3000
```

---

# Useful Diagnostics

Find what owns port 3000:

```bash
sudo ss -tulpn | grep :3000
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

---

# Lessons Learned (2026-12-14)

Issue:

```text
Page rendering "Something went wrong" error boundary
PM2 buyfacts stuck in EADDRINUSE restart loop on port 3000
```

Observed Error:

```text
Error: listen EADDRINUSE: address already in use :::3000
```

Investigation Findings:

✅ `sudo ss -tulpn | grep :3000` showed port `3000` was held by an orphaned `next-server (v16.2.10)` running under user `ahbideen` outside `root`'s PM2 daemon

✅ `root`'s PM2 `buyfacts` process could not bind port `3000` and accumulated heavy restart counts (`EADDRINUSE`) while Nginx continued routing traffic to the stale `next-server` process

✅ `.env` was owned by `root:root` with `-rw-r--r--` permissions

Root Cause:

An orphaned `next-server` process remained bound to port `3000`, blocking `root`'s PM2-managed `buyfacts` instance from taking over the port and causing stale behavior/errors to be served.

Resolution:

```bash
pm2 kill 2>/dev/null || true
sudo kill -9 <ORPHAN_PID> 2>/dev/null || true
sudo pm2 flush buyfacts
sudo pm2 restart buyfacts --update-env
sudo pm2 save
```

Outcome:

✅ Orphaned process terminated and port `3000` claimed by PM2-managed `buyfacts`

✅ Error boundary / page issue resolved

✅ Log rotation (`pm2-logrotate`) and `.env` hardening (`600`) recommended to prevent log bloat and restrict secret readability