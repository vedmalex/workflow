#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

CURRENT="$(tr -d '[:space:]' < VERSION)"
ARG="${1:-}"

if [[ -z "$ARG" ]]; then
  echo "Current VERSION: ${CURRENT}"
  echo "Usage: ./scripts/release.sh <patch|minor|major|X.Y.Z>"
  exit 0
fi

IFS='.' read -r MAJOR MINOR PATCH <<< "${CURRENT%%-*}"

case "$ARG" in
  patch)
    NEXT="${MAJOR}.${MINOR}.$((PATCH + 1))"
    ;;
  minor)
    NEXT="${MAJOR}.$((MINOR + 1)).0"
    ;;
  major)
    NEXT="$((MAJOR + 1)).0.0"
    ;;
  *)
    if [[ ! "$ARG" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]]; then
      echo "Error: invalid version '$ARG' (use patch, minor, major, or SemVer X.Y.Z)" >&2
      exit 1
    fi
    NEXT="$ARG"
    ;;
esac

printf '%s\n' "$NEXT" > VERSION
echo "Updated VERSION: ${CURRENT} -> ${NEXT}"

./scripts/package.sh

echo ""
echo "Next steps:"
echo "  1. Make sure CHANGELOG.md has a section for v${NEXT}."
echo "  2. Commit and push to main — GitHub Actions will publish Release v${NEXT} automatically:"
echo "     git add VERSION CHANGELOG.md && git commit -m \"chore(release): v${NEXT}\" && git push"
