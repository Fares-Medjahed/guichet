#!/bin/bash
# Usage : sudo bash github-push.sh <utilisateur>  (token lu dans /tmp/ghcr.txt, supprimé ensuite)
set -u
USER="$1"; REPO="guichet"; TOK="$(cat /tmp/ghcr.txt)"
trap 'shred -u /tmp/ghcr.txt 2>/dev/null || rm -f /tmp/ghcr.txt' EXIT
cd /home/vagrant/projet || exit 1
code=$(curl -s -o /tmp/gh.json -w '%{http_code}' -X POST https://api.github.com/user/repos \
  -H "Authorization: Bearer $TOK" -H "Accept: application/vnd.github+json" \
  -d "{\"name\":\"$REPO\",\"description\":\"Guichet - billetterie microservices (Spring Boot, Node, Python, Kafka, Kubernetes)\",\"private\":false}")
if [ "$code" = "201" ]; then echo "Depot cree."; elif [ "$code" = "422" ]; then echo "Depot deja existant, on pousse dessus."; else echo "ECHEC creation depot (HTTP $code) : verifie que le token a la case 'repo'"; cat /tmp/gh.json; exit 1; fi
rm -rf .git; git init -q -b main
git config user.name "$USER"; git config user.email "$USER@users.noreply.github.com"
git add -A && git commit -q -m "Guichet : microservices, manifests Kubernetes, monitoring"
AUTH=$(printf '%s:%s' "$USER" "$TOK" | base64 -w0)
git -c http.extraheader="Authorization: Basic $AUTH" push -f "https://github.com/$USER/$REPO.git" main || { echo "ECHEC push"; exit 1; }
rm -rf .git
echo "OK : https://github.com/$USER/$REPO"
