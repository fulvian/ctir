#!/bin/bash
# Generate a ready-to-paste Claude MCP config with absolute paths
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ABS_ROUTER="$ROOT_DIR/mcp/ctir-router-mcp/dist/index.js"

# Ensure dist exists (best-effort)
if [[ ! -f "$ABS_ROUTER" ]]; then
  echo "📦 Install MCP deps (best-effort)..."
  (cd "$ROOT_DIR" && npm run -s mcp:install >/dev/null || true)
  echo "🔧 Building MCP router..."
  (cd "$ROOT_DIR" && npm run -s mcp:build >/dev/null || true)
fi

# Read OPEN_ROUTER_API_KEY from .env if present
OPEN_ROUTER_API_KEY=""
if [[ -f "$ROOT_DIR/.env" ]]; then
  OPEN_ROUTER_API_KEY=$(grep -E '^OPEN_ROUTER_API_KEY=' "$ROOT_DIR/.env" | head -n1 | cut -d'=' -f2- || true)
fi

mkdir -p "$ROOT_DIR/generated"
OUT_FILE="$ROOT_DIR/generated/claude-mcp-config.json"

cat > "$OUT_FILE" <<JSON
{
  "mcpServers": {
    "ctir-router-mcp": {
      "command": "node",
      "args": ["$ABS_ROUTER"],
      "env": {
        "OPEN_ROUTER_API_KEY": "$OPEN_ROUTER_API_KEY"
      }
    }
  }
}
JSON

echo "✅ MCP config generata: $OUT_FILE"

if command -v pbcopy >/dev/null 2>&1; then
  cat "$OUT_FILE" | pbcopy
  echo "📋 Copiata negli appunti. Incolla nelle impostazioni MCP di Claude Code."
fi
