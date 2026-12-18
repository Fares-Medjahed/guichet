#!/bin/bash
cd "$(dirname "$0")" || exit 1
export VAGRANT_HOME="$PWD/.vagrant.d"
mkdir -p .tmp
echo "===== Déploiement de Guichet sur Kubernetes ====="
read -p "Nom d'utilisateur GitHub : " GUSER
read -p "Ton email (pour le secret) : " GMAIL
read -s -p "Token GitHub classic (write:packages + read:packages) : " GTOK; echo
printf '%s' "$GTOK" > .tmp/ghcr.txt; unset GTOK
run(){ "$@"; [ $? -ne 0 ] && { echo "ÉCHEC. Dis 'fini' à Claude (deploy.log)"; rm -f .tmp/ghcr.txt; exit 1; }; }
: > deploy.log
for vm in k8s-master k8s-worker1 k8s-worker2; do run vagrant up "$vm" --provider=virtualbox; done
tar -cf .tmp/app.tar -C app . ; run vagrant upload .tmp/app.tar /home/vagrant/app.tar k8s-worker1
run vagrant ssh k8s-worker1 -c "mkdir -p /home/vagrant/app && tar -xf /home/vagrant/app.tar -C /home/vagrant/app"
tar -cf .tmp/k8s.tar -C app/k8s . ; run vagrant upload .tmp/k8s.tar /home/vagrant/k8s.tar k8s-master
run vagrant ssh k8s-master -c "mkdir -p /home/vagrant/k8s && tar -xf /home/vagrant/k8s.tar -C /home/vagrant/k8s"
run vagrant upload app/ghcr-build-push.sh /home/vagrant/ghcr-build-push.sh k8s-worker1
run vagrant upload app/deploy.sh /home/vagrant/deploy.sh k8s-master
run vagrant upload .tmp/ghcr.txt /tmp/ghcr.txt k8s-worker1
run vagrant upload .tmp/ghcr.txt /tmp/ghcr.txt k8s-master
rm -f .tmp/ghcr.txt
echo "===== Build + push des images vers GHCR (long la 1re fois) ====="
vagrant ssh k8s-worker1 -c "sudo bash /home/vagrant/ghcr-build-push.sh $GUSER" 2>&1 | tee -a deploy.log
echo "===== Déploiement + monitoring ====="
vagrant ssh k8s-master -c "sudo bash /home/vagrant/deploy.sh $GUSER $GMAIL" 2>&1 | tee -a deploy.log
echo; read -n1 -s -p "Terminé. Écris 'fini' à Claude. Appuie sur une touche..."
