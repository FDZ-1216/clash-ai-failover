#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
SOURCE_SCRIPT="${REPO_ROOT}/clash-ai-failover.js"

if [[ ! -f "${SOURCE_SCRIPT}" ]]; then
  echo "Error: cannot find ${SOURCE_SCRIPT}" >&2
  exit 1
fi

TARGET_DIR="${1:-}"
if [[ -z "${TARGET_DIR}" ]]; then
  case "$(uname -s)" in
    Darwin)
      CANDIDATES=(
        "${HOME}/Library/Application Support/io.github.clash-verge-rev.clash-verge-rev/profiles"
        "${HOME}/Library/Application Support/clash-verge/profiles"
      )
      ;;
    *)
      CANDIDATES=(
        "${HOME}/.config/io.github.clash-verge-rev.clash-verge-rev/profiles"
        "${HOME}/.local/share/io.github.clash-verge-rev.clash-verge-rev/profiles"
        "${HOME}/.config/clash-verge/profiles"
      )
      ;;
  esac

  for dir in "${CANDIDATES[@]}"; do
    if [[ -d "${dir}" ]]; then
      TARGET_DIR="${dir}"
      break
    fi
  done
fi

if [[ -z "${TARGET_DIR}" || ! -d "${TARGET_DIR}" ]]; then
  echo "Error: Clash Verge Rev profiles directory not found." >&2
  echo "Usage: $0 [/path/to/clash-verge/profiles]" >&2
  exit 1
fi

TARGET_FILE="${TARGET_DIR}/Script.js"

if [[ -f "${TARGET_FILE}" ]]; then
  BACKUP_FILE="${TARGET_DIR}/Script.js.bak.$(date +%Y%m%d-%H%M%S)"
  cp "${TARGET_FILE}" "${BACKUP_FILE}"
  echo "Backed up existing Script.js -> ${BACKUP_FILE}"
fi

cp "${SOURCE_SCRIPT}" "${TARGET_FILE}"
echo "Installed clash-ai-failover.js -> ${TARGET_FILE}"
echo ""
echo "Next steps in Clash Verge Rev:"
echo "  1. Open Clash Verge Rev -> Profiles"
echo "  2. Refresh or re-select your active profile to reload Script.js"
echo "  3. Confirm Rule Mode + System Proxy / TUN Mode are enabled"
