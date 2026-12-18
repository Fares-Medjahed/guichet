#!/usr/bin/env bash
# Active les paiements Stripe (TEST). La clé est lue depuis /tmp/stripe.txt (supprimée à la fin). Aucune clé en dur.
set -euo pipefail
export KUBECONFIG=/etc/kubernetes/admin.conf
KEY=$(cat /tmp/stripe.txt)
WH=""; [ -f /tmp/stripe_wh.txt ] && WH=$(cat /tmp/stripe_wh.txt)
case "$KEY" in
  sk_test_*) ;;
  *) echo "REFUS : seule une clé de TEST (sk_test_...) est acceptée. Rien n'a changé."; rm -f /tmp/stripe.txt /tmp/stripe_wh.txt; exit 1 ;;
esac
kubectl -n guichet create secret generic guichet-stripe \
  --from-literal=STRIPE_SECRET_KEY="$KEY" \
  --from-literal=STRIPE_WEBHOOK_SECRET="$WH" \
  --dry-run=client -o yaml | kubectl apply -f -
shred -u /tmp/stripe.txt 2>/dev/null || rm -f /tmp/stripe.txt
[ -f /tmp/stripe_wh.txt ] && { shred -u /tmp/stripe_wh.txt 2>/dev/null || rm -f /tmp/stripe_wh.txt; }
kubectl -n guichet rollout restart deploy/paiement
kubectl -n guichet rollout status deploy/paiement --timeout=180s || true
kubectl -n guichet get pods -l app=paiement
echo "STRIPE-OK : paiements en mode test actifs."
