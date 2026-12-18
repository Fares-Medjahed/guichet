#!/usr/bin/env bash
# Construit et pousse les 5 images vers GHCR. Lu depuis worker1. Le token est dans /tmp/ghcr.txt (supprimé à la fin).
set -euo pipefail
USER=$(echo "${1:?usage: ghcr-build-push.sh <github-user>}" | tr 'A-Z' 'a-z')
cd /home/vagrant/app
if ! command -v docker >/dev/null; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -q && apt-get install -yq docker.io
fi
systemctl enable --now docker
cat /tmp/ghcr.txt | docker login ghcr.io -u "$USER" --password-stdin
for svc in catalogue reservation paiement notification front; do
  echo "=====================  build $svc"
  docker build -t "ghcr.io/$USER/$svc:latest" "./$svc"
  echo "=====================  push $svc"
  docker push "ghcr.io/$USER/$svc:latest"
done
docker logout ghcr.io || true
shred -u /tmp/ghcr.txt 2>/dev/null || rm -f /tmp/ghcr.txt
echo "=================================================================="
echo " Pour rendre les 5 images PUBLIQUES (une seule fois) :"
for svc in catalogue reservation paiement notification front; do
  echo "   https://github.com/users/$USER/packages/container/$svc/settings"
done
echo "   -> en bas (Danger Zone) -> Change visibility -> Public"
echo "=================================================================="
echo "IMAGES-OK"
