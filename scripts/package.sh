#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

VERSION="$(tr -d '[:space:]' < VERSION)"
if [[ ! "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]]; then
  echo "Error: invalid VERSION '$VERSION' (expected SemVer, e.g. 1.0.0)" >&2
  exit 1
fi

OUT_DIR="${1:-$ROOT_DIR/dist}"
ARCHIVE_NAME="workflow-v${VERSION}.tar.gz"

rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR"

# Build clean tarball (no macOS AppleDouble files or .DS_Store)
COPYFILE_DISABLE=1 tar \
  --exclude='.DS_Store' \
  --exclude='._*' \
  -czf "${OUT_DIR}/${ARCHIVE_NAME}" \
  VERSION \
  WORKFLOW_TEMPLATE.md \
  CHANGELOG.md \
  skills \
  optional-skills \
  workflows

cp VERSION "${OUT_DIR}/VERSION"

(
  cd "$OUT_DIR"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$ARCHIVE_NAME" VERSION > SHA256SUMS
  else
    shasum -a 256 "$ARCHIVE_NAME" VERSION > SHA256SUMS
  fi
)

echo "Built release bundle for v${VERSION} in ${OUT_DIR}:"
ls -lh "${OUT_DIR}/${ARCHIVE_NAME}" "${OUT_DIR}/VERSION" "${OUT_DIR}/SHA256SUMS"
