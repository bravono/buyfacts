#!/usr/bin/env bash
# Deploy a target environment (staging or production) using atomic releases
# and instant rollback.
#
# Usage:
#   ./deploy.sh                  -> deploys 'staging' from branch 'staging'
#   ./deploy.sh staging [branch] -> deploys 'staging' from [branch] (default: staging)
#   ./deploy.sh production [branch] -> deploys 'production' from [branch] (default: main)
#
# NOTE: `prisma migrate dev` is a development command: it can prompt to reset the
# database and it writes new migration files on the server. Deployments use
# `prisma migrate deploy`, which only applies migrations that are already in the
# repo, never prompts, and never resets data.
#
# Any step that fails stops the deployment (`set -euo pipefail`), so a
# half-migrated or half-built release is never promoted to `current`.
set -euo pipefail

BASE="/var/www/buyfacts-app"
TARGET_ENV="${1:-staging}"

case "$TARGET_ENV" in
  staging)
    DEFAULT_BRANCH="staging"
    ;;
  production|prod)
    TARGET_ENV="production"
    DEFAULT_BRANCH="master"
    ;;
  *)
    echo "ERROR: Unknown environment '$TARGET_ENV'. Use 'staging' or 'production'."
    exit 1
    ;;
esac

BRANCH="${2:-$DEFAULT_BRANCH}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
NEW_RELEASE="$BASE/releases/$TIMESTAMP"
PREV_RELEASE=$(readlink -f "$BASE/current")

if [ ! -f "$BASE/shared/.env" ]; then
  echo "ERROR: Missing $BASE/shared/.env"
  exit 1
fi

if [ ! -f "$BASE/ecosystem.config.js" ]; then
  echo "ERROR: Missing $BASE/ecosystem.config.js"
  exit 1
fi

echo "Starting '$TARGET_ENV' deployment from '$BRANCH' branch as release '$TIMESTAMP'..."

# Clone fresh release from origin so tracked build/migration state is clean
REPO_URL=$(git -C "$PREV_RELEASE" remote get-url origin)
git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$NEW_RELEASE"

# Link shared environment file into the new release
ln -sfn "$BASE/shared/.env" "$NEW_RELEASE/.env"

cd "$NEW_RELEASE"
git fetch origin "$BRANCH"
git checkout "$BRANCH"
git pull origin "$BRANCH"

npm install

# Apply committed migrations only — no prompts, no data reset, no schema drift.
npx prisma migrate deploy

npx prisma generate

npm run build

# Atomically switch `current` symlink to the newly built release
ln -sfn "$NEW_RELEASE" "$BASE/current"

# Restart via ecosystem file so env/cwd/fork settings stay consistent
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
  echo "Health check failed on http://127.0.0.1:3000 after 20s! Rolling back to $PREV_RELEASE..."
  ln -sfn "$PREV_RELEASE" "$BASE/current"
  sudo pm2 startOrReload "$BASE/ecosystem.config.js" --update-env
  sudo pm2 save
  exit 1
fi

# Keep the 4 newest releases plus any active release so rollbacks stay fast
ls -dt "$BASE/releases"/* | tail -n +5 | xargs -r rm -rf

echo "Deployment to '$TARGET_ENV' from '$BRANCH' branch ($TIMESTAMP) finished successfully!"