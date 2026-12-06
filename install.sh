#!/usr/bin/env bash
# install.sh — install musk (auto-musk CLI agent) from source with pinned
# sibling identities, explicit install-root staging, and install-manifest/1.
#
# Usage:
#   bash install.sh [--install-root <dir>] [--pinned-lang-rev <sha>] [--pinned-ai-rev <sha>] [--dry-run]
#
# Prerequisites: Rust (rustup), git, a running auto-ai-daemon (aaid).

set -euo pipefail

# Colors
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
info()  { echo -e "${GREEN}✓${NC} $*"; }
warn()  { echo -e "${YELLOW}!${NC} $*"; }
error() { echo -e "${RED}✗${NC} $*"; exit 1; }

# Detect parent dir (where sibling repos go).
PARENT="$(cd "$(dirname "$0")/.." && pwd)"
MUSK_DIR="$(cd "$(dirname "$0")" && pwd)"
INSTALL_ROOT="${AUTO_MUSK_INSTALL_ROOT:-$HOME/.cargo}"
PINNED_LANG_REV="${AUTO_LANG_REV:-}"
PINNED_AI_REV="${AUTO_AI_REV:-}"
DRY_RUN=0

while [ $# -gt 0 ]; do
    case "$1" in
        --install-root)
            INSTALL_ROOT="$2"; shift 2 ;;
        --pinned-lang-rev)
            PINNED_LANG_REV="$2"; shift 2 ;;
        --pinned-ai-rev)
            PINNED_AI_REV="$2"; shift 2 ;;
        --dry-run)
            DRY_RUN=1; shift ;;
        *)
            error "Unknown option: $1" ;;
    esac
done

echo "Installing musk from $MUSK_DIR"
echo "Install root: $INSTALL_ROOT"
echo ""

# --- 1. Resolve sibling repos (env override -> sibling dir -> pinned clone) ---

resolve_sibling() {
    local name="$1" repo="$2" env_path="$3" branch="$4" pinned_rev="$5"
    local dir=""
    if [ -n "$env_path" ]; then
        [ -d "$env_path" ] || error "$name override path does not exist: $env_path"
        dir="$(cd "$env_path" && pwd)"
    elif [ -d "$PARENT/$name" ]; then
        dir="$(cd "$PARENT/$name" && pwd)"
    else
        [ -n "$pinned_rev" ] || error "Missing sibling $name at $PARENT/$name; supply --pinned-*-rev or env override (unpinned clone/reset --hard is disabled)"
        dir="$PARENT/$name"
        if [ "$DRY_RUN" -eq 1 ]; then
            info "[dry-run] would clone $repo at $pinned_rev into $dir"
            echo "$dir"
            return 0
        fi
        info "Cloning $repo → $dir"
        git clone --depth 1 -b "$branch" "$repo" "$dir"
        git -C "$dir" fetch --depth 1 origin "$pinned_rev"
        git -C "$dir" checkout --detach "$pinned_rev"
    fi
    if [ -n "$pinned_rev" ] && [ -d "$dir/.git" ]; then
        local actual_rev
        actual_rev="$(git -C "$dir" rev-parse HEAD)"
        [ "$actual_rev" = "$pinned_rev" ] || error "$name HEAD $actual_rev != pinned $pinned_rev (refusing silent reset --hard)"
    fi
    echo "$dir"
}

AI_DIR="$(resolve_sibling "auto-ai" "https://github.com/auto-stack/auto-ai.git" "${AUTO_AI_ROOT:-}" "main" "$PINNED_AI_REV")"
LANG_DIR="$(resolve_sibling "auto-lang" "https://gitee.com/auto-stack/auto-lang.git" "${AUTO_LANG_ROOT:-}" "master" "$PINNED_LANG_REV")"

info "Resolved auto-ai:   $AI_DIR ($(git -C "$AI_DIR" rev-parse --short=10 HEAD 2>/dev/null || echo unknown))"
info "Resolved auto-lang: $LANG_DIR ($(git -C "$LANG_DIR" rev-parse --short=10 HEAD 2>/dev/null || echo unknown))"

if [ "$DRY_RUN" -eq 1 ]; then
    info "[dry-run] would run: cargo install --locked --path $MUSK_DIR/backend/crates/musk --root $INSTALL_ROOT"
    exit 0
fi

# --- 2. Build + install musk into staging/root with backup preservation ------

mkdir -p "$INSTALL_ROOT"
STAGE_ROOT="$(mktemp -d "${INSTALL_ROOT%/}.musk-staging.XXXXXX")"
BACKUP_ROOT=""
cleanup() {
    if [ -n "$STAGE_ROOT" ] && [ -d "$STAGE_ROOT" ]; then
        rm -rf "$STAGE_ROOT"
    fi
}
trap cleanup EXIT

info "Building and installing musk (--locked)..."
cd "$MUSK_DIR/backend"
cargo install --locked --path crates/musk --root "$STAGE_ROOT" --force

BIN_PATH="$STAGE_ROOT/bin/musk"
[ -f "$STAGE_ROOT/bin/musk.exe" ] && BIN_PATH="$STAGE_ROOT/bin/musk.exe"
[ -f "$BIN_PATH" ] || error "Installed musk binary not found under $STAGE_ROOT/bin"

BIN_SHA="$(sha256sum "$BIN_PATH" | awk '{print $1}')"
MUSK_REV="$(git -C "$MUSK_DIR" rev-parse HEAD 2>/dev/null || echo unknown)"
AI_REV="$(git -C "$AI_DIR" rev-parse HEAD 2>/dev/null || echo unknown)"
LANG_REV="$(git -C "$LANG_DIR" rev-parse HEAD 2>/dev/null || echo unknown)"

cat > "$STAGE_ROOT/install-manifest.json" <<EOF
{
  "schema": "musk-install/1",
  "binary": "$(basename "$BIN_PATH")",
  "binary_sha256": "$BIN_SHA",
  "sources": {
    "auto-musk": "$MUSK_REV",
    "auto-ai": "$AI_REV",
    "auto-lang": "$LANG_REV"
  }
}
EOF

if [ -f "$INSTALL_ROOT/bin/$(basename "$BIN_PATH")" ] && [ ! -f "$INSTALL_ROOT/install-manifest.json" ]; then
    error "Refusing unmanaged non-empty install root without install-manifest.json: $INSTALL_ROOT"
fi

if [ -f "$INSTALL_ROOT/install-manifest.json" ]; then
    BACKUP_ROOT="${INSTALL_ROOT%/}.musk-backup.$(date +%s)"
    mv "$INSTALL_ROOT" "$BACKUP_ROOT"
fi

mv "$STAGE_ROOT" "$INSTALL_ROOT"
STAGE_ROOT=""

# --- 3. Verify ----------------------------------------------------------------

info "Verifying installation..."
"$INSTALL_ROOT/bin/$(basename "$BIN_PATH")" --version
info "musk installed successfully at $INSTALL_ROOT (sha256=$BIN_SHA)"
[ -n "$BACKUP_ROOT" ] && info "Previous installation preserved at $BACKUP_ROOT"
