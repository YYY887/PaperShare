#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="${1:-${VERSION:-v$(date +%Y.%m.%d)-local}}"
COMMIT_SHA="${GITHUB_SHA:-$(git -C "$ROOT_DIR" rev-parse --short HEAD 2>/dev/null || echo unknown)}"
BRANCH="${GITHUB_REF_NAME:-$(git -C "$ROOT_DIR" rev-parse --abbrev-ref HEAD 2>/dev/null || echo unknown)}"
BUILD_TIME="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"

echo "=== Building PaperShare Release: $VERSION ($COMMIT_SHA) ==="

# 1. Build Share-Web -> papershare-backend/static/web
echo "[1/4] Building Share-Web..."
cd "$ROOT_DIR/Share-Web"
if [ -f package-lock.json ]; then npm ci; else npm install; fi
npm run build
rm -rf "$ROOT_DIR/papershare-backend/static/web"
mkdir -p "$ROOT_DIR/papershare-backend/static/web"
cp -r "$ROOT_DIR/Share-Web/dist/"* "$ROOT_DIR/papershare-backend/static/web/"

# 2. Build papershare-admin -> papershare-backend/static/admin
echo "[2/4] Building papershare-admin..."
cd "$ROOT_DIR/papershare-admin"
if [ -f package-lock.json ]; then npm ci; else npm install; fi
npm run build
rm -rf "$ROOT_DIR/papershare-backend/static/admin"
mkdir -p "$ROOT_DIR/papershare-backend/static/admin"
cp -r "$ROOT_DIR/papershare-admin/dist/"* "$ROOT_DIR/papershare-backend/static/admin/"

# 3. Write version.json for /health & deployment tracking
echo "[3/4] Writing version.json..."
cat > "$ROOT_DIR/papershare-backend/version.json" <<EOF
{
  "version": "$VERSION",
  "commit": "$COMMIT_SHA",
  "branch": "$BRANCH",
  "build_time": "$BUILD_TIME"
}
EOF

# 4. Package final deployment archive
echo "[4/4] Packaging release archive..."
RELEASE_DIR="$ROOT_DIR/release"
mkdir -p "$RELEASE_DIR"
ARCHIVE_NAME="papershare-${VERSION}.tar.gz"

tar -czf "$RELEASE_DIR/$ARCHIVE_NAME" \
  -C "$ROOT_DIR" \
  --exclude="papershare-backend/.venv" \
  --exclude="papershare-backend/.uv-cache" \
  --exclude="papershare-backend/.env" \
  --exclude="papershare-backend/__pycache__" \
  --exclude="papershare-backend/**/__pycache__" \
  --exclude="papershare-backend/*.pyc" \
  --exclude="papershare-backend/**/*.pyc" \
  --exclude="papershare-backend/papershare.pid" \
  --exclude="papershare-backend/papershare.log" \
  --exclude="papershare-backend/static/previews" \
  --exclude="papershare-backend/test" \
  papershare-backend

(cd "$RELEASE_DIR" && sha256sum "$ARCHIVE_NAME" > "${ARCHIVE_NAME}.sha256")

echo "=== Build complete: $RELEASE_DIR/$ARCHIVE_NAME ==="
