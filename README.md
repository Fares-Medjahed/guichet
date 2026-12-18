# Guichet — billetterie (concerts, théâtre)

Microservices : **catalogue** et **reservation** (Spring Boot + PostgreSQL), **paiement** (Node.js + Stripe test + webhooks),
**notification** (Python → Mailpit), **front** (Next.js). Kafka entre les services, une base PostgreSQL par service.
Déploiement : Docker Compose (test local) ou Kubernetes (1 master + 2 workers), images sur GHCR, monitoring Prometheus + Grafana.

Flux : `reservation.created` → paiement → `payment.succeeded` / `payment.failed` → la réservation se confirme ou libère les places → mail.

## Lancer en local (Docker, le plus simple)

```bash
cd app
cp .env.example .env        # mettre un DB_PASSWORD ; STRIPE_SECRET_KEY facultatif (vide = paiement simulé)
docker compose up --build
```

- Site : http://localhost:3000
- Mails (Mailpit) : http://localhost:8025
- « Mes billets » : icône de compte en haut à droite (on retrouve ses billets avec son e-mail).

Cartes de test du formulaire : « accepté » → paiement réussi, « refusé » → paiement refusé et places relibérées.
Pour un vrai paiement Stripe en mode test : mettre une clé `sk_test_...` dans `.env` (les clés `sk_live_` sont refusées).

## Déployer sur Kubernetes

Images : `ghcr.io/<utilisateur>/{catalogue,reservation,paiement,notification,front}:latest` (packages publics).

```bash
cd app/k8s
U=<utilisateur-github>
kubectl apply -f 00-namespace.yaml
kubectl -n guichet create secret generic guichet-db --from-literal=DB_PASSWORD='<mot-de-passe>'
kubectl -n guichet create secret generic guichet-stripe --from-literal=STRIPE_SECRET_KEY='' --from-literal=STRIPE_WEBHOOK_SECRET=''
# images publiques : pas besoin de ghcr-secret ; sinon : kubectl -n guichet create secret docker-registry ghcr-secret ...
for f in 1*.yaml 2*.yaml 3*.yaml; do sed "s|GHCR_USER|$U|g" $f | kubectl apply -f -; done
```

Placement : PostgreSQL, Kafka, Mailpit, Prometheus, Grafana sur worker2 ; services applicatifs et front sur worker1.

| Service | URL (NodePort) |
|---|---|
| Site | http://192.168.56.11:30080 |
| Mailpit | http://192.168.56.12:30825 |
| Grafana (admin/admin) | http://192.168.56.12:30300 |
| Prometheus | http://192.168.56.12:30909 |

## Mettre à jour une image

```bash
docker build -t ghcr.io/<u>/front:latest app/front && docker push ghcr.io/<u>/front:latest
kubectl -n guichet rollout restart deployment/front
```

Dépannage, cluster Vagrant/VirtualBox et scripts Windows/Mac : voir `README-GUICHET.md`.
Aucun secret n'est versionné (mots de passe et clés Stripe sont dans des secrets Kubernetes ou le `.env` local).

## SLI / SLO (dashboard Grafana « Guichet — vue d'ensemble »)

| SLI (mesuré) | SLO (objectif) |
|---|---|
| Requêtes HTTP sans erreur 5xx | ≥ 99 % |
| Latence p95 de l'API | < 500 ms |
| Un mail envoyé pour chaque paiement traité | ≥ 99 % |
| Services UP (Prometheus) | ≥ 99 % |

Le panneau « Budget d'erreur restant » indique la part du 1 % d'erreurs autorisé qui n'est pas encore consommée.
