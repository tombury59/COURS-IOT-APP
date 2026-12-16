#!/usr/bin/env bash
# Live-demo and firmware release helpers (soutenance).
#
#   ./tools/demo.sh broker-stop    stop the Mosquitto broker (outage demo)
#   ./tools/demo.sh broker-start   start it again
#   ./tools/demo.sh release        build the sketch's FW_VERSION and publish its .ota
#   ./tools/demo.sh ota            publish the sketch's version if needed, then order the update
#
# Everything on the server runs over SSH: the admin MQTT password is read on the
# VPS and never leaves it. The .ota is built with the local arduino_secrets.h,
# like a USB upload. Overrides: VPS_HOST (default vpsperso), ARDUINO_CLI.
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

# FW_VERSION of the sketch, strict x.y.z format (the value ends up in remote commands).
sketch_version() {
  local v
  v="$(sed -nE 's/^const char\* FW_VERSION = "([0-9]+\.[0-9]+\.[0-9]+)";.*/\1/p' "$SKETCH_DIR/frigo_v4.ino")"
  [[ -n "$v" ]] || die "FW_VERSION introuvable (format attendu : \"1.2.3\") dans frigo_v4.ino"
  echo "$v"
}

on_server() { ssh "$HOST" "test -e $REMOTE_DIR/frigo-$1.ota"; }

# Compile, build the .ota and upload it. One version number = one program:
# refuses uncommitted sketches and versions already published.
release() {
  local version="$1" build
  [[ -f "$SKETCH_DIR/arduino_secrets.h" ]] || die "arduino_secrets.h manquant (copier arduino_secrets.h.example et le remplir)"
  [[ -z "$(git -C "$ROOT" status --porcelain -- arduino/frigo_v4)" ]] ||
    die "le sketch a des modifications non commitées : committez-les d'abord (une version = un commit)"
  ! on_server "$version" || die "frigo-$version.ota existe déjà sur le serveur : incrémentez FW_VERSION"
  [[ -x "$CLI" ]] || die "arduino-cli introuvable ($CLI). Installez Arduino IDE ou définissez ARDUINO_CLI"

  build="$(mktemp -d)"
  trap "rm -rf '$build'" EXIT   # the .bin/.ota embed the secrets: never keep them around

  step "Compilation de la version $version"
  "$CLI" compile --fqbn "$FQBN" --output-dir "$build" "$SKETCH_DIR" | tail -2
  step "Fabrication du fichier OTA"
  python3 "$ROOT/tools/ota/make_ota.py" "$build/frigo_v4.ino.bin" "$build/frigo-$version.ota" | head -1
  step "Dépôt sur le serveur"
  scp -q "$build/frigo-$version.ota" "$HOST:/tmp/frigo-$version.ota"
  ssh "$HOST" "sudo install -o root -g root -m 644 /tmp/frigo-$version.ota $REMOTE_DIR/frigo-$version.ota && rm -f /tmp/frigo-$version.ota"
  curl -fsI "$OTA_BASE_URL/frigo-$version.ota" >/dev/null || die "le fichier n'est pas servi en HTTPS"
  step "Version $version publiée (commit $(git -C "$ROOT" rev-parse --short HEAD))"
}

# Update order on frigo/1/ota with the admin account (password read on the VPS).
order_ota() {
  local version="$1"
  local order="{\"url\":\"$OTA_BASE_URL/frigo-$version.ota\",\"version\":\"$version\"}"
  ssh "$HOST" 'sudo bash -s' <<EOF
ADMIN=\$(grep "^admin:" /opt/mosquitto/CREDENTIALS.txt | cut -d: -f2)
docker run --rm --network host eclipse-mosquitto:2 mosquitto_pub \
  -h mqtt.romain-gore.fr -p 8883 --capath /etc/ssl/certs -u admin -P "\$ADMIN" \
  -i demo-ota -q 1 -t frigo/1/ota -m '$order'
EOF
  step "Ordre de mise à jour vers $version envoyé : suivez l'onglet Réglages de l'app"
}

case "${1:-}" in
  broker-stop)
    ssh "$HOST" 'sudo docker stop mosquitto' >/dev/null && echo "Broker arrêté."
    ;;
  broker-start)
    ssh "$HOST" 'sudo docker start mosquitto' >/dev/null && echo "Broker relancé."
    ;;
  release)
    release "$(sketch_version)"
    ;;
  ota)
    VERSION="$(sketch_version)"
    if on_server "$VERSION"; then
      step "frigo-$VERSION.ota déjà publié"
    else
      release "$VERSION"
    fi
    order_ota "$VERSION"
    ;;
  *)
    sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'
    exit 1
    ;;
esac
