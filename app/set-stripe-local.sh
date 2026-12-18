#!/usr/bin/env bash
# Active Stripe test pour le mode LOCAL (docker compose dans worker1). Clé lue depuis /tmp/stripe.txt, supprimée après.
set -euo pipefail
cd /home/vagrant/app
KEY=$(cat /tmp/stripe.txt)
case "$KEY" in
  sk_test_*) ;;
  *) echo "REFUS : seule une clé de TEST (sk_test_...) est acceptée."; rm -f /tmp/stripe.txt; exit 1 ;;
esac
if [ ! -f .env ]; then umask 077; printf 'DB_PASSWORD=%s\nSTRIPE_SECRET_KEY=\nSTRIPE_WEBHOOK_SECRET=\n' "$(openssl rand -hex 16)" > .env; fi
if grep -q '^STRIPE_SECRET_KEY=' .env; then
  sed -i "s|^STRIPE_SECRET_KEY=.*|STRIPE_SECRET_KEY=$KEY|" .env
else
  printf 'STRIPE_SECRET_KEY=%s\n' "$KEY" >> .env
fi
shred -u /tmp/stripe.txt 2>/dev/null || rm -f /tmp/stripe.txt
docker compose up -d --build paiement
sleep 3
docker compose ps paiement
echo "STRIPE-LOCAL-OK : paiements Stripe test actifs en local."
