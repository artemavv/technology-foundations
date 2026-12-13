#!/usr/bin/env bash
# Deploy the committed code (HEAD) to the live server. Content is never touched.
#
#   scripts/deploy.sh             build, test, back up the database, upload, restart, check
#   scripts/deploy.sh --dry-run   build and test, then only show what would change on the server
#
# It builds and tests a clean export of HEAD (not the working tree), so what goes live is exactly
# a commit; uncommitted changes to tracked files stop it. On the server it replaces only:
#   public_html/                     the built pages (dist/, without dist/data and dist/pictures)
#   server/ scripts/ src/training.js package.json package-lock.json
#   node_modules/                    npm ci --omit=dev, only when package-lock.json changed
# and never writes to data/ (app.db, pending.json), public/data/ or public/pictures/: content is
# edited on the live site only.
#
# Settings (environment variables):
#   DEPLOY_HOST      ssh host                         (default: aruba)
#   DEPLOY_DIR       project folder on the server     (default: /var/www/chronoline.top)
#   DEPLOY_SERVICE   systemd unit of the API server   (default: chronoline)
#   DEPLOY_PORT      port the API server listens on   (default: 4175, as PF_PORT in its env file)
#   DEPLOY_URL       public address, for the check    (default: https://chronoline.top)
#   DEPLOY_KEEP      database backups to keep         (default: 30)
set -euo pipefail

HOST=${DEPLOY_HOST:-aruba}
DIR=${DEPLOY_DIR:-/var/www/chronoline.top}
SERVICE=${DEPLOY_SERVICE:-chronoline}
PORT=${DEPLOY_PORT:-4175}
URL=${DEPLOY_URL:-https://chronoline.top}
KEEP=${DEPLOY_KEEP:-30}
BACKUPS=/root/backups/$SERVICE

DRY_RUN=0
for arg in "$@"; do
  case $arg in
    --dry-run | -n) DRY_RUN=1 ;;
    -h | --help) sed -n '2,/^set -euo/p' "$0" | sed '$d; s/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown option: $arg (see --help)" >&2; exit 2 ;;
  esac
done

step() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
die() { printf '\033[31mdeploy: %s\033[0m\n' "$*" >&2; exit 1; }
remote() { ssh -o BatchMode=yes "$HOST" "$@"; }

