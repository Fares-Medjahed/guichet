#!/usr/bin/env bash
# Etape 3 : build + test de Guichet avec docker compose, dans k8s-worker1.
set -euo pipefail
cd /home/vagrant/app
if ! command -v docker >/dev/null; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -q
  apt-get install -yq docker.io docker-compose-v2 jq
fi
command -v jq >/dev/null || apt-get install -yq jq
systemctl enable --now docker
# Docker passe FORWARD en DROP, ce qui casserait le reseau Flannel
trap 'iptables -P FORWARD ACCEPT' EXIT
[ -f .env ] || { umask 077; printf 'DB_PASSWORD=%s\nSTRIPE_SECRET_KEY=\nSTRIPE_WEBHOOK_SECRET=\n' "$(openssl rand -hex 16)" > .env; }

for s in catalogue reservation paiement notification front; do
  echo "===== Build de $s"
  docker compose build "$s"
done
echo "===== Demarrage"
docker compose up -d catalogue reservation paiement notification front mailpit
echo "===== Demarrage de la surveillance (Prometheus, cAdvisor, Grafana)"
docker compose up -d prometheus cadvisor grafana || echo "ATTENTION : surveillance non demarree (non bloquant)"
iptables -P FORWARD ACCEPT

api=http://localhost:3000/api
echo "===== Attente des services"
for i in $(seq 60); do
  curl -fsS $api/catalogue/evenements >/dev/null 2>&1 && curl -fsS $api/reservation/seances/1/disponibilites >/dev/null 2>&1 && break
  [ "$i" = 60 ] && { docker compose ps; docker compose logs --tail 40; echo "ECHEC : les services ne repondent pas"; exit 1; }
  sleep 5
done

essai() { # carte statut_attendu sujet
  local mail="test-$RANDOM$RANDOM@exemple.fr" id st=""
  id=$(curl -fsS -H 'content-type: application/json' -d "{\"seanceId\":3,\"email\":\"$mail\",\"carte\":\"$1\",\"lignes\":[{\"categorie\":1,\"quantite\":1}]}" $api/reservation/reservations | jq -r .id)
  for i in $(seq 40); do
    st=$(curl -fsS $api/reservation/reservations/$id | jq -r .statut)
    [ "$st" = "$2" ] && break
    sleep 3
  done
  [ "$st" = "$2" ] || { docker compose logs --tail 40 reservation paiement; echo "ECHEC : statut $st au lieu de $2"; exit 1; }
  for i in $(seq 30); do
    curl -fsS http://localhost:8025/api/v1/messages | jq -e --arg m "$mail" --arg s "$3" '.messages[] | select(.To[0].Address == $m and (.Subject | startswith($s)))' >/dev/null && { echo "OK : $1 -> $2 + mail \"$3...\""; return; }
    sleep 2
  done
  docker compose logs --tail 40 notification; echo "ECHEC : mail non recu"; exit 1
}
essai pm_card_visa CONFIRMEE "Vos places"
essai pm_card_chargeDeclined ECHOUEE "Paiement refus"
echo
echo "TOUT MARCHE"
echo "  Site    : http://192.168.56.11:3000"
echo "  Mailpit : http://192.168.56.11:8025"
echo "  Grafana : http://192.168.56.11:3001   (admin / admin)  -> tableaux de bord"
echo "  Prometheus : http://192.168.56.11:9090"
echo "  Page admin : http://192.168.56.11:3000/admin"
