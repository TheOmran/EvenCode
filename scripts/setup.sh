#!/usr/bin/env bash
set -euo pipefail

echo "=== EvenCode Setup ==="
echo ""

# Check Node.js
echo -n "Node.js: "
if command -v node &>/dev/null; then
  NODE_VERSION=$(node -v)
  MAJOR=$(echo "$NODE_VERSION" | sed 's/v//' | cut -d. -f1)
  if [ "$MAJOR" -ge 20 ]; then
    echo "$NODE_VERSION (ok)"
  else
    echo "$NODE_VERSION (NEED >= 20)"
    exit 1
  fi
else
  echo "NOT FOUND (install Node.js >= 20)"
  exit 1
fi

# Check pnpm
echo -n "pnpm: "
if command -v pnpm &>/dev/null; then
  echo "$(pnpm -v) (ok)"
else
  echo "NOT FOUND (npm install -g pnpm)"
  exit 1
fi

# Check/install Redis
echo -n "Redis: "
if command -v redis-server &>/dev/null; then
  echo "installed (ok)"
else
  echo "NOT FOUND"
  if [[ "$OSTYPE" == "darwin"* ]]; then
    echo "  Installing via brew..."
    brew install redis
    brew services start redis
  elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
    echo "  Installing via apt..."
    sudo apt-get update && sudo apt-get install -y redis-server
    sudo systemctl enable redis-server
    sudo systemctl start redis-server
  fi
fi

# Check/install cloudflared
echo -n "cloudflared: "
if command -v cloudflared &>/dev/null; then
  echo "installed (ok)"
else
  echo "NOT FOUND"
  if [[ "$OSTYPE" == "darwin"* ]]; then
    echo "  Installing via brew..."
    brew install cloudflared
  elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
    echo "  Installing for Linux..."
    curl -L --output cloudflared.deb https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-arm64.deb
    sudo dpkg -i cloudflared.deb
    rm cloudflared.deb
  fi
fi

# Check Claude Code
echo -n "Claude Code: "
if command -v claude &>/dev/null; then
  echo "installed (ok)"
else
  echo "NOT FOUND (install Claude Code CLI)"
fi

echo ""
echo "Installing dependencies..."
pnpm install

echo ""
echo "Downloading Whisper model..."
cd packages/server
npx whisper-node download
cd ../..

echo ""
echo "Building packages..."
pnpm build

# Generate auth token
echo ""
AUTH_TOKEN=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
echo "Generated auth token: $AUTH_TOKEN"

# Create .env if it doesn't exist
if [ ! -f .env ]; then
  cp .env.example .env
  sed -i.bak "s/^AUTH_TOKEN=.*/AUTH_TOKEN=$AUTH_TOKEN/" .env
  rm -f .env.bak
  echo "Created .env with generated token"
else
  echo ".env already exists -- add AUTH_TOKEN=$AUTH_TOKEN manually if needed"
fi

# Create data directory
mkdir -p ~/.glasses-orchestrator

echo ""
echo "=== Setup complete ==="
echo ""
echo "Next steps:"
echo "  1. Edit .env and set REPO_PATH to your target repo"
echo "  2. Start Redis: brew services start redis (or systemctl start redis)"
echo "  3. Run: pnpm dev:server -- start --workspace /path/to/repo"
echo "  4. Run: pnpm dev:app (in another terminal)"
echo ""
