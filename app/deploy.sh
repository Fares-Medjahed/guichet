#!/usr/bin/env bash
# Crée les secrets et déploie Guichet sur le cluster. Lu depuis le master. Token dans /tmp/ghcr.txt (supprimé à la fin).
set -euo pipefail
USER=$(echo "${1:?usage: deploy.sh <github-user> [email]}" | tr 'A-Z' 'a-z')
EMAIL="${2:-guichet@example.com}"
export KUBECONFIG=/etc/kubernetes/admin.conf
K=/home/vagrant/k8s

kubectl apply -f "$K/00-namespace.yaml"

# Mot de passe PostgreSQL : généré une seule fois puis conservé (il doit rester cohérent avec le volume de données)
if ! kubectl -n guichet get secret guichet-db >/dev/null 2>&1; then
  kubectl -n guichet create secret generic guichet-db --from-literal=DB_PASSWORD="$(openssl rand -hex 16)"
  echo "secret guichet-db créé"
fi
# Clés Stripe : vides = mode simulé (à remplir plus tard pour le vrai Stripe test)
kubectl -n guichet get secret guichet-stripe >/dev/null 2>&1 || \
  kubectl -n guichet create secret generic guichet-stripe \
    --from-literal=STRIPE_SECRET_KEY="" --from-literal=STRIPE_WEBHOOK_SECRET=""
# Secret d'accès à GHCR (pull des images)
kubectl -n guichet delete secret ghcr-secret --ignore-not-found >/dev/null
kubectl -n guichet create secret docker-registry ghcr-secret \
  --docker-server=ghcr.io --docker-username="$USER" \
  --docker-password="$(cat /tmp/ghcr.txt)" --docker-email="$EMAIL"
shred -u /tmp/ghcr.txt 2>/dev/null || rm -f /tmp/ghcr.txt

# Manifests (l'utilisateur GHCR est injecté dans les images)
for f in "$K"/1*.yaml "$K"/2*.yaml "$K"/3*.yaml; do
  sed "s|GHCR_USER|$USER|g" "$f" | kubectl apply -f -
done

echo "=====================  Attente du démarrage (quelques minutes)"
kubectl -n guichet rollout status deploy/postgres --timeout=240s || true
kubectl -n guichet rollout status deploy/kafka --timeout=320s || true
for d in mailpit catalogue reservation paiement notification front prometheus grafana; do
  kubectl -n guichet rollout status "deploy/$d" --timeout=240s || true
done
echo; kubectl -n guichet get pods -o wide; echo
echo "================  ACCÈS (depuis Windows, ton PC)  ================"
echo "  Site Guichet   : http://192.168.56.11:30080"
echo "  Boîte mail      : http://192.168.56.11:30825   (Mailpit)"
echo "  Grafana         : http://192.168.56.12:30300   (admin / admin)"
echo "  Prometheus      : http://192.168.56.12:30909"
echo "  API catalogue   : http://192.168.56.11:30081/api/catalogue/evenements"
echo "  (les NodePorts marchent aussi via n'importe quelle IP de nœud .10/.11/.12)"
echo "DEPLOY-OK"
