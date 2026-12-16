#!/usr/bin/env bash
# Build a firmware release and publish it for OTA, in one command:
#
#   ./tools/release.sh
#
# 1. reads FW_VERSION from the sketch (e.g. 1.3.0)
# 2. refuses if the sketch has uncommitted changes or if that version is already
#    on the server (one version number = one program, forever)
# 3. compiles the sketch (arduino-cli, the one bundled with Arduino IDE by default)
# 4. builds the .ota file (tools/ota/make_ota.py)
# 5. uploads it to the VPS and checks it is served over HTTPS
#
# It does NOT order the update: that stays a human decision
# (./tools/demo.sh ota <version>). Uses the local arduino_secrets.h, like a USB upload.
#
# Overrides: VPS_HOST (default vpsperso), ARDUINO_CLI (path to arduino-cli).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SKETCH_DIR="$ROOT/arduino/frigo_v4"
HOST="${VPS_HOST:-vpsperso}"
REMOTE_DIR="/opt/frigo-ota/files"
OTA_BASE_URL="https://mqtt.romain-gore.fr/ota"
FQBN="arduino:renesas_uno:unor4wifi"
IDE_CLI="/Applications/Arduino IDE.app/Contents/Resources/app/lib/backend/resources/arduino-cli"
CLI="${ARDUINO_CLI:-$(command -v arduino-cli || echo "$IDE_CLI")}"

die() { echo "Erreur : $*" >&2; exit 1; }
step() { echo "==> $*"; }

# --- 1. Version ---
VERSION="$(sed -nE 's/^const char\* FW_VERSION = "([0-9]+\.[0-9]+\.[0-9]+)";.*/\1/p' "$SKETCH_DIR/frigo_v4.ino")"
[[ -n "$VERSION" ]] || die "FW_VERSION introuvable (format attendu : \"1.2.3\") dans frigo_v4.ino"
step "Version du sketch : $VERSION"

# --- 2. Safety checks ---
[[ -f "$SKETCH_DIR/arduino_secrets.h" ]] || die "arduino_secrets.h manquant (copier arduino_secrets.h.example et le remplir)"
if [[ -n "$(git -C "$ROOT" status --porcelain -- arduino/frigo_v4)" ]]; then
  die "le sketch a des modifications non commitées : committez-les d'abord (la release doit correspondre à un commit)"
fi
ssh "$HOST" "test ! -e $REMOTE_DIR/frigo-$VERSION.ota" ||
  die "frigo-$VERSION.ota existe déjà sur le serveur : incrémentez FW_VERSION"
[[ -x "$CLI" ]] || die "arduino-cli introuvable ($CLI). Installez Arduino IDE ou définissez ARDUINO_CLI"

BUILD="$(mktemp -d)"
trap 'rm -rf "$BUILD"' EXIT  # the .bin/.ota embed the secrets: never keep them around

# --- 3. Compile ---
step "Compilation"
"$CLI" compile --fqbn "$FQBN" --output-dir "$BUILD" "$SKETCH_DIR" | tail -2

# --- 4. OTA file ---
step "Fabrication du fichier OTA"
python3 "$ROOT/tools/ota/make_ota.py" "$BUILD/frigo_v4.ino.bin" "$BUILD/frigo-$VERSION.ota" | head -1

# --- 5. Upload + check ---
step "Dépôt sur le serveur"
scp -q "$BUILD/frigo-$VERSION.ota" "$HOST:/tmp/frigo-$VERSION.ota"
ssh "$HOST" "sudo install -o root -g root -m 644 /tmp/frigo-$VERSION.ota $REMOTE_DIR/frigo-$VERSION.ota && rm -f /tmp/frigo-$VERSION.ota"
curl -fsI "$OTA_BASE_URL/frigo-$VERSION.ota" >/dev/null || die "le fichier n'est pas servi en HTTPS"

echo
echo "Release $VERSION publiée (commit $(git -C "$ROOT" rev-parse --short HEAD))."
echo "Pour mettre le frigo à jour : ./tools/demo.sh ota $VERSION"
