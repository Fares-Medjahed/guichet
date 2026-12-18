#!/bin/bash
cd "$(dirname "$0")" || exit 1
export VAGRANT_HOME="$PWD/.vagrant.d"
set -o pipefail
echo "===== Création des 3 VM + cluster Kubernetes ====="
for vm in k8s-master k8s-worker1 k8s-worker2; do
  vagrant up "$vm" --provider=virtualbox --provision || { echo "ÉCHEC : vagrant up $vm. Dis-le à Claude."; read -n1 -s; exit 1; }
done
vagrant upload master.sh /tmp/master.sh k8s-master
vagrant ssh k8s-master -c "sudo bash /tmp/master.sh" || { echo "ÉCHEC kubeadm/Flannel"; read -n1 -s; exit 1; }
JOIN=$(vagrant ssh k8s-master -c "sudo kubeadm token create --print-join-command" | tr -d '\r' | grep '^kubeadm join' | head -1)
[ -z "$JOIN" ] && { echo "ÉCHEC : commande join introuvable"; read -n1 -s; exit 1; }
for w in k8s-worker1 k8s-worker2; do
  vagrant ssh "$w" -c "test -f /etc/kubernetes/kubelet.conf || sudo $JOIN" || { echo "ÉCHEC join $w"; read -n1 -s; exit 1; }
done
vagrant ssh k8s-master -c "kubectl wait --for=condition=Ready nodes --all --timeout=240s; kubectl get nodes -o wide"
echo; read -n1 -s -p "Terminé. Appuie sur une touche..."
