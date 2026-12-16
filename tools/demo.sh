#!/usr/bin/env bash
# Live-demo helpers (soutenance). Every command runs on the VPS over SSH:
# the admin MQTT password is read there and never leaves the server.
#
#   ./tools/demo.sh status         firmware version + online/offline of the fridge
#   ./tools/demo.sh broker-stop    stop the Mosquitto broker (outage demo)
#   ./tools/demo.sh broker-start   start it again
#   ./tools/demo.sh ota 1.2.0      order the fridge to update to frigo-1.2.0.ota
#
# VPS_HOST overrides the SSH host alias (default: vpsperso).
set -euo pipefail

HOST="${VPS_HOST:-vpsperso}"
OTA_BASE_URL="https://mqtt.romain-gore.fr/ota"

# Runs mosquitto_pub/sub on the VPS with the admin account (password read on the server).
remote_mqtt() {
  ssh "$HOST" 'sudo bash -s' <<EOF
ADMIN=\$(grep "^admin:" /opt/mosquitto/CREDENTIALS.txt | cut -d: -f2)
docker run --rm --network host eclipse-mosquitto:2 $1 \
  -h mqtt.romain-gore.fr -p 8883 --capath /etc/ssl/certs -u admin -P "\$ADMIN" $2
EOF
}

case "${1:-}" in
  status)
    remote_mqtt mosquitto_sub "-i demo-status -t frigo/1/info -t frigo/1/status -C 2 -W 5 -v"
    ;;
  broker-stop)
    ssh "$HOST" 'sudo docker stop mosquitto' >/dev/null && echo "Broker arrêté."
    ;;
  broker-start)
    ssh "$HOST" 'sudo docker start mosquitto' >/dev/null && echo "Broker relancé."
    ;;
  ota)
    VERSION="${2:-}"
    # Strict format: the value ends up in a remote shell command.
    if [[ ! "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
      echo "Usage : $0 ota <version>   (ex. $0 ota 1.2.0)" >&2
      exit 1
    fi
    if ! ssh "$HOST" "test -f /opt/frigo-ota/files/frigo-$VERSION.ota"; then
      echo "Fichier frigo-$VERSION.ota absent du serveur (/opt/frigo-ota/files)." >&2
      exit 1
    fi
    ORDER="{\"url\":\"$OTA_BASE_URL/frigo-$VERSION.ota\",\"version\":\"$VERSION\"}"
    remote_mqtt mosquitto_pub "-i demo-ota -q 1 -t frigo/1/ota -m '$ORDER'"
    echo "Ordre de mise à jour vers $VERSION envoyé. Suivez l'onglet Réglages de l'app."
    ;;
  *)
    sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
    exit 1
    ;;
esac
