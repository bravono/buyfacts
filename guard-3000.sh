sudo tee /var/www/buyfacts-app/guard-3000.sh >/dev/null <<'EOF'
#!/usr/bin/env bash
# Deterministic port-3000 and health guard for BuyFacts.
# Terminates any non-PM2/orphaned listener on port 3000 and restarts `buyfacts`
# via ecosystem.config.js if port ownership or local HTTP health fails.
set -euo pipefail

APP_NAME="buyfacts"
PORT="3000"
ECOSYSTEM="/var/www/buyfacts-app/ecosystem.config.js"

PM2_PID=$(sudo pm2 pid "$APP_NAME" 2>/dev/null | tr -d '[:space:]' || true)
CHILD_PIDS=""
if [ -n "$PM2_PID" ] && [ "$PM2_PID" != "0" ]; then
  CHILD_PIDS=$(pgrep -P "$PM2_PID" 2>/dev/null || true)
fi

ALLOWED_PIDS="$PM2_PID $CHILD_PIDS"
LISTEN_PIDS=$(sudo ss -tulpn "sport = :$PORT" 2>/dev/null | awk -F'pid=' 'NR>1 && $2 {split($2, a, ","); print a[1]}' | sort -u || true)

ORPHAN_FOUND=0
for pid in $LISTEN_PIDS; do
  if ! grep -qw "$pid" <<< "$ALLOWED_PIDS"; then
    echo "[$(date -Is)] [guard] Killing orphaned/non-PM2 listener PID $pid on port $PORT"
    sudo kill -9 "$pid" 2>/dev/null || true
    ORPHAN_FOUND=1
  fi
done

if [ "$ORPHAN_FOUND" -eq 1 ]; then
  sleep 1
  sudo pm2 startOrReload "$ECOSYSTEM" --update-env
  sudo pm2 save
fi

if ! curl -fsS --max-time 5 "http://127.0.0.1:$PORT" >/dev/null; then
  echo "[$(date -Is)] [guard] Health check failed on port $PORT; restarting $APP_NAME"
  sudo pm2 startOrReload "$ECOSYSTEM" --update-env
  sudo pm2 save
fi
EOF