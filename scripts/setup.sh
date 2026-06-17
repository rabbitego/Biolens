#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════
#  BioLens — One-shot setup & build script
#  Usage:
#    ./scripts/setup.sh          # Install everything
#    ./scripts/setup.sh --build  # Install + build .exe
# ═══════════════════════════════════════════════════════════════════

set -e
BLUE='\033[0;34m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'

log()  { echo -e "${BLUE}[BioLens]${NC} $*"; }
ok()   { echo -e "${GREEN}[  OK  ]${NC} $*"; }
warn() { echo -e "${YELLOW}[ WARN ]${NC} $*"; }

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# ── 1. Node / npm ─────────────────────────────────────────────────
log "Installing root Node dependencies..."
npm install
ok "Root deps installed"

log "Installing frontend dependencies..."
cd frontend && npm install && cd ..
ok "Frontend deps installed"

# ── 2. Python venv ────────────────────────────────────────────────
log "Setting up Python virtual environment..."
python3 -m venv backend/.venv
source backend/.venv/bin/activate 2>/dev/null || source backend/.venv/Scripts/activate

log "Installing Python dependencies..."
pip install --upgrade pip -q
pip install -r backend/requirements.txt -q
ok "Python deps installed"

deactivate 2>/dev/null || true

# ── 3. TM-align (optional) ────────────────────────────────────────
if ! command -v TMalign &>/dev/null; then
    warn "TMalign binary not found. Alignment will use Python fallback."
    warn "Download from: https://zhanggroup.org/TM-align/"
fi

# ── 4. Build (optional) ───────────────────────────────────────────
if [[ "$1" == "--build" ]]; then
    log "Building frontend..."
    cd frontend && npm run build && cd ..
    ok "Frontend built"

    log "Building Electron app..."
    npm run build:electron
    ok "Electron build complete! Check dist-electron/"
fi

echo ""
echo -e "${GREEN}═══════════════════════════════════════${NC}"
echo -e "${GREEN}  BioLens setup complete!               ${NC}"
echo -e "${GREEN}  Run: npm run dev                      ${NC}"
echo -e "${GREEN}═══════════════════════════════════════${NC}"