case $DIR in
  *[!A-Za-z0-9._/-]*) die "DEPLOY_DIR may only hold letters, digits and . _ / -, not '$DIR'" ;;
  /*/*) ;;
  *) die "DEPLOY_DIR must be an absolute path below a top-level folder, not '$DIR'" ;;
esac

ROOT=$(git rev-parse --show-toplevel)
cd "$ROOT"
[ -d node_modules ] || die "run npm ci first: the build uses the local node_modules"

# ---------------------------------------------------------------- local: what is deployed
step "Commit"
git diff --quiet HEAD -- || die "tracked files have uncommitted changes (git status); commit or stash them first"
COMMIT=$(git rev-parse HEAD)
SHORT=$(git rev-parse --short HEAD)
git log -1 --format='%h %ad %s' --date=short
if ! git branch -r --contains "$COMMIT" 2>/dev/null | grep -q .; then
  echo "note: $SHORT is not pushed to any remote yet"
fi

# ---------------------------------------------------------------- local: build and test the export
WORK=$(mktemp -d "${TMPDIR:-/tmp}/pf-deploy-XXXXXX")
trap 'rm -rf "$WORK"' EXIT
git archive --format=tar HEAD | tar -x -C "$WORK"
ln -s "$ROOT/node_modules" "$WORK/node_modules"

step "Build"
(cd "$WORK" && npm run --silent build)
[ -f "$WORK/dist/index.html" ] || die "the build made no dist/index.html"
printf '%s\n%s\n' "$COMMIT" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$WORK/dist/version.txt"

step "Smoke test"
if ! out=$(cd "$WORK" && npm run --silent smoke 2>&1); then
  grep -E 'FAIL|Error' <<<"$out" || tail -20 <<<"$out"
  die "the smoke test failed: nothing was deployed"
fi
tail -1 <<<"$out"

# ---------------------------------------------------------------- server: preflight
step "Server preflight ($HOST:$DIR)"
remote bash -s -- "$DIR" "$SERVICE" "$DRY_RUN" <<'EOF' || die "the server is not ready for a deploy"
set -euo pipefail
dir=$1 service=$2 dry=$3
[ -d "$dir" ] || { echo "no folder $dir"; exit 1; }
if ! systemctl cat "$service.service" >/dev/null 2>&1; then
  echo "no systemd unit $service.service"
  [ "$dry" = 1 ] || exit 1
fi
command -v node >/dev/null || { echo "node is not installed"; exit 1; }
echo "node $(node -v), $service is $(systemctl is-active "$service" || true)"
echo "live commit: $(head -1 "$dir/REVISION" 2>/dev/null || echo none)"
EOF

# the lock file decides whether the server must reinstall node_modules
LOCAL_LOCK=$(sha256sum package-lock.json | cut -d' ' -f1)
REMOTE_LOCK=$(remote "sha256sum '$DIR/package-lock.json' 2>/dev/null | cut -d' ' -f1; test -d '$DIR/node_modules/better-sqlite3' || echo missing" | tr '\n' ' ')
NEED_NPM=0
[ "$REMOTE_LOCK" = "$LOCAL_LOCK " ] || NEED_NPM=1

RSYNC=(rsync -rlt --checksum --chown=root:www-data --chmod=D755,F644 -e "ssh -o BatchMode=yes")
[ "$DRY_RUN" = 1 ] && RSYNC+=(--dry-run --itemize-changes)

if [ "$DRY_RUN" = 1 ]; then
  step "Dry run: server code that would change"
else
  # ------------------------------------------------------------ server: back up the database
  step "Database backup"
  remote bash -s -- "$DIR" "$SERVICE" "$BACKUPS" "$KEEP" "$SHORT" <<'EOF'
set -euo pipefail
dir=$1 service=$2 backups=$3 keep=$4 short=$5
db=$dir/data/app.db
if [ ! -f "$db" ]; then echo "no database yet: nothing to back up"; exit 0; fi
install -d -m 700 "$backups"
dest=$backups/app.db-$(date +%Y%m%d-%H%M%S)-before-$short
tmp=$dir/data/.deploy-backup.tmp
if [ -f "$dir/node_modules/better-sqlite3/package.json" ]; then
  # as www-data (the files' owner), so SQLite never leaves root-owned -wal/-shm files behind;
  # .backup() is a consistent copy even while the site writes
  (cd "$dir" && runuser -u www-data -- node -e '
    const D = require("better-sqlite3")
    const [src, out] = process.argv.slice(1)
    const db = new D(src, { readonly: true, fileMustExist: true })
    db.backup(out).then(() => {
      db.close()
      const copy = new D(out, { readonly: true })
      const ok = copy.pragma("integrity_check", { simple: true })
      copy.close()
      if (ok !== "ok") { console.error("backup failed its integrity check:", ok); process.exit(1) }
    }).catch((e) => { console.error(e.message); process.exit(1) })' "$db" "$tmp")
elif ! systemctl is-active --quiet "$service" && [ ! -s "$db-wal" ]; then
  cp -p "$db" "$tmp"   # first deploy: no driver yet, but the database is closed
else
  echo "cannot back up: better-sqlite3 is missing and $service is running"; exit 1
fi
mv "$tmp" "$dest" && chown root:root "$dest" && chmod 600 "$dest"
echo "$dest ($(stat -c %s "$dest") bytes)"
ls -1t "$backups"/app.db-* | tail -n +$((keep + 1)) | xargs -r rm --
EOF
  step "Server code"
fi

# ---------------------------------------------------------------- server: code, packages, restart
[ "$DRY_RUN" = 1 ] || remote "install -d -o root -g www-data -m 755 '$DIR/src'"
"${RSYNC[@]}" --delete "$WORK/server/" "$HOST:$DIR/server/"
"${RSYNC[@]}" --delete --exclude=/deploy.sh "$WORK/scripts/" "$HOST:$DIR/scripts/"
"${RSYNC[@]}" "$WORK/src/training.js" "$HOST:$DIR/src/"
"${RSYNC[@]}" "$WORK/package.json" "$WORK/package-lock.json" "$HOST:$DIR/"

if [ "$DRY_RUN" = 1 ]; then
  [ "$NEED_NPM" = 1 ] && echo "would run: npm ci --omit=dev (package-lock.json changed or node_modules missing)"
  echo "would restart: $SERVICE"
  step "Dry run: pages that would change"
else
  if [ "$NEED_NPM" = 1 ]; then
    step "Packages (npm ci --omit=dev)"
    remote "cd '$DIR' && npm ci --omit=dev --no-audit --no-fund --loglevel=error && chown -R root:www-data node_modules"
  fi

  step "Restart $SERVICE"
  remote bash -s -- "$SERVICE" "$PORT" <<'EOF'
set -euo pipefail
service=$1 port=$2
systemctl restart "$service"
for _ in $(seq 40); do
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/api/auth/me" || true)
  [ "$code" = 200 ] && { echo "api answers on port $port"; exit 0; }
  sleep 0.25
done
echo "the api did not answer on port $port after the restart:"
journalctl -u "$service" -n 20 --no-pager
exit 1
EOF
  step "Pages"
fi

# ---------------------------------------------------------------- server: pages
# dist/data and dist/pictures are the build's copies of local development content: never uploaded
# (Apache serves /data and /pictures from the live public/ folders)
[ "$DRY_RUN" = 1 ] || remote "install -d -o root -g www-data -m 755 '$DIR/public_html'"
"${RSYNC[@]}" --delete --delete-after --delay-updates \
  --exclude=/data/ --exclude=/pictures/ \
  "$WORK/dist/" "$HOST:$DIR/public_html/"

if [ "$DRY_RUN" = 1 ]; then
  printf '\nDry run done: nothing on the server was changed.\n'
  exit 0
fi

remote "printf '%s\n%s\n' '$COMMIT' \"\$(date -u +%Y-%m-%dT%H:%M:%SZ)\" > '$DIR/REVISION'"

# ---------------------------------------------------------------- check from outside
step "Check $URL"
api=$(curl -s -o /dev/null -w '%{http_code}' "$URL/api/auth/me" || true)
live=$(curl -s "$URL/version.txt" | head -1 || true)
echo "api: $api, version.txt: ${live:-none}"
[ "$api" = 200 ] && [ "$live" = "$COMMIT" ] || die "deployed, but $URL does not show $SHORT yet (DNS, certificate or vhost?)"
printf '\n\033[32mdeployed %s to %s\033[0m\n' "$SHORT" "$URL"
