sudo tee /var/www/buyfacts-app/rollback.sh >/dev/null <<'EOF'
#!/usr/bin/env bash
# Instantly roll back `current` to the previous release (or a specified release).
#
# Usage:
#   ./rollback.sh                 -> rolls back to the previous release
#   ./rollback.sh 20261214_110000 -> rolls back to a specific release folder
set -euo pipefail

BASE="/var/www/buyfacts-app"
CURRENT=$(readlink -f "$BASE/current")

if [ -n "${1:-}" ]; then
  TARGET="$BASE/releases/$1"
else
  TARGET=$(ls -dt "$BASE/releases"/* | grep -vxF "$CURRENT" | head -n 1 || true)
fi

if [ -z "$TARGET" ] || [ ! -d "$TARGET" ]; then
  echo "ERROR: No valid target release found to roll back to."
  echo "Available releases:"
  ls -1dt "$BASE/releases"/* 2>/dev/null || true
  exit 1
fi

echo "Rolling back from $(basename "$CURRENT") -> $(basename "$TARGET")..."
ln -sfn "$TARGET" "$BASE/current"

sudo pm2 startOrReload "$BASE/ecosystem.config.js" --update-env
sudo pm2 save

# Wait up to 20s for Next.js to bind port 3000 after PM2 reload/restart
HEALTHY=0
for i in $(seq 1 20); do
  if curl -fsS --max-time 3 http://127.0.0.1:3000 >/dev/null 2>&1; then
    HEALTHY=1
    break
  fi
  sleep 1
done

if [ "$HEALTHY" -ne 1 ]; then
  echo "Health check failed on http://127.0.0.1:3000 after 20s during rollback to $TARGET!"
  sudo pm2 startOrReload "$BASE/ecosystem.config.js" --update-env
  sudo pm2 save
  exit 1
fi

echo "Rollback to $(basename "$TARGET") completed successfully!"
EOF