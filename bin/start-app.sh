#!/usr/bin/env bash

set -euo pipefail

# The Linux launcher always uses the production URL and dotenv files.
export NODE_ENV=production

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd -P)"
cd "$ROOT_DIR"

APP_HOST="${HOST:-127.0.0.1}"
APP_PORT="${PORT:-3007}"
STATE_DIR="$ROOT_DIR/.local/runtime"
BUILD_FINGERPRINT_FILE="$STATE_DIR/build-fingerprint.txt"
SERVER_PID_FILE="$STATE_DIR/server.pid"
SERVER_SESSION_FILE="$STATE_DIR/server-session.txt"
SERVER_LOG_FILE="$STATE_DIR/server.log"
NEXT_BIN="$ROOT_DIR/node_modules/.bin/next"

mkdir -p "$STATE_DIR"

# SWC's native loader rejects symlinks in its cache root. Resolve the user's
# cache directory physically, while preserving an explicit SWC configuration.
if [[ -z "${SWC_NATIVE_BINDING_CACHE:-}" ]]; then
  CACHE_DIR="${XDG_CACHE_HOME:-$HOME/.cache}"
  mkdir -p "$CACHE_DIR"
  export SWC_NATIVE_BINDING_CACHE="$(cd "$CACHE_DIR" && pwd -P)"
fi

log() {
  printf '[start-app] %s\n' "$1"
}

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    printf 'Erro: comando obrigatorio nao encontrado: %s\n' "$1" >&2
    exit 1
  fi
}

compute_build_fingerprint() {
  local files=(
    .env
    .env.local
    .env.production
    .env.production.local
    proxy.ts
    instrumentation-client.ts
    instrumentation.ts
    package.json
    package-lock.json
    next.config.ts
    tsconfig.json
    postcss.config.mjs
    eslint.config.mjs
    components.json
    drizzle.config.ts
  )
  local dirs=(
    app
    components
    drizzle
    hooks
    i18n
    lib
    public
    scripts
  )
  local hasher_input=()
  local dir
  local file

  for file in "${files[@]}"; do
    if [[ -f "$file" ]]; then
      hasher_input+=("$file")
    fi
  done

  for dir in "${dirs[@]}"; do
    if [[ -d "$dir" ]]; then
      while IFS= read -r -d '' file; do
        hasher_input+=("$file")
      done < <(find "$dir" -type f -print0 | sort -z)
    fi
  done

  if [[ "${#hasher_input[@]}" -eq 0 ]]; then
    printf 'empty\n'
    return
  fi

  {
    sha256sum "${hasher_input[@]}" && node -e '
      const names = Object.keys(process.env)
        .filter((name) => name === "DEMO_MODE" || name.startsWith("NEXT_PUBLIC_"))
        .sort();
      process.stdout.write(JSON.stringify(names.map((name) => [name, process.env[name]])));
    '
  } | sha256sum | awk '{ print $1 }'
}

build_cache_key() {
  [[ -s .next/BUILD_ID && -s .next/required-server-files.json && -d .next/server && -d .next/static ]] || return 1
  printf '%s %s\n' "$CURRENT_FINGERPRINT" "$(<.next/BUILD_ID)"
}

require_command node
require_command npm
require_command sha256sum
require_command awk
require_command env
require_command find
require_command sort

if [[ ! -d node_modules ]]; then
  log "Dependencias nao encontradas. Rodando npm install."
  npm install
fi

if [[ ! -x "$NEXT_BIN" ]]; then
  printf 'Erro: binario do Next nao encontrado em %s\n' "$NEXT_BIN" >&2
  exit 1
fi

# Read dotenv through Next's parser; do not execute the file as shell code.
if [[ -d node_modules ]]; then
  CANONICAL_URL="$(node -e 'require("@next/env").loadEnvConfig(process.cwd()); process.stdout.write(process.env.APP_URL || "")')"
  if [[ -n "$CANONICAL_URL" ]]; then
    APP_PORT="$(node -e 'const u = new URL(process.argv[1]); process.stdout.write(u.port || (u.protocol === "https:" ? "443" : "80"))' "$CANONICAL_URL")"
  fi
fi

CURRENT_FINGERPRINT="$(compute_build_fingerprint)"
SAVED_FINGERPRINT=""

if [[ -f "$BUILD_FINGERPRINT_FILE" ]]; then
  SAVED_FINGERPRINT="$(<"$BUILD_FINGERPRINT_FILE")"
fi

if ! CACHE_KEY="$(build_cache_key)" || [[ "$CACHE_KEY" != "$SAVED_FINGERPRINT" ]]; then
  log "Alteracoes detectadas ou build desatualizado. Rodando npm run build."
  npm run build
  if ! CACHE_KEY="$(build_cache_key)"; then
    printf 'Erro: build incompleto. Confira os arquivos de producao em .next.\n' >&2
    exit 1
  fi
  printf '%s\n' "$CACHE_KEY" > "$BUILD_FINGERPRINT_FILE"
else
  log "Build reaproveitado. Nenhuma mudanca relevante detectada."
fi

log "Aplicando migracoes no banco configurado (remoto quando usa replica)."
npm run db:migrate

if [[ "${START_APP_SKIP_SERVER:-0}" == "1" ]]; then
  log "Validacao concluida. Servidor nao iniciado porque START_APP_SKIP_SERVER=1."
  exit 0
fi

log "Iniciando app em http://$APP_HOST:$APP_PORT."

if [[ "${START_APP_BACKGROUND:-0}" == "1" ]]; then
  : > "$SERVER_LOG_FILE"
  if [[ -n "${START_APP_SESSION_ID:-}" ]]; then
    printf '%s\n' "$START_APP_SESSION_ID" > "$SERVER_SESSION_FILE"
  else
    rm -f "$SERVER_SESSION_FILE"
  fi
  env HOST="$APP_HOST" PORT="$APP_PORT" "$NEXT_BIN" start --hostname "$APP_HOST" --port "$APP_PORT" >>"$SERVER_LOG_FILE" 2>&1 &
  SERVER_PID=$!
  printf '%s\n' "$SERVER_PID" > "$SERVER_PID_FILE"
  log "Servidor iniciado em background com PID $SERVER_PID. Log: $SERVER_LOG_FILE"
  exit 0
fi

exec env HOST="$APP_HOST" PORT="$APP_PORT" "$NEXT_BIN" start --hostname "$APP_HOST" --port "$APP_PORT"
