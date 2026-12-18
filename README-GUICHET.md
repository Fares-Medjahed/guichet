# Guichet — billetterie en microservices sur Kubernetes

## Architecture
- **Cluster** : 1 master + 2 workers (Vagrant + VirtualBox, Ubuntu 22.04, Kubernetes 1.31, Flannel).
  - `k8s-master` 192.168.56.10 · `k8s-worker1` .11 · `k8s-worker2` .12
- **Services applicatifs** (sur worker1) : catalogue (Spring Boot), reservation (Spring Boot),
  paiement (Node.js + Stripe), notification (Python), front (Next.js).
- **Infrastructure** (sur worker2) : PostgreSQL, Kafka, Mailpit, Prometheus, Grafana.
- **Flux** : reservation bloque les places → `reservation.created` → paiement (Stripe test, ou simulé) →
  `payment.succeeded` / `payment.failed` → reservation confirme/libère + notification envoie le mail (Mailpit).
- **Images** : publiées sur `ghcr.io/<user>/<service>:latest`, tirées par le cluster via le secret `ghcr-secret`.

## Déploiement (une fois le cluster créé)
1. Créer un **token GitHub classic** avec les scopes `write:packages` et `read:packages` :
   https://github.com/settings/tokens/new?scopes=write:packages,read:packages&description=Guichet-GHCR
2. Double-clic sur **6-DEPLOYER.bat** → saisir utilisateur GitHub, email, et coller le token (masqué).
   Le script : build + push des 5 images → GHCR, crée les secrets, applique les manifests, attend, affiche les URLs.
   Le token n'est jamais stocké : il est supprimé de Windows après envoi et effacé des VM après usage.

## Accès (depuis Windows)
| Service | URL |
|---|---|
| Site Guichet | http://192.168.56.11:30080 |
| Mailpit (mails) | http://192.168.56.11:30825 |
| Grafana | http://192.168.56.12:30300 (admin / admin) |
| Prometheus | http://192.168.56.12:30909 |
| API catalogue | http://192.168.56.11:30081/api/catalogue/evenements |

## Mise à jour des images (après modification du code)
```
# sur worker1 (via : vagrant ssh k8s-worker1)
cd /home/vagrant/app
echo <TOKEN> | docker login ghcr.io -u <user> --password-stdin
docker build -t ghcr.io/<user>/front:latest ./front
docker push ghcr.io/<user>/front:latest
# sur le master (via : vagrant ssh k8s-master)
kubectl -n guichet rollout restart deploy/front
```
Ou relancer **6-DEPLOYER.bat** (il refait build + push + applique + rollout).

## Commandes utiles
```
kubectl -n guichet get pods -o wide
kubectl -n guichet get svc
kubectl -n guichet logs deploy/reservation -f
kubectl -n guichet describe pod <pod>
```

## Dépannage
- **ImagePullBackOff / "Failed to pull image"** : secret `ghcr-secret` manquant ou token sans `read:packages`,
  ou image pas encore poussée. Vérifier : `kubectl -n guichet get secret ghcr-secret` et que les packages
  existent sur GitHub (profil → Packages). Recréer le secret puis `kubectl -n guichet rollout restart deploy/<svc>`.
- **Package GHCR privé** : par défaut les images sont privées — le secret suffit pour le pull. Pour les rendre
  publiques : GitHub → package → Package settings → Change visibility → Public.
- **Pod en CrashLoopBackOff** : `kubectl -n guichet logs <pod> --previous`. Souvent PostgreSQL ou Kafka pas encore prêt ;
  les services réessaient automatiquement, attendre 1–2 min.
- **"connection refused" / base indisponible** : vérifier `kubectl -n guichet get pods` → postgres et kafka en Running/Ready.
- **Front ne charge pas les images d'accueil** : ce sont des photos Unsplash chargées par le navigateur ;
  il faut qu'Internet soit accessible côté PC. Sinon un dégradé de secours s'affiche (pas d'image cassée).
- **Node NotReady / cni** : `kubectl get nodes`, vérifier Flannel : `kubectl -n kube-flannel get pods`.

## Stripe (optionnel, paiement réel en mode test)
Par défaut le paiement est **simulé** (carte "acceptée" / "refusée"). Pour brancher Stripe test :
```
kubectl -n guichet create secret generic guichet-stripe \
  --from-literal=STRIPE_SECRET_KEY=sk_test_xxx \
  --from-literal=STRIPE_WEBHOOK_SECRET=whsec_xxx --dry-run=client -o yaml | kubectl apply -f -
kubectl -n guichet rollout restart deploy/paiement
```

## Rendre les images publiques (une fois, dans l'interface GitHub)
Par défaut les packages sont **privés**. Le script affiche à la fin les 5 liens :
`https://github.com/users/<user>/packages/container/<service>/settings` → bas de page (Danger Zone)
→ **Change visibility** → **Public**. Une fois publiques, les images se tirent sans authentification
(le secret `ghcr-secret` reste en place, donc ça marche aussi avant de les passer en public).

## Sur Mac
Mêmes VM et mêmes manifests ; seuls les lanceurs changent (fichiers `.command`, Vagrant + VirtualBox) :
1. Première fois, ouvrir le Terminal dans le dossier et faire : `chmod +x *.command`
2. Double-clic sur **1-installer-mac.command** (installe VirtualBox + Vagrant via Homebrew).
   macOS peut demander d'autoriser l'extension Oracle dans Réglages Système → Confidentialité et sécurité, puis relancer.
3. **2-creer-les-vm-mac.command** → les 3 VM + le cluster.
4. **5-tester-appli-mac.command** → build + test local (docker compose dans worker1).
5. **6-deployer-mac.command** → saisir utilisateur GitHub, email, coller le token (masqué) → GHCR + Kubernetes + monitoring.

**Important (Mac Apple Silicon M1/M2/M3)** : VirtualBox et la box Ubuntu utilisée sont en architecture Intel (amd64)
et ne fonctionnent pas sur les puces Apple Silicon. Sur un **Mac Intel**, tout marche. Sur Apple Silicon,
lancer le projet sur le PC Windows, ou passer à VMware Fusion avec une box arm64 (changement d'infra plus lourd).
Pas besoin de désactiver Hyper-V sur Mac (c'est une étape Windows uniquement).

## Activer les paiements Stripe (mode test)
Par défaut le paiement est simulé. Pour brancher Stripe test (paiements réels côté Stripe sandbox) :
- **Sur le cluster** : double-clic sur **7-ACTIVER-STRIPE.bat** (ou `7-activer-stripe-mac.command`),
  coller la clé `sk_test_...` (saisie masquée). Le script crée le secret `guichet-stripe` et redémarre `paiement`.
  Seules les clés de **test** sont acceptées ; la clé n'est écrite dans aucun fichier.
- **En local (docker compose)** : mettre la clé dans `app/.env` → `STRIPE_SECRET_KEY=sk_test_...`, puis
  `docker compose up -d --build paiement`.
- La carte « acceptée » envoie `pm_card_visa` (succès Stripe), « refusée » envoie `pm_card_chargeDeclined`.
- Webhook (optionnel) : sans `STRIPE_WEBHOOK_SECRET`, le service réconcilie en interrogeant Stripe. Pour un vrai
  webhook, renseigner aussi ce secret et exposer `/webhooks/stripe` du service paiement.
- **Sécurité** : ne jamais committer de clé. Révoquer une clé exposée sur https://dashboard.stripe.com/test/apikeys
